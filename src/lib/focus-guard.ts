import type {
  Classifications,
  Detection,
  FaceLandmarker,
  ObjectDetector,
} from '@mediapipe/tasks-vision';
import type { AppLanguage } from '../types';

export type DistractionReason = 'phone' | 'away' | 'looking_away';

export interface HeadPoseDegrees {
  /** Horizontal turn in degrees (left/right). 0 = facing camera. */
  yaw: number;
  /** Vertical tilt in degrees. Negative = looking up, positive = looking down. */
  pitch: number;
  /** Head roll / tilt sideways in degrees. */
  roll: number;
}

export interface EyeGazeMetrics {
  /** Binocular downward eye gaze intensity in [0, 1]. */
  eyeLookDown: number;
  /** Max binocular sideways (left or right) eye gaze intensity in [0, 1]. */
  eyeLookSide: number;
}

export interface FocusGuardObservation {
  timestampMs: number;
  hasFace: boolean;
  yawDeg?: number;
  pitchDeg?: number;
  rollDeg?: number;
  /** Binocular downward eye gaze score from FaceLandmarker blendshapes (0..1). */
  eyeLookDown?: number;
  /** Binocular sideways eye gaze score from FaceLandmarker blendshapes (0..1). */
  eyeLookSide?: number;
  /**
   * Present when an object detection sample ran on this tick.
   * Omitted on face-only ticks so the object-detection sliding window stays accurate.
   */
  hasPerson?: boolean;
  hasPhone?: boolean;
  phoneScore?: number;
  phoneAreaRatio?: number;
  phoneAspectRatio?: number;
  /** Normalized bounding-box center X (0..1) of the best phone candidate. */
  phoneCenterX?: number;
  /** Normalized bounding-box center Y (0..1) of the best phone candidate. */
  phoneCenterY?: number;
  /** True when the phone bbox overlaps or is within 25% margin of a detected person bbox. */
  phoneNearPerson?: boolean;
  /**
   * Hand landmarks touch / surround the phone box (true), hands are tracked but none is on it
   * (false), or unknown because hand tracking is off (undefined).
   */
  phoneNearHand?: boolean;
  /** Phone box is next to the face (e.g. on a call / held up to read) — only set when a face is known. */
  phoneNearFace?: boolean;
}

export interface FocusGuardAlert {
  reason: DistractionReason;
  distractedSec: number;
  timestampMs: number;
  /** 1-indexed count of alerts emitted within this continuous distraction episode. */
  alertCount: number;
}

export interface FocusGuardStepResult {
  isDistracted: boolean;
  reason: DistractionReason | null;
  /** Elapsed seconds for the active distraction (equals `phoneSec` when `reason === 'phone'`). */
  distractedSec: number;
  /** Dedicated continuous holding-phone duration in seconds. */
  phoneSec: number;
  steadyFocusSec: number;
  continuousAwaySec: number;
  smoothedYawDeg: number | null;
  smoothedPitchDeg: number | null;
  baselineYawDeg: number;
  baselinePitchDeg: number;
  smoothedEyeLookDown: number | null;
  smoothedEyeLookSide: number | null;
  triggerAlert: FocusGuardAlert | null;
  /** True once when continuous `away` reaches `awayAutoPauseSec` (default: 300s = 5 min). */
  shouldAutoPause: boolean;
  /** True when this tick's object sample counted as a valid phone hit (preview styling). */
  phoneSampleValid: boolean;
}

export interface FocusGuardTrackerConfig {
  /** Enable cell-phone detection rule (default: true). */
  phoneDetectionEnabled?: boolean;
  /** Enable left-desk / away detection rule (default: true). */
  awayDetectionEnabled?: boolean;
  /** Enable sideways / upward looking-away detection rule (default: true). */
  lookingAwayEnabled?: boolean;
  /** Enable head-down / downward-gaze / seated-no-face monitoring (default: false to protect paper/book study). */
  headDownMonitoringEnabled?: boolean;
  /** Seconds of accumulated generic distraction (`looking_away`/`away`) before first alert (default: 90). */
  thresholdSec?: number;
  /** Dedicated continuous phone-holding seconds before first `'phone'` alert (default: 15). */
  phoneThresholdSec?: number;
  /**
   * Optional fixed cooldown override in seconds for generic distractions.
   * When omitted, uses progressive backoff: thresholdSec -> max(120, thresholdSec) -> 180s.
   */
  cooldownSec?: number;
  /** Continuous `away` seconds before emitting `shouldAutoPause` (default: 300 = 5 min). */
  awayAutoPauseSec?: number;
  /** Continuous steady-focus seconds required to reset distraction accumulator (default: 2.5). */
  recoveryHoldSec?: number;
  /** EMA smoothing factor for head yaw/pitch and eye gaze (default: 0.35). */
  emaAlpha?: number;
  /** Absolute delta-yaw threshold relative to calibrated baseline in degrees (default: 28). */
  yawLimitDeg?: number;
  /** Upward delta-pitch threshold relative to baseline in degrees (default: -24). */
  pitchUpLimitDeg?: number;
  /**
   * Downward delta-pitch threshold relative to baseline in degrees (default: 50). Writing in a
   * notebook easily reaches +30..40°, so only an extreme head drop counts as looking away.
   */
  pitchDownLimitDeg?: number;
  /** Sustained sideways eye gaze blendshape threshold (default: 0.68). */
  eyeLookSideLimit?: number;
  /**
   * Count "eyes down + head down" as `looking_away` (default: false). Studying from a tablet or
   * notebook means looking down most of the time, so this is opt-in; phones are caught by the
   * object detector and dozing by the drowsiness tracker instead.
   */
  eyesDownCountsAsLookingAway?: boolean;
  /** Downward eye gaze blendshape threshold paired with head-down tilt (default: 0.65). */
  eyeLookDownLimit?: number;
  /** Minimum downward delta-pitch paired with `eyeLookDownLimit` (default: 16). */
  eyeDownHeadPitchLimitDeg?: number;
  /** Standalone strong cell-phone score threshold (default: 0.5). */
  phoneScoreThreshold?: number;
  /** Gaze/hand-corroborated medium cell-phone score threshold (default: 0.3). */
  phoneGazeScoreThreshold?: number;
  /** Minimum time between the first and last valid hit in the window to confirm (default: 1.5s). */
  phoneMinSpanSec?: number;
  /** Minimum bounding-box area ratio for cell phone confirmation (default: 0.004). */
  phoneAreaRatioThreshold?: number;
  /** Maximum bounding-box area ratio for phone sanity guard (default: 0.38). */
  phoneMaxAreaRatio?: number;
  /** Maximum bounding-box aspect ratio (max(w/h, h/w)) for phone sanity guard (default: 3.0). */
  phoneMaxAspectRatio?: number;
  /** Number of recent object-detection frames in sliding window (default: 4). */
  phoneWindowSize?: number;
  /** Minimum valid phone hits inside window to confirm phone use (default: 3). */
  phoneMinHits?: number;
  /** Consecutive no-face frames when empty chair (`hasPerson === false`) to mark `away` (default: 3). */
  awayEmptyChairFrames?: number;
  /** Consecutive no-face frames when person status is unknown (`null`) to mark `away` (default: 5). */
  awayUnknownPersonFrames?: number;
  /** Consecutive no-face frames while person IS still seated to mark `looking_away` (default: 6 = 3s). */
  seatedNoFaceFrames?: number;
  /** Maximum per-step elapsed delta cap in seconds (default: 5). */
  maxDeltaSec?: number;
}

export interface ParsedObjectDetections {
  hasPerson: boolean;
  hasPhone: boolean;
  phoneScore: number;
  phoneAreaRatio: number;
  phoneAspectRatio: number;
  phoneCenterX?: number;
  phoneCenterY?: number;
  phoneNearPerson?: boolean;
  phoneNearHand?: boolean;
  phoneNearFace?: boolean;
  /** Normalized raw bounding box of the best qualified phone candidate for preview rendering. */
  phoneBox?: { x: number; y: number; w: number; h: number };
  /** Strongest 'cell phone' box that was rejected by the face-relative rules (preview only). */
  rejectedPhone?: {
    box: { x: number; y: number; w: number; h: number };
    score: number;
    reason: PhoneRejectReason;
  };
}

export type PhoneRejectReason =
  | 'too_small'
  | 'too_thin'
  | 'tablet_size'
  | 'torso_no_hand'
  | 'geometry';

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Same-frame context that makes phone geometry robust to camera distance: the face box
 * (from FaceLandmarker) and the latest hand landmarks (from the gesture loop).
 */
export interface PhoneDetectionContext {
  /** Normalized face bounding box (raw, unmirrored webcam coordinates). */
  faceBox?: NormalizedRect | null;
  /**
   * Latest hand landmark sets (normalized). `undefined` = hand tracking off / stale (unknown);
   * `[]` = hands tracked and none visible.
   */
  hands?: readonly (readonly { x: number; y: number }[])[];
}

/** Face-relative phone geometry rules (sizes in face-width units, measured in pixels). */
export const PHONE_FACE_RULES = {
  /** Shorter box side must be >= 0.22 × face width (a phone is ~0.5 face widths wide). */
  minShortSideFaceW: 0.22,
  /** Box area must be >= 0.06 × face area (a phone at arm's length is ~0.2–0.4). */
  minAreaFace: 0.06,
  /** Box area > 1.25 × face area is a tablet / laptop / book, not a phone. */
  maxAreaFace: 1.25,
  /** Centered on the torso midline: |cx − faceCx| <= 0.5 × face width … */
  torsoHalfWidthFaceW: 0.5,
  /** … and between the chin and 3.5 face heights below it. */
  torsoDepthFaceH: 3.5,
  /** With hands unknown, a torso-midline box needs this score to count. */
  torsoUnknownHandsMinScore: 0.7,
  /** Hand counts as "on the phone" within this margin (× max box side) around the box. */
  handMarginBox: 0.35,
  /** Phone counts as "near the face" within this margin (× face width) around the face box. */
  faceMarginFaceW: 0.6,
} as const;

/** Normalized face box from FaceLandmarker landmarks (min/max x/y). */
export function extractFaceBox(
  landmarks: readonly { x: number; y: number }[] | undefined
): NormalizedRect | null {
  if (!landmarks || landmarks.length < 10) return null;
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const p of landmarks) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (p.x < x1) x1 = p.x;
    if (p.x > x2) x2 = p.x;
    if (p.y < y1) y1 = p.y;
    if (p.y > y2) y2 = p.y;
  }
  if (!Number.isFinite(x1) || x2 - x1 < 0.02 || y2 - y1 < 0.02) return null;
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export interface MediaPipeDetectors {
  faceLandmarker: FaceLandmarker;
  objectDetector: ObjectDetector;
  delegate: {
    face: 'GPU' | 'CPU';
    object: 'GPU' | 'CPU';
  };
  close: () => void;
}

export const DEFAULT_ML_PATHS = {
  wasmBasePath: './ml/wasm',
  faceLandmarkerModelPath: './ml/face_landmarker.task',
  objectDetectorModelPath: './ml/efficientdet_lite0.tflite',
} as const;

const RAD_TO_DEG = 180 / Math.PI;
const EPSILON = 1e-6;
const FLOAT_TOLERANCE = 1e-9;

// Clamped posture calibration limits for laptop (low cam) vs monitor (high cam)
const BASELINE_YAW_MIN_DEG = -12;
const BASELINE_YAW_MAX_DEG = 12;
const BASELINE_PITCH_MIN_DEG = -14;
const BASELINE_PITCH_MAX_DEG = 16;
const CALIBRATION_ACCEPT_YAW_DEG = 18;
const CALIBRATION_ACCEPT_PITCH_MIN_DEG = -18;
const CALIBRATION_ACCEPT_PITCH_MAX_DEG = 22;
const CALIBRATION_WARMUP_SAMPLES = 10;
const CALIBRATION_SLOW_ALPHA = 0.02;

// Phone detection fusion constants
const PHONE_TOP_WALL_MAX_Y = 0.14;
const PHONE_TOP_WALL_OVERRIDE_SCORE = 0.55;
const PHONE_HIGH_CONFIDENCE_SCORE = 0.52;
const PHONE_STRONG_CONSECUTIVE_SCORE = 0.6;
/** Hands are tracked and none is on the box: only a very confident detection still counts. */
const PHONE_NOT_HELD_MIN_SCORE = 0.6;
const PHONE_STATIONARY_CENTER_EPS = 0.014;
const PHONE_STATIONARY_AREA_EPS = 0.008;
const PHONE_STATIONARY_SUPPRESS_SAMPLES = 6;
const PHONE_COOLDOWN_BACKOFF_SEC = [30, 60, 90] as const;

function normalizeZero(value: number): number {
  return Math.abs(value) < 1e-12 ? 0 : value;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Extracts 3D head pose Euler angles `{ yaw, pitch, roll }` in degrees from
 * MediaPipe's 4x4 column-major facial transformation matrix:
 *
 *   [ m[0]  m[4]  m[8]   m[12] ]   [ r00  r01  r02  tx ]
 *   [ m[1]  m[5]  m[9]   m[13] ] = [ r10  r11  r12  ty ]
 *   [ m[2]  m[6]  m[10]  m[14] ]   [ r20  r21  r22  tz ]
 *   [ m[3]  m[7]  m[11]  m[15] ]   [  0    0    0    1 ]
 *
 * Uses intrinsic Z-Y-X decomposition (`R = Rz(roll) * Ry(yaw) * Rx(pitch)`),
 * with column normalization so any uniform scale factor in the matrix is removed.
 */
export function extractHeadPoseDegrees(
  matrix4x4: Float32Array | readonly number[]
): HeadPoseDegrees {
  if (!matrix4x4 || matrix4x4.length < 16) {
    return { yaw: 0, pitch: 0, roll: 0 };
  }

  const m0 = matrix4x4[0];
  const m1 = matrix4x4[1];
  const m2 = matrix4x4[2];
  const m4 = matrix4x4[4];
  const m5 = matrix4x4[5];
  const m6 = matrix4x4[6];
  const m8 = matrix4x4[8];
  const m9 = matrix4x4[9];
  const m10 = matrix4x4[10];

  if (
    !Number.isFinite(m0) ||
    !Number.isFinite(m1) ||
    !Number.isFinite(m2) ||
    !Number.isFinite(m4) ||
    !Number.isFinite(m5) ||
    !Number.isFinite(m6) ||
    !Number.isFinite(m8) ||
    !Number.isFinite(m9) ||
    !Number.isFinite(m10)
  ) {
    return { yaw: 0, pitch: 0, roll: 0 };
  }

  const sx = Math.hypot(m0, m1, m2);
  const sy = Math.hypot(m4, m5, m6);
  const sz = Math.hypot(m8, m9, m10);

  if (sx < EPSILON || sy < EPSILON || sz < EPSILON) {
    return { yaw: 0, pitch: 0, roll: 0 };
  }

  const r00 = m0 / sx;
  const r10 = m1 / sx;
  const r20 = m2 / sx;

  const r11 = m5 / sy;
  const r21 = m6 / sy;

  const r12 = m9 / sz;
  const r22 = m10 / sz;

  const cy = Math.hypot(r00, r10);

  let yawRad: number;
  let pitchRad: number;
  let rollRad: number;

  if (cy > EPSILON) {
    yawRad = Math.atan2(-r20, cy);
    pitchRad = Math.atan2(r21, r22);
    rollRad = Math.atan2(r10, r00);
  } else {
    yawRad = Math.atan2(-r20, cy);
    pitchRad = Math.atan2(-r12, r11);
    rollRad = 0;
  }

  return {
    yaw: normalizeZero(yawRad * RAD_TO_DEG),
    pitch: normalizeZero(pitchRad * RAD_TO_DEG),
    roll: normalizeZero(rollRad * RAD_TO_DEG),
  };
}

/**
 * Pure helper to extract binocular eye-gaze metrics from MediaPipe FaceLandmarker blendshapes.
 */
export function extractEyeGazeMetrics(
  faceBlendshapes: readonly Classifications[] | undefined
): EyeGazeMetrics | null {
  const categories = faceBlendshapes?.[0]?.categories;
  if (!categories || categories.length === 0) {
    return null;
  }

  let downLeft = 0;
  let downRight = 0;
  let inLeft = 0;
  let inRight = 0;
  let outLeft = 0;
  let outRight = 0;
  let foundAny = false;

  for (const cat of categories) {
    const score = Number.isFinite(cat.score) ? clamp(cat.score, 0, 1) : 0;
    switch (cat.categoryName) {
      case 'eyeLookDownLeft':
        downLeft = score;
        foundAny = true;
        break;
      case 'eyeLookDownRight':
        downRight = score;
        foundAny = true;
        break;
      case 'eyeLookInLeft':
        inLeft = score;
        foundAny = true;
        break;
      case 'eyeLookInRight':
        inRight = score;
        foundAny = true;
        break;
      case 'eyeLookOutLeft':
        outLeft = score;
        foundAny = true;
        break;
      case 'eyeLookOutRight':
        outRight = score;
        foundAny = true;
        break;
      default:
        break;
    }
  }

  if (!foundAny) return null;

  const eyeLookDown = (downLeft + downRight) / 2;
  const lookLeft = (outLeft + inRight) / 2;
  const lookRight = (outRight + inLeft) / 2;
  const eyeLookSide = Math.max(lookLeft, lookRight);

  return {
    eyeLookDown: clamp(eyeLookDown, 0, 1),
    eyeLookSide: clamp(eyeLookSide, 0, 1),
  };
}

interface NormalizedBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function boxesOverlapWithMargin(phone: NormalizedBox, person: NormalizedBox, marginRatio = 0.25): boolean {
  const pw = Math.max(0.01, person.x2 - person.x1);
  const ph = Math.max(0.01, person.y2 - person.y1);
  const mx = pw * marginRatio;
  const my = ph * marginRatio;
  return (
    phone.x1 <= person.x2 + mx &&
    phone.x2 >= person.x1 - mx &&
    phone.y1 <= person.y2 + my &&
    phone.y2 >= person.y1 - my
  );
}

/**
 * Pure helper to extract `person` and geometry/spatial sanity-checked `cell phone` metrics
 * from MediaPipe ObjectDetector results.
 */
export function parseObjectDetections(
  detections: readonly Detection[] | undefined,
  frameWidth: number,
  frameHeight: number,
  minAreaRatio = 0.004,
  maxAreaRatio = 0.38,
  maxAspectRatio = 3.0,
  context: PhoneDetectionContext = {}
): ParsedObjectDetections {
  if (!detections || detections.length === 0) {
    return {
      hasPerson: false,
      hasPhone: false,
      phoneScore: 0,
      phoneAreaRatio: 0,
      phoneAspectRatio: 1,
    };
  }

  const vw = Math.max(1, frameWidth);
  const vh = Math.max(1, frameHeight);
  const frameArea = vw * vh;

  // Pass 1: collect detected person bounding boxes for spatial proximity checks
  const personBoxes: NormalizedBox[] = [];
  for (const det of detections) {
    const hasPersonCat = (det.categories ?? []).some(
      (cat) =>
        (cat.categoryName || '').trim().toLowerCase() === 'person' &&
        Number.isFinite(cat.score) &&
        cat.score >= 0.3
    );
    if (!hasPersonCat) continue;
    const bbox = det.boundingBox;
    if (bbox && bbox.width > 0 && bbox.height > 0) {
      personBoxes.push({
        x1: clamp(bbox.originX / vw, 0, 1),
        y1: clamp(bbox.originY / vh, 0, 1),
        x2: clamp((bbox.originX + bbox.width) / vw, 0, 1),
        y2: clamp((bbox.originY + bbox.height) / vh, 0, 1),
      });
    } else {
      // Person detected without bbox (rare synthetic test) -> still mark hasPerson
      personBoxes.push({ x1: 0, y1: 0, x2: 1, y2: 1 });
    }
  }
  const hasPerson = personBoxes.length > 0;

  // Pass 2: select best geometry- and wall-clutter-checked phone candidate
  let bestScore = 0;
  let bestArea = 0;
  let bestAspect = 1;
  let bestCenterX: number | undefined;
  let bestCenterY: number | undefined;
  let bestNearPerson: boolean | undefined;
  let bestBox: { x: number; y: number; w: number; h: number } | undefined;
  let bestNearHand: boolean | undefined;
  let bestNearFace: boolean | undefined;
  let rejected: ParsedObjectDetections['rejectedPhone'];

  const face = context.faceBox && context.faceBox.w > 0 && context.faceBox.h > 0 ? context.faceBox : null;
  const hands = context.hands;
  const R = PHONE_FACE_RULES;

  for (const det of detections) {
    const bbox = det.boundingBox;
    const width = bbox ? Math.max(0, bbox.width) : 0;
    const height = bbox ? Math.max(0, bbox.height) : 0;
    const areaRatio = width > 0 && height > 0 ? (width * height) / frameArea : 0;
    const aspectRatio =
      width > 0 && height > 0 ? Math.max(width / height, height / width) : Infinity;

    const nx = bbox ? clamp(bbox.originX / vw, 0, 1) : 0;
    const ny = bbox ? clamp(bbox.originY / vh, 0, 1) : 0;
    const nw = width / vw;
    const nh = height / vh;
    const cx = clamp(nx + nw / 2, 0, 1);
    const cy = clamp(ny + nh / 2, 0, 1);
    const phoneNormBox: NormalizedBox = {
      x1: nx,
      y1: ny,
      x2: clamp(nx + nw, 0, 1),
      y2: clamp(ny + nh, 0, 1),
    };

    for (const cat of det.categories ?? []) {
      const label = (cat.categoryName || '').trim().toLowerCase();
      const score = Number.isFinite(cat.score) ? cat.score : 0;
      if (label !== 'cell phone' || score <= 0) continue;

      const passesGeometry =
        areaRatio >= minAreaRatio &&
        areaRatio <= maxAreaRatio &&
        aspectRatio <= maxAspectRatio;
      const isTopWallClutter =
        cy < PHONE_TOP_WALL_MAX_Y && score < PHONE_TOP_WALL_OVERRIDE_SCORE;
      if (isTopWallClutter) continue;
      const rawBox = { x: nx, y: ny, w: nw, h: nh };
      const reject = (reason: PhoneRejectReason): void => {
        if (!rejected || score > rejected.score) rejected = { box: rawBox, score, reason };
      };
      if (!passesGeometry) {
        if (width > 0 && height > 0 && areaRatio <= maxAreaRatio * 1.5) {
          reject(aspectRatio > maxAspectRatio ? 'too_thin' : areaRatio < minAreaRatio ? 'too_small' : 'geometry');
        }
        continue;
      }

      // Hand on / around the box (from the gesture loop's latest hand landmarks)
      let nearHand: boolean | undefined;
      if (hands !== undefined) {
        const m = R.handMarginBox * Math.max(nw, nh);
        nearHand = hands.some((pts) =>
          pts.some(
            (p) =>
              p.x >= phoneNormBox.x1 - m &&
              p.x <= phoneNormBox.x2 + m &&
              p.y >= phoneNormBox.y1 - m &&
              p.y <= phoneNormBox.y2 + m
          )
        );
      }

      // Face-relative rules: robust to how far the user sits from the camera.
      let nearFace: boolean | undefined;
      if (face) {
        const faceWpx = face.w * vw;
        const faceHpx = face.h * vh;
        const shortPx = Math.min(width, height);
        const boxAreaFace = (width * height) / Math.max(1, faceWpx * faceHpx);
        const fm = R.faceMarginFaceW * face.w;
        nearFace =
          phoneNormBox.x1 <= face.x + face.w + fm &&
          phoneNormBox.x2 >= face.x - fm &&
          phoneNormBox.y1 <= face.y + face.h + fm * (vw / vh) &&
          phoneNormBox.y2 >= face.y - fm * (vw / vh);
        const faceCx = face.x + face.w / 2;
        const chinY = face.y + face.h;
        const onTorsoMidline =
          Math.abs(cx - faceCx) <= R.torsoHalfWidthFaceW * face.w &&
          cy > chinY &&
          cy <= chinY + R.torsoDepthFaceH * face.h;

        if (boxAreaFace < R.minAreaFace) {
          reject('too_small');
          continue;
        }
        if (shortPx < R.minShortSideFaceW * faceWpx) {
          // zipper pulls, lanyards, pens, cables
          reject('too_thin');
          continue;
        }
        if (boxAreaFace > R.maxAreaFace) {
          // iPad / tablet / book held or lying on the desk
          reject('tablet_size');
          continue;
        }
        if (
          onTorsoMidline &&
          nearHand !== true &&
          (nearHand === false || score < R.torsoUnknownHandsMinScore)
        ) {
          // dangling zipper pull / pendant / logo on the chest with no hand holding it
          reject('torso_no_hand');
          continue;
        }
      }

      const nearPerson = hasPerson
        ? personBoxes.some((pb) => boxesOverlapWithMargin(phoneNormBox, pb, 0.25))
        : false;

      // Prefer near-person candidates when a person is present unless another candidate is much stronger
      const currentPreferred = bestNearPerson === true;
      const replace =
        bestScore === 0 ||
        (nearPerson && !currentPreferred && score >= 0.24) ||
        (nearPerson === currentPreferred && score > bestScore) ||
        (!nearPerson && currentPreferred && score >= PHONE_HIGH_CONFIDENCE_SCORE && score > bestScore + 0.15);

      if (replace) {
        bestScore = score;
        bestArea = areaRatio;
        bestAspect = aspectRatio;
        bestCenterX = cx;
        bestCenterY = cy;
        bestNearPerson = hasPerson ? nearPerson : undefined;
        bestBox = rawBox;
        bestNearHand = nearHand;
        bestNearFace = nearFace;
      }
    }
  }

  return {
    hasPerson,
    hasPhone: bestScore > 0,
    phoneScore: bestScore,
    phoneAreaRatio: bestArea,
    phoneAspectRatio: bestAspect,
    ...(bestScore > 0
      ? {
          phoneCenterX: bestCenterX,
          phoneCenterY: bestCenterY,
          phoneNearPerson: bestNearPerson,
          phoneNearHand: bestNearHand,
          phoneNearFace: bestNearFace,
          phoneBox: bestBox,
        }
      : {}),
    ...(rejected ? { rejectedPhone: rejected } : {}),
  };
}

interface PhoneWindowEntry {
  valid: boolean;
  /** Strong (>= 0.6) detection held in a hand / next to the face: two in a row confirm fast. */
  strongHeld: boolean;
  timestampMs: number;
}

interface StationaryCandidate {
  cx: number;
  cy: number;
  area: number;
  count: number;
  misses: number;
}

/**
 * Pure, DOM-free posture-calibrated distraction, multi-signal 15s phone guard & auto-pause state machine.
 */
export class FocusGuardTracker {
  private phoneDetectionEnabled: boolean;
  private awayDetectionEnabled: boolean;
  private lookingAwayEnabled: boolean;
  private headDownMonitoringEnabled: boolean;
  private thresholdSec: number;
  private phoneThresholdSec: number;
  private fixedCooldownSec: number | null;
  private readonly awayAutoPauseSec: number;
  private recoveryHoldSec: number;
  private readonly emaAlpha: number;
  private yawLimitDeg: number;
  private pitchUpLimitDeg: number;
  private pitchDownLimitDeg: number;
  private eyeLookSideLimit: number;
  private readonly eyeLookDownLimit: number;
  private readonly eyeDownHeadPitchLimitDeg: number;
  private eyesDownCountsAsLookingAway: boolean;
  private readonly phoneMinSpanSec: number;
  private readonly phoneScoreThreshold: number;
  private readonly phoneGazeScoreThreshold: number;
  private readonly phoneAreaRatioThreshold: number;
  private readonly phoneMaxAreaRatio: number;
  private readonly phoneMaxAspectRatio: number;
  private readonly phoneWindowSize: number;
  private readonly phoneMinHits: number;
  private readonly awayEmptyChairFrames: number;
  private readonly awayUnknownPersonFrames: number;
  private readonly seatedNoFaceFrames: number;
  private readonly maxDeltaSec: number;

  private lastTimestampMs: number | null = null;
  private smoothedYaw: number | null = null;
  private smoothedPitch: number | null = null;
  private smoothedEyeLookDown: number | null = null;
  private smoothedEyeLookSide: number | null = null;
  private baselineYaw = 0;
  private baselinePitch = 0;
  private calibrationSamples = 0;
  private calibrationSumYaw = 0;
  private calibrationSumPitch = 0;
  private phoneWindow: PhoneWindowEntry[] = [];
  private stationaryPhone: StationaryCandidate | null = null;
  private lastHasPerson: boolean | null = null;
  private consecutiveNoFaceFrames = 0;

  // Independent timers: generic (`looking_away`/`away` @ 90s) vs dedicated phone (`phone` @ 15s)
  private genericDistractedSec = 0;
  private phoneSec = 0;
  private steadyFocusSec = 0;
  private phoneRecoverySec = 0;
  private continuousAwaySec = 0;
  private activeReason: DistractionReason | null = null;
  private lastGenericAlertTimestampMs: number | null = null;
  private genericAlertsInEpisode = 0;
  private lastPhoneAlertTimestampMs: number | null = null;
  private phoneAlertsInEpisode = 0;
  private autoPauseEmitted = false;

  constructor(config: FocusGuardTrackerConfig = {}) {
    this.phoneDetectionEnabled = config.phoneDetectionEnabled ?? true;
    this.awayDetectionEnabled = config.awayDetectionEnabled ?? true;
    this.lookingAwayEnabled = config.lookingAwayEnabled ?? true;
    this.headDownMonitoringEnabled = config.headDownMonitoringEnabled ?? false;
    this.thresholdSec = Math.max(1, config.thresholdSec ?? 90);
    this.phoneThresholdSec = Math.max(3, config.phoneThresholdSec ?? 15);
    this.fixedCooldownSec =
      config.cooldownSec !== undefined ? Math.max(1, config.cooldownSec) : null;
    this.awayAutoPauseSec = Math.max(10, config.awayAutoPauseSec ?? 300);
    this.recoveryHoldSec = Math.max(0.1, config.recoveryHoldSec ?? 2.5);
    this.emaAlpha = Math.min(1, Math.max(0.05, config.emaAlpha ?? 0.35));
    this.yawLimitDeg = Math.max(1, config.yawLimitDeg ?? 28);
    this.pitchUpLimitDeg = config.pitchUpLimitDeg ?? -24;
    this.pitchDownLimitDeg = config.pitchDownLimitDeg ?? 50;
    this.eyesDownCountsAsLookingAway = config.eyesDownCountsAsLookingAway ?? false;
    this.phoneMinSpanSec = Math.max(0, config.phoneMinSpanSec ?? 1.5);
    this.eyeLookSideLimit = config.eyeLookSideLimit ?? 0.68;
    this.eyeLookDownLimit = config.eyeLookDownLimit ?? 0.65;
    this.eyeDownHeadPitchLimitDeg = config.eyeDownHeadPitchLimitDeg ?? 16;
    this.phoneScoreThreshold = config.phoneScoreThreshold ?? 0.5;
    this.phoneGazeScoreThreshold = config.phoneGazeScoreThreshold ?? 0.3;
    this.phoneAreaRatioThreshold = config.phoneAreaRatioThreshold ?? 0.004;
    this.phoneMaxAreaRatio = config.phoneMaxAreaRatio ?? 0.38;
    this.phoneMaxAspectRatio = config.phoneMaxAspectRatio ?? 3.0;
    this.phoneWindowSize = Math.max(1, Math.floor(config.phoneWindowSize ?? 4));
    this.phoneMinHits = Math.max(1, Math.floor(config.phoneMinHits ?? 3));
    this.awayEmptyChairFrames = Math.max(1, Math.floor(config.awayEmptyChairFrames ?? 3));
    this.awayUnknownPersonFrames = Math.max(
      1,
      Math.floor(config.awayUnknownPersonFrames ?? 5)
    );
    this.seatedNoFaceFrames = Math.max(1, Math.floor(config.seatedNoFaceFrames ?? 6));
    this.maxDeltaSec = Math.max(0.5, config.maxDeltaSec ?? 5);
  }

  public setThresholdSec(thresholdSec: number): void {
    this.thresholdSec = Math.max(1, thresholdSec);
  }

  public setPhoneThresholdSec(phoneThresholdSec: number): void {
    this.phoneThresholdSec = Math.max(3, phoneThresholdSec);
  }

  public updateConfig(patch: Partial<FocusGuardTrackerConfig>): void {
    if (patch.phoneDetectionEnabled !== undefined) {
      this.phoneDetectionEnabled = patch.phoneDetectionEnabled;
      if (!this.phoneDetectionEnabled) {
        this.phoneWindow = [];
        this.stationaryPhone = null;
        this.phoneSec = 0;
        this.phoneRecoverySec = 0;
        this.lastPhoneAlertTimestampMs = null;
        this.phoneAlertsInEpisode = 0;
        if (this.activeReason === 'phone') {
          this.activeReason = null;
        }
      }
    }
    if (patch.awayDetectionEnabled !== undefined) {
      this.awayDetectionEnabled = patch.awayDetectionEnabled;
      if (!this.awayDetectionEnabled) {
        this.continuousAwaySec = 0;
        this.autoPauseEmitted = false;
        if (this.activeReason === 'away') {
          this.activeReason = null;
          this.genericDistractedSec = 0;
          this.lastGenericAlertTimestampMs = null;
          this.genericAlertsInEpisode = 0;
        }
      }
    }
    if (patch.lookingAwayEnabled !== undefined) {
      this.lookingAwayEnabled = patch.lookingAwayEnabled;
      if (!this.lookingAwayEnabled && this.activeReason === 'looking_away') {
        this.activeReason = null;
        this.genericDistractedSec = 0;
        this.lastGenericAlertTimestampMs = null;
        this.genericAlertsInEpisode = 0;
      }
    }
    if (patch.headDownMonitoringEnabled !== undefined) {
      this.headDownMonitoringEnabled = patch.headDownMonitoringEnabled;
    }
    if (patch.eyesDownCountsAsLookingAway !== undefined) {
      this.eyesDownCountsAsLookingAway = patch.eyesDownCountsAsLookingAway;
    }
    if (patch.thresholdSec !== undefined) {
      this.thresholdSec = Math.max(1, patch.thresholdSec);
    }
    if (patch.phoneThresholdSec !== undefined) {
      this.phoneThresholdSec = Math.max(3, patch.phoneThresholdSec);
    }
    if (patch.yawLimitDeg !== undefined) {
      this.yawLimitDeg = Math.max(1, patch.yawLimitDeg);
    }
    if (patch.pitchUpLimitDeg !== undefined) {
      this.pitchUpLimitDeg = patch.pitchUpLimitDeg;
    }
    if (patch.pitchDownLimitDeg !== undefined) {
      this.pitchDownLimitDeg = patch.pitchDownLimitDeg;
    }
    if (patch.eyeLookSideLimit !== undefined) {
      this.eyeLookSideLimit = patch.eyeLookSideLimit;
    }
    if (patch.recoveryHoldSec !== undefined) {
      this.recoveryHoldSec = Math.max(0.1, patch.recoveryHoldSec);
    }
  }

  public reset(): void {
    this.lastTimestampMs = null;
    this.smoothedYaw = null;
    this.smoothedPitch = null;
    this.smoothedEyeLookDown = null;
    this.smoothedEyeLookSide = null;
    this.baselineYaw = 0;
    this.baselinePitch = 0;
    this.calibrationSamples = 0;
    this.calibrationSumYaw = 0;
    this.calibrationSumPitch = 0;
    this.phoneWindow = [];
    this.stationaryPhone = null;
    this.lastHasPerson = null;
    this.consecutiveNoFaceFrames = 0;
    this.genericDistractedSec = 0;
    this.phoneSec = 0;
    this.steadyFocusSec = 0;
    this.phoneRecoverySec = 0;
    this.continuousAwaySec = 0;
    this.activeReason = null;
    this.lastGenericAlertTimestampMs = null;
    this.genericAlertsInEpisode = 0;
    this.lastPhoneAlertTimestampMs = null;
    this.phoneAlertsInEpisode = 0;
    this.autoPauseEmitted = false;
  }

  public getSnapshot(): FocusGuardStepResult {
    const reportedSec =
      this.activeReason === 'phone' ? this.phoneSec : this.genericDistractedSec;
    return {
      isDistracted: this.activeReason !== null,
      reason: this.activeReason,
      distractedSec: reportedSec,
      phoneSec: this.phoneSec,
      steadyFocusSec: this.steadyFocusSec,
      continuousAwaySec: this.continuousAwaySec,
      smoothedYawDeg: this.smoothedYaw,
      smoothedPitchDeg: this.smoothedPitch,
      baselineYawDeg: this.baselineYaw,
      baselinePitchDeg: this.baselinePitch,
      smoothedEyeLookDown: this.smoothedEyeLookDown,
      smoothedEyeLookSide: this.smoothedEyeLookSide,
      triggerAlert: null,
      shouldAutoPause: false,
      phoneSampleValid: false,
    };
  }

  private getRequiredGenericCooldownSec(): number {
    if (this.fixedCooldownSec !== null) {
      return this.fixedCooldownSec;
    }
    // Progressive backoff: thresholdSec (1st alert) -> max(120, thresholdSec) -> 180s
    if (this.genericAlertsInEpisode <= 1) {
      return Math.max(120, this.thresholdSec);
    }
    return Math.max(180, this.thresholdSec);
  }

  private getRequiredPhoneCooldownSec(): number {
    // Dedicated progressive phone backoff: 30s -> 60s -> 90s while continuing to hold phone
    const idx = Math.min(
      PHONE_COOLDOWN_BACKOFF_SEC.length - 1,
      Math.max(0, this.phoneAlertsInEpisode - 1)
    );
    return PHONE_COOLDOWN_BACKOFF_SEC[idx];
  }

  private updateNeutralBaseline(yawDeg: number, pitchDeg: number): void {
    const withinFrontalWindow =
      Math.abs(yawDeg) <= CALIBRATION_ACCEPT_YAW_DEG &&
      pitchDeg >= CALIBRATION_ACCEPT_PITCH_MIN_DEG &&
      pitchDeg <= CALIBRATION_ACCEPT_PITCH_MAX_DEG;

    const gazeFrontal =
      (this.smoothedEyeLookDown === null || this.smoothedEyeLookDown <= 0.55) &&
      (this.smoothedEyeLookSide === null || this.smoothedEyeLookSide <= 0.55);

    if (!withinFrontalWindow || !gazeFrontal) {
      return;
    }

    if (this.calibrationSamples < CALIBRATION_WARMUP_SAMPLES) {
      this.calibrationSamples += 1;
      this.calibrationSumYaw += yawDeg;
      this.calibrationSumPitch += pitchDeg;
      this.baselineYaw = clamp(
        this.calibrationSumYaw / this.calibrationSamples,
        BASELINE_YAW_MIN_DEG,
        BASELINE_YAW_MAX_DEG
      );
      this.baselinePitch = clamp(
        this.calibrationSumPitch / this.calibrationSamples,
        BASELINE_PITCH_MIN_DEG,
        BASELINE_PITCH_MAX_DEG
      );
    } else {
      this.baselineYaw = clamp(
        this.baselineYaw + CALIBRATION_SLOW_ALPHA * (yawDeg - this.baselineYaw),
        BASELINE_YAW_MIN_DEG,
        BASELINE_YAW_MAX_DEG
      );
      this.baselinePitch = clamp(
        this.baselinePitch + CALIBRATION_SLOW_ALPHA * (pitchDeg - this.baselinePitch),
        BASELINE_PITCH_MIN_DEG,
        BASELINE_PITCH_MAX_DEG
      );
    }
  }

  public update(obs: FocusGuardObservation): FocusGuardStepResult {
    const timestampMs = obs.timestampMs;
    let dtSec = 0;
    if (this.lastTimestampMs !== null && timestampMs > this.lastTimestampMs) {
      dtSec = Math.min((timestampMs - this.lastTimestampMs) / 1000, this.maxDeltaSec);
    }
    if (this.lastTimestampMs === null || timestampMs > this.lastTimestampMs) {
      this.lastTimestampMs = timestampMs;
    }

    // 1. Update person presence + face EMA head pose & eye gaze FIRST so phone fusion sees current gaze
    if (obs.hasPerson !== undefined) {
      this.lastHasPerson = obs.hasPerson;
    }

    if (obs.hasFace) {
      this.consecutiveNoFaceFrames = 0;
      if (
        obs.yawDeg !== undefined &&
        obs.pitchDeg !== undefined &&
        Number.isFinite(obs.yawDeg) &&
        Number.isFinite(obs.pitchDeg)
      ) {
        if (this.smoothedYaw === null || this.smoothedPitch === null) {
          this.smoothedYaw = obs.yawDeg;
          this.smoothedPitch = obs.pitchDeg;
        } else {
          this.smoothedYaw =
            this.emaAlpha * obs.yawDeg + (1 - this.emaAlpha) * this.smoothedYaw;
          this.smoothedPitch =
            this.emaAlpha * obs.pitchDeg + (1 - this.emaAlpha) * this.smoothedPitch;
        }
      }

      if (obs.eyeLookDown !== undefined && Number.isFinite(obs.eyeLookDown)) {
        const clampedDown = clamp(obs.eyeLookDown, 0, 1);
        this.smoothedEyeLookDown =
          this.smoothedEyeLookDown === null
            ? clampedDown
            : this.emaAlpha * clampedDown + (1 - this.emaAlpha) * this.smoothedEyeLookDown;
      }
      if (obs.eyeLookSide !== undefined && Number.isFinite(obs.eyeLookSide)) {
        const clampedSide = clamp(obs.eyeLookSide, 0, 1);
        this.smoothedEyeLookSide =
          this.smoothedEyeLookSide === null
            ? clampedSide
            : this.emaAlpha * clampedSide + (1 - this.emaAlpha) * this.smoothedEyeLookSide;
      }
    } else {
      this.consecutiveNoFaceFrames += 1;
      if (this.consecutiveNoFaceFrames >= this.awayEmptyChairFrames) {
        this.smoothedYaw = null;
        this.smoothedPitch = null;
        this.smoothedEyeLookDown = null;
        this.smoothedEyeLookSide = null;
      }
    }

    const hasFacePose = obs.hasFace && this.smoothedYaw !== null && this.smoothedPitch !== null;
    const deltaYaw = hasFacePose ? (this.smoothedYaw as number) - this.baselineYaw : 0;
    const deltaPitch = hasFacePose ? (this.smoothedPitch as number) - this.baselinePitch : 0;

    // Gaze/posture signals that corroborate phone usage
    const hasPhoneGazePosture =
      (hasFacePose &&
        (deltaPitch >= 11 ||
          Math.abs(deltaYaw) >= 16 ||
          (this.smoothedEyeLookDown !== null && this.smoothedEyeLookDown >= 0.5))) ||
      (!obs.hasFace && this.lastHasPerson === true);

    const isSteadilyFrontalOnScreen =
      hasFacePose &&
      Math.abs(deltaYaw) < 12 &&
      deltaPitch < 10 &&
      (this.smoothedEyeLookDown === null || this.smoothedEyeLookDown < 0.42);

    // 2. Multi-signal gaze-aware phone filter + stationary desk object rejection + 4-sample window
    const hasObjectSample =
      obs.hasPhone !== undefined ||
      obs.phoneScore !== undefined ||
      obs.phoneAreaRatio !== undefined;

    let phoneSampleValid = false;
    if (this.phoneDetectionEnabled && hasObjectSample) {
      const score = obs.phoneScore ?? 0;
      const areaRatio = obs.phoneAreaRatio ?? 0;
      const aspectRatio = obs.phoneAspectRatio ?? 1;
      const topWallClutter =
        obs.phoneCenterY !== undefined &&
        obs.phoneCenterY < PHONE_TOP_WALL_MAX_Y &&
        score < PHONE_TOP_WALL_OVERRIDE_SCORE;

      const geometryOk =
        obs.hasPhone === true &&
        areaRatio >= this.phoneAreaRatioThreshold &&
        areaRatio <= this.phoneMaxAreaRatio &&
        aspectRatio <= this.phoneMaxAspectRatio &&
        !topWallClutter;

      // Track completely frozen (<0.52 confidence) background/desk objects while gaze stays steadily frontal
      if (
        geometryOk &&
        score < PHONE_HIGH_CONFIDENCE_SCORE &&
        obs.phoneCenterX !== undefined &&
        obs.phoneCenterY !== undefined
      ) {
        if (hasPhoneGazePosture) {
          // User actively looked down/sideways at it -> clear stationary suppression immediately
          this.stationaryPhone = null;
        } else if (isSteadilyFrontalOnScreen) {
          const prev = this.stationaryPhone;
          if (
            prev &&
            Math.hypot(obs.phoneCenterX - prev.cx, obs.phoneCenterY - prev.cy) <
              PHONE_STATIONARY_CENTER_EPS &&
            Math.abs(areaRatio - prev.area) < PHONE_STATIONARY_AREA_EPS
          ) {
            prev.count += 1;
            prev.misses = 0;
          } else {
            this.stationaryPhone = {
              cx: obs.phoneCenterX,
              cy: obs.phoneCenterY,
              area: areaRatio,
              count: 1,
              misses: 0,
            };
          }
        } else if (
          this.stationaryPhone &&
          (Math.hypot(
            obs.phoneCenterX - this.stationaryPhone.cx,
            obs.phoneCenterY - this.stationaryPhone.cy
          ) >= PHONE_STATIONARY_CENTER_EPS ||
            Math.abs(areaRatio - this.stationaryPhone.area) >= PHONE_STATIONARY_AREA_EPS)
        ) {
          this.stationaryPhone = null;
        }
      } else if (!geometryOk && this.stationaryPhone) {
        this.stationaryPhone.misses += 1;
        if (this.stationaryPhone.misses >= 3) {
          this.stationaryPhone = null;
        }
      } else if (hasPhoneGazePosture) {
        this.stationaryPhone = null;
      }

      const suppressedAsStationary =
        score < PHONE_HIGH_CONFIDENCE_SCORE &&
        this.stationaryPhone !== null &&
        this.stationaryPhone.count >= PHONE_STATIONARY_SUPPRESS_SAMPLES &&
        !hasPhoneGazePosture;

      const nearPersonOk =
        this.lastHasPerson !== true || obs.phoneNearPerson !== false;

      // Hands tracked but none on the box -> it is lying somewhere / part of clothing.
      const handsSayNotHeld = obs.phoneNearHand === false && obs.phoneNearFace !== true;
      const heldOrAtFace = obs.phoneNearHand === true || obs.phoneNearFace === true;

      const standaloneStrongHit =
        geometryOk &&
        !suppressedAsStationary &&
        score >= this.phoneScoreThreshold &&
        (!handsSayNotHeld || score >= PHONE_NOT_HELD_MIN_SCORE) &&
        (nearPersonOk || score >= PHONE_HIGH_CONFIDENCE_SCORE);

      const gazeCorroboratedHit =
        geometryOk &&
        !suppressedAsStationary &&
        score >= this.phoneGazeScoreThreshold &&
        (hasPhoneGazePosture || heldOrAtFace) &&
        !handsSayNotHeld &&
        nearPersonOk;

      const isValidHit = standaloneStrongHit || gazeCorroboratedHit;
      phoneSampleValid = isValidHit;
      const strongHeld =
        standaloneStrongHit && score >= PHONE_STRONG_CONSECUTIVE_SCORE && heldOrAtFace;

      this.phoneWindow.push({ valid: isValidHit, strongHeld, timestampMs });
      if (this.phoneWindow.length > this.phoneWindowSize) {
        this.phoneWindow.shift();
      }
    }

    // 3. Classify instantaneous distraction with priority: phone > away > looking_away
    const validEntries = this.phoneWindow.filter((entry) => entry.valid);
    const validPhoneHits = validEntries.length;
    const validSpanSec =
      validPhoneHits >= 2
        ? (validEntries[validPhoneHits - 1].timestampMs - validEntries[0].timestampMs) / 1000
        : 0;
    const len = this.phoneWindow.length;
    const twoConsecutiveStrong =
      len >= 2 &&
      this.phoneWindow[len - 1].strongHeld &&
      this.phoneWindow[len - 2].strongHeld;
    // Already-confirmed episodes stay confirmed on hit count alone (occlusion tolerance).
    const alreadyOnPhone = this.activeReason === 'phone' && this.phoneSec > 0;
    const phoneConfirmed =
      this.phoneDetectionEnabled &&
      ((validPhoneHits >= this.phoneMinHits &&
        (alreadyOnPhone || validSpanSec + FLOAT_TOLERANCE >= this.phoneMinSpanSec)) ||
        twoConsecutiveStrong);

    // Distinguish empty chair (`away`) from seated desk note-taking (`looking_away` when headDownMonitoringEnabled)
    const awayDetected =
      this.awayDetectionEnabled &&
      !obs.hasFace &&
      ((this.lastHasPerson === false &&
        this.consecutiveNoFaceFrames >= this.awayEmptyChairFrames) ||
        (this.lastHasPerson === null &&
          this.consecutiveNoFaceFrames >= this.awayUnknownPersonFrames));

    // Mandatory head-down protection: seated person leaning over paper/book is focused unless headDownMonitoringEnabled
    const seatedNoFaceLookingAway =
      this.lookingAwayEnabled &&
      this.headDownMonitoringEnabled &&
      !obs.hasFace &&
      this.lastHasPerson === true &&
      this.consecutiveNoFaceFrames >= this.seatedNoFaceFrames;

    let faceLookingAway = false;
    if (this.lookingAwayEnabled && hasFacePose) {
      const headOutsideBounds =
        Math.abs(deltaYaw) > this.yawLimitDeg ||
        deltaPitch < this.pitchUpLimitDeg ||
        (this.headDownMonitoringEnabled && deltaPitch > this.pitchDownLimitDeg);
      const hardSidewaysGaze =
        this.smoothedEyeLookSide !== null &&
        this.smoothedEyeLookSide > this.eyeLookSideLimit;
      // Mandatory head-down protection: eyes-down + head-down NEVER fires unless headDownMonitoringEnabled is true
      const eyesAndHeadDown =
        this.headDownMonitoringEnabled &&
        this.eyesDownCountsAsLookingAway &&
        this.smoothedEyeLookDown !== null &&
        this.smoothedEyeLookDown > this.eyeLookDownLimit &&
        deltaPitch > this.eyeDownHeadPitchLimitDeg;

      faceLookingAway = headOutsideBounds || hardSidewaysGaze || eyesAndHeadDown;
    }

    let instantaneousReason: DistractionReason | null = null;
    if (phoneConfirmed) {
      instantaneousReason = 'phone';
    } else if (awayDetected) {
      instantaneousReason = 'away';
    } else if (seatedNoFaceLookingAway || faceLookingAway) {
      instantaneousReason = 'looking_away';
    }

    // Calibrate neutral posture baseline only while genuinely frontal & focused
    if (instantaneousReason === null && hasFacePose) {
      this.updateNeutralBaseline(
        this.smoothedYaw as number,
        this.smoothedPitch as number
      );
    }

    // 4. Accumulate independent phone (15s) vs generic (90s) timers + 5-min away auto-pause
    let triggerAlert: FocusGuardAlert | null = null;
    let shouldAutoPause = false;

    if (instantaneousReason === 'phone') {
      this.steadyFocusSec = 0;
      this.phoneRecoverySec = 0;
      this.phoneSec += dtSec;
      this.activeReason = 'phone';
      this.continuousAwaySec = 0;
      this.autoPauseEmitted = false;

      if (this.phoneSec + FLOAT_TOLERANCE >= this.phoneThresholdSec) {
        const requiredCooldown = this.getRequiredPhoneCooldownSec();
        const cooldownElapsed =
          this.lastPhoneAlertTimestampMs === null ||
          (timestampMs - this.lastPhoneAlertTimestampMs) / 1000 + FLOAT_TOLERANCE >=
            requiredCooldown;
        if (cooldownElapsed) {
          this.phoneAlertsInEpisode += 1;
          this.lastPhoneAlertTimestampMs = timestampMs;
          triggerAlert = {
            reason: 'phone',
            distractedSec: this.phoneSec,
            timestampMs,
            alertCount: this.phoneAlertsInEpisode,
          };
        }
      }
    } else if (instantaneousReason !== null) {
      // Non-phone distraction (`away` or `looking_away`)
      this.steadyFocusSec = 0;
      this.genericDistractedSec += dtSec;
      this.activeReason = instantaneousReason;

      // Reset phone timer after 2.5s without phone
      this.phoneRecoverySec += dtSec;
      if (this.phoneRecoverySec + FLOAT_TOLERANCE >= this.recoveryHoldSec) {
        this.phoneSec = 0;
        this.lastPhoneAlertTimestampMs = null;
        this.phoneAlertsInEpisode = 0;
      }

      if (instantaneousReason === 'away') {
        this.continuousAwaySec += dtSec;
        if (
          !this.autoPauseEmitted &&
          this.continuousAwaySec + FLOAT_TOLERANCE >= this.awayAutoPauseSec
        ) {
          this.autoPauseEmitted = true;
          shouldAutoPause = true;
        }
      } else {
        this.continuousAwaySec = 0;
        this.autoPauseEmitted = false;
      }

      if (
        !shouldAutoPause &&
        this.genericDistractedSec + FLOAT_TOLERANCE >= this.thresholdSec
      ) {
        const requiredCooldown = this.getRequiredGenericCooldownSec();
        const cooldownElapsed =
          this.lastGenericAlertTimestampMs === null ||
          (timestampMs - this.lastGenericAlertTimestampMs) / 1000 + FLOAT_TOLERANCE >=
            requiredCooldown;

        if (cooldownElapsed) {
          this.genericAlertsInEpisode += 1;
          this.lastGenericAlertTimestampMs = timestampMs;
          triggerAlert = {
            reason: instantaneousReason,
            distractedSec: this.genericDistractedSec,
            timestampMs,
            alertCount: this.genericAlertsInEpisode,
          };
        }
      }
    } else {
      // Steadily focused -> hysteresis recovery (2.5s) resets both phone & generic timers
      this.steadyFocusSec += dtSec;
      this.phoneRecoverySec += dtSec;
      if (this.steadyFocusSec + FLOAT_TOLERANCE >= this.recoveryHoldSec) {
        this.genericDistractedSec = 0;
        this.phoneSec = 0;
        this.continuousAwaySec = 0;
        this.activeReason = null;
        this.lastGenericAlertTimestampMs = null;
        this.genericAlertsInEpisode = 0;
        this.lastPhoneAlertTimestampMs = null;
        this.phoneAlertsInEpisode = 0;
        this.autoPauseEmitted = false;
      }
    }

    const reportedDistractedSec =
      instantaneousReason === 'phone' || this.activeReason === 'phone'
        ? this.phoneSec
        : this.genericDistractedSec;

    return {
      isDistracted: instantaneousReason !== null,
      reason: instantaneousReason,
      distractedSec: reportedDistractedSec,
      phoneSec: this.phoneSec,
      steadyFocusSec: this.steadyFocusSec,
      continuousAwaySec: this.continuousAwaySec,
      smoothedYawDeg: this.smoothedYaw,
      smoothedPitchDeg: this.smoothedPitch,
      baselineYawDeg: this.baselineYaw,
      baselinePitchDeg: this.baselinePitch,
      smoothedEyeLookDown: this.smoothedEyeLookDown,
      smoothedEyeLookSide: this.smoothedEyeLookSide,
      triggerAlert,
      shouldAutoPause,
      phoneSampleValid,
    };
  }
}

export function getDistractionCopy(
  reason: DistractionReason,
  distractedSec: number,
  lang: AppLanguage = 'vi'
): { title: string; body: string; shortLabel: string } {
  const sec = Math.max(1, Math.round(distractedSec));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;

  if (lang === 'en') {
    const durationText =
      mins > 0 ? (rem > 0 ? `${mins}m ${rem}s` : `${mins}m`) : `${sec}s`;
    switch (reason) {
      case 'phone':
        return {
          title: 'Set your phone aside',
          body: `Phone detected for about ${durationText}. Let’s get back to your focus session!`,
          shortLabel: 'Phone detected',
        };
      case 'away':
        return {
          title: 'Come back to your desk',
          body: `You’ve been away from your desk for about ${durationText}. Ready to continue?`,
          shortLabel: 'Away from desk',
        };
      case 'looking_away':
        return {
          title: 'Back to your screen',
          body: `You’ve been looking away for about ${durationText}. Let’s jump back in!`,
          shortLabel: 'Looking away',
        };
    }
  }

  const durationText =
    mins > 0 ? (rem > 0 ? `${mins} phút ${rem} giây` : `${mins} phút`) : `${sec} giây`;

  switch (reason) {
    case 'phone':
      return {
        title: 'Đặt điện thoại xuống nhé',
        body: `Bạn đã cầm điện thoại khoảng ${durationText}. Quay lại phiên tập trung nào!`,
        shortLabel: 'Đang dùng điện thoại',
      };
    case 'away':
      return {
        title: 'Quay lại bàn học thôi',
        body: `Bạn đã rời khỏi chỗ ngồi khoảng ${durationText}. Tiếp tục phiên tập trung nhé!`,
        shortLabel: 'Rời khỏi chỗ ngồi',
      };
    case 'looking_away':
      return {
        title: 'Tập trung lại màn hình nhé',
        body: `Bạn đã nhìn ra chỗ khác khoảng ${durationText}. Quay lại việc đang làm nào!`,
        shortLabel: 'Đang nhìn ra ngoài',
      };
  }
}

/**
 * Initializes on-device MediaPipe FaceLandmarker + ObjectDetector from local `./ml/*` assets,
 * automatically falling back from GPU to CPU delegate if WebGL/GPU initialization fails.
 */
export async function createMediaPipeDetectors(
  paths: Partial<typeof DEFAULT_ML_PATHS> = {}
): Promise<MediaPipeDetectors> {
  const {
    FilesetResolver,
    FaceLandmarker: FaceLandmarkerCtor,
    ObjectDetector: ObjectDetectorCtor,
  } = await import('@mediapipe/tasks-vision');

  const wasmBasePath = paths.wasmBasePath ?? DEFAULT_ML_PATHS.wasmBasePath;
  const faceModelPath =
    paths.faceLandmarkerModelPath ?? DEFAULT_ML_PATHS.faceLandmarkerModelPath;
  const objectModelPath =
    paths.objectDetectorModelPath ?? DEFAULT_ML_PATHS.objectDetectorModelPath;

  const fileset = await FilesetResolver.forVisionTasks(wasmBasePath);

  let faceDelegate: 'GPU' | 'CPU' = 'GPU';
  let faceLandmarker: FaceLandmarker;
  const faceCommon = {
    runningMode: 'VIDEO' as const,
    numFaces: 1,
    outputFacialTransformationMatrixes: true,
    outputFaceBlendshapes: true,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  };
  try {
    faceLandmarker = await FaceLandmarkerCtor.createFromOptions(fileset, {
      ...faceCommon,
      baseOptions: { modelAssetPath: faceModelPath, delegate: 'GPU' },
    });
  } catch {
    faceDelegate = 'CPU';
    faceLandmarker = await FaceLandmarkerCtor.createFromOptions(fileset, {
      ...faceCommon,
      baseOptions: { modelAssetPath: faceModelPath, delegate: 'CPU' },
    });
  }

  let objectDelegate: 'GPU' | 'CPU' = 'GPU';
  let objectDetector: ObjectDetector;
  const objectCommon = {
    runningMode: 'VIDEO' as const,
    scoreThreshold: 0.22,
    maxResults: 8,
    categoryAllowlist: ['cell phone', 'person'],
  };
  try {
    objectDetector = await ObjectDetectorCtor.createFromOptions(fileset, {
      ...objectCommon,
      baseOptions: { modelAssetPath: objectModelPath, delegate: 'GPU' },
    });
  } catch {
    objectDelegate = 'CPU';
    try {
      objectDetector = await ObjectDetectorCtor.createFromOptions(fileset, {
        ...objectCommon,
        baseOptions: { modelAssetPath: objectModelPath, delegate: 'CPU' },
      });
    } catch (err) {
      try {
        faceLandmarker.close();
      } catch {
        // Ignore cleanup failure
      }
      throw err;
    }
  }

  return {
    faceLandmarker,
    objectDetector,
    delegate: {
      face: faceDelegate,
      object: objectDelegate,
    },
    close: () => {
      try {
        faceLandmarker.close();
      } catch {
        // Ignore
      }
      try {
        objectDetector.close();
      } catch {
        // Ignore
      }
    },
  };
}
