import assert from 'node:assert/strict';
import { DrowsinessTracker, extractFaceStateMetrics, getDrowsyCopy } from '../src/lib/drowsiness.ts';
import { GestureTracker, parseGestureResult } from '../src/lib/gestures.ts';
import { pickVoiceLine, VOICE_SCRIPTS, allVoiceLines } from '../src/lib/voice-scripts.ts';
import { existsSync } from 'node:fs';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

// Deterministic pseudo-random for noise
let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const noise = (amp) => (rnd() - 0.5) * 2 * amp;

// ---------------------------------------------------------------------------
// Drowsiness helpers: face sampled at 2 Hz (500 ms) like the real guard loop
// ---------------------------------------------------------------------------
const FACE_MS = 500;
function runDrowsy(tracker, startMs, seconds, sampleFn) {
  const steps = [];
  const n = Math.round((seconds * 1000) / FACE_MS);
  for (let i = 0; i < n; i += 1) {
    const t = startMs + i * FACE_MS;
    steps.push(tracker.update({ timestampMs: t, ...sampleFn(i, t) }));
  }
  return { steps, endMs: startMs + n * FACE_MS };
}
const alerts = (steps) => steps.filter((s) => s.triggerAlert);
const awake = () => ({ hasFace: true, eyeClosure: 0.08 + noise(0.05), eyeLookDown: 0.1 + noise(0.05), jawOpen: 0.05, smile: 0.1, pitchDeltaDeg: noise(2) });

function warm(tracker) {
  return runDrowsy(tracker, 0, 15, awake).endMs;
}

test('drowsy: alert & attentive user for 10 minutes → never flagged', () => {
  const tr = new DrowsinessTracker();
  const { steps } = runDrowsy(tr, 0, 600, awake);
  assert.equal(steps.filter((s) => s.isDrowsy).length, 0);
  assert.equal(alerts(steps).length, 0);
});

test('drowsy: frequent normal blinks (1 closed sample every 3 s) → no alert', () => {
  const tr = new DrowsinessTracker();
  const { steps } = runDrowsy(tr, 0, 300, (i) => ({ ...awake(), eyeClosure: i % 6 === 0 ? 0.95 : 0.1 }));
  assert.equal(alerts(steps).length, 0);
});

test('drowsy: reading notes (looking down, lids lowered ~0.6, head down 25°) → no alert', () => {
  const tr = new DrowsinessTracker();
  const t0 = warm(tr);
  const { steps } = runDrowsy(tr, t0, 300, () => ({
    hasFace: true, eyeClosure: 0.66 + noise(0.1), eyeLookDown: 0.75, jawOpen: 0.05, smile: 0.05, pitchDeltaDeg: 25 + noise(3),
  }));
  assert.equal(alerts(steps).length, 0);
});

test('drowsy: glance down at notes and back up repeatedly with open eyes → not a nod', () => {
  const tr = new DrowsinessTracker();
  const t0 = warm(tr);
  const { steps } = runDrowsy(tr, t0, 180, (i) => {
    const down = i % 8 < 3;
    return { hasFace: true, eyeClosure: down ? 0.45 : 0.1, eyeLookDown: down ? 0.7 : 0.1, jawOpen: 0.05, smile: 0.05, pitchDeltaDeg: down ? 28 : 0 };
  });
  assert.equal(steps.at(-1).recentNods, 0);
  assert.equal(alerts(steps).length, 0);
});

test('drowsy: laughing (eyes squint shut while smiling) → ignored', () => {
  const tr = new DrowsinessTracker();
  const t0 = warm(tr);
  const { steps } = runDrowsy(tr, t0, 30, () => ({ hasFace: true, eyeClosure: 0.85, eyeLookDown: 0.1, jawOpen: 0.4, smile: 0.8, pitchDeltaDeg: 0 }));
  assert.equal(steps.filter((s) => s.isDrowsy).length, 0);
});

test('drowsy: wink / one eye occluded (min of both eyes is used) → ignored', () => {
  const m = extractFaceStateMetrics([{ categories: [
    { categoryName: 'eyeBlinkLeft', score: 0.98 }, { categoryName: 'eyeBlinkRight', score: 0.1 },
  ] }]);
  assert.equal(m.eyeClosure, 0.1);
});

test('drowsy: eyes closed at start (before warm-up) → no decision', () => {
  const tr = new DrowsinessTracker();
  const { steps } = runDrowsy(tr, 0, 8, () => ({ hasFace: true, eyeClosure: 0.95, eyeLookDown: 0.1, jawOpen: 0, smile: 0 }));
  assert.ok(steps.every((s) => !s.ready && !s.isDrowsy));
});

test('drowsy: microsleep — eyes closed 1.5 s does NOT count, 13 s does and alerts once', () => {
  const tr = new DrowsinessTracker();
  let t = warm(tr);
  let r = runDrowsy(tr, t, 1.5, () => ({ hasFace: true, eyeClosure: 0.95, eyeLookDown: 0.2, jawOpen: 0, smile: 0 }));
  assert.equal(r.steps.filter((s) => s.isDrowsy).length, 0);
  t = runDrowsy(tr, r.endMs, 30, awake).endMs;
  r = runDrowsy(tr, t, 13, () => ({ hasFace: true, eyeClosure: 0.92 + noise(0.04), eyeLookDown: 0.2, jawOpen: 0, smile: 0 }));
  const a = alerts(r.steps);
  assert.equal(a.length, 1);
  assert.equal(a[0].triggerAlert.signal, 'eyes_closed');
  assert.ok(a[0].triggerAlert.drowsySec >= 10);
});

test('drowsy: nodding off — heavy eyes + head drops & snaps back → alert via nodding/eyes', () => {
  const tr = new DrowsinessTracker();
  const t0 = warm(tr);
  // cycle 8 s: 5 s heavy-lidded drifting (0.8), head drops 20° over 1 s, snaps back
  const { steps } = runDrowsy(tr, t0, 120, (i) => {
    const phase = i % 16;
    const dropping = phase === 10 || phase === 11;
    return {
      hasFace: true,
      eyeClosure: phase < 12 ? 0.8 + noise(0.05) : 0.3,
      eyeLookDown: 0.3,
      jawOpen: 0,
      smile: 0,
      pitchDeltaDeg: dropping ? (phase === 10 ? 10 : 22) : phase === 12 ? 2 : 0,
    };
  });
  assert.ok(steps.at(-1).recentNods >= 2, `nods=${steps.at(-1).recentNods}`);
  assert.ok(alerts(steps).length >= 1);
});

test('drowsy: dozing with head bowed (eyes shut while looking down) → still detected', () => {
  const tr = new DrowsinessTracker();
  const t0 = warm(tr);
  const { steps } = runDrowsy(tr, t0, 15, () => ({ hasFace: true, eyeClosure: 0.96, eyeLookDown: 0.65, jawOpen: 0, smile: 0, pitchDeltaDeg: 30 }));
  assert.equal(alerts(steps).length, 1);
});

test('drowsy: two big yawns + heavy eyes → yawning signal', () => {
  const tr = new DrowsinessTracker();
  let t = warm(tr);
  for (let k = 0; k < 2; k += 1) {
    t = runDrowsy(tr, t, 3.5, () => ({ hasFace: true, eyeClosure: 0.5, eyeLookDown: 0.1, jawOpen: 0.85, smile: 0 })).endMs;
    t = runDrowsy(tr, t, 10, awake).endMs;
  }
  const { steps } = runDrowsy(tr, t, 15, () => ({ hasFace: true, eyeClosure: 0.6, eyeLookDown: 0.1, jawOpen: 0.05, smile: 0 }));
  assert.ok(steps.some((s) => s.signal === 'yawning'), 'expected yawning signal');
});

test('drowsy: talking (jaw opens/closes quickly) → no yawns counted', () => {
  const tr = new DrowsinessTracker();
  const t0 = warm(tr);
  const { steps } = runDrowsy(tr, t0, 60, (i) => ({ ...awake(), jawOpen: i % 2 ? 0.7 : 0.1 }));
  assert.equal(steps.at(-1).recentYawns, 0);
});

test('drowsy: no face (left desk) → time frozen, nothing accumulates', () => {
  const tr = new DrowsinessTracker();
  const t0 = warm(tr);
  const { steps } = runDrowsy(tr, t0, 120, () => ({ hasFace: false }));
  assert.ok(steps.every((s) => s.drowsySec === 0 && !s.isDrowsy));
});

test('drowsy: cooldown — continuous closure alerts only once per 180 s', () => {
  const tr = new DrowsinessTracker();
  const t0 = warm(tr);
  const { steps } = runDrowsy(tr, t0, 170, () => ({ hasFace: true, eyeClosure: 0.95, eyeLookDown: 0.2, jawOpen: 0, smile: 0 }));
  assert.equal(alerts(steps).length, 1);
});

test('drowsy: recovery — 25 s awake resets the episode counter', () => {
  const tr = new DrowsinessTracker();
  const t0 = warm(tr);
  let r = runDrowsy(tr, t0, 8, () => ({ hasFace: true, eyeClosure: 0.95, eyeLookDown: 0.2, jawOpen: 0, smile: 0 }));
  assert.ok(r.steps.at(-1).drowsySec > 0);
  r = runDrowsy(tr, r.endMs, 30, awake);
  assert.equal(r.steps.at(-1).drowsySec, 0);
});

test('drowsy: copy formats seconds/minutes in VI and EN', () => {
  assert.match(getDrowsyCopy(12).body, /12 giây/);
  assert.match(getDrowsyCopy(75).body, /1 phút 15 giây/);
  assert.match(getDrowsyCopy(12, 'en').body, /12s/);
  assert.match(getDrowsyCopy(75, 'en').body, /1m 15s/);
});

// ---------------------------------------------------------------------------
// Gesture helpers: hand sampled at ~10 Hz (100 ms)
// ---------------------------------------------------------------------------
const HAND_MS = 100;
const hand = (side, x, y, gesture = 'Open_Palm', extra = {}) => ({
  side, sideScore: 0.95, gesture, gestureScore: 0.9, x, y, size: 0.3, ...extra,
});
function runFrames(tracker, startMs, framesFn, count) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const t = startMs + i * HAND_MS;
    out.push(tracker.update({ timestampMs: t, hands: framesFn(i, t) }));
  }
  return { out, endMs: startMs + count * HAND_MS };
}
const actions = (out) => out.map((r) => r.action).filter(Boolean);

test('gesture: hand moves to the RIGHT in 0.5 s → forward (either hand)', () => {
  for (const side of ['left', 'right']) {
    const g = new GestureTracker();
    const { out } = runFrames(g, 0, (i) => [hand(side, 0.25 + i * 0.08, 0.5 + noise(0.01), 'None')], 6);
    assert.deepEqual(actions(out), ['forward'], side);
  }
});

test('gesture: hand moves to the LEFT → back (either hand)', () => {
  for (const side of ['left', 'right']) {
    const g = new GestureTracker();
    const { out } = runFrames(g, 0, (i) => [hand(side, 0.75 - i * 0.08, 0.45, 'Open_Palm')], 6);
    assert.deepEqual(actions(out), ['back'], side);
  }
});

test('gesture: swipe right then bring the hand back left → only "forward" (return stroke ignored)', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => {
    const x = i < 6 ? 0.25 + i * 0.08 : 0.65 - (i - 6) * 0.08;
    return [hand('right', x, 0.5, 'None')];
  }, 14);
  assert.deepEqual(actions(out), ['forward']);
});

test('gesture: swipe left then bring the hand back right → only "back"', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => {
    const x = i < 6 ? 0.75 - i * 0.08 : 0.35 + (i - 6) * 0.08;
    return [hand('left', x, 0.5, 'Open_Palm')];
  }, 14);
  assert.deepEqual(actions(out), ['back']);
});

test('gesture: next, next — the same direction works again after the cooldown', () => {
  const g = new GestureTracker();
  const r1 = runFrames(g, 0, (i) => [hand('right', 0.25 + i * 0.08, 0.5, 'Open_Palm')], 6);
  const r2 = runFrames(g, r1.endMs, () => [], 10); // hand away ~1 s
  const r3 = runFrames(g, r2.endMs + 400, (i) => [hand('right', 0.25 + i * 0.08, 0.5, 'Open_Palm')], 6);
  assert.deepEqual([...actions(r1.out), ...actions(r3.out)], ['forward', 'forward']);
});

test('gesture: the opposite direction works again once the return-block (2 s) has passed', () => {
  const g = new GestureTracker();
  const r1 = runFrames(g, 0, (i) => [hand('right', 0.25 + i * 0.08, 0.5, 'Open_Palm')], 6);
  const r2 = runFrames(g, r1.endMs + 2200, (i) => [hand('right', 0.75 - i * 0.08, 0.5, 'Open_Palm')], 6);
  assert.deepEqual([...actions(r1.out), ...actions(r2.out)], ['forward', 'back']);
});

test('gesture: two hands visible — the larger (closer) hand drives; a small background hand is ignored', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [
    hand('left', 0.8 - i * 0.08, 0.5, 'Open_Palm', { size: 0.14 }), // smaller, moving left
    hand('right', 0.25 + i * 0.08, 0.45, 'Open_Palm', { size: 0.32 }), // larger, moving right
  ], 6);
  assert.deepEqual(actions(out), ['forward']);
});

test('gesture: slow drift (hand moves 0.3 over 2 s, e.g. reaching for a cup) → ignored', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [hand('left', 0.3 + i * 0.015, 0.6, 'None')], 20);
  assert.deepEqual(actions(out), []);
});

test('gesture: diagonal/vertical movement (scratching head) → ignored', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [hand('right', 0.4 + i * 0.05, 0.8 - i * 0.1, 'None')], 6);
  assert.deepEqual(actions(out), []);
});

test('gesture: small hand far in background → ignored', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [hand('right', 0.25 + i * 0.08, 0.5, 'None', { size: 0.06 })], 6);
  assert.deepEqual(actions(out), []);
});

test('gesture: uncertain left/right label no longer matters for swipes', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [hand(i % 2 ? 'left' : 'right', 0.25 + i * 0.08, 0.5, 'None', { sideScore: 0.4 })], 6);
  assert.deepEqual(actions(out), ['forward']);
});

test('gesture: closed fist sliding sideways (moving mouse/pen) → not a wave', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [hand('right', 0.25 + i * 0.08, 0.6, 'Closed_Fist')], 6);
  assert.deepEqual(actions(out), []);
});

test('gesture: pointing across screen (Pointing_Up) → not a wave', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [hand('right', 0.75 - i * 0.08, 0.5, 'Pointing_Up')], 6);
  assert.deepEqual(actions(out), []);
});

test('gesture: fast hand movement low on keyboard/desk (y=0.88 > 0.80) → ignored', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [hand('left', 0.25 + i * 0.08, 0.88, 'Open_Palm')], 6);
  assert.deepEqual(actions(out), []);
});

test('gesture: too diagonal (|dy| > |dx| / 2) → ignored', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [hand('left', 0.25 + i * 0.08, 0.7 - i * 0.05, 'Open_Palm')], 6);
  assert.deepEqual(actions(out), []);
});

test('gesture: raw unmirrored MediaPipe frames — moving to the user\'s right = forward, left = back', () => {
  const makeRawFrame = (mpLabel, rawCx) => {
    const lm = Array.from({ length: 21 }, () => ({ x: rawCx, y: 0.45, z: 0 }));
    lm[12] = { x: rawCx + 0.12, y: 0.25, z: 0 };
    return {
      landmarks: [lm], worldLandmarks: [], handednesses: [],
      handedness: [[{ categoryName: mpLabel, displayName: mpLabel, score: 0.96, index: 0 }]],
      gestures: [[{ categoryName: 'Open_Palm', displayName: '', score: 0.85, index: 0 }]],
    };
  };
  // user's right on an unmirrored webcam = raw x decreasing
  const g1 = new GestureTracker();
  const o1 = [];
  for (let i = 0; i < 6; i += 1) o1.push(g1.update({ timestampMs: i * HAND_MS, hands: parseGestureResult(makeRawFrame('Left', 0.78 - i * 0.08)) }));
  assert.deepEqual(actions(o1), ['forward']);
  const g2 = new GestureTracker();
  const o2 = [];
  for (let i = 0; i < 6; i += 1) o2.push(g2.update({ timestampMs: i * HAND_MS, hands: parseGestureResult(makeRawFrame('Right', 0.3 + i * 0.08)) }));
  assert.deepEqual(actions(o2), ['back']);
});

test('gesture: jittery hand-tracking jumps (teleport between two spots) → ignored', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [hand('left', i % 2 ? 0.7 : 0.3, 0.5, 'None')], 10);
  assert.deepEqual(actions(out), []);
});

test('gesture: raised palm held 0.8 s then fist held 0.5 s → exit (with progress phases)', () => {
  const g = new GestureTracker();
  const r1 = runFrames(g, 0, () => [hand('right', 0.6 + noise(0.01), 0.35 + noise(0.01), 'Open_Palm')], 8);
  assert.ok(r1.out.some((r) => r.exitPhase === 'palm'));
  assert.equal(r1.out.at(-1).exitPhase, 'armed');
  const r2 = runFrames(g, r1.endMs, () => [hand('right', 0.61, 0.37, 'Closed_Fist')], 6);
  assert.deepEqual(actions(r2.out), ['exit']);
});

test('gesture: fist still ends Focus when MediaPipe drops/flips the handedness while closing', () => {
  const g = new GestureTracker();
  const r1 = runFrames(g, 0, () => [hand('right', 0.6, 0.35, 'Open_Palm')], 8);
  assert.equal(r1.out.at(-1).exitPhase, 'armed');
  // transition frames: shape "None", then a fist labelled LEFT with weak confidence and a 0.6 score
  const r2 = runFrames(g, r1.endMs, (i) => [
    i < 2
      ? hand('right', 0.61, 0.36, 'None', { sideScore: 0.5 })
      : hand('left', 0.62, 0.37, 'Closed_Fist', { sideScore: 0.45, gestureScore: 0.6 }),
  ], 8);
  assert.deepEqual(actions(r2.out), ['exit']);
});

test('gesture: other hand far away does not cancel the armed exit; a fist far away does not fire', () => {
  const g = new GestureTracker();
  const r1 = runFrames(g, 0, () => [hand('right', 0.7, 0.35, 'Open_Palm')], 8);
  // raising hand briefly lost, other hand closes far on the other side → must not fire
  const r2 = runFrames(g, r1.endMs, () => [hand('left', 0.15, 0.7, 'Closed_Fist')], 6);
  assert.deepEqual(actions(r2.out), []);
  // raising hand comes back and closes → fires
  const r3 = runFrames(g, r2.endMs, () => [hand('right', 0.69, 0.36, 'Closed_Fist', { gestureScore: 0.6 })], 6);
  assert.deepEqual(actions(r3.out), ['exit']);
});

test('gesture: fist without a prior raised palm → nothing', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, () => [hand('right', 0.6, 0.4, 'Closed_Fist')], 20);
  assert.deepEqual(actions(out), []);
});

test('gesture: palm flashed briefly (0.3 s) then fist → nothing', () => {
  const g = new GestureTracker();
  const r1 = runFrames(g, 0, () => [hand('right', 0.6, 0.35, 'Open_Palm')], 3);
  const r2 = runFrames(g, r1.endMs, () => [hand('right', 0.6, 0.35, 'Closed_Fist')], 10);
  assert.deepEqual(actions([...r1.out, ...r2.out]), []);
});

test('gesture: palm low on the desk (not raised) then fist → nothing', () => {
  const g = new GestureTracker();
  const r1 = runFrames(g, 0, () => [hand('right', 0.6, 0.85, 'Open_Palm')], 10);
  const r2 = runFrames(g, r1.endMs, () => [hand('right', 0.6, 0.85, 'Closed_Fist')], 10);
  assert.deepEqual(actions([...r1.out, ...r2.out]), []);
});

test('gesture: palm held then fist only 0.2 s (quick flicker) → nothing', () => {
  const g = new GestureTracker();
  const r1 = runFrames(g, 0, () => [hand('left', 0.4, 0.35, 'Open_Palm')], 8);
  const r2 = runFrames(g, r1.endMs, (i) => [hand('left', 0.4, 0.35, i < 2 ? 'Closed_Fist' : 'Open_Palm')], 4);
  assert.deepEqual(actions([...r1.out, ...r2.out]), []);
});

test('gesture: armed palm times out after 2.2 s without a fist', () => {
  const g = new GestureTracker();
  const r1 = runFrames(g, 0, () => [hand('right', 0.6, 0.35, 'Open_Palm')], 8);
  const r2 = runFrames(g, r1.endMs, () => [], 25);
  assert.equal(r2.out.at(-1).exitPhase, 'idle');
  const r3 = runFrames(g, r2.endMs, () => [hand('right', 0.6, 0.35, 'Closed_Fist')], 8);
  assert.deepEqual(actions(r3.out), []);
});

test('gesture: waving palm (moving) never arms exit', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [hand('right', 0.5 + Math.sin(i) * 0.12, 0.35, 'Open_Palm')], 20);
  assert.ok(out.every((r) => r.exitPhase !== 'armed'));
});

test('gesture: cooldown — two quick swipes within 1.2 s → only the first fires', () => {
  const g = new GestureTracker();
  const { out } = runFrames(g, 0, (i) => [hand('right', 0.2 + (i % 7) * 0.09, 0.5, 'None')], 14);
  assert.equal(actions(out).length, 1);
});

test('gesture: parseGestureResult inverts MediaPipe selfie handedness on raw unmirrored frame & flips x', () => {
  const lm = Array.from({ length: 21 }, () => ({ x: 0.2, y: 0.4, z: 0 }));
  lm[12] = { x: 0.3, y: 0.2, z: 0 };
  const rawLeftLabel = {
    landmarks: [lm], worldLandmarks: [], handednesses: [],
    // On raw unmirrored getUserMedia, MediaPipe labels physical RIGHT hand as 'Left'
    handedness: [[{ categoryName: 'Left', displayName: 'Left', score: 0.97, index: 0 }]],
    gestures: [[{ categoryName: 'Open_Palm', displayName: '', score: 0.88, index: 0 }]],
  };
  const [physRight] = parseGestureResult(rawLeftLabel);
  assert.equal(physRight.side, 'right');
  assert.ok(Math.abs(physRight.x - 0.8) < 1e-6, `x=${physRight.x}`);
  assert.equal(physRight.gesture, 'Open_Palm');
  assert.equal(parseGestureResult(rawLeftLabel, true)[0].side, 'left');

  const rawRightLabel = {
    ...rawLeftLabel,
    // On raw unmirrored getUserMedia, MediaPipe labels physical LEFT hand as 'Right'
    handedness: [[{ categoryName: 'Right', displayName: 'Right', score: 0.95, index: 0 }]],
  };
  assert.equal(parseGestureResult(rawRightLabel)[0].side, 'left');
  assert.equal(parseGestureResult(rawRightLabel, true)[0].side, 'right');
});

// ---------------------------------------------------------------------------
// Voice scripts
// ---------------------------------------------------------------------------
test('voice: every line has a unique id and a bundled clip', () => {
  const lines = allVoiceLines();
  assert.equal(new Set(lines.map((l) => l.id)).size, lines.length);
  for (const l of lines) assert.ok(existsSync(`public/voice/${l.id}.mp3`), `missing clip ${l.id}`);
  assert.ok(VOICE_SCRIPTS.focus_complete.length >= 12, 'needs many praise lines');
});

test('voice: random pick never repeats the previous line', () => {
  let last = null;
  for (let i = 0; i < 200; i += 1) {
    const l = pickVoiceLine(VOICE_SCRIPTS.focus_complete, last, rnd);
    assert.notEqual(l.id, last);
    last = l.id;
  }
});

console.log(`\nAll ${passed} gesture / drowsiness / voice tests passed!`);
