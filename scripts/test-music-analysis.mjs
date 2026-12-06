import assert from 'node:assert/strict';
import {
  computeBands6,
  computeMusicMotion,
  FlashGuard,
  MAX_SHAKE_DEG,
  MAX_SHAKE_PX,
  maxFlashesPerSecond,
  MusicAnalyzer,
  paletteFromPixels,
  rgbToOklch,
  PALETTE_CHROMA_MAX,
  smoothAR,
  softLimit,
} from '../src/lib/music-analysis.ts';

const SR = 48000;
const FFT = 2048;
const BINS = FFT / 2;
const HZ = SR / FFT;

// Deterministic PRNG
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------- 6 bands ----------
{
  const spec = new Uint8Array(BINS);
  for (let i = Math.floor(60 / HZ); i < Math.ceil(250 / HZ); i++) spec[i] = 255;
  const out = computeBands6(spec, SR, FFT, new Float32Array(6));
  assert.ok(out[1] > 0.85, `bass band lit (${out[1]})`);
  assert.ok(out[3] === 0 && out[5] === 0, 'mid / treble dark');
  const tre = new Uint8Array(BINS);
  for (let i = Math.floor(4000 / HZ); i < BINS; i++) tre[i] = 200;
  const o2 = computeBands6(tre, SR, FFT, new Float32Array(6));
  assert.ok(o2[5] > 0.7 && o2[0] === 0 && o2[1] === 0, 'treble band isolates hi-hats');
}

// ---------- smoothing ----------
{
  let v = 0;
  for (let i = 0; i < 6; i++) v = smoothAR(v, 1, 1 / 60, 60, 300); // 100 ms
  assert.ok(v > 0.75, 'attack ~60 ms reaches 75% within 100 ms');
  let r = 1;
  for (let i = 0; i < 6; i++) r = smoothAR(r, 0, 1 / 60, 60, 300);
  assert.ok(r > 0.65, 'release ~300 ms is much slower than attack');
}

// ---------- limiter ----------
for (let x = -1; x <= 20; x += 0.01) {
  const y = softLimit(x);
  assert.ok(y >= 0 && y <= 1, `softLimit(${x}) = ${y} stays in [0,1]`);
}
assert.equal(softLimit(0.5), 0.5, 'limiter is transparent below the knee');

// ---------- synthetic drum loop -> onsets, BPM, phase ----------
function runLoop(bpm, seconds, fps = 60) {
  const rand = rng(bpm * 7);
  const a = new MusicAnalyzer(BINS);
  const spec = new Uint8Array(BINS);
  const period = 60 / bpm;
  const kickBins = Math.ceil(150 / HZ);
  const beats = [];
  const predicted = [];
  let onsets = 0;
  let maxBand = 0;
  const glow = [];
  const dt = 1 / fps;
  for (let f = 0; f < seconds * fps; f++) {
    const t = f * dt;
    const since = t % period;
    const kick = Math.exp(-since / 0.07);
    const hat = Math.exp(-((t + period / 2) % (period / 2)) / 0.03);
    for (let i = 0; i < BINS; i++) {
      const noise = 18 + rand() * 10;
      let v = noise;
      if (i < kickBins) v += 220 * kick;
      else if (i * HZ > 6000) v += 60 * hat;
      else v += 30 * kick;
      spec[i] = Math.min(255, v);
    }
    const fr = a.analyze(spec, SR, FFT, dt, t * 1000);
    if (fr.onset > 0) onsets += 1;
    if (a.tempo.beatNow && t > seconds * 0.6) predicted.push(t);
    for (const b of fr.bands) maxBand = Math.max(maxBand, b);
    glow.push(fr.glow);
  }
  for (let k = 0; k * period <= seconds + period; k++) beats.push(k * period);
  return { a, beats, predicted, onsets, maxBand, glow, fps };
}

for (const bpm of [96, 120, 128, 140]) {
  const r = runLoop(bpm, 14);
  const est = r.a.tempo.bpm;
  assert.ok(Math.abs(est - bpm) <= 3, `BPM ${bpm}: estimated ${est.toFixed(1)} within ±3`);
  const expectedOnsets = (14 * bpm) / 60;
  assert.ok(r.onsets >= expectedOnsets * 0.8, `BPM ${bpm}: onsets ${r.onsets} ~ ${expectedOnsets.toFixed(0)}`);
  assert.ok(r.maxBand <= 1, 'smoothed bands never exceed 1.0');
  // Beat phase: predicted beats land within 50 ms of the real kick.
  let worst = 0;
  let sum = 0;
  for (const p of r.predicted) {
    let best = Infinity;
    for (const b of r.beats) best = Math.min(best, Math.abs(b - p));
    worst = Math.max(worst, best);
    sum += best;
  }
  const mean = sum / Math.max(1, r.predicted.length);
  assert.ok(r.predicted.length > 5, 'predicted beats are produced');
  assert.ok(mean <= 0.05, `BPM ${bpm}: mean predicted-beat offset ${(mean * 1000).toFixed(1)} ms <= 50 ms`);
  assert.ok(maxFlashesPerSecond(r.glow, r.fps) <= 3, `BPM ${bpm}: glow flashes <= 3/s`);
  if (bpm === 128) console.log(`  128 BPM -> est ${est.toFixed(2)}, mean beat offset ${(mean * 1000).toFixed(1)} ms, worst ${(worst * 1000).toFixed(1)} ms`);
}

// ---------- flash guard against a hostile 10 Hz strobe ----------
{
  const g = new FlashGuard();
  const out = [];
  let maxStep = 0;
  let prev = 0;
  for (let f = 0; f < 600; f++) {
    const t = f / 60;
    const target = Math.floor(t * 20) % 2 === 0 ? 1 : 0; // 10 Hz full-range square wave
    const v = g.step(target, 1 / 60, t * 1000);
    maxStep = Math.max(maxStep, Math.abs(v - prev));
    prev = v;
    out.push(v);
  }
  const worst = maxFlashesPerSecond(out, 60);
  assert.ok(worst <= 3, `10 Hz strobe input limited to ${worst} flashes/s`);
  assert.ok(maxStep <= 3.2 / 60 + 1e-6, `luminance change per frame capped (${maxStep.toFixed(3)})`);
}

// ---------- breathing fallback ----------
{
  const a = new MusicAnalyzer(BINS);
  let maxPulse = 0;
  const glow = [];
  for (let f = 0; f < 60 * 20; f++) {
    const fr = a.breathe(f / 60, 1 / 60, (f / 60) * 1000);
    maxPulse = Math.max(maxPulse, fr.pulse);
    glow.push(fr.glow);
  }
  assert.equal(maxPulse, 0, 'breathing mode never fires beats');
  assert.equal(a.frame.source, 'breathing');
  assert.equal(maxFlashesPerSecond(glow, 60), 0, 'breathing mode has no flashes');
}

// ---------- silence sleep ----------
{
  const a = new MusicAnalyzer(BINS);
  const quiet = new Uint8Array(BINS);
  for (let f = 0; f < 60 * 7; f++) a.analyze(quiet, SR, FFT, 1 / 60, (f / 60) * 1000);
  assert.ok(a.frame.silenceSec > 5 && a.frame.awake < 0.3, 'silence for >5 s puts effects to sleep');
}

// ---------- beat shake bounds ----------
{
  const m = { shakeX: 0, shakeY: 0, rotateDeg: 0, scale: 1 };
  for (let i = 0; i < 2000; i++) {
    computeMusicMotion({ pulse: 1, bass: 1, awake: 1, beatPhase: 0 }, i / 60, 1.2, true, m);
    assert.ok(Math.abs(m.shakeX) <= MAX_SHAKE_PX && Math.abs(m.shakeY) <= MAX_SHAKE_PX);
    assert.ok(Math.abs(m.rotateDeg) <= MAX_SHAKE_DEG);
    assert.ok(m.scale >= 1 && m.scale <= 1.02);
  }
  computeMusicMotion({ pulse: 1, bass: 1, awake: 1, beatPhase: 0 }, 1, 1, false, m);
  assert.deepEqual(m, { shakeX: 0, shakeY: 0, rotateDeg: 0, scale: 1 }, 'shake off -> neutral');
}

// ---------- palette ----------
{
  const px = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < 256; i++) {
    const c = i < 128 ? [250, 20, 30] : i < 200 ? [20, 40, 240] : [250, 250, 245];
    px.set([...c, 255], i * 4);
  }
  const pal = paletteFromPixels(px);
  assert.equal(pal.length, 4);
  for (const hex of pal) {
    assert.match(hex, /^#[0-9a-f]{6}$/);
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const o = rgbToOklch(r, g, b);
    assert.ok(o.c <= PALETTE_CHROMA_MAX + 0.01, `chroma clamped (${o.c.toFixed(3)})`);
    assert.ok(o.l >= 0.55 && o.l <= 0.82, `lightness in calm band (${o.l.toFixed(2)})`);
  }
  assert.equal(new Set(pal).size, 4, 'four distinct palette colours');
}

console.log('Music analysis: 6 bands, A/R smoothing, limiter, onsets, BPM ±3, beat phase <=50 ms, flash cap, breathing, palette passed');
