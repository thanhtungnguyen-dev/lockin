/**
 * Tiny external store that lets the camera preview see what the trackers see,
 * without pushing 10 Hz landmark updates through React state.
 *
 * Coordinates are raw (unmirrored) normalized webcam coordinates, 0..1.
 */

export interface PreviewPoint {
  x: number;
  y: number;
}

export interface PreviewFace {
  /** Bounding box of all face landmarks. */
  box: { x: number; y: number; w: number; h: number };
  /** Eye contour + nose points to draw. */
  points: PreviewPoint[];
  eyeClosure: number | null;
  yawDeg: number | null;
  pitchDeg: number | null;
  at: number;
}

export interface PreviewHand {
  points: PreviewPoint[];
  side: 'left' | 'right';
  gesture: string;
  at: number;
}

export interface PreviewPhone {
  box: { x: number; y: number; w: number; h: number };
  score: number;
  /** True when the box counts as a phone; false = detector saw a "cell phone" but the guard ignores it (drawn grey). */
  counted: boolean;
  at: number;
}

interface PreviewState {
  stream: MediaStream | null;
  face: PreviewFace | null;
  hands: PreviewHand[];
  phone: PreviewPhone | null;
}

const state: PreviewState = { stream: null, face: null, hands: [], phone: null };
/** Bumped on every publish so the preview only redraws when something changed. */
let version = 0;

export function getPreviewVersion(): number {
  return version;
}
const streamListeners = new Set<() => void>();

// Eye contours (MediaPipe FaceMesh indices) + nose tip.
export const FACE_PREVIEW_INDICES = [33, 160, 158, 133, 153, 144, 362, 385, 387, 263, 373, 380, 1];

export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

export function setPreviewStream(stream: MediaStream | null): void {
  if (state.stream === stream) return;
  state.stream = stream;
  if (!stream) {
    state.face = null;
    state.hands = [];
    state.phone = null;
  }
  streamListeners.forEach((fn) => fn());
}

export function subscribePreviewStream(fn: () => void): () => void {
  streamListeners.add(fn);
  return () => streamListeners.delete(fn);
}

export function getPreviewStream(): MediaStream | null {
  return state.stream;
}

export function publishFace(face: PreviewFace | null): void {
  state.face = face;
  version += 1;
}

export function publishHands(hands: PreviewHand[]): void {
  if (hands.length === 0 && state.hands.length === 0) return;
  state.hands = hands;
  version += 1;
}

export function publishPhone(phone: PreviewPhone | null): void {
  state.phone = phone;
  version += 1;
}

export function getPreviewDetections(): Omit<PreviewState, 'stream'> {
  return { face: state.face, hands: state.hands, phone: state.phone };
}

/** Builds the face overlay from FaceLandmarker landmarks (≥ 468 points). */
export function buildPreviewFace(
  landmarks: readonly PreviewPoint[] | undefined,
  extras: { eyeClosure?: number; yawDeg?: number; pitchDeg?: number },
  at: number
): PreviewFace | null {
  if (!landmarks || landmarks.length < 400) return null;
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (const p of landmarks) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    box: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
    points: FACE_PREVIEW_INDICES.map((i) => ({ x: landmarks[i].x, y: landmarks[i].y })),
    eyeClosure: extras.eyeClosure ?? null,
    yawDeg: extras.yawDeg ?? null,
    pitchDeg: extras.pitchDeg ?? null,
    at,
  };
}
