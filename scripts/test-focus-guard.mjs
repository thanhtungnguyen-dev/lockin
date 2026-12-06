import assert from 'node:assert/strict';
import {
  extractEyeGazeMetrics,
  extractHeadPoseDegrees,
  FocusGuardTracker,
  getDistractionCopy,
  parseObjectDetections,
} from '../src/lib/focus-guard.ts';
import { countTodayCompletedSessions } from '../src/lib/focus.ts';

const DEG_TO_RAD = Math.PI / 180;

/**
 * Builds a 4x4 column-major matrix for R = Rz(roll) * Ry(yaw) * Rx(pitch),
 * optionally scaled by `scale` and translated by `(tx, ty, tz)`.
 */
function buildColumnMajorTransform(yawDeg, pitchDeg, rollDeg, scale = 1, tx = 0, ty = 0, tz = -50) {
  const cy = Math.cos(yawDeg * DEG_TO_RAD);
  const sy = Math.sin(yawDeg * DEG_TO_RAD);
  const cx = Math.cos(pitchDeg * DEG_TO_RAD);
  const sx = Math.sin(pitchDeg * DEG_TO_RAD);
  const cz = Math.cos(rollDeg * DEG_TO_RAD);
  const sz = Math.sin(rollDeg * DEG_TO_RAD);

  const r00 = cz * cy;
  const r10 = sz * cy;
  const r20 = -sy;

  const r01 = cz * sy * sx - sz * cx;
  const r11 = sz * sy * sx + cz * cx;
  const r21 = cy * sx;

  const r02 = cz * sy * cx + sz * sx;
  const r12 = sz * sy * cx - cz * sx;
  const r22 = cy * cx;

  return new Float32Array([
    r00 * scale, r10 * scale, r20 * scale, 0,
    r01 * scale, r11 * scale, r21 * scale, 0,
    r02 * scale, r12 * scale, r22 * scale, 0,
    tx,          ty,          tz,          1,
  ]);
}

function assertApprox(actual, expected, tol = 1e-3, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected} ± ${tol}, got ${actual}`
  );
}

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

// ---------------------------------------------------------------------------
// 1. Head Pose Euler Math Tests (column-major 4x4 matrix)
// ---------------------------------------------------------------------------

test('extractHeadPoseDegrees: identity matrix yields (0, 0, 0)', () => {
  const m = buildColumnMajorTransform(0, 0, 0);
  const pose = extractHeadPoseDegrees(m);
  assertApprox(pose.yaw, 0, 1e-6, 'yaw');
  assertApprox(pose.pitch, 0, 1e-6, 'pitch');
  assertApprox(pose.roll, 0, 1e-6, 'roll');
});

test('extractHeadPoseDegrees: pure yaw (+35° and -42°)', () => {
  const pos = extractHeadPoseDegrees(buildColumnMajorTransform(35, 0, 0));
  assertApprox(pos.yaw, 35, 1e-4, 'pos yaw');
  assertApprox(pos.pitch, 0, 1e-4, 'pos pitch');
  assertApprox(pos.roll, 0, 1e-4, 'pos roll');

  const neg = extractHeadPoseDegrees(buildColumnMajorTransform(-42, 0, 0));
  assertApprox(neg.yaw, -42, 1e-4, 'neg yaw');
  assertApprox(neg.pitch, 0, 1e-4, 'neg pitch');
  assertApprox(neg.roll, 0, 1e-4, 'neg roll');
});

test('extractHeadPoseDegrees: pure pitch (+38° down, -28° up)', () => {
  const down = extractHeadPoseDegrees(buildColumnMajorTransform(0, 38, 0));
  assertApprox(down.yaw, 0, 1e-4, 'down yaw');
  assertApprox(down.pitch, 38, 1e-4, 'down pitch');
  assertApprox(down.roll, 0, 1e-4, 'down roll');

  const up = extractHeadPoseDegrees(buildColumnMajorTransform(0, -28, 0));
  assertApprox(up.yaw, 0, 1e-4, 'up yaw');
  assertApprox(up.pitch, -28, 1e-4, 'up pitch');
  assertApprox(up.roll, 0, 1e-4, 'up roll');
});

test('extractHeadPoseDegrees: pure roll (+22° and -18°)', () => {
  const pos = extractHeadPoseDegrees(buildColumnMajorTransform(0, 0, 22));
  assertApprox(pos.roll, 22, 1e-4, 'pos roll');
  assertApprox(pos.yaw, 0, 1e-4, 'pos yaw');
  assertApprox(pos.pitch, 0, 1e-4, 'pos pitch');

  const neg = extractHeadPoseDegrees(buildColumnMajorTransform(0, 0, -18));
  assertApprox(neg.roll, -18, 1e-4, 'neg roll');
});

test('extractHeadPoseDegrees: combined 3D rotation + uniform scale + translation', () => {
  const m = buildColumnMajorTransform(-31.5, 24.25, 14.75, 2.35, 12, -8, -60);
  const pose = extractHeadPoseDegrees(m);
  assertApprox(pose.yaw, -31.5, 1e-3, 'combined yaw');
  assertApprox(pose.pitch, 24.25, 1e-3, 'combined pitch');
  assertApprox(pose.roll, 14.75, 1e-3, 'combined roll');
});

test('extractHeadPoseDegrees: invalid / degenerate matrices safely return zeros', () => {
  assert.deepEqual(extractHeadPoseDegrees([]), { yaw: 0, pitch: 0, roll: 0 });
  assert.deepEqual(extractHeadPoseDegrees(new Array(16).fill(0)), { yaw: 0, pitch: 0, roll: 0 });
  const withNaN = buildColumnMajorTransform(10, 10, 10);
  withNaN[0] = Number.NaN;
  assert.deepEqual(extractHeadPoseDegrees(withNaN), { yaw: 0, pitch: 0, roll: 0 });
});

// ---------------------------------------------------------------------------
// 2. Eye Gaze & Multi-Signal Object Detection Parsing Tests
// ---------------------------------------------------------------------------

test('extractEyeGazeMetrics: computes binocular eyeLookDown and eyeLookSide from ARKit blendshapes', () => {
  const gaze = extractEyeGazeMetrics([
    {
      headIndex: 0,
      headName: '',
      categories: [
        { categoryName: 'eyeLookDownLeft', score: 0.74, index: 0, displayName: '' },
        { categoryName: 'eyeLookDownRight', score: 0.70, index: 1, displayName: '' },
        { categoryName: 'eyeLookOutLeft', score: 0.80, index: 2, displayName: '' },
        { categoryName: 'eyeLookInRight', score: 0.72, index: 3, displayName: '' },
        { categoryName: 'eyeLookOutRight', score: 0.05, index: 4, displayName: '' },
        { categoryName: 'eyeLookInLeft', score: 0.05, index: 5, displayName: '' },
      ],
    },
  ]);
  assert.ok(gaze !== null);
  assertApprox(gaze.eyeLookDown, 0.72, 1e-6, 'eyeLookDown');
  assertApprox(gaze.eyeLookSide, 0.76, 1e-6, 'eyeLookSide');
});

test('parseObjectDetections: extracts person, near-person phone & rejects wall clutter / giant / skinny boxes', () => {
  const parsed = parseObjectDetections(
    [
      {
        categories: [{ categoryName: 'person', score: 0.88, index: 0, displayName: '' }],
        boundingBox: { originX: 120, originY: 80, width: 320, height: 390, angle: 0 },
        keypoints: [],
      },
      {
        // tiny spurious 10x10 phone -> areaRatio 0.00032 < 0.004
        categories: [{ categoryName: 'cell phone', score: 0.91, index: 67, displayName: '' }],
        boundingBox: { originX: 250, originY: 250, width: 10, height: 10, angle: 0 },
        keypoints: [],
      },
      {
        // top-edge background wall clutter (centerY = 0.08 < 0.14, score 0.48 < 0.55)
        categories: [{ categoryName: 'cell phone', score: 0.48, index: 67, displayName: '' }],
        boundingBox: { originX: 20, originY: 10, width: 60, height: 60, angle: 0 },
        keypoints: [],
      },
      {
        // huge 500x400 monitor false positive -> areaRatio 0.65 > 0.38
        categories: [{ categoryName: 'cell phone', score: 0.95, index: 67, displayName: '' }],
        boundingBox: { originX: 0, originY: 0, width: 500, height: 400, angle: 0 },
        keypoints: [],
      },
      {
        // absurdly skinny 20x160 bar -> aspect 8.0 > 3.8
        categories: [{ categoryName: 'cell phone', score: 0.92, index: 67, displayName: '' }],
        boundingBox: { originX: 200, originY: 100, width: 20, height: 160, angle: 0 },
        keypoints: [],
      },
      {
        // real phone near person 80x140 -> areaRatio 0.0364, aspect 1.75
        categories: [{ categoryName: 'cell phone', score: 0.67, index: 67, displayName: '' }],
        boundingBox: { originX: 250, originY: 220, width: 80, height: 140, angle: 0 },
        keypoints: [],
      },
    ],
    640,
    480
  );
  assert.equal(parsed.hasPerson, true);
  assert.equal(parsed.hasPhone, true);
  assert.equal(parsed.phoneNearPerson, true);
  assertApprox(parsed.phoneScore, 0.67, 1e-6, 'qualified phone score');
  assertApprox(parsed.phoneAreaRatio, (80 * 140) / (640 * 480), 1e-6, 'qualified phone area');
  assertApprox(parsed.phoneAspectRatio, 140 / 80, 1e-6, 'qualified phone aspect');
  assertApprox(parsed.phoneCenterX, (250 + 40) / 640, 1e-4, 'phoneCenterX');
  assertApprox(parsed.phoneCenterY, (220 + 70) / 480, 1e-4, 'phoneCenterY');
});

// ---------------------------------------------------------------------------
// 3. Dedicated 15s Phone Threshold & Multi-Signal Gaze Fusion Tests
// ---------------------------------------------------------------------------

test('phone 15s vs generic 90s split: sustained phone triggers at 15s with 30s -> 60s -> 90s backoff', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90, phoneThresholdSec: 15 });

  // Single-frame phone noise must NEVER confirm
  let step = tracker.update({
    timestampMs: 0,
    hasFace: true,
    yawDeg: 0,
    pitchDeg: 5,
    hasPerson: true,
    hasPhone: true,
    phoneScore: 0.72,
    phoneAreaRatio: 0.025,
    phoneCenterX: 0.5,
    phoneCenterY: 0.6,
    phoneNearPerson: true,
  });
  assert.equal(step.isDistracted, false, '1st phone hit should not confirm yet');

  // Cleared by non-phone frames
  for (let i = 1; i <= 3; i++) {
    step = tracker.update({
      timestampMs: i * 1000,
      hasFace: true,
      yawDeg: 0,
      pitchDeg: 5,
      hasPerson: true,
      hasPhone: false,
      phoneScore: 0,
      phoneAreaRatio: 0,
    });
    assert.equal(step.isDistracted, false);
  }

  // Sustained strong phone detection starting at t = 10s (every 500ms at 2 Hz adaptive rate)
  // Expected alerts: #1 at ~25.5s (15s phoneSec), #2 at +30s (~55.5s), #3 at +60s (~115.5s), #4 at +90s (~205.5s)
  const alerts = [];
  for (let tick = 0; tick <= 410; tick++) {
    const t = 10_000 + tick * 500;
    step = tracker.update({
      timestampMs: t,
      hasFace: true,
      yawDeg: 3,
      pitchDeg: 14,
      hasPerson: true,
      hasPhone: true,
      phoneScore: 0.65,
      phoneAreaRatio: 0.03,
      phoneCenterX: 0.48 + (tick % 3) * 0.02,
      phoneCenterY: 0.62,
      phoneNearPerson: true,
    });
    if (step.triggerAlert) alerts.push(step.triggerAlert);
  }

  assert.equal(alerts.length, 4, `expected 4 alerts (15s, +30s, +60s, +90s), got ${alerts.length}`);
  assert.equal(alerts[0].reason, 'phone');
  assert.ok(alerts[0].distractedSec >= 15 && alerts[0].distractedSec < 17, '1st phone alert fires right at 15s');
  assertApprox((alerts[1].timestampMs - alerts[0].timestampMs) / 1000, 30, 1.0, '2nd alert after +30s');
  assertApprox((alerts[2].timestampMs - alerts[1].timestampMs) / 1000, 60, 1.0, '3rd alert after +60s');
  assertApprox((alerts[3].timestampMs - alerts[2].timestampMs) / 1000, 90, 1.0, '4th alert after +90s');

  // Putting phone away for 2.5s resets phoneSec & backoff cleanly
  const afterMs = 10_000 + 411 * 500;
  for (let tick = 0; tick < 8; tick++) {
    step = tracker.update({
      timestampMs: afterMs + tick * 500,
      hasFace: true,
      yawDeg: 0,
      pitchDeg: 3,
      hasPerson: true,
      hasPhone: false,
      phoneScore: 0,
      phoneAreaRatio: 0,
    });
  }
  assert.equal(step.phoneSec, 0, 'steady focus 2.5s+ resets phoneSec');
  assert.equal(step.reason, null);
});

test('gaze-aware phone fusion: angled/low phone (0.33) + downward gaze confirms & alerts at 15s', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90, phoneThresholdSec: 15 });

  // Calibrate frontal baseline at pitch=2°
  for (let i = 0; i < 10; i++) {
    tracker.update({
      timestampMs: i * 500,
      hasFace: true,
      yawDeg: 0,
      pitchDeg: 2,
      eyeLookDown: 0.15,
      hasPerson: true,
      hasPhone: false,
    });
  }

  // Now look down at angled lap phone (score 0.33 in 0.30..0.49 range, deltaPitch = +15°, eyeLookDown = 0.58)
  const alerts = [];
  for (let tick = 0; tick <= 36; tick++) {
    const step = tracker.update({
      timestampMs: 5000 + tick * 500,
      hasFace: true,
      yawDeg: 4,
      pitchDeg: 17,
      eyeLookDown: 0.58,
      hasPerson: true,
      hasPhone: true,
      phoneScore: 0.33,
      phoneAreaRatio: 0.008,
      phoneCenterX: 0.5 + (tick % 2) * 0.02,
      phoneCenterY: 0.75,
      phoneNearPerson: true,
    });
    if (step.triggerAlert) alerts.push(step.triggerAlert);
  }
  assert.equal(alerts.length, 1, 'gaze-corroborated angled phone should trigger at 15s');
  assert.equal(alerts[0].reason, 'phone');
});

test('gaze-aware phone rejection: medium 0.24..0.41 detections rejected while looking straight at screen', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90, phoneThresholdSec: 15 });

  // Steadily looking straight at screen while medium 0.35 false-positive box appears
  for (let tick = 0; tick <= 50; tick++) {
    const step = tracker.update({
      timestampMs: tick * 500,
      hasFace: true,
      yawDeg: 1,
      pitchDeg: 2,
      eyeLookDown: 0.12,
      hasPerson: true,
      hasPhone: true,
      phoneScore: 0.35, // medium score (< 0.42) while steadily frontal!
      phoneAreaRatio: 0.015,
      phoneCenterX: 0.3 + (tick % 3) * 0.03,
      phoneCenterY: 0.6,
      phoneNearPerson: true,
    });
    assert.equal(step.isDistracted, false, `medium phone score must be rejected while frontal (tick=${tick})`);
    assert.equal(step.phoneSec, 0);
    assert.equal(step.triggerAlert, null);
  }
});

test('stationary desk object suppression: frozen <0.52 phone on desk suppressed while frontal, wakes when looked at', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90, phoneThresholdSec: 15 });

  // Phone lying completely motionless on desk (score 0.48 < 0.52, fixed cx=0.72, cy=0.78, area=0.018)
  // while user stays steadily frontal on monitor -> suppressed once >= 6 samples
  let step;
  for (let tick = 0; tick < 60; tick++) {
    step = tracker.update({
      timestampMs: tick * 500,
      hasFace: true,
      yawDeg: 0,
      pitchDeg: 2,
      eyeLookDown: 0.1,
      hasPerson: true,
      hasPhone: true,
      phoneScore: 0.48,
      phoneAreaRatio: 0.018,
      phoneCenterX: 0.72,
      phoneCenterY: 0.78,
      phoneNearPerson: true,
    });
    assert.equal(step.triggerAlert, null, `stationary desk phone must not alert while user is frontal (tick=${tick})`);
  }
  assert.equal(step.phoneSec, 0, 'stationary phone should recover to 0s once suppressed');

  // Now user looks down at that phone -> stationary suppression clears and alerts after 15s!
  let alert = null;
  for (let tick = 0; tick <= 36; tick++) {
    step = tracker.update({
      timestampMs: 30_000 + tick * 500,
      hasFace: true,
      yawDeg: 5,
      pitchDeg: 18,
      eyeLookDown: 0.62,
      hasPerson: true,
      hasPhone: true,
      phoneScore: 0.48,
      phoneAreaRatio: 0.018,
      phoneCenterX: 0.72,
      phoneCenterY: 0.78,
      phoneNearPerson: true,
    });
    if (step.triggerAlert) alert = step.triggerAlert;
  }
  assert.ok(alert !== null && alert.reason === 'phone', 'looking down at desk phone wakes detection cleanly');
});

test('occlusion tolerance: 1-frame finger occlusion never drops 4-sample confirmation or resets 15s timer', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90, phoneThresholdSec: 15 });
  let alert = null;
  for (let tick = 0; tick <= 34; tick++) {
    // Drop detection every 5th tick (20% occlusion: 4/5 frames have phone -> >= 3 hits in 4-sample window!)
    const occluded = tick > 3 && tick % 5 === 0;
    const step = tracker.update({
      timestampMs: tick * 500,
      hasFace: true,
      yawDeg: 2,
      pitchDeg: 15,
      eyeLookDown: 0.55,
      hasPerson: true,
      hasPhone: !occluded,
      phoneScore: occluded ? 0 : 0.6,
      phoneAreaRatio: occluded ? 0 : 0.025,
      phoneCenterX: 0.5 + (tick % 3) * 0.02,
      phoneCenterY: 0.62,
      phoneNearPerson: true,
    });
    if (tick >= 3) {
      assert.equal(step.reason, 'phone', `1-frame occlusion at tick=${tick} must stay confirmed`);
    }
    if (step.triggerAlert) alert = step.triggerAlert;
  }
  assert.ok(alert !== null && alert.reason === 'phone', '15s phone alert fires despite periodic 1-frame occlusion');
});

// ---------------------------------------------------------------------------
// 4. Generic 90s Distraction, Posture Calibration, Eye Gaze & Auto-Pause Tests
// ---------------------------------------------------------------------------

test('posture calibration: adapts to low laptop cam (+14° pitch) and evaluates deltas relative to baseline', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 10 });

  let step;
  for (let i = 0; i < 12; i++) {
    step = tracker.update({
      timestampMs: i * 500,
      hasFace: true,
      yawDeg: 6,
      pitchDeg: 14,
      eyeLookDown: 0.2,
      eyeLookSide: 0.1,
    });
    assert.equal(step.isDistracted, false);
  }
  assertApprox(step.baselineYawDeg, 6, 0.5, 'calibrated baseline yaw');
  assertApprox(step.baselinePitchDeg, 14, 0.5, 'calibrated baseline pitch');

  // Writing at +38° absolute -> deltaPitch = +24° (<= 34°) => still focused
  for (let i = 0; i < 6; i++) {
    step = tracker.update({
      timestampMs: 6000 + i * 500,
      hasFace: true,
      yawDeg: 6,
      pitchDeg: 38,
      eyeLookDown: 0.4,
      eyeLookSide: 0.1,
    });
    assert.equal(step.isDistracted, false, 'writing relative to calibrated baseline should stay focused');
  }

  // Looking up to -16° absolute -> deltaPitch = -30° (< -24°) => looking_away
  for (let i = 0; i < 8; i++) {
    step = tracker.update({
      timestampMs: 9000 + i * 500,
      hasFace: true,
      yawDeg: 6,
      pitchDeg: -16,
      eyeLookDown: 0.0,
      eyeLookSide: 0.1,
    });
  }
  assert.equal(step.isDistracted, true);
  assert.equal(step.reason, 'looking_away');
});

test('eye gaze: catches hard sideways gaze (> 0.68) ; looking down at tablet/notes stays focused', () => {
  const sideTracker = new FocusGuardTracker({ thresholdSec: 10 });
  let sideAlert = null;
  for (let s = 0; s <= 12; s++) {
    const step = sideTracker.update({
      timestampMs: s * 1000,
      hasFace: true,
      yawDeg: 0,
      pitchDeg: 0,
      eyeLookDown: 0.1,
      eyeLookSide: 0.78,
    });
    if (step.triggerAlert) sideAlert = step.triggerAlert;
  }
  assert.equal(sideAlert?.reason, 'looking_away', 'hard sideways gaze must trigger looking_away');

  const monitorTracker = new FocusGuardTracker({ thresholdSec: 10 });
  for (let s = 0; s <= 15; s++) {
    const step = monitorTracker.update({
      timestampMs: s * 1000,
      hasFace: true,
      yawDeg: 0,
      pitchDeg: 5,
      eyeLookDown: 0.72,
      eyeLookSide: 0.1,
    });
    assert.equal(step.isDistracted, false, 'eyes down with level head reading monitor is focused');
  }

  // Default: eyes-down + head-down is reading a tablet / writing notes -> focused, never looking_away
  const studyTracker = new FocusGuardTracker({ thresholdSec: 10 });
  for (let s = 0; s <= 120; s++) {
    const step = studyTracker.update({
      timestampMs: s * 1000,
      hasFace: true,
      yawDeg: 0,
      pitchDeg: s % 20 < 10 ? 22 : 36, // reading the iPad, then writing in the notebook
      eyeLookDown: 0.75,
      eyeLookSide: 0.1,
    });
    assert.equal(step.isDistracted, false, `looking down at tablet/notes is studying (s=${s})`);
    assert.equal(step.triggerAlert, null);
  }

  // Opt-in legacy rule still works when explicitly enabled alongside headDownMonitoringEnabled
  const lapTracker = new FocusGuardTracker({
    thresholdSec: 10,
    headDownMonitoringEnabled: true,
    eyesDownCountsAsLookingAway: true,
  });
  let lapAlert = null;
  for (let s = 0; s <= 12; s++) {
    const step = lapTracker.update({
      timestampMs: s * 1000,
      hasFace: true,
      yawDeg: 0,
      pitchDeg: 22,
      eyeLookDown: 0.75,
      eyeLookSide: 0.1,
    });
    if (step.triggerAlert) lapAlert = step.triggerAlert;
  }
  assert.equal(lapAlert?.reason, 'looking_away', 'opt-in eyes-down + head-down rule still detects');
});

test('desk-writing vs empty chair: default head-down paper study stays focused; opt-in headDownMonitoringEnabled detects looking_away', () => {
  // Default (headDownMonitoringEnabled: false): seated leaning over paper/book stays focused!
  const defaultTracker = new FocusGuardTracker({ thresholdSec: 90, awayAutoPauseSec: 300 });
  for (let i = 0; i < 20; i++) {
    const step = defaultTracker.update({ timestampMs: i * 500, hasFace: false, hasPerson: true });
    assert.equal(step.isDistracted, false, `default seated paper study frame ${i + 1} must stay focused`);
    assert.equal(step.reason, null);
    assert.equal(step.continuousAwaySec, 0);
  }

  // Opt-in (headDownMonitoringEnabled: true): seated no-face classifies as looking_away after 3s (never away/auto-pause)
  const tracker = new FocusGuardTracker({
    thresholdSec: 90,
    awayAutoPauseSec: 300,
    headDownMonitoringEnabled: true,
  });

  let step;
  for (let i = 0; i < 5; i++) {
    step = tracker.update({ timestampMs: i * 500, hasFace: false, hasPerson: true });
    assert.equal(step.isDistracted, false, `seated no-face frame ${i + 1} still in grace`);
  }

  step = tracker.update({ timestampMs: 2500, hasFace: false, hasPerson: true });
  assert.equal(step.isDistracted, true);
  assert.equal(step.reason, 'looking_away', 'opt-in seated person leaning down is looking_away, not away');
  assert.equal(step.continuousAwaySec, 0);

  tracker.reset();
  step = tracker.update({ timestampMs: 0, hasFace: false, hasPerson: false });
  assert.equal(step.isDistracted, false, 'empty chair frame 1');
  step = tracker.update({ timestampMs: 500, hasFace: false, hasPerson: false });
  assert.equal(step.isDistracted, false, 'empty chair frame 2');
  step = tracker.update({ timestampMs: 1000, hasFace: false, hasPerson: false });
  assert.equal(step.isDistracted, true, 'empty chair frame 3 -> away');
  assert.equal(step.reason, 'away');
});

test('priority: phone > away > looking_away when multiple signals occur', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90, phoneThresholdSec: 15 });

  for (let i = 0; i < 3; i++) {
    tracker.update({
      timestampMs: i * 1000,
      hasFace: false,
      hasPerson: false,
      hasPhone: true,
      phoneScore: 0.75,
      phoneAreaRatio: 0.03,
      phoneCenterX: 0.5 + i * 0.02,
      phoneCenterY: 0.55,
    });
  }
  const step = tracker.getSnapshot();
  assert.equal(step.reason, 'phone', 'phone takes precedence over away');

  const step2 = tracker.update({
    timestampMs: 3000,
    hasFace: true,
    yawDeg: 45,
    pitchDeg: 0,
    hasPerson: true,
    hasPhone: true,
    phoneScore: 0.72,
    phoneAreaRatio: 0.03,
    phoneCenterX: 0.56,
    phoneCenterY: 0.55,
    phoneNearPerson: true,
  });
  assert.equal(step2.reason, 'phone', 'phone takes precedence over looking_away');
});

test('brief 5s glance away does NOT trigger alert and resets cleanly after focusing', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90 });

  for (let s = 0; s <= 5; s++) {
    tracker.update({ timestampMs: s * 1000, hasFace: true, yawDeg: 0, pitchDeg: 5 });
  }
  for (let tick = 1; tick <= 10; tick++) {
    const step = tracker.update({
      timestampMs: 5000 + tick * 500,
      hasFace: true,
      yawDeg: 45,
      pitchDeg: 5,
    });
    assert.equal(step.triggerAlert, null, '5s glance must never trigger alert');
  }
  assert.ok(tracker.getSnapshot().distractedSec > 0 && tracker.getSnapshot().distractedSec <= 5);

  for (let tick = 1; tick <= 10; tick++) {
    tracker.update({
      timestampMs: 10_000 + tick * 500,
      hasFace: true,
      yawDeg: 0,
      pitchDeg: 5,
    });
  }
  assert.equal(tracker.getSnapshot().distractedSec, 0);
  assert.equal(tracker.getSnapshot().reason, null);
});

test('hysteresis: 1-frame focused noise does NOT reset 85s distraction; 3s steady focus DOES reset', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90, recoveryHoldSec: 2.5 });

  for (let s = 0; s <= 87; s++) {
    const step = tracker.update({
      timestampMs: s * 1000,
      hasFace: false,
      hasPerson: false,
    });
    assert.equal(step.triggerAlert, null, `no alert yet at ${s}s`);
  }
  assertApprox(tracker.getSnapshot().distractedSec, 86, 1e-6, 'accumulated 86s');

  const noiseStep = tracker.update({
    timestampMs: 87_500,
    hasFace: true,
    yawDeg: 0,
    pitchDeg: 0,
    hasPerson: true,
  });
  assert.equal(noiseStep.isDistracted, false);
  assertApprox(noiseStep.distractedSec, 86, 1e-6, '1-frame noise must preserve distractedSec');

  let triggered = null;
  for (let tick = 1; tick <= 14; tick++) {
    const step = tracker.update({
      timestampMs: 87_500 + tick * 500,
      hasFace: false,
      hasPerson: false,
    });
    if (step.triggerAlert) triggered = step.triggerAlert;
  }
  assert.ok(triggered !== null, 'distraction should complete 90s after 1-frame noise');
  assert.equal(triggered.reason, 'away');

  const tracker2 = new FocusGuardTracker({ thresholdSec: 90, recoveryHoldSec: 2.5 });
  for (let s = 0; s <= 86; s++) {
    tracker2.update({ timestampMs: s * 1000, hasFace: false, hasPerson: false });
  }
  assert.ok(tracker2.getSnapshot().distractedSec >= 84);

  for (let tick = 1; tick <= 4; tick++) {
    tracker2.update({
      timestampMs: 86_000 + tick * 500,
      hasFace: true,
      yawDeg: 2,
      pitchDeg: 5,
      hasPerson: true,
    });
  }
  assert.ok(tracker2.getSnapshot().distractedSec >= 84, '2.0s focus not enough to reset');

  tracker2.update({ timestampMs: 88_500, hasFace: true, yawDeg: 2, pitchDeg: 5, hasPerson: true });
  tracker2.update({ timestampMs: 89_000, hasFace: true, yawDeg: 2, pitchDeg: 5, hasPerson: true });
  assert.equal(tracker2.getSnapshot().distractedSec, 0, '3s steady focus must reset distractedSec');
  assert.equal(tracker2.getSnapshot().reason, null);
});

test('progressive backoff: generic looking_away follows 90s -> +120s (210s) -> +180s (390s) and resets on focus', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90, recoveryHoldSec: 2.5 });
  const alertTimes = [];

  for (let s = 0; s <= 450; s++) {
    const step = tracker.update({
      timestampMs: s * 1000,
      hasFace: true,
      yawDeg: 45,
      pitchDeg: 0,
      hasPerson: true,
    });
    if (step.triggerAlert) {
      alertTimes.push({ sec: s, count: step.triggerAlert.alertCount });
    }
  }
  assert.deepEqual(
    alertTimes,
    [
      { sec: 90, count: 1 },
      { sec: 210, count: 2 },
      { sec: 390, count: 3 },
    ],
    'progressive backoff must follow 90s -> +120s -> +180s'
  );

  for (let s = 451; s <= 454; s++) {
    tracker.update({
      timestampMs: s * 1000,
      hasFace: true,
      yawDeg: 0,
      pitchDeg: 0,
      hasPerson: true,
    });
  }
  assert.equal(tracker.getSnapshot().distractedSec, 0);

  let nextAlert = null;
  for (let s = 455; s <= 550; s++) {
    const step = tracker.update({
      timestampMs: s * 1000,
      hasFace: true,
      yawDeg: 45,
      pitchDeg: 0,
      hasPerson: true,
    });
    if (step.triggerAlert && nextAlert === null) {
      nextAlert = { sec: s, count: step.triggerAlert.alertCount };
    }
  }
  assert.ok(nextAlert !== null && nextAlert.count === 1, 'alertCount resets to 1 after focus recovery');
});

test('5-minute continuous away emits shouldAutoPause once (stopping fake focus inflation)', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90, awayAutoPauseSec: 300 });
  const alerts = [];
  const autoPauses = [];

  for (let s = 0; s <= 360; s++) {
    const step = tracker.update({
      timestampMs: s * 1000,
      hasFace: false,
      hasPerson: false,
    });
    if (step.triggerAlert) alerts.push(s);
    if (step.shouldAutoPause) autoPauses.push({ sec: s, awaySec: step.continuousAwaySec });
  }

  assert.equal(autoPauses.length, 1, 'shouldAutoPause emits exactly once per away episode');
  assert.ok(autoPauses[0].awaySec >= 300, 'auto-pause triggers at >= 300s continuous away');
  assert.deepEqual(alerts, [91, 211], 'alerts at 90s and +120s before 5-min auto-pause');
});

// ---------------------------------------------------------------------------
// 4b. Face-relative phone geometry: zipper pulls, tablets, phone in hand
// ---------------------------------------------------------------------------

const VW = 640;
const VH = 480;
// Face box (normalized) for a user ~60cm from the webcam: 154 x 173 px
const FACE = { x: 0.38, y: 0.15, w: 0.24, h: 0.36 };
const PERSON = {
  categories: [{ categoryName: 'person', score: 0.9, index: 0, displayName: '' }],
  boundingBox: { originX: 150, originY: 40, width: 340, height: 440, angle: 0 },
  keypoints: [],
};
function phoneDet(score, x, y, w, h) {
  return {
    categories: [{ categoryName: 'cell phone', score, index: 67, displayName: '' }],
    boundingBox: { originX: x, originY: y, width: w, height: h, angle: 0 },
    keypoints: [],
  };
}
/** 21 hand landmarks clustered around a normalized point (a hand gripping something there). */
function handAt(cx, cy) {
  return Array.from({ length: 21 }, (_, i) => ({ x: cx + ((i % 5) - 2) * 0.012, y: cy + (Math.floor(i / 5) - 2) * 0.012 }));
}
function obsFromParsed(parsed, t, face) {
  return {
    timestampMs: t,
    hasFace: true,
    yawDeg: 0,
    pitchDeg: face.pitchDeg,
    eyeLookDown: face.eyeLookDown,
    eyeLookSide: 0.05,
    hasPerson: parsed.hasPerson,
    hasPhone: parsed.hasPhone,
    phoneScore: parsed.phoneScore,
    phoneAreaRatio: parsed.phoneAreaRatio,
    phoneAspectRatio: parsed.phoneAspectRatio,
    phoneCenterX: parsed.phoneCenterX,
    phoneCenterY: parsed.phoneCenterY,
    phoneNearPerson: parsed.phoneNearPerson,
    phoneNearHand: parsed.phoneNearHand,
    phoneNearFace: parsed.phoneNearFace,
  };
}

test('phone geometry: thin zipper pull at chest midline (no hand) is NOT a phone', () => {
  // 14 x 60 px dangling pull right under the chin (chin at y = 0.51 -> 245px)
  const thin = parseObjectDetections([PERSON, phoneDet(0.62, 313, 262, 14, 60)], VW, VH, undefined, undefined, undefined, { faceBox: FACE, hands: [] });
  assert.equal(thin.hasPhone, false);
  assert.equal(thin.rejectedPhone?.reason, 'too_thin');
  assert.ok(thin.rejectedPhone?.box, 'rejected box is kept for the grey preview');

  // Chunkier pull / pendant 40 x 70 on the midline: rejected when hands are tracked and none is on it
  const chunky = parseObjectDetections([PERSON, phoneDet(0.58, 300, 270, 40, 70)], VW, VH, undefined, undefined, undefined, { faceBox: FACE, hands: [] });
  assert.equal(chunky.hasPhone, false);
  assert.equal(chunky.rejectedPhone?.reason, 'torso_no_hand');

  // ... and when hand tracking is off (unknown) unless the detector is very sure (>= 0.7)
  const unknownHands = parseObjectDetections([PERSON, phoneDet(0.58, 300, 270, 40, 70)], VW, VH, undefined, undefined, undefined, { faceBox: FACE });
  assert.equal(unknownHands.hasPhone, false);
  const sure = parseObjectDetections([PERSON, phoneDet(0.78, 300, 270, 40, 70)], VW, VH, undefined, undefined, undefined, { faceBox: FACE });
  assert.equal(sure.hasPhone, true);
});

test('phone geometry: zipper pull for 60s while reading a tablet (eyes + head down) never alerts', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90, phoneThresholdSec: 15 });
  for (let tick = 0; tick <= 120; tick++) {
    // The pull swings a little each frame, exactly what used to defeat the stationary filter
    const parsed = parseObjectDetections(
      [PERSON, phoneDet(0.5 + (tick % 3) * 0.05, 300 + (tick % 4) * 3, 262 + (tick % 2) * 4, tick % 2 ? 16 : 30, 64)],
      VW, VH, undefined, undefined, undefined,
      { faceBox: FACE, hands: tick % 10 < 5 ? [] : undefined }
    );
    const step = tracker.update(obsFromParsed(parsed, tick * 500, { pitchDeg: 18, eyeLookDown: 0.65 }));
    assert.notEqual(step.reason, 'phone', `zipper must not count as phone (tick=${tick})`);
    assert.equal(step.triggerAlert, null);
  }
});

test('phone geometry: iPad / tablet-size box (on the desk or held) is NOT a phone', () => {
  // 260 x 190 px tablet below the face: only 16% of the frame (old 38% cap let it through) but 1.86x the face
  const desk = parseObjectDetections([PERSON, phoneDet(0.66, 190, 300, 260, 190)], VW, VH, undefined, undefined, undefined, { faceBox: FACE, hands: [handAt(0.32, 0.8)] });
  assert.equal(desk.hasPhone, false);
  assert.equal(desk.rejectedPhone?.reason, 'tablet_size');

  const tracker = new FocusGuardTracker({ thresholdSec: 90, phoneThresholdSec: 15 });
  for (let tick = 0; tick <= 60; tick++) {
    const parsed = parseObjectDetections([PERSON, phoneDet(0.7, 190 + (tick % 3) * 4, 300, 260, 190)], VW, VH, undefined, undefined, undefined, { faceBox: FACE, hands: [handAt(0.32, 0.8)] });
    const step = tracker.update(obsFromParsed(parsed, tick * 500, { pitchDeg: 20, eyeLookDown: 0.6 }));
    assert.notEqual(step.reason, 'phone');
  }
});

test('phone geometry: phone held in hand next to the face → phone alert at 15s', () => {
  // 70 x 130 px phone on the right of the face, fingers wrapped around it
  const hand = handAt((470 + 35) / VW, (140 + 100) / VH);
  const parsed = parseObjectDetections([PERSON, phoneDet(0.55, 470, 140, 70, 130)], VW, VH, undefined, undefined, undefined, { faceBox: FACE, hands: [hand] });
  assert.equal(parsed.hasPhone, true);
  assert.equal(parsed.phoneNearHand, true);
  assert.equal(parsed.phoneNearFace, true);
  assert.equal(parsed.rejectedPhone, undefined);

  const tracker = new FocusGuardTracker({ thresholdSec: 90, phoneThresholdSec: 15 });
  let alert = null;
  let firstPhoneTick = -1;
  for (let tick = 0; tick <= 40; tick++) {
    const p = parseObjectDetections([PERSON, phoneDet(0.55 + (tick % 2) * 0.04, 470 + (tick % 3) * 3, 140, 70, 130)], VW, VH, undefined, undefined, undefined, { faceBox: FACE, hands: [hand] });
    const step = tracker.update(obsFromParsed(p, tick * 500, { pitchDeg: 4, eyeLookDown: 0.3 }));
    if (step.reason === 'phone' && firstPhoneTick < 0) firstPhoneTick = tick;
    if (step.triggerAlert) alert = step.triggerAlert;
  }
  assert.ok(firstPhoneTick >= 1 && firstPhoneTick <= 3, `held phone confirms within ~1.5s (tick ${firstPhoneTick})`);
  assert.equal(alert?.reason, 'phone');
});

test('phone geometry: phone held at chest in both hands while looking down at it → phone', () => {
  // Same spot as the zipper, but hands hold it: real phone use is still caught
  const box = { x: 285, y: 290, w: 70, h: 120 };
  const hands = [handAt(box.x / VW, (box.y + 90) / VH), handAt((box.x + box.w) / VW, (box.y + 90) / VH)];
  const tracker = new FocusGuardTracker({ thresholdSec: 90, phoneThresholdSec: 15 });
  let alert = null;
  for (let tick = 0; tick <= 40; tick++) {
    const p = parseObjectDetections([PERSON, phoneDet(0.4 + (tick % 2) * 0.05, box.x + (tick % 3) * 2, box.y, box.w, box.h)], VW, VH, undefined, undefined, undefined, { faceBox: FACE, hands });
    assert.equal(p.hasPhone, true, 'hand-held phone at chest passes geometry');
    const step = tracker.update(obsFromParsed(p, tick * 500, { pitchDeg: 20, eyeLookDown: 0.6 }));
    if (step.triggerAlert) alert = step.triggerAlert;
  }
  assert.equal(alert?.reason, 'phone');
});

test('phone confirmation: needs >= 3 hits over >= 1.5s (2 quick hits never confirm)', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 90, phoneThresholdSec: 15 });
  const base = { hasFace: true, yawDeg: 0, pitchDeg: 15, eyeLookDown: 0.6, hasPerson: true, phoneAreaRatio: 0.03, phoneCenterX: 0.5, phoneCenterY: 0.6, phoneNearPerson: true };
  let s = tracker.update({ ...base, timestampMs: 0, hasPhone: true, phoneScore: 0.55 });
  s = tracker.update({ ...base, timestampMs: 500, hasPhone: true, phoneScore: 0.55 });
  assert.notEqual(s.reason, 'phone');
  s = tracker.update({ ...base, timestampMs: 1000, hasPhone: true, phoneScore: 0.55 });
  assert.notEqual(s.reason, 'phone', '3 hits in 1.0s is still too short');
  s = tracker.update({ ...base, timestampMs: 1500, hasPhone: true, phoneScore: 0.55 });
  assert.equal(s.reason, 'phone');
  assert.equal(s.phoneSampleValid, true);
});

test('countTodayCompletedSessions: preserves count when entering break and respects todayKey', () => {
  const sessions = [
    {
      id: 'focus-1',
      phase: 'break',
      status: 'active',
      focusMinutes: 25,
      breakMinutes: 5,
      startedAt: Date.now(),
      endsAt: Date.now() + 300_000,
      creditedSec: 1500,
      completedFocusDay: '2026-11-25',
    },
    {
      id: 'focus-2',
      phase: 'break',
      status: 'done',
      focusMinutes: 25,
      breakMinutes: 5,
      startedAt: Date.now() - 3_600_000,
      endsAt: Date.now() - 3_300_000,
      creditedSec: 1500,
      completedFocusDay: '2026-11-25',
    },
    {
      id: 'focus-0',
      phase: 'focus',
      status: 'done',
      focusMinutes: 25,
      breakMinutes: 5,
      startedAt: Date.now() - 86_400_000,
      endsAt: Date.now() - 84_900_000,
      creditedSec: 1500,
      completedFocusDay: '2026-11-24',
    },
    {
      id: 'focus-cancelled',
      phase: 'focus',
      status: 'cancelled',
      focusMinutes: 25,
      breakMinutes: 5,
      startedAt: Date.now(),
      endsAt: Date.now() + 1_500_000,
      creditedSec: 0,
    },
  ];

  assert.equal(countTodayCompletedSessions(sessions, '2026-11-25'), 2);
  assert.equal(countTodayCompletedSessions(sessions, '2026-11-24'), 1);
  assert.equal(countTodayCompletedSessions(sessions, '2026-11-26'), 0);
});

test('getDistractionCopy: returns accurate Vietnamese and English messages for all reasons', () => {
  assert.match(getDistractionCopy('phone', 15).title, /điện thoại/i);
  assert.match(getDistractionCopy('away', 95).title, /bàn học/i);
  assert.match(getDistractionCopy('looking_away', 90).title, /màn hình/i);
  assert.match(getDistractionCopy('phone', 15, 'en').title, /phone/i);
  assert.match(getDistractionCopy('away', 95, 'en').title, /desk/i);
  assert.match(getDistractionCopy('looking_away', 90, 'en').title, /screen/i);
});

console.log(`\nAll ${passed} FocusGuard & Focus Session unit tests passed!`);
