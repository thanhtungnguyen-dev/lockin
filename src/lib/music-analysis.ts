/**
 * Music analysis for the reactive background — pure, allocation-free in the per-frame path.
 *
 * Pipeline per frame:
 *   byte spectrum (FFT 2048) -> 6 bands -> attack/release smoothing -> soft-knee limiter
 *   spectrum -> spectral flux -> adaptive-threshold onsets
 *   flux envelope @100 Hz -> autocorrelation BPM -> phase-locked beat prediction
 *   long/short loudness -> energy section (calm / build / lift / drop)
 *   final luminance drive -> FlashGuard (<= 3 flashes per second, capped change per frame)
 */

export const BAND_EDGES_HZ = [20, 60, 250, 500, 2000, 4000, 16000] as const;
export const BAND_NAMES = ['subBass', 'bass', 'lowMid', 'mid', 'highMid', 'treble'] as const;
export type BandName = (typeof BAND_NAMES)[number];
export const BAND_COUNT = 6;

/** Average normalised magnitude (0..1) in each of the 6 bands. Writes into `out`. */
export function computeBands6(
  spectrum: ArrayLike<number>,
  sampleRate: number,
  fftSize: number,
  out: Float32Array,
): Float32Array {
  const bins = spectrum.length;
  const hzPerBin = sampleRate / fftSize;
  for (let b = 0; b < BAND_COUNT; b++) {
    const lo = Math.max(1, Math.floor(BAND_EDGES_HZ[b] / hzPerBin));
    const hi = Math.min(bins, Math.max(lo + 1, Math.ceil(BAND_EDGES_HZ[b + 1] / hzPerBin)));
    let sum = 0;
    for (let i = lo; i < hi; i++) sum += spectrum[i];
    const n = hi - lo;
    out[b] = n > 0 ? Math.max(0, Math.min(1, sum / (n * 255))) : 0;
  }
  return out;
}

/** Exponential smoothing with separate attack and release time constants (ms). */
export function smoothAR(
  prev: number,
  target: number,
  dtSec: number,
  attackMs: number,
  releaseMs: number,
): number {
  const tau = (target > prev ? attackMs : releaseMs) / 1000;
  const k = tau <= 0 ? 1 : 1 - Math.exp(-dtSec / tau);
  return prev + (target - prev) * k;
}

/**
 * Soft-knee limiter: linear below `threshold`, then a tanh knee that approaches but never
 * exceeds `ceiling` (1.0 by default). Negative input is clamped to 0.
 */
export function softLimit(x: number, threshold = 0.72, ceiling = 1): number {
  if (!(x > 0)) return 0;
  if (x <= threshold) return x;
  const room = ceiling - threshold;
  return Math.min(ceiling, threshold + room * Math.tanh((x - threshold) / room));
}

export const ATTACK_MS = 60;
export const RELEASE_MS = 300;

// --------------------------------------------------------------------------------------------
// Onset detection
// --------------------------------------------------------------------------------------------

export class SpectralFluxOnset {
  private prev: Float32Array;
  private readonly history: Float32Array;
  private hHead = 0;
  private hCount = 0;
  private lastOnsetMs = Number.NEGATIVE_INFINITY;
  /** Multiplier of standard deviation above the mean needed for an onset. */
  sensitivity = 1.45;
  /** Ignore onsets closer than this (ms). */
  refractoryMs = 110;
  flux = 0;
  threshold = 0;

  constructor(bins: number, historyFrames = 48) {
    this.prev = new Float32Array(bins);
    this.history = new Float32Array(historyFrames);
  }

  /**
   * Returns onset strength 0..1 for this frame (0 when no onset). Low bins are weighted more,
   * so kicks and snares drive beats while hi-hats mostly add shimmer.
   */
  step(spectrum: ArrayLike<number>, nowMs: number): number {
    const bins = Math.min(spectrum.length, this.prev.length);
    let flux = 0;
    let weightSum = 0;
    for (let i = 1; i < bins; i++) {
      const v = spectrum[i];
      const d = v - this.prev[i];
      this.prev[i] = v;
      const w = i < bins * 0.06 ? 2.2 : i < bins * 0.25 ? 1.2 : 0.5;
      if (d > 0) flux += d * w;
      weightSum += w;
    }
    flux = weightSum > 0 ? flux / (weightSum * 255) : 0;
    this.flux = flux;

    // Adaptive threshold: mean + k * std over recent history.
    let mean = 0;
    for (let i = 0; i < this.hCount; i++) mean += this.history[i];
    mean = this.hCount > 0 ? mean / this.hCount : 0;
    let variance = 0;
    for (let i = 0; i < this.hCount; i++) {
      const d = this.history[i] - mean;
      variance += d * d;
    }
    const std = this.hCount > 1 ? Math.sqrt(variance / (this.hCount - 1)) : 0;
    this.threshold = mean + this.sensitivity * std + 0.004;

    this.history[this.hHead] = flux;
    this.hHead = (this.hHead + 1) % this.history.length;
    if (this.hCount < this.history.length) this.hCount += 1;

    if (this.hCount < 8) return 0;
    if (flux > this.threshold && nowMs - this.lastOnsetMs >= this.refractoryMs) {
      this.lastOnsetMs = nowMs;
      return Math.min(1, (flux - this.threshold) / Math.max(0.01, this.threshold) + 0.35);
    }
    return 0;
  }

  reset() {
    this.prev.fill(0);
    this.history.fill(0);
    this.hHead = 0;
    this.hCount = 0;
    this.lastOnsetMs = Number.NEGATIVE_INFINITY;
  }
}

// --------------------------------------------------------------------------------------------
// Tempo + beat phase
// --------------------------------------------------------------------------------------------

export const TEMPO_HOP_SEC = 0.01; // 100 Hz onset envelope
export const TEMPO_MIN_BPM = 70;
export const TEMPO_MAX_BPM = 180;

export class TempoTracker {
  private readonly env: Float32Array;
  private head = 0;
  private filled = 0;
  private acc = 0;
  private sinceEstimate = 0;
  private pendingOnset = 0;
  private readonly acf: Float32Array;
  bpm = 0;
  confidence = 0;
  /** Beat phase 0..1 (0 = on the beat). */
  phase = 0;
  /** Seconds since the predicted beat (phase * period). */
  beatAgeSec = 0;
  /** Set to true on the frame where the predicted beat lands. */
  beatNow = false;

  constructor(windowSec = 6) {
    this.env = new Float32Array(Math.round(windowSec / TEMPO_HOP_SEC));
    const maxLag = Math.ceil(60 / TEMPO_MIN_BPM / TEMPO_HOP_SEC);
    // Room for the double-lag check used to reject half-period tempos.
    this.acf = new Float32Array(maxLag * 2 + 4);
  }

  get period(): number {
    return this.bpm > 0 ? 60 / this.bpm : 0;
  }

  /**
   * Advance by `dt` seconds. `onset` is the onset strength (0 when none) detected this frame;
   * `flux` is the raw, unclamped spectral flux used for the tempo envelope so strong kicks
   * outweigh off-beat hats (defaults to `onset`).
   */
  step(onset: number, dt: number, flux = onset) {
    this.pendingOnset = Math.max(this.pendingOnset, flux);
    this.acc += dt;
    while (this.acc >= TEMPO_HOP_SEC) {
      this.acc -= TEMPO_HOP_SEC;
      // Spread each onset over ~30 ms so frame-quantised impulses still correlate.
      const prev = this.env[(this.head - 1 + this.env.length) % this.env.length];
      this.env[this.head] = Math.max(this.pendingOnset, prev * 0.62);
      this.pendingOnset = 0;
      this.head = (this.head + 1) % this.env.length;
      if (this.filled < this.env.length) this.filled += 1;
    }

    this.sinceEstimate += dt;
    if (this.sinceEstimate >= 0.5 && this.filled >= 300) {
      this.sinceEstimate = 0;
      this.estimate();
    }

    // Phase-locked loop: advance phase, pull it towards detected onsets near a predicted beat.
    this.beatNow = false;
    const period = this.period;
    if (period > 0) {
      const prevPhase = this.phase;
      this.phase += dt / period;
      if (this.phase >= 1) {
        this.phase -= Math.floor(this.phase);
        this.beatNow = true;
      }
      if (onset > 0) {
        // Signed error in cycles: positive when the onset came after the predicted beat.
        const err = this.phase > 0.5 ? this.phase - 1 : this.phase;
        if (Math.abs(err) < 0.3) {
          const gain = 0.45 * Math.min(1, 0.4 + this.confidence);
          this.phase -= err * gain;
          if (this.phase < 0) this.phase += 1;
          if (this.phase >= 1) this.phase -= 1;
          if (prevPhase > 0.7 && this.phase < 0.3) this.beatNow = true;
        }
      }
      this.beatAgeSec = this.phase * period;
    }
  }

  private estimate() {
    const n = this.filled;
    const env = this.env;
    const len = env.length;
    const start = (this.head - n + len) % len;
    let mean = 0;
    for (let i = 0; i < n; i++) mean += env[(start + i) % len];
    mean /= n;
    let energy = 0;
    for (let i = 0; i < n; i++) {
      const v = env[(start + i) % len] - mean;
      energy += v * v;
    }
    if (energy <= 1e-6) {
      this.confidence *= 0.8;
      return;
    }
    const minLag = Math.floor(60 / TEMPO_MAX_BPM / TEMPO_HOP_SEC);
    const maxLag = Math.ceil(60 / TEMPO_MIN_BPM / TEMPO_HOP_SEC);
    const acfEnd = Math.min(this.acf.length - 1, 2 * maxLag + 2, n - 1);
    let best = -1;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (let lag = minLag - 1; lag <= acfEnd; lag++) {
      let s = 0;
      for (let i = lag; i < n; i++) {
        s += (env[(start + i) % len] - mean) * (env[(start + i - lag) % len] - mean);
      }
      s /= energy;
      this.acf[lag] = s;
    }
    for (let lag = minLag; lag <= maxLag; lag++) {
      // Log-Gaussian tempo prior centred on 120 BPM to avoid octave errors.
      const bpm = 60 / (lag * TEMPO_HOP_SEC);
      const prior = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
      // Reward lags whose double also correlates (true period, not a half period).
      const dbl = 2 * lag <= acfEnd ? Math.max(0, this.acf[2 * lag]) : 0;
      // A lag that is 1.5x the true period correlates poorly with its own half.
      const half = Math.max(0, this.acf[Math.round(lag / 2)] ?? 0);
      const score = (this.acf[lag] + 0.3 * dbl + 0.15 * half) * prior;
      if (score > bestScore && this.acf[lag] >= this.acf[lag - 1] && this.acf[lag] >= this.acf[lag + 1]) {
        bestScore = score;
        best = lag;
      }
    }
    if (best < 0) {
      this.confidence *= 0.8;
      return;
    }
    // Parabolic interpolation for sub-hop lag precision.
    const a = this.acf[best - 1];
    const b = this.acf[best];
    const c = this.acf[best + 1];
    const denom = a - 2 * b + c;
    const shift = denom !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / denom)) : 0;
    const bpm = 60 / ((best + shift) * TEMPO_HOP_SEC);
    const conf = Math.max(0, Math.min(1, b * 1.6));
    if (this.bpm === 0 || Math.abs(bpm - this.bpm) > 6) {
      // Tempo change: jump, but only when we are reasonably confident.
      if (conf > 0.2 || this.bpm === 0) this.bpm = bpm;
    } else {
      this.bpm += (bpm - this.bpm) * 0.35;
    }
    this.confidence += (conf - this.confidence) * 0.5;
    this.acquirePhase(start, n);
  }

  /**
   * Comb-filter the onset envelope at the current period to find where the strongest beats
   * fall (kicks outweigh off-beat hats), then re-anchor the phase if the PLL drifted onto
   * the off-beat.
   */
  private acquirePhase(start: number, n: number) {
    const periodHops = this.period / TEMPO_HOP_SEC;
    if (!(periodHops > 4)) return;
    const env = this.env;
    const len = env.length;
    const newest = start + n - 1;
    let bestOff = 0;
    let bestSum = -1;
    const maxOff = Math.floor(periodHops);
    for (let off = 0; off < maxOff; off++) {
      let sum = 0;
      for (let k = 0; ; k++) {
        const back = Math.round(off + k * periodHops);
        if (back >= n) break;
        sum += env[(newest - back + len * 4) % len];
      }
      if (sum > bestSum) {
        bestSum = sum;
        bestOff = off;
      }
    }
    // bestOff hops ago was a beat -> phase now = time since that beat / period.
    const target = ((bestOff + this.acc / TEMPO_HOP_SEC) / periodHops) % 1;
    let err = this.phase - target;
    if (err > 0.5) err -= 1;
    if (err < -0.5) err += 1;
    if (Math.abs(err) > 0.18) this.phase = target;
    else this.phase -= err * 0.5;
    if (this.phase < 0) this.phase += 1;
    if (this.phase >= 1) this.phase -= 1;
  }

  reset() {
    this.env.fill(0);
    this.head = 0;
    this.filled = 0;
    this.acc = 0;
    this.bpm = 0;
    this.confidence = 0;
    this.phase = 0;
    this.beatNow = false;
  }
}

/**
 * Beat pulse 0..1 shaped from the predicted phase: fast rise just before the beat
 * (`leadSec` compensates display latency) and smooth exponential fall after it.
 */
export function beatPulseFromPhase(phase: number, periodSec: number, leadSec = 0.03): number {
  if (!(periodSec > 0)) return 0;
  const t = phase * periodSec; // seconds since predicted beat
  const untilNext = periodSec - t;
  if (untilNext <= leadSec) return 1 - untilNext / Math.max(1e-3, leadSec) * 0.15;
  return Math.exp(-t / 0.16);
}

// --------------------------------------------------------------------------------------------
// Energy sections
// --------------------------------------------------------------------------------------------

export type EnergySection = 'calm' | 'build' | 'lift' | 'drop';

export class SectionDetector {
  shortLoud = 0;
  longLoud = 0;
  lift = 0;
  section: EnergySection = 'calm';
  private calmTime = 0;
  private warm = 0;

  step(loudness: number, dt: number): EnergySection {
    this.warm += dt;
    this.shortLoud = smoothAR(this.shortLoud, loudness, dt, 1500, 1500);
    this.longLoud = smoothAR(this.longLoud, loudness, dt, 12000, 12000);
    const base = Math.max(0.02, this.longLoud);
    const rel = (this.shortLoud - base * 1.05) / (base * 0.45 + 0.02);
    const target = this.warm < 3 ? 0 : Math.max(0, Math.min(1, rel));
    this.lift = smoothAR(this.lift, target, dt, 1200, 3000);
    if (this.lift < 0.2) this.calmTime += dt;
    let next: EnergySection;
    if (this.lift > 0.62) next = this.calmTime > 6 && rel > 1.2 ? 'drop' : 'lift';
    else if (this.lift > 0.3) next = 'build';
    else next = 'calm';
    if (next === 'lift' || next === 'drop') this.calmTime = 0;
    this.section = next;
    return next;
  }
}

// --------------------------------------------------------------------------------------------
// Photosensitivity guard
// --------------------------------------------------------------------------------------------

/**
 * Limits a luminance drive signal (0..1):
 * - change per second is capped (`maxRatePerSec`), so one frame can move at most ~rate/60;
 * - transitions (direction reversals with an excursion >= `flashDelta`) are counted; once
 *   3 flashes (6 transitions) happened in the last second the output is held inside a band
 *   that cannot form another flash.
 */
export class FlashGuard {
  maxRatePerSec = 3.2;
  flashDelta = 0.1;
  maxFlashesPerSec = 3;
  value = 0;
  private dir = 0;
  private extreme = 0;
  private readonly transitions = new Float64Array(16);
  private tHead = 0;

  private transitionsInLastSecond(nowMs: number): number {
    let n = 0;
    for (let i = 0; i < this.transitions.length; i++) {
      const t = this.transitions[i];
      if (t > 0 && nowMs - t < 1000) n += 1;
    }
    return n;
  }

  step(target: number, dtSec: number, nowMs: number): number {
    const maxStep = this.maxRatePerSec * Math.max(0, Math.min(0.1, dtSec));
    let next = this.value + Math.max(-maxStep, Math.min(maxStep, target - this.value));
    next = Math.max(0, Math.min(1, next));

    const saturated = this.transitionsInLastSecond(nowMs) >= this.maxFlashesPerSec * 2 - 1;
    if (saturated) {
      const d = next - this.value;
      const newDir = d > 1e-6 ? 1 : d < -1e-6 ? -1 : 0;
      const runExcursion = Math.abs(this.value - this.extreme);
      if (newDir !== 0 && newDir !== this.dir && runExcursion >= this.flashDelta) {
        // Reversing now would complete another transition: hold until the window clears.
        next = this.value;
      } else if (runExcursion < this.flashDelta) {
        // Keep the current run below the flash threshold.
        const band = this.flashDelta * 0.9;
        next = Math.max(this.extreme - band, Math.min(this.extreme + band, next));
      }
    }
    const d2 = next - this.value;
    const dir2 = d2 > 1e-6 ? 1 : d2 < -1e-6 ? -1 : 0;
    if (dir2 !== 0 && dir2 !== this.dir) {
      if (this.dir !== 0 && Math.abs(this.value - this.extreme) >= this.flashDelta) {
        this.transitions[this.tHead] = nowMs || 1e-9;
        this.tHead = (this.tHead + 1) % this.transitions.length;
      }
      this.extreme = this.value;
      this.dir = dir2;
    }
    this.value = next;
    return next;
  }
}

/** Counts flashes (pairs of opposing >= delta transitions) in a sampled signal per 1 s window. */
export function maxFlashesPerSecond(samples: ArrayLike<number>, sampleRateHz: number, delta = 0.1): number {
  const times: number[] = [];
  let dir = 0;
  let extreme = samples.length ? samples[0] : 0;
  for (let i = 1; i < samples.length; i++) {
    const d = samples[i] - samples[i - 1];
    const nd = d > 1e-6 ? 1 : d < -1e-6 ? -1 : 0;
    if (nd !== 0 && nd !== dir) {
      if (dir !== 0 && Math.abs(samples[i - 1] - extreme) >= delta) times.push(i / sampleRateHz);
      extreme = samples[i - 1];
      dir = nd;
    }
  }
  let worst = 0;
  for (let i = 0; i < times.length; i++) {
    let j = i;
    while (j < times.length && times[j] - times[i] < 1) j++;
    worst = Math.max(worst, Math.floor((j - i) / 2));
  }
  return worst;
}

// --------------------------------------------------------------------------------------------
// Analyzer
// --------------------------------------------------------------------------------------------

export interface MusicFrame {
  /** Smoothed & limited band levels, 0..1 (subBass, bass, lowMid, mid, highMid, treble). */
  bands: Float32Array;
  /** Legacy 3-band view for existing CSS / pet code. */
  bass: number;
  mid: number;
  treble: number;
  loudness: number;
  /** Onset strength detected this frame (0 when none). */
  onset: number;
  /** Treble transient this frame (0..1), used for ear flicks / twinkles. */
  trebleHit: number;
  bpm: number;
  tempoConfidence: number;
  beatPhase: number;
  /** Beat pulse 0..1 — predicted when tempo is confident, onset-driven otherwise. */
  pulse: number;
  /** Flash-guarded brightness drive 0..1 for blooms and tints. */
  glow: number;
  section: EnergySection;
  lift: number;
  /** Seconds of continuous silence. */
  silenceSec: number;
  /** 1 while music plays, eases to ~0.14 after 5 s of silence. */
  awake: number;
  /** 'live' = loopback audio, 'breathing' = synthetic LFO fallback. */
  source: 'live' | 'breathing';
}

export function createMusicFrame(): MusicFrame {
  return {
    bands: new Float32Array(BAND_COUNT),
    bass: 0,
    mid: 0,
    treble: 0,
    loudness: 0,
    onset: 0,
    trebleHit: 0,
    bpm: 0,
    tempoConfidence: 0,
    beatPhase: 0,
    pulse: 0,
    glow: 0,
    section: 'calm',
    lift: 0,
    silenceSec: 0,
    awake: 1,
    source: 'breathing',
  };
}

export class MusicAnalyzer {
  readonly frame = createMusicFrame();
  readonly onsets: SpectralFluxOnset;
  readonly tempo = new TempoTracker();
  readonly sections = new SectionDetector();
  readonly flash = new FlashGuard();
  private readonly raw = new Float32Array(BAND_COUNT);
  private onsetPulse = 0;
  private prevTreble = 0;

  constructor(bins = 1024) {
    this.onsets = new SpectralFluxOnset(bins);
  }

  /** Analyse one live spectrum frame. */
  analyze(spectrum: ArrayLike<number>, sampleRate: number, fftSize: number, dt: number, nowMs: number): MusicFrame {
    const f = this.frame;
    f.source = 'live';
    computeBands6(spectrum, sampleRate, fftSize, this.raw);
    const onset = this.onsets.step(spectrum, nowMs);
    this.integrate(onset, dt, nowMs);
    return f;
  }

  /**
   * Synthetic "breathing" frame when no audio can be captured: a 0.1-0.25 Hz LFO,
   * no beats, no flashes — just a slow calm swell.
   */
  breathe(tSec: number, dt: number, nowMs: number): MusicFrame {
    const f = this.frame;
    f.source = 'breathing';
    const slow = 0.5 + 0.5 * Math.sin(tSec * Math.PI * 2 * 0.12);
    const slower = 0.5 + 0.5 * Math.sin(tSec * Math.PI * 2 * 0.21 + 1.3);
    for (let b = 0; b < BAND_COUNT; b++) {
      this.raw[b] = 0.12 + 0.14 * (b < 2 ? slow : b < 4 ? slower : (slow + slower) / 2);
    }
    this.integrate(0, dt, nowMs);
    f.pulse = 0;
    f.bpm = 0;
    f.tempoConfidence = 0;
    f.awake = 1;
    f.silenceSec = 0;
    return f;
  }

  private integrate(onset: number, dt: number, nowMs: number) {
    const f = this.frame;
    const d = Math.max(0.001, Math.min(0.1, dt));
    let loud = 0;
    for (let b = 0; b < BAND_COUNT; b++) {
      const sm = smoothAR(f.bands[b], this.raw[b], d, ATTACK_MS, RELEASE_MS);
      f.bands[b] = softLimit(sm);
      loud += this.raw[b];
    }
    loud /= BAND_COUNT;
    f.loudness = loud;
    f.bass = softLimit(f.bands[0] * 0.4 + f.bands[1] * 0.6);
    f.mid = softLimit(f.bands[2] * 0.35 + f.bands[3] * 0.65);
    f.treble = softLimit(f.bands[4] * 0.5 + f.bands[5] * 0.5);

    const trebleRaw = (this.raw[4] + this.raw[5]) / 2;
    f.trebleHit = Math.max(0, Math.min(1, (trebleRaw - this.prevTreble) * 6));
    this.prevTreble = this.prevTreble + (trebleRaw - this.prevTreble) * 0.35;

    // Silence sleep
    const silent = f.source === 'live' && loud < 0.012;
    f.silenceSec = silent ? f.silenceSec + d : 0;
    const awakeTarget = f.silenceSec > 5 ? 0.14 : 1;
    f.awake = smoothAR(f.awake, awakeTarget, d, 300, 700);

    f.onset = onset;
    this.tempo.step(onset, d, this.onsets.flux);
    f.bpm = this.tempo.bpm;
    f.tempoConfidence = this.tempo.confidence;
    f.beatPhase = this.tempo.phase;

    this.onsetPulse = onset > 0 ? Math.max(this.onsetPulse, onset) : this.onsetPulse * Math.exp(-d / 0.14);
    const predicted = beatPulseFromPhase(this.tempo.phase, this.tempo.period);
    const c = Math.max(0, Math.min(1, (this.tempo.confidence - 0.15) / 0.45));
    f.pulse = softLimit((predicted * c + this.onsetPulse * (1 - c)) * f.awake, 0.8);

    f.section = this.sections.step(loud, d);
    f.lift = this.sections.lift;

    const glowTarget = softLimit(f.bass * 0.45 + f.pulse * 0.3 + f.lift * 0.25, 0.7) * f.awake;
    f.glow = this.flash.step(glowTarget, d, nowMs);
  }
}

// --------------------------------------------------------------------------------------------
// Motion derived from the music frame
// --------------------------------------------------------------------------------------------

export interface MusicMotion {
  shakeX: number;
  shakeY: number;
  rotateDeg: number;
  scale: number;
}

export const MAX_SHAKE_PX = 2;
export const MAX_SHAKE_DEG = 0.15;

/** Beat shake: <= 2 px translation, <= 0.15 deg rotation, eased out with the pulse. */
export function computeMusicMotion(
  f: Pick<MusicFrame, 'pulse' | 'bass' | 'awake' | 'beatPhase'>,
  tSec: number,
  intensity: number,
  shakeEnabled: boolean,
  out: MusicMotion,
): MusicMotion {
  const k = Math.max(0, Math.min(1.2, intensity)) * f.awake;
  const eased = f.pulse * f.pulse; // ease-out tail
  if (shakeEnabled && k > 0) {
    const amp = Math.min(MAX_SHAKE_PX, eased * 2 * k);
    out.shakeX = Math.max(-MAX_SHAKE_PX, Math.min(MAX_SHAKE_PX, Math.sin(tSec * 23.1) * amp));
    out.shakeY = Math.max(-MAX_SHAKE_PX, Math.min(MAX_SHAKE_PX, Math.cos(tSec * 17.3) * amp * 0.7));
    out.rotateDeg = Math.max(-MAX_SHAKE_DEG, Math.min(MAX_SHAKE_DEG, Math.sin(tSec * 11.7) * eased * MAX_SHAKE_DEG * k));
    out.scale = 1 + Math.min(0.02, (f.bass * 0.008 + eased * 0.01) * k);
  } else {
    out.shakeX = 0;
    out.shakeY = 0;
    out.rotateDeg = 0;
    out.scale = 1;
  }
  return out;
}

// --------------------------------------------------------------------------------------------
// Palette: k-means over thumbnail pixels -> OKLCH with clamped chroma
// --------------------------------------------------------------------------------------------

function srgbToLinear(c: number) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(v: number) {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(1, c)) * 255);
}

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

export function rgbToOklch(r: number, g: number, b: number): Oklch {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  let H = (Math.atan2(B, A) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { l: L, c: C, h: H };
}

function oklchToLinear(o: Oklch): [number, number, number] {
  const hr = (o.h * Math.PI) / 180;
  const A = o.c * Math.cos(hr);
  const B = o.c * Math.sin(hr);
  const l = (o.l + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (o.l - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (o.l - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Convert OKLCH to hex, reducing chroma until the colour fits the sRGB gamut. */
export function oklchToHex(o: Oklch): string {
  let c = o.c;
  let rgb = oklchToLinear({ ...o, c });
  for (let i = 0; i < 24 && rgb.some((v) => v < -0.0005 || v > 1.0005); i++) {
    c *= 0.9;
    rgb = oklchToLinear({ ...o, c });
  }
  const hex = (v: number) => linearToSrgb(v).toString(16).padStart(2, '0');
  return `#${hex(rgb[0])}${hex(rgb[1])}${hex(rgb[2])}`;
}

export const PALETTE_CHROMA_MIN = 0.07;
export const PALETTE_CHROMA_MAX = 0.17;

/** Clamp a colour into the calm, readable band used for music tints. */
export function clampPaletteColor(o: Oklch): Oklch {
  return {
    l: Math.max(0.58, Math.min(0.8, o.l)),
    c: Math.max(PALETTE_CHROMA_MIN, Math.min(PALETTE_CHROMA_MAX, o.c)),
    h: o.h,
  };
}

/**
 * Deterministic k-means over RGBA pixels (farthest-point init). Returns up to `k` cluster
 * centres sorted by population, as [r, g, b] triples.
 */
export function kmeansColors(pixels: ArrayLike<number>, k = 4, iterations = 10): Array<[number, number, number]> {
  const n = Math.floor(pixels.length / 4);
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i < n; i++) {
    if (pixels[i * 4 + 3] < 128) continue;
    pts.push([pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]]);
  }
  if (pts.length === 0) return [];
  const dist2 = (a: readonly number[], b: readonly number[]) =>
    (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // Start from the mean colour, then add farthest points.
  const mean: [number, number, number] = [0, 0, 0];
  for (const p of pts) {
    mean[0] += p[0] / pts.length;
    mean[1] += p[1] / pts.length;
    mean[2] += p[2] / pts.length;
  }
  const centres: Array<[number, number, number]> = [];
  let first = pts[0];
  let firstD = Number.POSITIVE_INFINITY;
  for (const p of pts) {
    const d = dist2(p, mean);
    if (d < firstD) {
      firstD = d;
      first = p;
    }
  }
  centres.push([...first]);
  while (centres.length < Math.min(k, pts.length)) {
    let far = pts[0];
    let farD = -1;
    for (const p of pts) {
      let near = Number.POSITIVE_INFINITY;
      for (const c of centres) near = Math.min(near, dist2(p, c));
      if (near > farD) {
        farD = near;
        far = p;
      }
    }
    if (farD <= 0) break;
    centres.push([...far]);
  }
  const counts = new Array<number>(centres.length).fill(0);
  for (let it = 0; it < iterations; it++) {
    const sums = centres.map(() => [0, 0, 0]);
    counts.fill(0);
    for (const p of pts) {
      let best = 0;
      let bestD = Number.POSITIVE_INFINITY;
      for (let c = 0; c < centres.length; c++) {
        const d = dist2(p, centres[c]);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      sums[best][0] += p[0];
      sums[best][1] += p[1];
      sums[best][2] += p[2];
      counts[best] += 1;
    }
    for (let c = 0; c < centres.length; c++) {
      if (counts[c] > 0) {
        centres[c] = [sums[c][0] / counts[c], sums[c][1] / counts[c], sums[c][2] / counts[c]];
      }
    }
  }
  return centres
    .map((c, i) => ({ c, n: counts[i] }))
    .sort((a, b) => b.n - a.n)
    .map((e) => e.c);
}

export type MusicPalette = [string, string, string, string];

export const DEFAULT_MUSIC_PALETTE4: MusicPalette = ['#7c83f7', '#e879b9', '#4fbfe8', '#a78bfa'];

/** Build a 4-colour calm palette from thumbnail pixels (k-means -> OKLCH -> clamp chroma). */
export function paletteFromPixels(pixels: ArrayLike<number>): MusicPalette {
  const centres = kmeansColors(pixels, 4);
  if (centres.length === 0) return DEFAULT_MUSIC_PALETTE4;
  const colours = centres.map((c) => clampPaletteColor(rgbToOklch(c[0], c[1], c[2])));
  // Near-grey thumbnails: spread hues around the dominant one so the aurora still has depth.
  while (colours.length < 4) {
    const base = colours[colours.length - 1];
    colours.push({ l: base.l, c: base.c, h: (base.h + 48) % 360 });
  }
  for (let i = 1; i < colours.length; i++) {
    for (let j = 0; j < i; j++) {
      const dh = Math.abs(((colours[i].h - colours[j].h + 540) % 360) - 180);
      if (dh < 18) colours[i] = { ...colours[i], h: (colours[i].h + 30 * i) % 360 };
    }
  }
  return colours.slice(0, 4).map(oklchToHex) as MusicPalette;
}
