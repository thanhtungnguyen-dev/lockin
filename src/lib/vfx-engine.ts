/**
 * LockIn VFX engine — one shared requestAnimationFrame loop for every canvas effect.
 *
 * - `VfxScheduler`: subscribers run highest priority first; when the frame's work budget is
 *   spent, lower-priority subscribers are deferred to the next frame (their dt accumulates).
 * - `QualityGovernor`: 30-frame moving average; degrades when the average is above 18 ms,
 *   recovers only after a sustained calm period (hysteresis, never flickers between levels).
 * - `ParticlePool`: struct-of-arrays particle storage on typed arrays, zero allocation per frame.
 *
 * Pure logic: the scheduler takes an injectable clock / rAF so it runs under node tests.
 */

export type VfxPriority = 'background' | 'scene' | 'pet' | 'overlay' | 'celebration';

export const VFX_PRIORITY_RANK: Readonly<Record<VfxPriority, number>> = {
  background: 0,
  scene: 1,
  pet: 2,
  overlay: 3,
  celebration: 4,
};

export interface QualityLevel {
  level: 0 | 1 | 2 | 3;
  /** Multiplier for particle counts. */
  particleScale: number;
  /** Multiplier for blur radii / glow sizes. */
  blurScale: number;
  /** Maximum devicePixelRatio for canvases. */
  dprCap: number;
}

export const QUALITY_LEVELS: readonly QualityLevel[] = [
  { level: 0, particleScale: 1, blurScale: 1, dprCap: 2 },
  { level: 1, particleScale: 0.7, blurScale: 0.75, dprCap: 1.5 },
  { level: 2, particleScale: 0.45, blurScale: 0.55, dprCap: 1.25 },
  { level: 3, particleScale: 0.25, blurScale: 0.35, dprCap: 1 },
];

export const MAX_DPR = 2;

/** Clamp the device pixel ratio to the engine cap (never above 2). */
export function capDpr(devicePixelRatio: number, cap: number): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.max(1, Math.min(dpr, cap, MAX_DPR));
}

export interface GovernorOptions {
  /** Moving-average window in frames. */
  window: number;
  /** Degrade when the moving average exceeds this (ms). */
  degradeAboveMs: number;
  /** Recovery is only considered while the average stays below this (ms). */
  recoverBelowMs: number;
  /** How long the average must stay calm before stepping one level back up (ms). */
  recoverHoldMs: number;
  /** Minimum time between two degrade steps (ms). */
  degradeCooldownMs: number;
  /** Frame intervals longer than this are ignored (tab switch, breakpoint, resume). */
  ignoreAboveMs: number;
}

export const DEFAULT_GOVERNOR_OPTIONS: GovernorOptions = {
  window: 30,
  degradeAboveMs: 18,
  recoverBelowMs: 14,
  recoverHoldMs: 5000,
  degradeCooldownMs: 1200,
  ignoreAboveMs: 250,
};

export class QualityGovernor {
  readonly options: GovernorOptions;
  private readonly samples: Float32Array;
  private head = 0;
  private count = 0;
  private sum = 0;
  private lastChangeAt = Number.NEGATIVE_INFINITY;
  private calmSince = -1;
  private levelIndex = 0;
  /** When locked, the governor keeps measuring but never changes level. */
  locked = false;
  /** Lowest quality level the governor may reach (3 = can drop all the way). */
  maxLevel = 3;
  degradeCount = 0;

  constructor(options: Partial<GovernorOptions> = {}) {
    this.options = { ...DEFAULT_GOVERNOR_OPTIONS, ...options };
    this.samples = new Float32Array(this.options.window);
  }

  get level(): QualityLevel {
    return QUALITY_LEVELS[this.levelIndex];
  }

  get averageMs(): number {
    return this.count === 0 ? 0 : this.sum / this.count;
  }

  /** Feed one frame interval. Returns true when the quality level changed. */
  push(frameMs: number, nowMs: number): boolean {
    if (!(frameMs > 0) || frameMs > this.options.ignoreAboveMs) return false;
    const w = this.options.window;
    if (this.count === w) this.sum -= this.samples[this.head];
    else this.count += 1;
    this.samples[this.head] = frameMs;
    this.sum += frameMs;
    this.head = (this.head + 1) % w;
    if (this.locked || this.count < w) return false;

    const avg = this.sum / this.count;
    if (avg > this.options.degradeAboveMs) {
      this.calmSince = -1;
      if (
        this.levelIndex < this.maxLevel &&
        nowMs - this.lastChangeAt >= this.options.degradeCooldownMs
      ) {
        this.levelIndex += 1;
        this.degradeCount += 1;
        this.lastChangeAt = nowMs;
        this.resetWindow();
        return true;
      }
      return false;
    }
    if (avg < this.options.recoverBelowMs) {
      if (this.calmSince < 0) this.calmSince = nowMs;
      if (
        this.levelIndex > 0 &&
        nowMs - this.calmSince >= this.options.recoverHoldMs &&
        nowMs - this.lastChangeAt >= this.options.recoverHoldMs
      ) {
        this.levelIndex -= 1;
        this.lastChangeAt = nowMs;
        this.calmSince = nowMs;
        return true;
      }
      return false;
    }
    // Inside the hysteresis band: hold the current level, restart the calm timer.
    this.calmSince = -1;
    return false;
  }

  /** Force a level (used by the "keep high quality" override). */
  setLevel(index: number, nowMs = 0) {
    this.levelIndex = Math.max(0, Math.min(this.maxLevel, Math.round(index)));
    this.lastChangeAt = nowMs;
    this.calmSince = -1;
    this.resetWindow();
  }

  private resetWindow() {
    this.samples.fill(0);
    this.head = 0;
    this.count = 0;
    this.sum = 0;
  }
}

/** Fixed-size ring of frame timings for p50 / p95 reporting. */
export class FrameStats {
  private readonly frames: Float32Array;
  private readonly work: Float32Array;
  private head = 0;
  private count = 0;
  private scratch: Float32Array;

  constructor(capacity = 600) {
    this.frames = new Float32Array(capacity);
    this.work = new Float32Array(capacity);
    this.scratch = new Float32Array(capacity);
  }

  push(frameMs: number, workMs: number) {
    this.frames[this.head] = frameMs;
    this.work[this.head] = workMs;
    this.head = (this.head + 1) % this.frames.length;
    if (this.count < this.frames.length) this.count += 1;
  }

  get size() {
    return this.count;
  }

  reset() {
    this.head = 0;
    this.count = 0;
  }

  /** Percentile of frame interval (`kind = 'frame'`) or JS work time (`kind = 'work'`). */
  percentile(p: number, kind: 'frame' | 'work' = 'frame'): number {
    if (this.count === 0) return 0;
    const src = kind === 'frame' ? this.frames : this.work;
    const view = this.scratch.subarray(0, this.count);
    view.set(src.subarray(0, this.count));
    view.sort();
    const idx = Math.min(this.count - 1, Math.max(0, Math.ceil((p / 100) * this.count) - 1));
    return view[idx];
  }

  fps(): number {
    const p50 = this.percentile(50);
    return p50 > 0 ? 1000 / p50 : 0;
  }
}

/**
 * Struct-of-arrays particle pool. `spawn` returns an index or -1 when full; `kill` swaps the
 * last live particle into the freed slot so live particles stay packed in [0, count).
 */
export class ParticlePool {
  readonly capacity: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly life: Float32Array;
  readonly maxLife: Float32Array;
  readonly size: Float32Array;
  readonly spin: Float32Array;
  readonly seed: Float32Array;
  readonly color: Uint8Array;
  readonly kind: Uint8Array;
  count = 0;

  constructor(capacity: number) {
    this.capacity = Math.max(1, Math.floor(capacity));
    const n = this.capacity;
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);
    this.size = new Float32Array(n);
    this.spin = new Float32Array(n);
    this.seed = new Float32Array(n);
    this.color = new Uint8Array(n);
    this.kind = new Uint8Array(n);
  }

  spawn(): number {
    if (this.count >= this.capacity) return -1;
    const i = this.count;
    this.count += 1;
    this.x[i] = 0;
    this.y[i] = 0;
    this.vx[i] = 0;
    this.vy[i] = 0;
    this.life[i] = 1;
    this.maxLife[i] = 1;
    this.size[i] = 1;
    this.spin[i] = 0;
    this.seed[i] = 0;
    this.color[i] = 0;
    this.kind[i] = 0;
    return i;
  }

  kill(i: number) {
    const last = this.count - 1;
    if (i < 0 || i > last) return;
    if (i !== last) {
      this.x[i] = this.x[last];
      this.y[i] = this.y[last];
      this.vx[i] = this.vx[last];
      this.vy[i] = this.vy[last];
      this.life[i] = this.life[last];
      this.maxLife[i] = this.maxLife[last];
      this.size[i] = this.size[last];
      this.spin[i] = this.spin[last];
      this.seed[i] = this.seed[last];
      this.color[i] = this.color[last];
      this.kind[i] = this.kind[last];
    }
    this.count = last;
  }

  clear() {
    this.count = 0;
  }
}

export interface VfxFrame {
  /** Timestamp from the rAF clock (ms). */
  now: number;
  /** Seconds since this subscriber last ran, clamped to 0.1 s. */
  dt: number;
  quality: QualityLevel;
}

export type VfxCallback = (frame: VfxFrame) => void;

interface Subscriber {
  id: number;
  rank: number;
  cb: VfxCallback;
  lastRun: number;
  skipped: number;
}

export interface VfxClock {
  now: () => number;
  requestFrame: (cb: (now: number) => void) => number;
  cancelFrame: (handle: number) => void;
}

/** `minimized` comes from the desktop shell: with backgroundThrottling off the page stays "visible". */
export type VfxPauseReason = 'hidden' | 'minimized' | 'exam' | 'manual';

export interface VfxSnapshot {
  running: boolean;
  subscribers: number;
  fps: number;
  /** Frame samples behind the percentiles (0 right after a reload or while occluded). */
  samples: number;
  frameP50: number;
  frameP95: number;
  workP95: number;
  averageMs: number;
  level: QualityLevel['level'];
  particles: number;
  paused: VfxPauseReason[];
  locked: boolean;
}

export class VfxScheduler {
  readonly governor: QualityGovernor;
  readonly stats = new FrameStats();
  /** JS work budget per frame; lower-priority subscribers are deferred once it is spent. */
  workBudgetMs = 10;
  /** A deferred subscriber always runs after this many skipped frames (no starvation). */
  maxSkips = 2;

  private readonly clock: VfxClock;
  private subs: Subscriber[] = [];
  private nextId = 1;
  private handle = 0;
  private lastFrameAt = 0;
  private inTick = false;
  private particleTally = 0;
  private lastParticles = 0;
  private readonly paused = new Set<VfxPauseReason>();
  private readonly qualityListeners = new Set<(q: QualityLevel) => void>();
  private readonly frame: VfxFrame;

  constructor(clock: VfxClock, governor = new QualityGovernor()) {
    this.clock = clock;
    this.governor = governor;
    this.frame = { now: 0, dt: 0, quality: governor.level };
  }

  get running() {
    return this.handle !== 0;
  }

  get subscriberCount() {
    return this.subs.length;
  }

  get quality(): QualityLevel {
    return this.governor.level;
  }

  /** Register a per-frame callback. Returns an unsubscribe function. */
  subscribe(priority: VfxPriority, cb: VfxCallback): () => void {
    const sub: Subscriber = {
      id: this.nextId++,
      rank: VFX_PRIORITY_RANK[priority],
      cb,
      lastRun: 0,
      skipped: 0,
    };
    // Keep the list sorted by descending priority; stable for equal priorities.
    let at = this.subs.length;
    for (let i = 0; i < this.subs.length; i++) {
      if (this.subs[i].rank < sub.rank) {
        at = i;
        break;
      }
    }
    this.subs.splice(at, 0, sub);
    this.ensureRunning();
    return () => {
      const idx = this.subs.indexOf(sub);
      if (idx >= 0) this.subs.splice(idx, 1);
      if (this.subs.length === 0) this.stop();
    };
  }

  onQualityChange(listener: (q: QualityLevel) => void): () => void {
    this.qualityListeners.add(listener);
    return () => this.qualityListeners.delete(listener);
  }

  /** Subscribers report how many particles they drew this frame (for the debug HUD). */
  reportParticles(n: number) {
    this.particleTally += n;
  }

  setPaused(reason: VfxPauseReason, paused: boolean) {
    if (paused) this.paused.add(reason);
    else this.paused.delete(reason);
    if (this.paused.size > 0) this.stop();
    else this.ensureRunning();
  }

  isPaused(reason?: VfxPauseReason) {
    return reason ? this.paused.has(reason) : this.paused.size > 0;
  }

  setQualityLocked(locked: boolean) {
    this.governor.locked = locked;
    if (locked && this.governor.level.level !== 0) {
      this.governor.setLevel(0, this.clock.now());
      this.emitQuality();
    }
  }

  snapshot(): VfxSnapshot {
    return {
      running: this.running,
      subscribers: this.subs.length,
      fps: this.stats.fps(),
      samples: this.stats.size,
      frameP50: this.stats.percentile(50),
      frameP95: this.stats.percentile(95),
      workP95: this.stats.percentile(95, 'work'),
      averageMs: this.governor.averageMs,
      level: this.governor.level.level,
      particles: this.lastParticles,
      paused: [...this.paused],
      locked: this.governor.locked,
    };
  }

  /** Run one frame. Public so tests can drive the scheduler deterministically. */
  tick(now: number) {
    this.handle = 0;
    if (this.paused.size > 0 || this.subs.length === 0) return;
    const frameMs = this.lastFrameAt > 0 ? now - this.lastFrameAt : 0;
    this.lastFrameAt = now;

    const start = this.clock.now();
    this.particleTally = 0;
    const frame = this.frame;
    frame.now = now;
    frame.quality = this.governor.level;

    this.inTick = true;
    for (let i = 0; i < this.subs.length; i++) {
      const sub = this.subs[i];
      const spent = this.clock.now() - start;
      if (i > 0 && spent > this.workBudgetMs && sub.skipped < this.maxSkips) {
        sub.skipped += 1;
        continue;
      }
      frame.dt = sub.lastRun > 0 ? Math.min(0.1, Math.max(0, (now - sub.lastRun) / 1000)) : 1 / 60;
      sub.lastRun = now;
      sub.skipped = 0;
      try {
        sub.cb(frame);
      } catch (err) {
        // A broken effect must never take the rest of the UI down with it.
        console.error('[vfx-engine] subscriber failed', err);
      }
    }
    this.inTick = false;
    const workMs = this.clock.now() - start;
    this.lastParticles = this.particleTally;
    if (frameMs > 0 && frameMs < this.governor.options.ignoreAboveMs) {
      this.stats.push(frameMs, workMs);
      if (this.governor.push(frameMs, now)) this.emitQuality();
    }
    // A subscriber added during this frame may already have scheduled the next one.
    if (this.handle === 0 && this.subs.length > 0 && this.paused.size === 0) {
      this.handle = this.clock.requestFrame((t) => this.tick(t));
    }
  }

  private emitQuality() {
    const q = this.governor.level;
    for (const l of this.qualityListeners) l(q);
  }

  private ensureRunning() {
    // Inside a frame the end of tick() schedules the next one; resetting timing here would
    // drop a frame sample and fork a second rAF chain.
    if (this.inTick || this.handle !== 0 || this.paused.size > 0 || this.subs.length === 0) return;
    this.lastFrameAt = 0;
    for (const s of this.subs) s.lastRun = 0;
    this.handle = this.clock.requestFrame((t) => this.tick(t));
  }

  private stop() {
    if (this.handle !== 0) this.clock.cancelFrame(this.handle);
    this.handle = 0;
  }
}

let shared: VfxScheduler | null = null;

/** The app-wide scheduler, wired to window rAF and document visibility. */
export function getVfxEngine(): VfxScheduler {
  if (shared) return shared;
  const hasWindow = typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function';
  const clock: VfxClock = hasWindow
    ? {
        now: () => performance.now(),
        requestFrame: (cb) => window.requestAnimationFrame(cb),
        cancelFrame: (h) => window.cancelAnimationFrame(h),
      }
    : {
        now: () => Date.now(),
        requestFrame: () => 0,
        cancelFrame: () => {},
      };
  const engine = new VfxScheduler(clock);
  if (hasWindow && typeof document !== 'undefined') {
    const sync = () => engine.setPaused('hidden', document.hidden);
    document.addEventListener('visibilitychange', sync);
    sync();
  }
  shared = engine;
  return engine;
}
