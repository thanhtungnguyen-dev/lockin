import type { Classifications } from '@mediapipe/tasks-vision';
import type { AppLanguage } from '../types';

/**
 * Pure, DOM-free drowsiness detector (ngủ gật / gật gù / lim dim).
 *
 * Signals, all time-based (works at any sample rate ≥ 2 Hz):
 *  1. Sustained eye closure (microsleep) — both eyes closed continuously ≥ `microsleepSec`.
 *     Normal blinks (100–400 ms) can never reach this.
 *  2. PERCLOS — share of the last `perclosWindowSec` with eyes closed ≥ `perclosLimit`.
 *  3. Nodding — head drops ≥ `nodDropDeg` quickly WHILE the eyes are heavy, then snaps back.
 *     Looking down at notes with open eyes is NOT a nod.
 *  4. Yawning — jaw wide open for ≥ `yawnMinSec` (talking/chewing never holds that long).
 *
 * False-positive guards:
 *  - Warm-up: no decision before `warmupSec` of face samples (per-user eye-openness baseline).
 *  - Closure threshold adapts to the user's own open-eye level (narrow eyes, glasses glare).
 *  - Uses the LESS closed eye → winks / one-eye occlusion / side lighting never count.
 *  - Looking down raises the threshold (eyelids naturally lower when reading notes).
 *  - Smiling / laughing (cheek squint) samples are ignored.
 *  - No face → frozen, no time accumulates.
 *  - Drowsy time must accumulate to `alertAfterSec` before a reminder, then cooldown.
 */

export type DrowsySignal = 'eyes_closed' | 'perclos' | 'nodding' | 'yawning';

export interface FaceStateMetrics {
  /** Closure of the less-closed eye, 0 (open) .. 1 (closed). */
  eyeClosure: number;
  eyeLookDown: number;
  jawOpen: number;
  smile: number;
}

export interface DrowsinessObservation {
  timestampMs: number;
  hasFace: boolean;
  eyeClosure?: number;
  eyeLookDown?: number;
  jawOpen?: number;
  smile?: number;
  /** Head pitch relative to calibrated neutral baseline, degrees; positive = head down. */
  pitchDeltaDeg?: number;
}

export interface DrowsinessAlert {
  signal: DrowsySignal;
  drowsySec: number;
  timestampMs: number;
  alertCount: number;
}

export interface DrowsinessStepResult {
  ready: boolean;
  isDrowsy: boolean;
  signal: DrowsySignal | null;
  drowsySec: number;
  closedStreakSec: number;
  perclos: number;
  recentNods: number;
  recentYawns: number;
  closedThreshold: number;
  triggerAlert: DrowsinessAlert | null;
}

export interface DrowsinessConfig {
  warmupSec?: number;
  microsleepSec?: number;
  perclosWindowSec?: number;
  perclosLimit?: number;
  perclosMinCoverageSec?: number;
  nodDropDeg?: number;
  nodDropMaxSec?: number;
  nodRecoverMaxSec?: number;
  nodWindowSec?: number;
  nodsForDrowsy?: number;
  yawnJawOpen?: number;
  yawnMinSec?: number;
  yawnWindowSec?: number;
  yawnsForDrowsy?: number;
  /** Accumulated drowsy seconds before the first gentle reminder (default 10). */
  alertAfterSec?: number;
  /** Cooldown between reminders in one episode (default 180). */
  cooldownSec?: number;
  /** Alert seconds needed to end an episode and reset the counter (default 25). */
  recoverSec?: number;
  maxDeltaSec?: number;
}

interface Sample {
  t: number;
  closed: boolean;
  dt: number;
}

interface PitchSample {
  t: number;
  pitch: number;
  heavy: boolean;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function extractFaceStateMetrics(
  faceBlendshapes: readonly Classifications[] | undefined
): FaceStateMetrics | null {
  const categories = faceBlendshapes?.[0]?.categories;
  if (!categories || categories.length === 0) return null;
  const s: Record<string, number> = {};
  for (const cat of categories) {
    s[cat.categoryName] = Number.isFinite(cat.score) ? clamp01(cat.score) : 0;
  }
  if (s.eyeBlinkLeft === undefined && s.eyeBlinkRight === undefined) return null;
  const blinkL = s.eyeBlinkLeft ?? 0;
  const blinkR = s.eyeBlinkRight ?? 0;
  return {
    eyeClosure: Math.min(blinkL, blinkR),
    eyeLookDown: ((s.eyeLookDownLeft ?? 0) + (s.eyeLookDownRight ?? 0)) / 2,
    jawOpen: s.jawOpen ?? 0,
    smile: Math.max(
      ((s.mouthSmileLeft ?? 0) + (s.mouthSmileRight ?? 0)) / 2,
      ((s.cheekSquintLeft ?? 0) + (s.cheekSquintRight ?? 0)) / 2
    ),
  };
}

export class DrowsinessTracker {
  private readonly cfg: Required<DrowsinessConfig>;

  private lastTs: number | null = null;
  private faceSec = 0;
  private openBaseline = 0.12;
  private closedStreakSec = 0;
  private samples: Sample[] = [];
  private pitchHistory: PitchSample[] = [];
  private pendingNod: { t: number; peak: number; base: number } | null = null;
  private nodTimes: number[] = [];
  private jawOpenSec = 0;
  private yawnCounted = false;
  private yawnTimes: number[] = [];
  private drowsySec = 0;
  private alertSec = 0;
  private lastAlertTs: number | null = null;
  private alertsInEpisode = 0;
  private noFaceSec = 0;

  constructor(config: DrowsinessConfig = {}) {
    this.cfg = {
      warmupSec: config.warmupSec ?? 10,
      microsleepSec: config.microsleepSec ?? 1.8,
      perclosWindowSec: config.perclosWindowSec ?? 60,
      perclosLimit: config.perclosLimit ?? 0.3,
      perclosMinCoverageSec: config.perclosMinCoverageSec ?? 40,
      nodDropDeg: config.nodDropDeg ?? 12,
      nodDropMaxSec: config.nodDropMaxSec ?? 1.5,
      nodRecoverMaxSec: config.nodRecoverMaxSec ?? 3,
      nodWindowSec: config.nodWindowSec ?? 90,
      nodsForDrowsy: config.nodsForDrowsy ?? 2,
      yawnJawOpen: config.yawnJawOpen ?? 0.6,
      yawnMinSec: config.yawnMinSec ?? 2.5,
      yawnWindowSec: config.yawnWindowSec ?? 120,
      yawnsForDrowsy: config.yawnsForDrowsy ?? 2,
      alertAfterSec: config.alertAfterSec ?? 10,
      cooldownSec: config.cooldownSec ?? 180,
      recoverSec: config.recoverSec ?? 25,
      maxDeltaSec: config.maxDeltaSec ?? 2,
    };
  }

  public reset(): void {
    this.lastTs = null;
    this.faceSec = 0;
    this.openBaseline = 0.12;
    this.closedStreakSec = 0;
    this.samples = [];
    this.pitchHistory = [];
    this.pendingNod = null;
    this.nodTimes = [];
    this.jawOpenSec = 0;
    this.yawnCounted = false;
    this.yawnTimes = [];
    this.drowsySec = 0;
    this.alertSec = 0;
    this.lastAlertTs = null;
    this.alertsInEpisode = 0;
    this.noFaceSec = 0;
  }

  /** Threshold for "eyes closed" given current gaze. */
  private closedThreshold(eyeLookDown: number): number {
    let threshold = Math.max(0.55, Math.min(0.75, this.openBaseline + 0.35));
    if (eyeLookDown > 0.4) threshold = Math.min(0.9, threshold + 0.22);
    return threshold;
  }

  private snapshot(signal: DrowsySignal | null, threshold: number, alert: DrowsinessAlert | null): DrowsinessStepResult {
    return {
      ready: this.faceSec >= this.cfg.warmupSec,
      isDrowsy: signal !== null,
      signal,
      drowsySec: this.drowsySec,
      closedStreakSec: this.closedStreakSec,
      perclos: this.perclos(),
      recentNods: this.nodTimes.length,
      recentYawns: this.yawnTimes.length,
      closedThreshold: threshold,
      triggerAlert: alert,
    };
  }

  private perclos(): number {
    let total = 0;
    let closed = 0;
    for (const s of this.samples) {
      total += s.dt;
      if (s.closed) closed += s.dt;
    }
    return total > 0 ? closed / total : 0;
  }

  private perclosCoverage(): number {
    return this.samples.reduce((sum, s) => sum + s.dt, 0);
  }

  public update(obs: DrowsinessObservation): DrowsinessStepResult {
    const t = obs.timestampMs;
    let dt = 0;
    if (this.lastTs !== null && t > this.lastTs) {
      dt = Math.min((t - this.lastTs) / 1000, this.cfg.maxDeltaSec);
    }
    if (this.lastTs === null || t > this.lastTs) this.lastTs = t;

    const closureRaw = obs.eyeClosure;
    if (!obs.hasFace || closureRaw === undefined || !Number.isFinite(closureRaw)) {
      // Frozen: nothing accumulates without a face. Long absence ends nod tracking.
      this.closedStreakSec = 0;
      this.jawOpenSec = 0;
      this.yawnCounted = false;
      this.noFaceSec += dt;
      if (this.noFaceSec > 5) {
        this.pitchHistory = [];
        this.pendingNod = null;
      }
      return this.snapshot(null, this.closedThreshold(0), null);
    }
    this.noFaceSec = 0;
    this.faceSec += dt;

    const closure = clamp01(closureRaw);
    const lookDown = clamp01(obs.eyeLookDown ?? 0);
    const smile = clamp01(obs.smile ?? 0);
    const jaw = clamp01(obs.jawOpen ?? 0);
    const threshold = this.closedThreshold(lookDown);
    const smiling = smile > 0.55;

    // Per-user open-eye baseline (only from clearly open, frontal, neutral samples).
    if (closure < 0.45 && lookDown < 0.35 && !smiling) {
      this.openBaseline += 0.05 * (closure - this.openBaseline);
    }

    const closed = !smiling && closure >= threshold;
    const heavy = !smiling && closure >= threshold * 0.8;

    // 1. Sustained closure
    this.closedStreakSec = closed ? this.closedStreakSec + dt : 0;

    // 2. PERCLOS window
    this.samples.push({ t, closed, dt });
    const perclosCut = t - this.cfg.perclosWindowSec * 1000;
    while (this.samples.length > 0 && this.samples[0].t < perclosCut) this.samples.shift();

    // 3. Nod detection (needs pitch)
    if (obs.pitchDeltaDeg !== undefined && Number.isFinite(obs.pitchDeltaDeg)) {
      const pitch = obs.pitchDeltaDeg;
      this.pitchHistory.push({ t, pitch, heavy });
      const histCut = t - this.cfg.nodDropMaxSec * 1000;
      while (this.pitchHistory.length > 0 && this.pitchHistory[0].t < histCut) this.pitchHistory.shift();

      if (this.pendingNod) {
        this.pendingNod.peak = Math.max(this.pendingNod.peak, pitch);
        const recovered = this.pendingNod.peak - pitch >= this.cfg.nodDropDeg * 0.66;
        if (recovered) {
          this.nodTimes.push(t);
          this.pendingNod = null;
        } else if ((t - this.pendingNod.t) / 1000 > this.cfg.nodRecoverMaxSec) {
          // Head stayed down — not a nod (sustained closure is handled by signal 1).
          this.pendingNod = null;
        }
      } else if (heavy && this.pitchHistory.length >= 2) {
        const minPrev = Math.min(...this.pitchHistory.map((p) => p.pitch));
        if (pitch - minPrev >= this.cfg.nodDropDeg) {
          this.pendingNod = { t, peak: pitch, base: minPrev };
          this.pitchHistory = [];
        }
      }
    }
    const nodCut = t - this.cfg.nodWindowSec * 1000;
    this.nodTimes = this.nodTimes.filter((n) => n >= nodCut);

    // 4. Yawns
    if (jaw >= this.cfg.yawnJawOpen) {
      this.jawOpenSec += dt;
      if (!this.yawnCounted && this.jawOpenSec >= this.cfg.yawnMinSec) {
        this.yawnTimes.push(t);
        this.yawnCounted = true;
      }
    } else {
      this.jawOpenSec = 0;
      this.yawnCounted = false;
    }
    const yawnCut = t - this.cfg.yawnWindowSec * 1000;
    this.yawnTimes = this.yawnTimes.filter((y) => y >= yawnCut);

    // Decide
    let signal: DrowsySignal | null = null;
    if (this.faceSec >= this.cfg.warmupSec) {
      if (this.closedStreakSec >= this.cfg.microsleepSec) signal = 'eyes_closed';
      else if (this.nodTimes.length >= this.cfg.nodsForDrowsy && heavy) signal = 'nodding';
      else if (
        this.perclosCoverage() >= this.cfg.perclosMinCoverageSec &&
        this.perclos() >= this.cfg.perclosLimit &&
        heavy
      )
        signal = 'perclos';
      else if (this.yawnTimes.length >= this.cfg.yawnsForDrowsy && heavy) signal = 'yawning';
    }

    let alert: DrowsinessAlert | null = null;
    if (signal) {
      this.alertSec = 0;
      this.drowsySec += dt;
      if (this.drowsySec >= this.cfg.alertAfterSec) {
        const cooled =
          this.lastAlertTs === null || (t - this.lastAlertTs) / 1000 >= this.cfg.cooldownSec;
        if (cooled) {
          this.alertsInEpisode += 1;
          this.lastAlertTs = t;
          alert = { signal, drowsySec: this.drowsySec, timestampMs: t, alertCount: this.alertsInEpisode };
        }
      }
    } else if (!closed) {
      this.alertSec += dt;
      if (this.alertSec >= this.cfg.recoverSec) {
        this.drowsySec = 0;
        this.alertsInEpisode = 0;
        this.lastAlertTs = null;
      }
    }

    return this.snapshot(signal, threshold, alert);
  }
}

export function getDrowsyCopy(
  drowsySec: number,
  lang: AppLanguage = 'vi'
): { title: string; body: string; shortLabel: string } {
  const sec = Math.max(1, Math.round(drowsySec));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (lang === 'en') {
    const durationText = mins > 0 ? (rem > 0 ? `${mins}m ${rem}s` : `${mins}m`) : `${sec}s`;
    return {
      title: 'Looking a little sleepy',
      body: `Heavy eyelids for about ${durationText}. Stretch, grab some water, or splash your face to refresh.`,
      shortLabel: 'Sleepy',
    };
  }
  const durationText = mins > 0 ? (rem > 0 ? `${mins} phút ${rem} giây` : `${mins} phút`) : `${sec} giây`;
  return {
    title: 'Bạn có vẻ hơi buồn ngủ',
    body: `Mắt lim dim khoảng ${durationText}. Vươn vai, uống ngụm nước hoặc rửa mặt cho tỉnh nhé.`,
    shortLabel: 'Đang buồn ngủ',
  };
}
