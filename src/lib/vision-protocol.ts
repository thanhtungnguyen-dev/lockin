/** Messages between the app and the vision worker (src/workers/vision.worker.ts). */

export type VisionModelKind = 'face' | 'objects' | 'gestures';

export interface VisionUrls {
  wasm: string;
  face: string;
  objects: string;
  gestures: string;
  [key: string]: string;
}

export type VisionRequest =
  | { type: 'load'; id: number; kind: VisionModelKind; urls: VisionUrls }
  | {
      type: 'detect';
      id: number;
      bitmap: ImageBitmap;
      timestampMs: number;
      tasks: { face?: boolean; objects?: boolean; gestures?: boolean };
    }
  | { type: 'close' };

/* Result payloads mirror the MediaPipe result fields the app reads. */
export interface PlainFaceResult {
  faceLandmarks: { x: number; y: number; z: number }[][];
  faceBlendshapes: {
    headIndex: number;
    headName: string;
    categories: { categoryName: string; score: number; index: number; displayName: string }[];
  }[];
  facialTransformationMatrixes: { rows: number; columns: number; data: number[] }[];
}

export interface PlainObjectResult {
  detections: {
    boundingBox?: { originX: number; originY: number; width: number; height: number; angle: number };
    categories: { categoryName: string; score: number; index: number; displayName: string }[];
    keypoints: never[];
  }[];
}

export interface PlainGestureResult {
  landmarks: { x: number; y: number; z: number }[][];
  worldLandmarks: never[];
  handedness: { categoryName: string; score: number; index: number; displayName: string }[][];
  handednesses: never[];
  gestures: { categoryName: string; score: number; index: number; displayName: string }[][];
}

export type VisionResponse =
  | { type: 'loaded'; id: number; kind: VisionModelKind; delegate: 'GPU' | 'CPU' }
  | { type: 'error'; id: number; message: string }
  | {
      type: 'result';
      id: number;
      /** Inference time inside the worker (ms). */
      ms: number;
      face?: PlainFaceResult;
      objects?: PlainObjectResult;
      gestures?: PlainGestureResult;
    };
