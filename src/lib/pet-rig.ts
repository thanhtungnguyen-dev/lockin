/**
 * Mochi character rig: damped springs for head / ears / tail / body, a jittered blink clock,
 * beat-synced pose targets and accessory layering. Pure and deterministic (injectable RNG).
 */

export interface Spring {
  x: number;
  v: number;
}

export interface SpringParams {
  /** Stiffness (1/s^2). */
  k: number;
  /** Damping (1/s). */
  c: number;
}

/** Gentle presets: every part is (near-)critically damped so nothing wobbles nervously. */
export const PET_SPRINGS: Readonly<Record<'head' | 'ear' | 'tail' | 'body', SpringParams>> = {
  head: { k: 140, c: 19 },
  ear: { k: 260, c: 20 },
  tail: { k: 55, c: 10 },
  body: { k: 90, c: 17 },
};

export function createSpring(x = 0): Spring {
  return { x, v: 0 };
}

/** Semi-implicit Euler with fixed sub-steps (stable for any frame dt). */
export function stepSpring(s: Spring, target: number, dt: number, p: SpringParams): Spring {
  let remaining = Math.max(0, Math.min(0.1, dt));
  while (remaining > 0) {
    const h = Math.min(1 / 240, remaining);
    const a = p.k * (target - s.x) - p.c * s.v;
    s.v += a * h;
    s.x += s.v * h;
    remaining -= h;
  }
  return s;
}

// --------------------------------------------------------------------------------------------
// Blink
// --------------------------------------------------------------------------------------------

export const BLINK_MIN_MS = 3000;
export const BLINK_MAX_MS = 7000;
export const BLINK_DURATION_MS = 150;

export interface BlinkClock {
  nextAt: number;
  startedAt: number;
  /** The next blink is the quick second half of a double blink. */
  doublePending: boolean;
}

export type Rng = () => number;

export function createBlinkClock(nowMs: number, rng: Rng): BlinkClock {
  return { nextAt: nowMs + BLINK_MIN_MS + rng() * (BLINK_MAX_MS - BLINK_MIN_MS), startedAt: -1, doublePending: false };
}

/** Returns eye openness 0 (closed) .. 1 (open). */
export function stepBlink(clock: BlinkClock, nowMs: number, rng: Rng): number {
  if (clock.startedAt < 0 && nowMs >= clock.nextAt) {
    clock.startedAt = nowMs;
  }
  if (clock.startedAt >= 0) {
    const p = (nowMs - clock.startedAt) / BLINK_DURATION_MS;
    if (p >= 1) {
      clock.startedAt = -1;
      if (!clock.doublePending && rng() < 0.15) {
        // Occasional quick double blink.
        clock.doublePending = true;
        clock.nextAt = nowMs + 90;
      } else {
        clock.doublePending = false;
        clock.nextAt = nowMs + BLINK_MIN_MS + rng() * (BLINK_MAX_MS - BLINK_MIN_MS);
      }
      return 1;
    }
    // Fast close, slightly slower open.
    return p < 0.4 ? 1 - p / 0.4 : (p - 0.4) / 0.6;
  }
  return 1;
}

// --------------------------------------------------------------------------------------------
// Pose
// --------------------------------------------------------------------------------------------

export interface PetPoseInput {
  t: number;
  /** Beat pulse 0..1 (predicted). */
  pulse: number;
  beatPhase: number;
  bpm: number;
  bass: number;
  mid: number;
  trebleHit: number;
  loudness: number;
  /** Music present and analysed. */
  music: boolean;
  /** Tier / setting multiplier (0 = no beat sync). */
  intensity: number;
}

export interface PetPose {
  headY: number;
  headRot: number;
  earL: number;
  earR: number;
  tail: number;
  bodySquash: number;
  breath: number;
}

export const POSE_LIMITS = {
  headY: 3.2,
  headRot: 6,
  ear: 14,
  tail: 18,
  bodySquash: 0.045,
} as const;

const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));

/**
 * Target pose for this frame. With confident music the head dips ON the predicted beat,
 * ears flick on treble transients, the tail sways with the mid band. At low energy Mochi
 * does a calm nod; without music it just breathes and wags lazily.
 */
export function computePetPose(i: PetPoseInput, out: PetPose): PetPose {
  const k = Math.max(0, Math.min(1.2, i.intensity));
  const breath = Math.sin(i.t * Math.PI * 2 * 0.26);
  out.breath = breath;
  const lazyWag = Math.sin(i.t * Math.PI * 2 * 0.32) * 7;
  if (!i.music || k === 0) {
    out.headY = 0.4 * breath;
    out.headRot = Math.sin(i.t * 0.7) * 1.2;
    out.earL = 0;
    out.earR = 0;
    out.tail = lazyWag;
    out.bodySquash = breath * 0.012;
    return out;
  }
  const energy = Math.min(1, i.loudness * 3);
  const calm = energy < 0.25;
  const nod = calm ? 0.45 : 1;
  out.headY = clamp(i.pulse * 3 * k * nod + 0.3 * breath, POSE_LIMITS.headY);
  // Alternate the tilt direction every other beat for a natural groove.
  const side = Math.floor(i.t * Math.max(1, i.bpm) / 60) % 2 === 0 ? 1 : -1;
  out.headRot = clamp(side * (1.2 + i.mid * 3.5) * k * nod + i.pulse * side * 1.5 * k, POSE_LIMITS.headRot);
  const flick = i.trebleHit * 12 * k;
  out.earL = clamp(-flick, POSE_LIMITS.ear);
  out.earR = clamp(flick * 0.8, POSE_LIMITS.ear);
  out.tail = clamp(lazyWag * 0.6 + Math.sin(i.t * Math.PI * 2 * (0.6 + i.mid * 1.2)) * (6 + i.mid * 10) * k, POSE_LIMITS.tail);
  out.bodySquash = clamp(i.pulse * 0.03 * k + breath * 0.01, POSE_LIMITS.bodySquash);
  return out;
}

// --------------------------------------------------------------------------------------------
// Accessories
// --------------------------------------------------------------------------------------------

export type PetAccessoryId =
  | 'cape'
  | 'scarf'
  | 'hoodie'
  | 'phones'
  | 'crown'
  | 'partyhat'
  | 'flower'
  | 'shades'
  | 'glasses';

export type PetLayer = 'back' | 'torso' | 'head' | 'face';

/** z-order: back (behind body) < torso < head (on top of head) < face (over the eyes). */
export const PET_LAYER_Z: Readonly<Record<PetLayer, number>> = { back: 0, torso: 1, head: 2, face: 3 };

export const ACCESSORY_LAYERS: Readonly<Record<PetAccessoryId, readonly PetLayer[]>> = {
  cape: ['back', 'torso'],
  scarf: ['torso', 'back'],
  hoodie: ['back', 'torso'],
  phones: ['head'],
  crown: ['head'],
  partyhat: ['head'],
  flower: ['head'],
  shades: ['face'],
  glasses: ['face'],
};

export function isPetAccessoryId(v: string): v is PetAccessoryId {
  return Object.prototype.hasOwnProperty.call(ACCESSORY_LAYERS, v);
}

/** Flattened draw list (accessory, layer) sorted back to front. */
export function accessoryDrawOrder(ids: readonly string[]): Array<{ id: PetAccessoryId; layer: PetLayer }> {
  const list: Array<{ id: PetAccessoryId; layer: PetLayer; n: number }> = [];
  let n = 0;
  for (const id of ids) {
    if (!isPetAccessoryId(id)) continue;
    for (const layer of ACCESSORY_LAYERS[id]) list.push({ id, layer, n: n++ });
  }
  list.sort((a, b) => PET_LAYER_Z[a.layer] - PET_LAYER_Z[b.layer] || a.n - b.n);
  return list.map(({ id, layer }) => ({ id, layer }));
}

// --------------------------------------------------------------------------------------------
// Expressions
// --------------------------------------------------------------------------------------------

export type PetExpression = 'determined' | 'relaxed' | 'stars' | 'side-eye' | 'crying' | 'neutral';

export function resolvePetExpression(s: {
  mood: string;
  stage?: string;
  focusing?: boolean;
}): PetExpression {
  if (s.mood === 'celebrating') return 'stars';
  if (s.mood === 'sleepy') return 'relaxed';
  if (s.stage === 'red') return 'crying';
  if (s.mood === 'alert' || s.stage === 'worried') return 'side-eye';
  if (s.focusing && (s.mood === 'idle' || s.mood === 'watching')) return 'determined';
  return 'neutral';
}
