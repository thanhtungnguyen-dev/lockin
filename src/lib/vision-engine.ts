import type { FaceLandmarkerResult, GestureRecognizerResult, ObjectDetectorResult } from '@mediapipe/tasks-vision';
import { createMediaPipeDetectors, DEFAULT_ML_PATHS, type MediaPipeDetectors } from './focus-guard';
import { createGestureRecognizer, GESTURE_MODEL_PATH, type GestureRecognizerHandle } from './gestures';
import type { VisionModelKind, VisionRequest, VisionResponse, VisionUrls } from './vision-protocol';

/**
 * Async vision API used by the camera hook. Prefers a Web Worker (inference off the main
 * thread → smooth UI); falls back to running MediaPipe on the main thread if the worker
 * cannot start or a model fails to load there.
 */

export interface FaceFrameResult {
  face: FaceLandmarkerResult;
  objects?: ObjectDetectorResult;
}

export interface AsyncDetectors {
  mode: 'worker' | 'main';
  detect: (video: HTMLVideoElement, timestampMs: number, withObjects: boolean) => Promise<FaceFrameResult>;
  close: () => void;
}

export interface AsyncGestures {
  mode: 'worker' | 'main';
  recognize: (video: HTMLVideoElement, timestampMs: number) => Promise<GestureRecognizerResult>;
  close: () => void;
}

const REQUEST_TIMEOUT_MS = 4000;

/** Diagnostic marker (DevTools / tests): which engine runs each model group. */
function markMode(group: 'detectors' | 'gestures', mode: 'worker' | 'main') {
  try {
    document.documentElement.dataset[group === 'detectors' ? 'visionDetectors' : 'visionGestures'] = mode;
  } catch {
    // ignore
  }
}

function absoluteUrl(path: string): string {
  return new URL(path, document.baseURI).href;
}

class VisionWorkerClient {
  private worker: Worker;
  private nextId = 1;
  private pending = new Map<number, { resolve: (r: VisionResponse) => void; reject: (e: Error) => void; timer: number }>();
  private loads = new Map<VisionModelKind, Promise<void>>();
  private urls: VisionUrls;
  dead = false;

  constructor() {
    this.worker = new Worker(new URL('../workers/vision.worker.ts', import.meta.url), { name: 'ontap-vision' });
    this.urls = {
      wasm: absoluteUrl(DEFAULT_ML_PATHS.wasmBasePath),
      face: absoluteUrl(DEFAULT_ML_PATHS.faceLandmarkerModelPath),
      objects: absoluteUrl(DEFAULT_ML_PATHS.objectDetectorModelPath),
      gestures: absoluteUrl(GESTURE_MODEL_PATH),
    };
    this.worker.onmessage = (e: MessageEvent<VisionResponse>) => {
      const msg = e.data;
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      window.clearTimeout(p.timer);
      if (msg.type === 'error') p.reject(new Error(msg.message));
      else p.resolve(msg);
    };
    this.worker.onerror = () => this.fail(new Error('vision worker crashed'));
  }

  private fail(err: Error) {
    this.dead = true;
    for (const [, p] of this.pending) {
      window.clearTimeout(p.timer);
      p.reject(err);
    }
    this.pending.clear();
  }

  private request(msg: VisionRequest, transfer: Transferable[] = [], timeoutMs = REQUEST_TIMEOUT_MS): Promise<VisionResponse> {
    if (this.dead) return Promise.reject(new Error('vision worker unavailable'));
    const id = 'id' in msg ? msg.id : 0;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('vision request timed out'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.worker.postMessage(msg, transfer);
    });
  }

  load(kind: VisionModelKind): Promise<void> {
    let p = this.loads.get(kind);
    if (!p) {
      // Model download + GPU init can take a while on first run.
      p = this.request({ type: 'load', id: this.nextId++, kind, urls: this.urls }, [], 60_000).then(() => undefined);
      p.catch(() => this.loads.delete(kind));
      this.loads.set(kind, p);
    }
    return p;
  }

  async detect(
    video: HTMLVideoElement,
    timestampMs: number,
    tasks: { face?: boolean; objects?: boolean; gestures?: boolean }
  ) {
    if (this.dead) throw new Error('vision worker unavailable');
    // GPU-backed snapshot of the current frame; transferred (not copied) to the worker.
    const bitmap = await createImageBitmap(video);
    let res: VisionResponse;
    try {
      res = await this.request({ type: 'detect', id: this.nextId++, bitmap, timestampMs, tasks }, [bitmap]);
    } catch (err) {
      try {
        bitmap.close();
      } catch {
        // already transferred to worker
      }
      throw err;
    }
    if (res.type !== 'result') throw new Error('unexpected vision response');
    // Rolling inference time per model group (diagnostics: <html data-vision-face-ms / -hand-ms>)
    try {
      const key = tasks.gestures ? 'visionHandMs' : 'visionFaceMs';
      const prev = Number(document.documentElement.dataset[key] ?? res.ms);
      document.documentElement.dataset[key] = String(Math.round(prev * 0.8 + res.ms * 0.2));
    } catch {
      // ignore
    }
    return res;
  }

  terminate() {
    this.fail(new Error('terminated'));
    this.worker.terminate();
  }
}

const IDLE_TEARDOWN_MS = 25_000;
let client: VisionWorkerClient | null = null;
let workerUsers = 0;
let idleTeardownTimer: number | null = null;

function cancelIdleTeardown() {
  if (idleTeardownTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(idleTeardownTimer);
    idleTeardownTimer = null;
  }
}

export function disposeVisionWorkerNow() {
  cancelIdleTeardown();
  if (client) {
    client.terminate();
    client = null;
  }
}

function getClient(): VisionWorkerClient | null {
  cancelIdleTeardown();
  if (client && !client.dead) return client;
  if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') return null;
  try {
    client = new VisionWorkerClient();
    return client;
  } catch {
    return null;
  }
}

function releaseClient() {
  workerUsers = Math.max(0, workerUsers - 1);
  if (workerUsers === 0 && typeof window !== 'undefined') {
    cancelIdleTeardown();
    idleTeardownTimer = window.setTimeout(() => {
      idleTeardownTimer = null;
      if (workerUsers === 0 && client) {
        client.terminate();
        client = null;
      }
    }, IDLE_TEARDOWN_MS);
  }
}

function emptyFace(): FaceLandmarkerResult {
  return { faceLandmarks: [], faceBlendshapes: [], facialTransformationMatrixes: [] } as unknown as FaceLandmarkerResult;
}

function mainThreadDetectors(d: MediaPipeDetectors): AsyncDetectors {
  return {
    mode: 'main',
    detect: async (video, ts, withObjects) => ({
      face: d.faceLandmarker.detectForVideo(video, ts),
      objects: withObjects ? d.objectDetector.detectForVideo(video, ts) : undefined,
    }),
    close: () => d.close(),
  };
}

function mainThreadGestures(g: GestureRecognizerHandle): AsyncGestures {
  return {
    mode: 'main',
    recognize: async (video, ts) => g.recognizer.recognizeForVideo(video, ts),
    close: () => g.close(),
  };
}

export async function createAsyncDetectors(): Promise<AsyncDetectors> {
  const c = getClient();
  if (c) {
    try {
      await Promise.all([c.load('face'), c.load('objects')]);
      workerUsers += 1;
      markMode('detectors', 'worker');
      return {
        mode: 'worker',
        detect: async (video, ts, withObjects) => {
          const res = await c.detect(video, ts, { face: true, objects: withObjects });
          return {
            face: (res.face as unknown as FaceLandmarkerResult) ?? emptyFace(),
            objects: res.objects as unknown as ObjectDetectorResult | undefined,
          };
        },
        close: releaseClient,
      };
    } catch {
      // fall through to main thread
    }
  }
  markMode('detectors', 'main');
  return mainThreadDetectors(await createMediaPipeDetectors());
}

export async function createAsyncGestures(): Promise<AsyncGestures> {
  const c = getClient();
  if (c) {
    try {
      await c.load('gestures');
      workerUsers += 1;
      markMode('gestures', 'worker');
      return {
        mode: 'worker',
        recognize: async (video, ts) => {
          const res = await c.detect(video, ts, { gestures: true });
          return res.gestures as unknown as GestureRecognizerResult;
        },
        close: releaseClient,
      };
    } catch {
      // fall through to main thread
    }
  }
  markMode('gestures', 'main');
  return mainThreadGestures(await createGestureRecognizer());
}
