import type { GestureRecognizerResult } from '@mediapipe/tasks-vision';

/**
 * Pure, DOM-free hand-gesture state machine.
 *
 * Coordinates are in the USER's frame: x grows toward the user's right
 * (i.e. the raw, unmirrored webcam x flipped), y grows downward, both 0..1.
 *
 * Gestures (either hand — no need to remember which hand does what):
 *  - `forward` — move the hand to your RIGHT (a quick sideways wave).
 *  - `back`    — move the hand to your LEFT.
 *    After a swipe the opposite direction is ignored for ~2 s, so bringing the hand back
 *    never undoes it; swiping the same way again works after a short cooldown.
 *  - `exit`    — raise an open palm, hold it still ~0.6 s, then close it into a fist.
 *
 * False-positive guards: minimum hand size (ignores people in the background), follows the
 * largest hand only, fast mostly-horizontal mostly-monotonic travel above the desk, no
 * fist/pointing shapes sliding sideways, palm must be raised and held still before a fist
 * counts, fist must be held, cooldown after every action.
 */

export type HandSide = 'left' | 'right';
export type HandGestureName =
  | 'None'
  | 'Open_Palm'
  | 'Closed_Fist'
  | 'Pointing_Up'
  | 'Thumb_Up'
  | 'Thumb_Down'
  | 'Victory'
  | 'ILoveYou';

export interface HandSample {
  side: HandSide;
  sideScore: number;
  gesture: HandGestureName;
  gestureScore: number;
  /** Palm center, user frame. */
  x: number;
  y: number;
  /** Hand bounding-box diagonal relative to the frame (0..~1.4). */
  size: number;
}

export interface GestureFrame {
  timestampMs: number;
  hands: HandSample[];
}

export type GestureAction = 'back' | 'forward' | 'exit';

export type ExitPhase = 'idle' | 'palm' | 'armed' | 'fist';

export interface GestureStepResult {
  action: GestureAction | null;
  /** Progress of the palm→fist exit gesture, for on-screen feedback. */
  exitPhase: ExitPhase;
  exitProgress: number;
  handsVisible: number;
}

export interface GestureConfig {
  minHandSize?: number;
  minSideScore?: number;
  swipeMinDx?: number;
  swipeMaxMs?: number;
  swipeMinMs?: number;
  swipeMaxDyRatio?: number;
  swipeMaxY?: number;
  swipeMinMonotonic?: number;
  swipeMinSamples?: number;
  /** After a swipe, ignore the opposite direction for this long (the hand coming back). */
  returnBlockMs?: number;
  palmMinScore?: number;
  palmHoldMs?: number;
  palmMaxY?: number;
  palmMaxDrift?: number;
  armedTimeoutMs?: number;
  fistMinScore?: number;
  fistHoldMs?: number;
  fistMaxOffset?: number;
  cooldownMs?: number;
}

interface TrackPoint {
  t: number;
  x: number;
  y: number;
  nonWaveShape: boolean;
}

const HISTORY_MS = 1200;
/** A jump larger than this between two samples means a different hand took over the track. */
const MAX_TRACK_JUMP = 0.3;

export class GestureTracker {
  private readonly c: Required<GestureConfig>;
  /** Positions of the primary (largest, closest) hand. */
  private history: TrackPoint[] = [];
  private cooldownUntil = 0;
  /** After a swipe, the opposite direction is ignored until this time (natural return stroke). */
  private returnBlock: { dir: 1 | -1; until: number } | null = null;
  private palm: { since: number; x: number; y: number; lastSeen: number } | null = null;
  private armed: { x: number; y: number; lastPalm: number } | null = null;
  private fistSince: number | null = null;

  constructor(config: GestureConfig = {}) {
    this.c = {
      minHandSize: config.minHandSize ?? 0.12,
      minSideScore: config.minSideScore ?? 0,
      swipeMinDx: config.swipeMinDx ?? 0.22,
      swipeMaxMs: config.swipeMaxMs ?? 750,
      swipeMinMs: config.swipeMinMs ?? 120,
      swipeMaxDyRatio: config.swipeMaxDyRatio ?? 0.5, // mostly horizontal: |dx| >= 2 * |dy|
      swipeMaxY: config.swipeMaxY ?? 0.8, // ignore hands down on the keyboard / desk edge
      swipeMinMonotonic: config.swipeMinMonotonic ?? 0.75,
      swipeMinSamples: config.swipeMinSamples ?? 4,
      returnBlockMs: config.returnBlockMs ?? 2000,
      palmMinScore: config.palmMinScore ?? 0.7,
      palmHoldMs: config.palmHoldMs ?? 600,
      palmMaxY: config.palmMaxY ?? 0.62,
      palmMaxDrift: config.palmMaxDrift ?? 0.07,
      armedTimeoutMs: config.armedTimeoutMs ?? 2200,
      fistMinScore: config.fistMinScore ?? 0.55,
      fistHoldMs: config.fistHoldMs ?? 350,
      fistMaxOffset: config.fistMaxOffset ?? 0.2,
      cooldownMs: config.cooldownMs ?? 1200,
    };
  }

  public reset(): void {
    this.history = [];
    this.cooldownUntil = 0;
    this.returnBlock = null;
    this.palm = null;
    this.armed = null;
    this.fistSince = null;
  }

  private result(action: GestureAction | null, t: number, handsVisible: number): GestureStepResult {
    let exitPhase: ExitPhase = 'idle';
    let exitProgress = 0;
    if (this.armed && this.fistSince !== null) {
      exitPhase = 'fist';
      exitProgress = 0.5 + 0.5 * Math.min(1, (t - this.fistSince) / this.c.fistHoldMs);
    } else if (this.armed) {
      exitPhase = 'armed';
      exitProgress = 0.5;
    } else if (this.palm) {
      exitPhase = 'palm';
      exitProgress = 0.5 * Math.min(1, (t - this.palm.since) / this.c.palmHoldMs);
    }
    return { action, exitPhase, exitProgress, handsVisible };
  }

  private fire(action: GestureAction, t: number, handsVisible: number): GestureStepResult {
    this.cooldownUntil = t + this.c.cooldownMs;
    if (action === 'forward' || action === 'back') {
      // Block only the OPPOSITE direction: bringing the hand back must not undo the swipe,
      // but swiping the same way again (next, next…) works right after the short cooldown.
      this.returnBlock = { dir: action === 'forward' ? -1 : 1, until: t + this.c.returnBlockMs };
    }
    this.history = [];
    this.palm = null;
    this.armed = null;
    this.fistSince = null;
    return this.result(action, t, handsVisible);
  }

  /** Returns +1 (moved to the user's right), -1 (to the left) or 0 (no swipe). */
  private detectSwipe(t: number): 1 | -1 | 0 {
    const pts = this.history;
    if (pts.length < this.c.swipeMinSamples) return 0;
    const last = pts[pts.length - 1];
    for (let i = 0; i <= pts.length - this.c.swipeMinSamples; i += 1) {
      const start = pts[i];
      const durMs = last.t - start.t;
      if (durMs > this.c.swipeMaxMs) continue;
      if (durMs < this.c.swipeMinMs) break;
      const dx = last.x - start.x;
      if (Math.abs(dx) < this.c.swipeMinDx) continue;
      const dir: 1 | -1 = dx > 0 ? 1 : -1;
      if (this.returnBlock && this.returnBlock.dir === dir && t < this.returnBlock.until) continue;
      const seg = pts.slice(i);
      const ys = seg.map((p) => p.y);
      const avgY = ys.reduce((s, v) => s + v, 0) / ys.length;
      if (avgY > this.c.swipeMaxY) continue;
      const dy = Math.max(...ys) - Math.min(...ys);
      if (dy > Math.abs(dx) * this.c.swipeMaxDyRatio) continue;
      let along = 0;
      for (let k = 1; k < seg.length; k += 1) if ((seg[k].x - seg[k - 1].x) * dir > -0.005) along += 1;
      if (along / (seg.length - 1) < this.c.swipeMinMonotonic) continue;
      // A fist / pointing / thumb sliding sideways (mouse, pen) is not a hand wave.
      const nonWave = seg.filter((p) => p.nonWaveShape).length / seg.length;
      if (nonWave > 0.4) continue;
      return dir;
    }
    return 0;
  }

  public update(frame: GestureFrame): GestureStepResult {
    const t = frame.timestampMs;
    const hands = frame.hands
      .filter((h) => h.size >= this.c.minHandSize && Number.isFinite(h.x) && Number.isFinite(h.y))
      .sort((a, b) => b.size - a.size);
    const visible = hands.length;
    const primary = hands[0];

    // --- Track the primary hand (either hand: left/right labels are not used for actions) ---
    const prev = this.history[this.history.length - 1];
    if (primary) {
      if (prev && (t - prev.t > 250 || Math.hypot(primary.x - prev.x, primary.y - prev.y) > MAX_TRACK_JUMP)) {
        this.history = []; // hand lost for a moment, or a different hand took over
      }
      this.history.push({
        t,
        x: primary.x,
        y: primary.y,
        nonWaveShape: primary.gesture !== 'Open_Palm' && primary.gesture !== 'None' && primary.gestureScore >= 0.5,
      });
    } else if (prev && t - prev.t > 250) {
      this.history = [];
    }
    while (this.history.length > 0 && t - this.history[0].t > HISTORY_MS) this.history.shift();
    if (this.returnBlock && t >= this.returnBlock.until) this.returnBlock = null;

    if (t < this.cooldownUntil) {
      this.palm = null;
      this.armed = null;
      this.fistSince = null;
      return this.result(null, t, visible);
    }

    // --- Swipes: to the right = forward, to the left = back ---
    if (!this.armed) {
      const dir = this.detectSwipe(t);
      if (dir === 1) return this.fire('forward', t, visible);
      if (dir === -1) return this.fire('back', t, visible);
    }

    // --- Exit: raised still open palm → close into a fist ---
    if (this.armed) {
      // Closing the hand makes MediaPipe's left/right label unreliable, so follow whichever
      // hand is closest to where the palm was raised.
      const a = this.armed;
      let h: HandSample | undefined;
      let best = Infinity;
      for (const cand of hands) {
        const d = Math.hypot(cand.x - a.x, cand.y - a.y);
        if (d < best) {
          best = d;
          h = cand;
        }
      }
      const near = Boolean(h) && best <= this.c.fistMaxOffset;
      const isFist = near && h!.gesture === 'Closed_Fist' && h!.gestureScore >= this.c.fistMinScore;
      const isPalm = near && h!.gesture === 'Open_Palm' && h!.gestureScore >= this.c.palmMinScore;
      if (isFist) {
        this.fistSince ??= t;
        if (t - this.fistSince >= this.c.fistHoldMs) return this.fire('exit', t, visible);
      } else {
        this.fistSince = null;
        if (isPalm) a.lastPalm = t;
        if (t - a.lastPalm > this.c.armedTimeoutMs) this.armed = null;
      }
      if (this.armed) return this.result(null, t, visible);
    }

    // Find a raised, confident, still open palm (keep following the one already being held).
    const palms = hands.filter(
      (h) => h.gesture === 'Open_Palm' && h.gestureScore >= this.c.palmMinScore && h.y <= this.c.palmMaxY
    );
    let palmHand: HandSample | undefined;
    if (this.palm) {
      const p = this.palm;
      palmHand = palms.find((h) => Math.hypot(h.x - p.x, h.y - p.y) <= this.c.palmMaxDrift * 2);
    }
    palmHand ??= palms[0];

    if (palmHand) {
      if (!this.palm || Math.hypot(palmHand.x - this.palm.x, palmHand.y - this.palm.y) > this.c.palmMaxDrift) {
        // (Re)start the hold at the current position — a moving hand never arms.
        this.palm = { since: t, x: palmHand.x, y: palmHand.y, lastSeen: t };
      } else {
        this.palm.lastSeen = t;
        if (t - this.palm.since >= this.c.palmHoldMs) {
          this.armed = { x: this.palm.x, y: this.palm.y, lastPalm: t };
          this.palm = null;
        }
      }
    } else if (this.palm && t - this.palm.lastSeen > 200) {
      this.palm = null;
    }

    return this.result(null, t, visible);
  }
}

/**
 * Converts a MediaPipe GestureRecognizer result (raw, UNMIRRORED webcam frame) into user-frame
 * hand samples. MediaPipe's handedness classifier assumes mirrored selfie input, so on a raw
 * unmirrored `getUserMedia` frame MediaPipe labels the user's physical LEFT hand as `'Right'`
 * and physical RIGHT hand as `'Left'`. We therefore invert MediaPipe's label by default
 * (`swapHands = false`), and keep the raw label when `swapHands = true` (already-mirrored driver).
 * `x` is flipped (`1 - cx`) so it grows toward the user's right.
 */
export function parseGestureResult(
  result: GestureRecognizerResult | undefined,
  swapHands = false
): HandSample[] {
  if (!result?.landmarks?.length) return [];
  const out: HandSample[] = [];
  result.landmarks.forEach((lm, i) => {
    if (!lm || lm.length < 21) return;
    const handed = (result.handedness?.[i] ?? result.handednesses?.[i])?.[0];
    const gesture = result.gestures?.[i]?.[0];
    if (!handed) return;
    const label = (handed.categoryName || handed.displayName || '').toLowerCase();
    const rawSide: HandSide = label === 'left' ? 'left' : 'right';
    const side: HandSide = swapHands ? rawSide : rawSide === 'left' ? 'right' : 'left';
    // Palm center: wrist + MCP joints of index, middle, ring, pinky.
    const palmIdx = [0, 5, 9, 13, 17];
    const cx = palmIdx.reduce((s, k) => s + lm[k].x, 0) / palmIdx.length;
    const cy = palmIdx.reduce((s, k) => s + lm[k].y, 0) / palmIdx.length;
    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (const p of lm) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    out.push({
      side,
      sideScore: Number.isFinite(handed.score) ? handed.score : 0,
      gesture: ((gesture?.categoryName as HandGestureName) || 'None'),
      gestureScore: gesture && Number.isFinite(gesture.score) ? gesture.score : 0,
      // Raw webcam frames are unmirrored, so flip x to grow toward the user's right. A driver that
      // already mirrors the image would invert every swipe — the "swap" setting undoes that.
      x: swapHands ? cx : 1 - cx,
      y: cy,
      size: Math.hypot(maxX - minX, maxY - minY),
    });
  });
  return out;
}

export const GESTURE_MODEL_PATH = './ml/gesture_recognizer.task';

export interface GestureRecognizerHandle {
  recognizer: import('@mediapipe/tasks-vision').GestureRecognizer;
  delegate: 'GPU' | 'CPU';
  close: () => void;
}

/** Loads the local MediaPipe GestureRecognizer (GPU, falling back to CPU). */
export async function createGestureRecognizer(
  wasmBasePath = './ml/wasm',
  modelPath = GESTURE_MODEL_PATH
): Promise<GestureRecognizerHandle> {
  const { FilesetResolver, GestureRecognizer } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(wasmBasePath);
  const common = {
    runningMode: 'VIDEO' as const,
    numHands: 2,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.6,
    minTrackingConfidence: 0.5,
  };
  let delegate: 'GPU' | 'CPU' = 'GPU';
  let recognizer;
  try {
    recognizer = await GestureRecognizer.createFromOptions(fileset, {
      ...common,
      baseOptions: { modelAssetPath: modelPath, delegate: 'GPU' },
    });
  } catch {
    delegate = 'CPU';
    recognizer = await GestureRecognizer.createFromOptions(fileset, {
      ...common,
      baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' },
    });
  }
  return {
    recognizer,
    delegate,
    close: () => {
      try {
        recognizer.close();
      } catch {
        // ignore
      }
    },
  };
}
