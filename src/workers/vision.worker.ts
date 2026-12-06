/// <reference lib="webworker" />
/**
 * Runs every MediaPipe model (face landmarks, object detection, hand gestures) off the main
 * thread, so camera inference never blocks UI rendering, drag-and-drop or animations.
 *
 * Built as a classic (IIFE) worker: tasks-vision loads its wasm loader with importScripts(),
 * which module workers do not support.
 */
import {
  FaceLandmarker,
  FilesetResolver,
  GestureRecognizer,
  ObjectDetector,
} from '@mediapipe/tasks-vision';
import type { VisionRequest, VisionResponse } from '../lib/vision-protocol';

declare const self: DedicatedWorkerGlobalScope;

let fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> | null = null;
let filesetPromise: Promise<Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>> | null = null;
let face: FaceLandmarker | null = null;
let objects: ObjectDetector | null = null;
let gestures: GestureRecognizer | null = null;
const delegates: Record<string, 'GPU' | 'CPU'> = {};

function reply(msg: VisionResponse, transfer: Transferable[] = []) {
  self.postMessage(msg, transfer);
}

/**
 * CPU (XNNPACK, multi-threaded) first, GPU only as a fallback. Measured in the packaged app:
 * the GPU delegate inside a worker competes with page compositing for the GPU and caused
 * 20–37 dropped frames per 10 s (hitches up to ~0.8 s); the CPU delegate in the worker gave a
 * steady 144 fps with zero dropped frames, and these small models stay fast enough on CPU.
 */
async function createWithFallback<T>(kind: string, create: (delegate: 'GPU' | 'CPU') => Promise<T>): Promise<T> {
  try {
    const m = await create('CPU');
    delegates[kind] = 'CPU';
    return m;
  } catch {
    const m = await create('GPU');
    delegates[kind] = 'GPU';
    return m;
  }
}

async function ensureFileset(wasmUrl: string) {
  if (fileset) return fileset;
  if (!filesetPromise) {
    filesetPromise = FilesetResolver.forVisionTasks(wasmUrl)
      .then((fs) => {
        fileset = fs;
        return fs;
      })
      .catch((err) => {
        filesetPromise = null;
        throw err;
      });
  }
  return filesetPromise;
}

async function load(kind: 'face' | 'objects' | 'gestures', urls: Record<string, string>) {
  const fs = await ensureFileset(urls.wasm);
  if (kind === 'face' && !face) {
    face = await createWithFallback('face', (delegate) =>
      FaceLandmarker.createFromOptions(fs, {
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFacialTransformationMatrixes: true,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        baseOptions: { modelAssetPath: urls.face, delegate },
      })
    );
  }
  if (kind === 'objects' && !objects) {
    objects = await createWithFallback('objects', (delegate) =>
      ObjectDetector.createFromOptions(fs, {
        runningMode: 'VIDEO',
        scoreThreshold: 0.22,
        maxResults: 8,
        categoryAllowlist: ['cell phone', 'person'],
        baseOptions: { modelAssetPath: urls.objects, delegate },
      })
    );
  }
  if (kind === 'gestures' && !gestures) {
    gestures = await createWithFallback('gestures', (delegate) =>
      GestureRecognizer.createFromOptions(fs, {
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.5,
        baseOptions: { modelAssetPath: urls.gestures, delegate },
      })
    );
  }
}

/** Plain, structured-clone-friendly copies of the result fields the app reads. */
function plainFace(r: ReturnType<FaceLandmarker['detectForVideo']>) {
  return {
    faceLandmarks: r.faceLandmarks.map((lm) => lm.map((p) => ({ x: p.x, y: p.y, z: p.z }))),
    faceBlendshapes: r.faceBlendshapes.map((c) => ({
      headIndex: c.headIndex,
      headName: c.headName,
      categories: c.categories.map((k) => ({ categoryName: k.categoryName, score: k.score, index: k.index, displayName: k.displayName })),
    })),
    facialTransformationMatrixes: (r.facialTransformationMatrixes ?? []).map((m) => ({
      rows: m.rows,
      columns: m.columns,
      data: Array.from(m.data),
    })),
  };
}

function plainObjects(r: ReturnType<ObjectDetector['detectForVideo']>) {
  return {
    detections: r.detections.map((d) => ({
      boundingBox: d.boundingBox
        ? { originX: d.boundingBox.originX, originY: d.boundingBox.originY, width: d.boundingBox.width, height: d.boundingBox.height, angle: d.boundingBox.angle }
        : undefined,
      categories: d.categories.map((k) => ({ categoryName: k.categoryName, score: k.score, index: k.index, displayName: k.displayName })),
      keypoints: [],
    })),
  };
}

function plainGestures(r: ReturnType<GestureRecognizer['recognizeForVideo']>) {
  const cats = (list: { categoryName: string; score: number; index: number; displayName: string }[][]) =>
    list.map((l) => l.map((k) => ({ categoryName: k.categoryName, score: k.score, index: k.index, displayName: k.displayName })));
  return {
    landmarks: r.landmarks.map((lm) => lm.map((p) => ({ x: p.x, y: p.y, z: p.z }))),
    worldLandmarks: [],
    handedness: cats(r.handedness ?? r.handednesses ?? []),
    handednesses: [],
    gestures: cats(r.gestures ?? []),
  };
}

self.onmessage = async (event: MessageEvent<VisionRequest>) => {
  const msg = event.data;
  if (msg.type === 'load') {
    try {
      await load(msg.kind, msg.urls);
      reply({ type: 'loaded', id: msg.id, kind: msg.kind, delegate: delegates[msg.kind] ?? 'CPU' });
    } catch (err) {
      reply({ type: 'error', id: msg.id, message: String((err as Error)?.message ?? err) });
    }
    return;
  }
  if (msg.type === 'detect') {
    const { bitmap, timestampMs, tasks } = msg;
    try {
      const out: Extract<VisionResponse, { type: 'result' }> = { type: 'result', id: msg.id, ms: 0 };
      const t0 = performance.now();
      if (tasks.face && face) out.face = plainFace(face.detectForVideo(bitmap, timestampMs));
      if (tasks.objects && objects) out.objects = plainObjects(objects.detectForVideo(bitmap, timestampMs));
      if (tasks.gestures && gestures) out.gestures = plainGestures(gestures.recognizeForVideo(bitmap, timestampMs));
      out.ms = performance.now() - t0;
      reply(out);
    } catch (err) {
      reply({ type: 'error', id: msg.id, message: String((err as Error)?.message ?? err) });
    } finally {
      bitmap.close();
    }
    return;
  }
  if (msg.type === 'close') {
    face?.close();
    objects?.close();
    gestures?.close();
    face = objects = gestures = null;
  }
};
