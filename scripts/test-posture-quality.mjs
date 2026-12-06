import assert from 'node:assert/strict';
import {
  extractFaceGeometry,
  getPostureCopy,
  PostureTracker,
} from '../src/lib/posture.ts';
import {
  computeDailyAverageQuality,
  FocusQualityTracker,
  measuredQualityOrUndefined,
} from '../src/lib/focus-quality.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const STEP_MS = 500; // 2 Hz like real FocusGuard FaceLandmarker loop

function calibrateUpright(tracker, startMs = 0, durationSec = 11) {
  const count = Math.ceil((durationSec * 1000) / STEP_MS);
  let last = null;
  for (let i = 0; i <= count; i += 1) {
    last = tracker.update({
      timestampMs: startMs + i * STEP_MS,
      hasFace: true,
      faceCenterY: 0.44,
      faceHeight: 0.30,
      rollDeg: 1.5,
      pitchDeg: 3,
      isDistractedOrDrowsy: false,
    });
  }
  return { last, endMs: startMs + (count + 1) * STEP_MS };
}

// ---------------------------------------------------------------------------
// 1. Face Geometry Extraction
// ---------------------------------------------------------------------------

test('extractFaceGeometry: computes normalized centerY & height from landmarks', () => {
  const landmarks = Array.from({ length: 468 }, (_, i) => ({
    x: 0.5,
    y: i === 0 ? 0.25 : i === 1 ? 0.55 : 0.40,
  }));
  const g = extractFaceGeometry(landmarks);
  assert.ok(g !== null);
  assert.ok(Math.abs(g.faceHeight - 0.30) < 1e-6);
  assert.ok(Math.abs(g.faceCenterY - 0.40) < 1e-6);
  assert.equal(extractFaceGeometry([]), null);
});

// ---------------------------------------------------------------------------
// 2. Ergonomic Posture Tracker
// ---------------------------------------------------------------------------

test('posture: 10s upright calibration learns baseline and emits no early alerts', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  // During first 9s, even a slouching frame must not trigger before calibration completes
  for (let i = 0; i < 18; i += 1) {
    const s = tr.update({
      timestampMs: i * STEP_MS,
      hasFace: true,
      faceCenterY: 0.44,
      faceHeight: 0.30,
      rollDeg: 2,
      pitchDeg: 2,
      isDistractedOrDrowsy: false,
    });
    assert.equal(s.ready, false);
    assert.equal(s.triggerAlert, null);
  }
  const { last } = calibrateUpright(tr, 10_000, 2);
  assert.equal(last.ready, true);
  assert.ok(Math.abs(last.baselineCenterY - 0.44) < 1e-3);
  assert.ok(Math.abs(last.baselineFaceHeight - 0.30) < 1e-3);
  assert.ok(Math.abs(last.baselineRollDeg - 1.7) < 0.6);
});

test('posture: sustained slouch (trunk sinks >0.10 + leans in >=1.08, head level, 45s) triggers alert', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  const { endMs } = calibrateUpright(tr);
  const alerts = [];
  for (let i = 0; i <= 100; i += 1) {
    const step = tr.update({
      timestampMs: endMs + i * STEP_MS,
      hasFace: true,
      faceCenterY: 0.56, // +0.12 drop > 0.10
      faceHeight: 0.34,
      rollDeg: 1.5,
      pitchDeg: 6,
      isDistractedOrDrowsy: false,
    });
    if (step.triggerAlert) alerts.push(step.triggerAlert);
  }
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, 'slouch');
  assert.ok(alerts[0].durationSec >= 45);
});

test('posture: hunching into the screen (faceHeight ratio > 1.32, head level, slight drop) for 45s triggers slouch', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  const { endMs } = calibrateUpright(tr);
  let alert = null;
  for (let i = 0; i <= 100; i += 1) {
    const step = tr.update({
      timestampMs: endMs + i * STEP_MS,
      hasFace: true,
      faceCenterY: 0.50, // small drop, hunched close to screen
      faceHeight: 0.40, // 0.40 / 0.30 = 1.33 > 1.24
      rollDeg: 1.5,
      pitchDeg: 5, // head level (reading-down posture is exempt)
      isDistractedOrDrowsy: false,
    });
    if (step.triggerAlert) alert = step.triggerAlert;
  }
  assert.ok(alert !== null);
  assert.equal(alert.kind, 'slouch');
});

test('posture: sustained sideways head tilt (> 18° roll for 45s) triggers tilt alert', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  const { endMs } = calibrateUpright(tr);
  const alerts = [];
  for (let i = 0; i <= 100; i += 1) {
    const step = tr.update({
      timestampMs: endMs + i * STEP_MS,
      hasFace: true,
      faceCenterY: 0.44,
      faceHeight: 0.30,
      rollDeg: 24, // |24 - 1.5| = 22.5° > 18°
      pitchDeg: 3,
      isDistractedOrDrowsy: false,
    });
    if (step.triggerAlert) alerts.push(step.triggerAlert);
  }
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, 'tilt');
  assert.ok(alerts[0].durationSec >= 45);
});

test('posture: brief 10s stretch/slouch does NOT trigger and 3s upright recovery resets cleanly', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45, recoveryHoldSec: 3 });
  const { endMs } = calibrateUpright(tr);
  let t = endMs;

  // 10s slouch -> must NOT trigger
  for (let i = 0; i < 20; i += 1) {
    const step = tr.update({
      timestampMs: t,
      hasFace: true,
      faceCenterY: 0.56,
      faceHeight: 0.34,
      rollDeg: 1.5,
      pitchDeg: 5,
      isDistractedOrDrowsy: false,
    });
    assert.equal(step.triggerAlert, null);
    t += STEP_MS;
  }

  // 1 noisy upright frame (0.5s) -> must NOT wipe accumulated slouch
  const noiseStep = tr.update({
    timestampMs: t,
    hasFace: true,
    faceCenterY: 0.44,
    faceHeight: 0.30,
    rollDeg: 1.5,
    pitchDeg: 3,
    isDistractedOrDrowsy: false,
  });
  assert.ok(noiseStep.poorPostureSec > 5, 'single upright frame must not wipe accumulated slouch');
  t += STEP_MS;

  // 3.5s continuous upright -> cleanly resets poorPostureSec to 0
  let recovered = null;
  for (let i = 0; i < 8; i += 1) {
    recovered = tr.update({
      timestampMs: t,
      hasFace: true,
      faceCenterY: 0.44,
      faceHeight: 0.30,
      rollDeg: 1.5,
      pitchDeg: 3,
      isDistractedOrDrowsy: false,
    });
    t += STEP_MS;
  }
  assert.equal(recovered.poorPostureSec, 0);
  assert.equal(recovered.issue, null);
});

test('posture: 180s cooldown suppresses spam during continuous slouch, then repeats once after 180s', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45, cooldownSec: 180 });
  const { endMs } = calibrateUpright(tr);
  const alerts = [];
  for (let i = 0; i <= 500; i += 1) {
    const step = tr.update({
      timestampMs: endMs + i * STEP_MS,
      hasFace: true,
      faceCenterY: 0.57,
      faceHeight: 0.34,
      rollDeg: 1.5,
      pitchDeg: 5,
      isDistractedOrDrowsy: false,
    });
    if (step.triggerAlert) alerts.push(step.triggerAlert);
  }
  assert.equal(alerts.length, 2, 'should emit at 45s and again after 180s cooldown (~225s)');
  assert.ok((alerts[1].timestampMs - alerts[0].timestampMs) / 1000 >= 180);
});

test('posture: suppressed completely during away / phone / drowsy (zero collisions)', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  const { endMs } = calibrateUpright(tr);
  for (let i = 0; i < 120; i += 1) {
    const step = tr.update({
      timestampMs: endMs + i * STEP_MS,
      hasFace: i % 2 === 0,
      faceCenterY: 0.62,
      faceHeight: 0.42,
      rollDeg: 30,
      pitchDeg: 25,
      isDistractedOrDrowsy: true,
    });
    assert.equal(step.issue, null);
    assert.equal(step.triggerAlert, null);
    assert.equal(step.poorPostureSec, 0);
  }
});

test('posture: sitting closer to the screen but upright (face bigger, head level) for 2 min → no alert', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  const { endMs } = calibrateUpright(tr);
  let alerts = 0;
  for (let i = 0; i < 240; i += 1) {
    const s = tr.update({ timestampMs: endMs + i * STEP_MS, hasFace: true, faceCenterY: 0.46, faceHeight: 0.40, rollDeg: 2, pitchDeg: 4, isDistractedOrDrowsy: false });
    if (s.triggerAlert) alerts += 1;
  }
  assert.equal(alerts, 0);
});

test('posture: landmark jitter hovering around neutral for 5 min → no alert', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  const { endMs } = calibrateUpright(tr);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  let alerts = 0;
  for (let i = 0; i < 600; i += 1) {
    const s = tr.update({ timestampMs: endMs + i * STEP_MS, hasFace: true, faceCenterY: 0.44 + rnd() * 0.04, faceHeight: 0.30 + rnd() * 0.03, rollDeg: 1.5 + rnd() * 8, pitchDeg: 3 + rnd() * 6, isDistractedOrDrowsy: false });
    if (s.triggerAlert) alerts += 1;
  }
  assert.equal(alerts, 0);
});

test('posture: face lost mid-slouch (stood up) does not keep counting', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  let { endMs: t } = calibrateUpright(tr);
  let alerts = 0;
  for (let i = 0; i < 60; i += 1) { if (tr.update({ timestampMs: t, hasFace: true, faceCenterY: 0.56, faceHeight: 0.30, rollDeg: 1.5, pitchDeg: 3 }).triggerAlert) alerts += 1; t += STEP_MS; }
  for (let i = 0; i < 120; i += 1) { if (tr.update({ timestampMs: t, hasFace: false }).triggerAlert) alerts += 1; t += STEP_MS; }
  assert.equal(alerts, 0);
});

test('posture: iPad reading / writing notes (head down 15-25°, eyes down, face lower) for 5 min → NO slouch', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  const { endMs } = calibrateUpright(tr);
  let alerts = 0;
  let sawSlouch = false;
  for (let i = 0; i < 600; i += 1) {
    // Alternate: reading the tablet (pitch +15°) and writing (pitch +25°, a little roll)
    const writing = Math.floor(i / 40) % 2 === 1;
    const s = tr.update({
      timestampMs: endMs + i * STEP_MS,
      hasFace: true,
      faceCenterY: writing ? 0.58 : 0.54, // face drops 0.10-0.14 because the head pitches down
      faceHeight: writing ? 0.27 : 0.29, // foreshortened, roughly same size
      rollDeg: writing ? 9 : 2,
      pitchDeg: writing ? 28 : 18,
      eyeLookDown: writing ? 0.7 : 0.55,
      isDistractedOrDrowsy: false,
    });
    if (s.triggerAlert) alerts += 1;
    if (s.issue === 'slouch') sawSlouch = true;
    assert.equal(s.readingDown, true);
  }
  assert.equal(alerts, 0, 'studying on a tablet / notebook must never raise a posture alert');
  assert.equal(sawSlouch, false);
});

test('posture: eyes-down only (tablet flat on desk, head almost level) with face slightly lower → NO slouch', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  const { endMs } = calibrateUpright(tr);
  let alerts = 0;
  for (let i = 0; i < 300; i += 1) {
    const s = tr.update({ timestampMs: endMs + i * STEP_MS, hasFace: true, faceCenterY: 0.55, faceHeight: 0.33, rollDeg: 2, pitchDeg: 7, eyeLookDown: 0.62 });
    if (s.triggerAlert) alerts += 1;
  }
  assert.equal(alerts, 0);
});

test('posture: reading down freezes but does not reset a real slouch; real slouch still detected afterwards', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  let { endMs: t } = calibrateUpright(tr);
  const alerts = [];
  // 30s of real slouch (trunk sinks, face grows, head level, eyes on screen)
  for (let i = 0; i < 60; i += 1) { const s = tr.update({ timestampMs: t, hasFace: true, faceCenterY: 0.57, faceHeight: 0.35, rollDeg: 1.5, pitchDeg: 4, eyeLookDown: 0.2 }); if (s.triggerAlert) alerts.push(s.triggerAlert); t += STEP_MS; }
  const before = tr.update({ timestampMs: t, hasFace: true, faceCenterY: 0.57, faceHeight: 0.35, rollDeg: 1.5, pitchDeg: 4, eyeLookDown: 0.2 }).poorPostureSec;
  t += STEP_MS;
  // 10s glance down at notes: frozen
  let frozen = null;
  for (let i = 0; i < 20; i += 1) { frozen = tr.update({ timestampMs: t, hasFace: true, faceCenterY: 0.6, faceHeight: 0.3, rollDeg: 3, pitchDeg: 22, eyeLookDown: 0.7 }); t += STEP_MS; }
  assert.ok(Math.abs(frozen.poorPostureSec - before) < 0.6, 'reading time is not counted');
  // back to the slouch -> alert fires once the 45s total is reached
  for (let i = 0; i < 40; i += 1) { const s = tr.update({ timestampMs: t, hasFace: true, faceCenterY: 0.57, faceHeight: 0.35, rollDeg: 1.5, pitchDeg: 4, eyeLookDown: 0.2 }); if (s.triggerAlert) alerts.push(s.triggerAlert); t += STEP_MS; }
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, 'slouch');
});

test('posture: deep sink in the chair (face drops > 0.15, head level) for 45s → slouch', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  const { endMs } = calibrateUpright(tr);
  let alert = null;
  for (let i = 0; i <= 100; i += 1) {
    const s = tr.update({ timestampMs: endMs + i * STEP_MS, hasFace: true, faceCenterY: 0.61, faceHeight: 0.30, rollDeg: 1.5, pitchDeg: 2, eyeLookDown: 0.15 });
    if (s.triggerAlert) alert = s.triggerAlert;
  }
  assert.equal(alert?.kind, 'slouch');
});

test('posture: writing with a slight head tilt (12° while looking down) → no tilt; chin on hand (> 28°) still tilts', () => {
  const tr = new PostureTracker({ warmupSec: 10, thresholdSec: 45 });
  let { endMs: t } = calibrateUpright(tr);
  let alerts = 0;
  for (let i = 0; i < 200; i += 1) { if (tr.update({ timestampMs: t, hasFace: true, faceCenterY: 0.56, faceHeight: 0.28, rollDeg: 24, pitchDeg: 24, eyeLookDown: 0.7 }).triggerAlert) alerts += 1; t += STEP_MS; }
  assert.equal(alerts, 0, '22.5° roll while writing is within the 28° reading limit');
  let tilt = null;
  for (let i = 0; i < 120; i += 1) { const s = tr.update({ timestampMs: t, hasFace: true, faceCenterY: 0.47, faceHeight: 0.30, rollDeg: 34, pitchDeg: 4, eyeLookDown: 0.2 }); if (s.triggerAlert) tilt = s.triggerAlert; t += STEP_MS; }
  assert.equal(tilt?.kind, 'tilt');
});

test('posture: median calibration ignores a few bad (looking-down / jumpy) frames', () => {
  const tr = new PostureTracker({ warmupSec: 10 });
  let last = null;
  for (let i = 0; i < 24; i += 1) {
    const bad = i % 6 === 0;
    last = tr.update({ timestampMs: i * STEP_MS, hasFace: true, faceCenterY: bad ? 0.62 : 0.44, faceHeight: 0.30, rollDeg: 1, pitchDeg: bad ? 20 : 3, eyeLookDown: 0.1 });
  }
  assert.equal(last.ready, true);
  assert.ok(Math.abs(last.baselineCenterY - 0.44) < 0.005, `median (mean would be ~0.47) baseline, got ${last.baselineCenterY}`);
  assert.ok(Math.abs(last.baselinePitchDeg - 3) < 0.5);
});

test('getPostureCopy: returns localized Vietnamese and English copy', () => {
  assert.match(getPostureCopy('slouch', 45, 'vi').title, /thẳng lưng/i);
  assert.match(getPostureCopy('tilt', 45, 'vi').title, /thẳng/i);
  assert.match(getPostureCopy('slouch', 45, 'en').title, /sit tall/i);
  assert.match(getPostureCopy('tilt', 45, 'en').title, /level your head/i);
});

// ---------------------------------------------------------------------------
// 3. Focus Quality % Telemetry
// ---------------------------------------------------------------------------

test('FocusQualityTracker: 100% focused with 0 alerts scores 100', () => {
  const q = new FocusQualityTracker();
  for (let s = 0; s <= 60; s += 1) {
    q.recordSample(s * 1000, true);
  }
  const snap = q.getSnapshot();
  assert.equal(snap.score, 100);
  assert.equal(snap.focusedSec, 60);
  assert.equal(snap.totalSec, 60);
  assert.equal(snap.phoneAlerts, 0);
});

test('FocusQualityTracker: computes honest focused ratio minus fair alert penalties', () => {
  const q = new FocusQualityTracker();
  // 80s focused + 20s distracted = 80% base ratio
  for (let s = 0; s <= 80; s += 1) q.recordSample(s * 1000, true);
  for (let s = 81; s <= 100; s += 1) q.recordSample(s * 1000, false);
  // 1 phone (-4), 1 looking_away (-2), 1 posture (-1) => 80 - 7 = 73
  q.recordAlert('phone');
  q.recordAlert('looking_away');
  q.recordAlert('posture');

  const snap = q.getSnapshot();
  assert.equal(snap.totalSec, 100);
  assert.equal(snap.focusedSec, 80);
  assert.equal(snap.phoneAlerts, 1);
  assert.equal(snap.lookingAwayAlerts, 1);
  assert.equal(snap.postureAlerts, 1);
  assert.equal(snap.score, 73);
});

test('measuredQualityOrUndefined: camera off / unmeasured session is never stored as a fake 100%', () => {
  const empty = new FocusQualityTracker().getSnapshot();
  assert.equal(empty.score, 100);
  assert.equal(measuredQualityOrUndefined(empty, 1500), undefined);
  const q = { ...empty, totalSec: 1400, focusedSec: 1300, score: 93 };
  assert.equal(measuredQualityOrUndefined(q, 1500), q);
  assert.equal(measuredQualityOrUndefined({ ...q, totalSec: 300 }, 1500), undefined, 'needs ≥30% coverage');
  assert.notEqual(measuredQualityOrUndefined({ ...q, totalSec: 90 }), undefined, 'early stop: ≥60s is enough');
});

test('computeDailyAverageQuality: averages daily scoreSum/count cleanly', () => {
  assert.equal(computeDailyAverageQuality(undefined), null);
  assert.equal(computeDailyAverageQuality({ scoreSum: 0, count: 0 }), null);
  assert.equal(computeDailyAverageQuality({ scoreSum: 192, count: 2 }), 96);
});

console.log(`\nAll ${passed} posture & focus quality tests passed!`);
