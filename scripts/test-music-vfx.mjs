import assert from 'node:assert/strict';
import {
  computeAudioBands,
  createInitialMusicEnvelope,
  extractYouTubeVideoId,
  resolveMusicVfxScale,
  stepBeatEnvelope,
} from '../src/lib/music-vfx.ts';
import { createDefaultSettings, mergeSettingsWithDefaults } from '../src/store.ts';

assert.equal(extractYouTubeVideoId('https://youtu.be/pnO5o1udKuE'), 'pnO5o1udKuE');
assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s'), 'dQw4w9WgXcQ');
assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/abcdefghijk'), 'abcdefghijk');
assert.equal(extractYouTubeVideoId('https://example.com/nope'), null);

const silent = computeAudioBands(new Uint8Array(128));
assert.deepEqual(silent, { bass: 0, mid: 0, treble: 0 });

const loudBass = new Uint8Array(128);
for (let i = 0; i < 15; i++) loudBass[i] = 255;
for (let i = 15; i < 61; i++) loudBass[i] = 128;
for (let i = 61; i < 128; i++) loudBass[i] = 64;
const bands = computeAudioBands(loudBass);
assert.ok(bands.bass > 0.9);
assert.ok(bands.mid > 0.45 && bands.mid < 0.55);
assert.ok(bands.treble > 0.2 && bands.treble < 0.3);

const ultraBudget = resolveMusicVfxScale('enhanced', 'ultra', 'vivid');
assert.ok(ultraBudget.scale > 1.3 && ultraBudget.fpsCap === 60 && ultraBudget.raindropCount >= 24);
const subtleBudget = resolveMusicVfxScale('enhanced', 'ultra', 'subtle');
assert.ok(subtleBudget.scale < ultraBudget.scale);
const offBudget = resolveMusicVfxScale('off', 'ultra', 'vivid');
assert.equal(offBudget.scale, 0);

let env = createInitialMusicEnvelope();
env = stepBeatEnvelope(env, { bass: 0.95, mid: 0.5, treble: 0.4 }, 0.016, 1.32, {
  shakeEnabled: true,
  hasLoopback: true,
});
assert.ok(env.beatImpulse > 0.2);
assert.ok(env.shakeX >= -2.4 && env.shakeX <= 2.4);
assert.ok(env.shakeY >= -2.4 && env.shakeY <= 2.4);
assert.ok(env.pulseScale >= 1 && env.pulseScale <= 1.022);
assert.ok(env.bobY >= 0 && env.bobY <= 3.0);
assert.ok(env.bobRot >= -5.0 && env.bobRot <= 5.0);
assert.equal(env.vibing, true);

// When shakeEnabled is false, wallpaper shake/scale stay neutral while Mochi still vibes
const noShakeEnv = stepBeatEnvelope(env, { bass: 0.9, mid: 0.5, treble: 0.4 }, 0.016, 1.32, {
  shakeEnabled: false,
  hasLoopback: true,
});
assert.equal(noShakeEnv.shakeX, 0);
assert.equal(noShakeEnv.shakeY, 0);
assert.equal(noShakeEnv.pulseScale, 1);
assert.equal(noShakeEnv.vibing, true);

// 6 seconds of silence triggers auto-sleep, and audio return wakes it up
let sleepy = env;
for (let i = 0; i < 160; i++) {
  sleepy = stepBeatEnvelope(sleepy, { bass: 0, mid: 0, treble: 0 }, 0.05, 1.32, {
    shakeEnabled: true,
    hasLoopback: true,
  });
}
assert.ok(sleepy.silenceSec > 5.5);
assert.ok(sleepy.sleepFactor < 0.22);
assert.equal(sleepy.vibing, false);
assert.equal(sleepy.shakeX, 0);

let awake = sleepy;
for (let i = 0; i < 20; i++) {
  awake = stepBeatEnvelope(awake, { bass: 0.8, mid: 0.5, treble: 0.4 }, 0.05, 1.32, {
    shakeEnabled: true,
    hasLoopback: true,
  });
}
assert.equal(awake.silenceSec, 0);
assert.ok(awake.sleepFactor > 0.7);
assert.equal(awake.vibing, true);

const defaults = createDefaultSettings('vi');
assert.equal(defaults.musicVfxMode, 'cinema');
assert.equal(defaults.musicVfxIntensity, 'vivid');
assert.equal(defaults.musicVfxShake, true);
const merged = mergeSettingsWithDefaults(defaults, {
  musicVfxMode: 'raindrop',
  musicVfxIntensity: 'subtle',
  musicVfxShake: false,
});
assert.equal(merged.musicVfxMode, 'raindrop');
assert.equal(merged.musicVfxIntensity, 'subtle');
assert.equal(merged.musicVfxShake, false);
const sanitized = mergeSettingsWithDefaults(
  defaults,
  JSON.parse('{"musicVfxMode":"invalid","musicVfxIntensity":"bad","musicVfxShake":"nope"}')
);
assert.equal(sanitized.musicVfxMode, 'cinema');
assert.equal(sanitized.musicVfxIntensity, 'vivid');
assert.equal(sanitized.musicVfxShake, true);

console.log('Music VFX v2 DSP, Mochi bobbing, Raindrop Glass, silence auto-sleep and settings passed');
