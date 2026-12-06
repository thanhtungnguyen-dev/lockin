import type { AppLanguage } from '../types';

/**
 * Pure, DOM-free ergonomic sitting posture tracker using existing FaceLandmarker
 * 468 normalized landmarks + 3D roll/pitch + eyeLookDown blendshapes (zero extra ML model).
 *
 * Calibrates the user's natural upright posture (median of a 10s upright window), then detects:
 *  - `slouch`: the TRUNK sinks while the head stays roughly level (|dPitch| < 10 deg):
 *              (faceDropY > 0.10 AND faceHeight ratio >= 1.08)  - sinking + leaning in
 *              OR faceDropY > 0.15                                - deep sink in the chair
 *              OR faceHeight ratio > 1.32 AND faceDropY > 0.04    - hunched right into the screen.
 *  - `tilt`:   sustained sideways head tilt / chin on hand (|dRoll| > 20 deg).
 *
 * "Reading/writing posture" (head pitched down >= 9 deg vs baseline, or eyes looking down >= 0.45)
 * is NORMAL for studying from a tablet or notebook: when the head pitches down the face centre
 * naturally drops in frame, which the old rule (drop > 0.085 OR ratio > 1.24 && pitch > 12) misread
 * as slouching. While reading, slouch time is frozen (neither counted nor reset); only an extreme
 * trunk collapse (drop > 0.18 AND ratio > 1.2) still counts, and the tilt limit widens to 28 deg.
 *
 * Anti-false-positive guards:
 *  - Paused whenever `!hasFace` or `isDistractedOrDrowsy` is true.
 *  - EMA smoothing (`alpha = 0.30`) removes frame-to-frame landmark jitter.
 *  - Median baseline (robust to a few bad frames), adapts slowly (alpha 0.01) while upright.
 *  - Requires continuous poor posture for `thresholdSec` (default 60s).
 *  - 3s upright recovery hysteresis; 180s cooldown between reminders.
 */

export type PostureIssueKind = 'slouch' | 'tilt';

export interface FaceGeometryMetrics {
  /** Vertical center of the face bounding box in normalized image coordinates (0 top .. 1 bottom). */
  faceCenterY: number;
  /** Vertical span of the face bounding box in normalized image coordinates (0 .. 1). */
  faceHeight: number;
}

export interface PostureObservation {
  timestampMs: number;
  hasFace: boolean;
  faceCenterY?: number;
  faceHeight?: number;
  rollDeg?: number;
  pitchDeg?: number;
  /** Binocular eyeLookDown blendshape (0..1). Eyes down = reading notes/tablet, not slouching. */
  eyeLookDown?: number;
  /** Suppress posture tracking whenever FocusGuard or Drowsiness is already active. */
  isDistractedOrDrowsy?: boolean;
}

export interface PostureAlert {
  kind: PostureIssueKind;
  durationSec: number;
  timestampMs: number;
  alertCount: number;
}

export interface PostureStepResult {
  ready: boolean;
  issue: PostureIssueKind | null;
  poorPostureSec: number;
  recoverySec: number;
  baselineCenterY: number | null;
  baselineFaceHeight: number | null;
  baselineRollDeg: number | null;
  baselinePitchDeg: number | null;
  /** True while the user looks down at a desk / tablet / notebook (slouch time is frozen). */
  readingDown: boolean;
  triggerAlert: PostureAlert | null;
}

export interface PostureConfig {
  /** Upright calibration warm-up duration in seconds (default: 10). */
  warmupSec?: number;
  /** Continuous poor-posture seconds before emitting a gentle reminder (default: 60). */
  thresholdSec?: number;
  /** Continuous upright seconds required to reset accumulated poor posture (default: 3). */
  recoveryHoldSec?: number;
  /** Cooldown between repeated posture reminders in seconds (default: 180). */
  cooldownSec?: number;
  /** EMA smoothing factor for geometry & angles (default: 0.30). */
  emaAlpha?: number;
  /** Vertical drop that, paired with `sinkHeightRatio`, means sinking (default: 0.10). */
  slouchDropY?: number;
  /** Face-height ratio paired with `slouchDropY` (default: 1.08). */
  sinkHeightRatio?: number;
  /** Vertical drop alone that means a deep sink in the chair (default: 0.15). */
  deepSlouchDropY?: number;
  /** Face-height growth ratio for hunching into the screen (default: 1.32). */
  hunchHeightRatio?: number;
  /** Max |dPitch| (deg) for the head to count as "level" in slouch rules (default: 10). */
  levelPitchDeg?: number;
  /** dPitch (deg, down positive) that means looking down at desk/tablet (default: 9). */
  readingPitchDeg?: number;
  /** eyeLookDown that means reading notes/tablet (default: 0.45). */
  readingEyeLookDown?: number;
  /** Absolute roll deviation from baseline (deg) for sideways head tilt (default: 20). */
  tiltLimitDeg?: number;
  /** Wider tilt limit used while reading/writing (default: 28). */
  readingTiltLimitDeg?: number;
  /** Maximum per-step elapsed delta cap in seconds (default: 5). */
  maxDeltaSec?: number;
}

const FLOAT_TOLERANCE = 1e-9;
const BASELINE_ADAPT_ALPHA = 0.01;
const EXTREME_READING_DROP_Y = 0.18;
const EXTREME_READING_HEIGHT_RATIO = 1.2;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((x, y) => x - y);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Pure helper to extract normalized vertical face center and height from FaceLandmarker landmarks.
 */
export function extractFaceGeometry(
  landmarks: readonly { x: number; y: number }[] | undefined
): FaceGeometryMetrics | null {
  if (!landmarks || landmarks.length < 10) return null;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of landmarks) {
    if (!Number.isFinite(pt.y)) continue;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) return null;
  const faceHeight = Math.max(0, Math.min(1, maxY - minY));
  if (faceHeight < 0.04) return null;
  const faceCenterY = Math.max(0, Math.min(1, (minY + maxY) / 2));
  return { faceCenterY, faceHeight };
}

interface BaselineSample {
  y: number;
  h: number;
  roll: number;
  pitch: number;
}

/** Keep the median window bounded (10s at 2 Hz = 20 samples; allow a bit more). */
const MAX_BASELINE_SAMPLES = 60;

export class PostureTracker {
  private readonly warmupSec: number;
  private thresholdSec: number;
  private readonly recoveryHoldSec: number;
  private readonly cooldownSec: number;
  private readonly emaAlpha: number;
  private readonly slouchDropY: number;
  private readonly sinkHeightRatio: number;
  private readonly deepSlouchDropY: number;
  private readonly hunchHeightRatio: number;
  private readonly levelPitchDeg: number;
  private readonly readingPitchDeg: number;
  private readonly readingEyeLookDown: number;
  private readonly tiltLimitDeg: number;
  private readonly readingTiltLimitDeg: number;
  private readonly maxDeltaSec: number;

  private lastTimestampMs: number | null = null;
  private calibratedSec = 0;
  private samples: BaselineSample[] = [];
  private baselineCenterY: number | null = null;
  private baselineFaceHeight: number | null = null;
  private baselineRollDeg: number | null = null;
  private baselinePitchDeg: number | null = null;

  private smoothedCenterY: number | null = null;
  private smoothedFaceHeight: number | null = null;
  private smoothedRollDeg: number | null = null;
  private smoothedPitchDeg: number | null = null;
  private smoothedEyeLookDown: number | null = null;

  private activeIssue: PostureIssueKind | null = null;
  private poorPostureSec = 0;
  private recoverySec = 0;
  private lastAlertTimestampMs: number | null = null;
  private alertCount = 0;

  constructor(config: PostureConfig = {}) {
    this.warmupSec = Math.max(0, config.warmupSec ?? 10);
    this.thresholdSec = Math.max(5, config.thresholdSec ?? 60);
    this.recoveryHoldSec = Math.max(0.5, config.recoveryHoldSec ?? 3);
    this.cooldownSec = Math.max(10, config.cooldownSec ?? 180);
    this.emaAlpha = Math.min(1, Math.max(0.05, config.emaAlpha ?? 0.3));
    this.slouchDropY = Math.max(0.02, config.slouchDropY ?? 0.1);
    this.sinkHeightRatio = Math.max(1, config.sinkHeightRatio ?? 1.08);
    this.deepSlouchDropY = Math.max(this.slouchDropY, config.deepSlouchDropY ?? 0.15);
    this.hunchHeightRatio = Math.max(1.05, config.hunchHeightRatio ?? 1.32);
    this.levelPitchDeg = Math.max(2, config.levelPitchDeg ?? 10);
    this.readingPitchDeg = Math.max(2, config.readingPitchDeg ?? 9);
    this.readingEyeLookDown = Math.min(1, Math.max(0.1, config.readingEyeLookDown ?? 0.45));
    this.tiltLimitDeg = Math.max(5, config.tiltLimitDeg ?? 20);
    this.readingTiltLimitDeg = Math.max(this.tiltLimitDeg, config.readingTiltLimitDeg ?? 28);
    this.maxDeltaSec = Math.max(0.5, config.maxDeltaSec ?? 5);
  }

  public setThresholdSec(sec: number): void {
    this.thresholdSec = Math.max(5, sec);
  }

  public reset(): void {
    this.lastTimestampMs = null;
    this.calibratedSec = 0;
    this.samples = [];
    this.baselineCenterY = null;
    this.baselineFaceHeight = null;
    this.baselineRollDeg = null;
    this.baselinePitchDeg = null;
    this.smoothedCenterY = null;
    this.smoothedFaceHeight = null;
    this.smoothedRollDeg = null;
    this.smoothedPitchDeg = null;
    this.smoothedEyeLookDown = null;
    this.activeIssue = null;
    this.poorPostureSec = 0;
    this.recoverySec = 0;
    this.lastAlertTimestampMs = null;
    this.alertCount = 0;
  }

  private snapshot(
    issue: PostureIssueKind | null,
    triggerAlert: PostureAlert | null,
    readingDown = false
  ): PostureStepResult {
    return {
      ready: this.calibratedSec + FLOAT_TOLERANCE >= this.warmupSec && this.baselineCenterY !== null,
      issue,
      poorPostureSec: this.poorPostureSec,
      recoverySec: this.recoverySec,
      baselineCenterY: this.baselineCenterY,
      baselineFaceHeight: this.baselineFaceHeight,
      baselineRollDeg: this.baselineRollDeg,
      baselinePitchDeg: this.baselinePitchDeg,
      readingDown,
      triggerAlert,
    };
  }

  public update(obs: PostureObservation): PostureStepResult {
    const t = obs.timestampMs;
    let dtSec = 0;
    if (this.lastTimestampMs !== null && t > this.lastTimestampMs) {
      dtSec = Math.min((t - this.lastTimestampMs) / 1000, this.maxDeltaSec);
    }
    if (this.lastTimestampMs === null || t > this.lastTimestampMs) {
      this.lastTimestampMs = t;
    }

    // Strict anti-collision guard: freeze when face is absent or distraction/drowsiness is active
    if (
      !obs.hasFace ||
      obs.isDistractedOrDrowsy ||
      obs.faceCenterY === undefined ||
      obs.faceHeight === undefined ||
      obs.rollDeg === undefined ||
      obs.pitchDeg === undefined ||
      !Number.isFinite(obs.faceCenterY) ||
      !Number.isFinite(obs.faceHeight) ||
      obs.faceHeight < 0.04 ||
      !Number.isFinite(obs.rollDeg) ||
      !Number.isFinite(obs.pitchDeg)
    ) {
      return this.snapshot(null, null);
    }
    const eyeDown =
      obs.eyeLookDown !== undefined && Number.isFinite(obs.eyeLookDown)
        ? Math.min(1, Math.max(0, obs.eyeLookDown))
        : null;

    // EMA smoothing
    const a = this.emaAlpha;
    const ema = (prev: number | null, v: number): number =>
      prev === null ? v : a * v + (1 - a) * prev;
    this.smoothedCenterY = ema(this.smoothedCenterY, obs.faceCenterY);
    this.smoothedFaceHeight = ema(this.smoothedFaceHeight, obs.faceHeight);
    this.smoothedRollDeg = ema(this.smoothedRollDeg, obs.rollDeg);
    this.smoothedPitchDeg = ema(this.smoothedPitchDeg, obs.pitchDeg);
    if (eyeDown !== null) this.smoothedEyeLookDown = ema(this.smoothedEyeLookDown, eyeDown);

    // Phase 1: upright calibration - median of frames that are level and not looking down
    if (this.calibratedSec + FLOAT_TOLERANCE < this.warmupSec || this.baselineCenterY === null) {
      const uprightFrame =
        Math.abs(obs.rollDeg) <= 22 && (eyeDown === null || eyeDown < this.readingEyeLookDown);
      if (uprightFrame) {
        this.samples.push({
          y: obs.faceCenterY,
          h: obs.faceHeight,
          roll: obs.rollDeg,
          pitch: obs.pitchDeg,
        });
        if (this.samples.length > MAX_BASELINE_SAMPLES) this.samples.shift();
        this.baselineCenterY = median(this.samples.map((s) => s.y));
        this.baselineFaceHeight = median(this.samples.map((s) => s.h));
        this.baselineRollDeg = median(this.samples.map((s) => s.roll));
        this.baselinePitchDeg = median(this.samples.map((s) => s.pitch));
        this.calibratedSec += dtSec;
      }
      return this.snapshot(null, null);
    }

    // Phase 2: Evaluate ergonomic posture relative to calibrated baseline
    const baseY = this.baselineCenterY;
    const baseH = this.baselineFaceHeight ?? obs.faceHeight;
    const baseRoll = this.baselineRollDeg ?? 0;
    const basePitch = this.baselinePitchDeg ?? 0;

    const dropY = this.smoothedCenterY - baseY;
    const heightRatio = this.smoothedFaceHeight / Math.max(0.04, baseH);
    const rollDelta = Math.abs(this.smoothedRollDeg - baseRoll);
    const pitchDelta = this.smoothedPitchDeg - basePitch;

    // Looking down at a tablet / notebook: normal study posture, not slouching.
    const readingDown =
      pitchDelta >= this.readingPitchDeg ||
      (this.smoothedEyeLookDown !== null && this.smoothedEyeLookDown >= this.readingEyeLookDown);
    const headLevel = Math.abs(pitchDelta) < this.levelPitchDeg;

    const trunkSlouch =
      headLevel &&
      ((dropY > this.slouchDropY && heightRatio >= this.sinkHeightRatio) ||
        dropY > this.deepSlouchDropY ||
        (heightRatio > this.hunchHeightRatio && dropY > 0.04));
    const extremeCollapse =
      dropY > EXTREME_READING_DROP_Y && heightRatio > EXTREME_READING_HEIGHT_RATIO;
    const isSlouching = readingDown ? extremeCollapse : trunkSlouch;
    const isTilting = rollDelta > (readingDown ? this.readingTiltLimitDeg : this.tiltLimitDeg);

    const instantIssue: PostureIssueKind | null = isSlouching
      ? 'slouch'
      : isTilting
        ? 'tilt'
        : null;

    let triggerAlert: PostureAlert | null = null;

    if (instantIssue !== null) {
      this.recoverySec = 0;
      this.poorPostureSec += dtSec;
      this.activeIssue = instantIssue;

      if (this.poorPostureSec + FLOAT_TOLERANCE >= this.thresholdSec) {
        const cooled =
          this.lastAlertTimestampMs === null ||
          (t - this.lastAlertTimestampMs) / 1000 + FLOAT_TOLERANCE >= this.cooldownSec;
        if (cooled) {
          this.alertCount += 1;
          this.lastAlertTimestampMs = t;
          triggerAlert = {
            kind: instantIssue,
            durationSec: this.poorPostureSec,
            timestampMs: t,
            alertCount: this.alertCount,
          };
        }
      }
    } else if (!readingDown) {
      // (While reading/writing everything is frozen: time is neither counted nor reset.)
      this.recoverySec += dtSec;
      if (this.recoverySec + FLOAT_TOLERANCE >= this.recoveryHoldSec) {
        this.poorPostureSec = 0;
        this.activeIssue = null;
        this.lastAlertTimestampMs = null;
        this.alertCount = 0;
      }
      // Slowly follow the user's real upright posture (chair height / camera nudges).
      if (
        Math.abs(pitchDelta) < 6 &&
        rollDelta < 8 &&
        Math.abs(dropY) < 0.03 &&
        Math.abs(heightRatio - 1) < 0.05
      ) {
        const k = BASELINE_ADAPT_ALPHA;
        this.baselineCenterY = baseY + k * (this.smoothedCenterY - baseY);
        this.baselineFaceHeight = baseH + k * (this.smoothedFaceHeight - baseH);
        this.baselineRollDeg = baseRoll + k * (this.smoothedRollDeg - baseRoll);
        this.baselinePitchDeg = basePitch + k * (this.smoothedPitchDeg - basePitch);
      }
    }

    return this.snapshot(
      instantIssue ?? (this.poorPostureSec > 0 ? this.activeIssue : null),
      triggerAlert,
      readingDown
    );
  }
}

export function getPostureCopy(
  kind: PostureIssueKind,
  durationSec: number,
  lang: AppLanguage = 'vi'
): { title: string; body: string; badge: string } {
  const sec = Math.max(1, Math.round(durationSec));
  if (lang === 'en') {
    if (kind === 'tilt') {
      return {
        title: 'Level your head & neck',
        body: `Your head has been tilted sideways for about ${sec}s — relax your shoulders and sit balanced.`,
        badge: 'Posture · Neck tilt',
      };
    }
    return {
      title: 'Sit tall & relax your shoulders',
      body: `You’ve been slouching forward for about ${sec}s — straighten your back for better focus.`,
      badge: 'Posture · Sit tall',
    };
  }

  if (kind === 'tilt') {
    return {
      title: 'Giữ đầu thẳng nhé',
      body: `Bạn đang nghiêng đầu khoảng ${sec} giây — thả lỏng cổ vai và ngồi cân bằng lại nào.`,
      badge: 'Tư thế · Nghiêng đầu',
    };
  }
  return {
    title: 'Ngồi thẳng lưng nhé',
    body: `Bạn đang cúi hoặc gù lưng khoảng ${sec} giây — dựng thẳng lưng và thả lỏng vai một chút nhé.`,
    badge: 'Tư thế · Ngồi thẳng',
  };
}
