import assert from 'node:assert/strict';
import {
  accessoryDrawOrder,
  ACCESSORY_LAYERS,
  BLINK_DURATION_MS,
  BLINK_MAX_MS,
  BLINK_MIN_MS,
  computePetPose,
  createBlinkClock,
  createSpring,
  PET_LAYER_Z,
  PET_SPRINGS,
  POSE_LIMITS,
  resolvePetExpression,
  stepBlink,
  stepSpring,
} from '../src/lib/pet-rig.ts';
import { items } from '../src/lib/collection.ts';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------- spring convergence + gentleness ----------
for (const [name, p] of Object.entries(PET_SPRINGS)) {
  const s = createSpring(0);
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    stepSpring(s, 1, 1 / 60, p);
    peak = Math.max(peak, s.x);
  }
  assert.ok(Math.abs(s.x - 1) < 0.02, `${name} spring converges within 2 s (x=${s.x.toFixed(3)})`);
  assert.ok(peak < 1.35, `${name} spring overshoot stays gentle (${peak.toFixed(2)})`);
  // Same result regardless of frame rate (sub-stepped integration).
  const a = createSpring(0);
  const b = createSpring(0);
  for (let i = 0; i < 60; i++) stepSpring(a, 1, 1 / 60, p);
  for (let i = 0; i < 30; i++) stepSpring(b, 1, 1 / 30, p);
  assert.ok(Math.abs(a.x - b.x) < 0.02, `${name} spring is frame-rate independent`);
}
// Huge dt (tab resumed) never explodes.
{
  const s = createSpring(0);
  stepSpring(s, 1, 5, PET_SPRINGS.ear);
  assert.ok(Number.isFinite(s.x) && Math.abs(s.x) < 2);
}

// ---------- blink timing ----------
{
  const r = rng(42);
  const clock = createBlinkClock(0, r);
  const starts = [];
  let wasOpen = true;
  let minOpen = 1;
  for (let t = 0; t <= 120000; t += 1000 / 120) {
    const open = stepBlink(clock, t, r);
    minOpen = Math.min(minOpen, open);
    if (open < 0.99 && wasOpen) starts.push(t);
    wasOpen = open >= 0.99;
  }
  assert.ok(minOpen < 0.1, 'eyes actually close during a blink');
  const gaps = starts.slice(1).map((v, i) => v - starts[i]);
  const singles = gaps.filter((g) => g > 1000);
  const doubles = gaps.filter((g) => g <= 1000);
  assert.ok(singles.length >= 15, `about one blink every 3-7 s in 2 minutes (${singles.length})`);
  for (const g of singles) {
    assert.ok(g >= BLINK_MIN_MS && g <= BLINK_MAX_MS + BLINK_DURATION_MS + 20, `blink gap ${g.toFixed(0)} ms within 3-7 s`);
  }
  for (const g of doubles) assert.ok(g <= BLINK_DURATION_MS + 120, 'double blink is quick');
  assert.ok(doubles.length < singles.length * 0.5, 'double blinks are occasional');
  // No triple blinks: two quick gaps in a row never happen.
  for (let i = 1; i < gaps.length; i++) assert.ok(!(gaps[i] <= 1000 && gaps[i - 1] <= 1000), 'no triple blink');
}

// ---------- pose bounds + beat sync ----------
{
  const out = { headY: 0, headRot: 0, earL: 0, earR: 0, tail: 0, bodySquash: 0, breath: 0 };
  for (let i = 0; i < 3000; i++) {
    computePetPose({
      t: i / 60, pulse: (i % 30) / 29, beatPhase: 0, bpm: 120, bass: 1, mid: 1, trebleHit: 1,
      loudness: 1, music: true, intensity: 1.2,
    }, out);
    assert.ok(Math.abs(out.headY) <= POSE_LIMITS.headY);
    assert.ok(Math.abs(out.headRot) <= POSE_LIMITS.headRot);
    assert.ok(Math.abs(out.earL) <= POSE_LIMITS.ear && Math.abs(out.earR) <= POSE_LIMITS.ear);
    assert.ok(Math.abs(out.tail) <= POSE_LIMITS.tail);
    assert.ok(Math.abs(out.bodySquash) <= POSE_LIMITS.bodySquash);
  }
  const base = { t: 1, beatPhase: 0, bpm: 120, bass: 0.5, mid: 0.5, trebleHit: 0, loudness: 0.5, music: true, intensity: 1 };
  const onBeat = computePetPose({ ...base, pulse: 1 }, { ...out }).headY;
  const offBeat = computePetPose({ ...base, pulse: 0 }, { ...out }).headY;
  assert.ok(onBeat - offBeat > 2, 'head dips on the beat');
  const calm = computePetPose({ ...base, pulse: 1, loudness: 0.03 }, { ...out }).headY;
  assert.ok(calm < onBeat, 'calm nod at low energy');
  const flick = computePetPose({ ...base, pulse: 0, trebleHit: 1 }, { ...out });
  assert.ok(Math.abs(flick.earL) > 5, 'ear flick on treble transient');
  const off = computePetPose({ ...base, pulse: 1, intensity: 0 }, { ...out });
  assert.ok(Math.abs(off.headY) < 0.5 && off.earL === 0, 'beat sync off -> only breathing');
}

// ---------- accessory z-order ----------
{
  const order = accessoryDrawOrder(['shades', 'crown', 'cape', 'scarf', 'unknown']);
  const z = order.map((o) => PET_LAYER_Z[o.layer]);
  for (let i = 1; i < z.length; i++) assert.ok(z[i] >= z[i - 1], 'draw list is sorted back to front');
  assert.equal(order[0].layer, 'back');
  assert.equal(order.at(-1).id, 'shades', 'face accessories are drawn last');
  assert.ok(!order.some((o) => o.id === 'unknown'), 'unknown ids are ignored');
  // Every pet item sold in the shop has a rig layer.
  for (const it of items.filter((i) => i.group === 'pet')) {
    assert.ok(ACCESSORY_LAYERS[it.id], `pet item ${it.id} has a layer mapping`);
  }
  assert.ok(items.filter((i) => i.group === 'pet').length >= 9, 'nine pet accessories available');
}

// ---------- expressions ----------
assert.equal(resolvePetExpression({ mood: 'celebrating' }), 'stars');
assert.equal(resolvePetExpression({ mood: 'sleepy' }), 'relaxed');
assert.equal(resolvePetExpression({ mood: 'idle', stage: 'red' }), 'crying');
assert.equal(resolvePetExpression({ mood: 'alert' }), 'side-eye');
assert.equal(resolvePetExpression({ mood: 'idle', focusing: true }), 'determined');
assert.equal(resolvePetExpression({ mood: 'idle' }), 'neutral');

console.log('Pet rig springs, blink timing, beat-synced pose bounds, accessory z-order and expressions passed');
