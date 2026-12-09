import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AMBIENT_LAYERS,
  AMBIENT_PRESETS,
  AMBIENT_SAMPLE_URLS,
  AMBIENT_TRACKS,
  VossMcCartneyModulator,
  getAmbientMixerSnapshot,
  getAmbientState,
  setAmbientVolume,
  startAmbient,
  stopAllAmbient,
  stopAmbient,
  syncAmbientEngine,
} from '../src/lib/ambient.ts';
import { createDefaultSettings, mergeSettingsWithDefaults } from '../src/store.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('ambient: exports all 12 layers across 4 categories (rain, nature, cozy, focus)', () => {
  assert.equal(AMBIENT_LAYERS.length, 12);
  const ids = AMBIENT_LAYERS.map((l) => l.id);
  assert.deepEqual(ids, [
    'rain',
    'heavy_rain',
    'thunder',
    'forest',
    'wind',
    'ocean',
    'hearth',
    'cafe',
    'library',
    'brown',
    'pink',
    'fan',
  ]);
  const categories = new Set(AMBIENT_LAYERS.map((l) => l.category));
  assert.deepEqual([...categories].sort(), ['cozy', 'focus', 'nature', 'rain']);
  for (const layer of AMBIENT_LAYERS) {
    assert.ok(layer.defaultVolume > 0 && layer.defaultVolume <= 1);
  }
});

test('ambient: exports all 9 multi-layer presets with valid layer IDs and volumes', () => {
  const expected = [
    'rainy_night',
    'deep_focus',
    'cozy_cafe',
    'forest_escape',
    'midnight_coding',
    'quiet_library',
    'ocean_retreat',
    'stormy_evening',
    'zen_mode',
  ];
  assert.deepEqual(Object.keys(AMBIENT_PRESETS), expected);
  const validIds = new Set(AMBIENT_LAYERS.map((l) => l.id));
  for (const id of expected) {
    const preset = AMBIENT_PRESETS[id];
    assert.equal(preset.id, id);
    assert.ok(preset.masterVolume > 0 && preset.masterVolume <= 1);
    const layerEntries = Object.entries(preset.layers);
    assert.ok(layerEntries.length >= 2, `Preset ${id} should blend multiple layers`);
    for (const [layerId, vol] of layerEntries) {
      assert.ok(validIds.has(layerId), `Unknown layer ${layerId} in preset ${id}`);
      assert.ok(vol > 0 && vol <= 1);
    }
  }
});

test('ambient: backward-compatible startAmbient/stopAmbient/setAmbientVolume/getAmbientState work safely in Node', () => {
  assert.deepEqual(AMBIENT_TRACKS, ['rain', 'brown', 'cafe', 'hearth']);
  assert.equal(startAmbient('rain', 0.6), false); // Node has no AudioContext
  assert.equal(getAmbientState().playing, false);
  setAmbientVolume(1.8);
  assert.equal(getAmbientState().volume, 1);
  setAmbientVolume(-0.4);
  assert.equal(getAmbientState().volume, 0);
  stopAmbient();
  assert.equal(getAmbientState().track, null);
});

test('ambient: syncAmbientEngine updates logical mixer snapshot, clamps volumes, and stops cleanly', () => {
  const preset = AMBIENT_PRESETS.rainy_night;
  syncAmbientEngine({
    masterVolume: 1.5, // clamped to 1
    playing: true,
    layers: { ...preset.layers, fan: -0.2, wind: 0 },
    activePresetId: 'rainy_night',
    savedMixes: [],
    startWithFocus: true,
    pauseDuringBreaks: true,
    continueAfterFocus: false,
    autoRestoreOnLaunch: false,
  });

  const snap = getAmbientMixerSnapshot();
  assert.equal(snap.playing, true);
  assert.equal(snap.masterVolume, 1);
  assert.equal(snap.activePresetId, 'rainy_night');
  assert.deepEqual(snap.layers, preset.layers);
  assert.equal(snap.ducked, false);

  // Pausing stops playback while preserving master/layers metadata
  syncAmbientEngine({
    masterVolume: 0.5,
    playing: false,
    layers: preset.layers,
    activePresetId: 'rainy_night',
    savedMixes: [],
    startWithFocus: false,
    pauseDuringBreaks: false,
    continueAfterFocus: false,
    autoRestoreOnLaunch: false,
  });
  assert.equal(getAmbientMixerSnapshot().playing, false);

  stopAllAmbient();
  assert.equal(getAmbientMixerSnapshot().playing, false);
});

test('ambient: default Settings and mergeSettingsWithDefaults deep-merge ambient cleanly', () => {
  const defaults = createDefaultSettings('vi');
  assert.equal(defaults.ambient.playing, false);
  assert.equal(defaults.ambient.autoRestoreOnLaunch, false);
  assert.deepEqual(defaults.ambient.layers, {});
  assert.deepEqual(defaults.ambient.savedMixes, []);

  const merged = mergeSettingsWithDefaults(defaults, {
    ambient: {
      ...defaults.ambient,
      masterVolume: 2.5,
      layers: { rain: 0.7, hearth: 0.4 },
    },
  });
  assert.equal(merged.ambient.masterVolume, 1);
  assert.deepEqual(merged.ambient.layers, { rain: 0.7, hearth: 0.4 });
  assert.equal(merged.ambient.autoRestoreOnLaunch, false);
});

test('ambient v2: VossMcCartneyModulator produces organic bounded [-1, 1] 1/f drift', () => {
  const mod = new VossMcCartneyModulator(5);
  const vals = Array.from({ length: 64 }, () => mod.next());
  assert.ok(vals.every((v) => v >= -1 && v <= 1));
  const unique = new Set(vals.map((v) => v.toFixed(4)));
  assert.ok(unique.size > 10, `Expected organic variance across 64 samples, got ${unique.size}`);
});

test('ambient v2: engine uses ConvolverNode, Minnaert rain, hearth crackles & >=10s loops', () => {
  const src = fs.readFileSync(path.join(root, 'src', 'lib', 'ambient.ts'), 'utf8');
  for (const token of [
    'createConvolver',
    'VossMcCartneyModulator',
    'triggerMinnaertRaindrop',
    'triggerHearthCrackle',
    'triggerDistantThunder',
    'const LOOP_SECONDS = 10',
  ]) {
    assert.ok(src.includes(token), `expected ${token} in src/lib/ambient.ts`);
  }
});

test('ambient v2: all 12 Kawaii animated 3D WebP symbols & static fallbacks exist and are wired in UI', () => {
  const dir = path.join(root, 'public', 'ambient-3d');
  for (const layer of AMBIENT_LAYERS) {
    const animPath = path.join(dir, `${layer.id}.webp`);
    const staticPath = path.join(dir, `${layer.id}-static.webp`);
    assert.ok(fs.existsSync(animPath), `missing animated symbol ${layer.id}.webp`);
    assert.ok(fs.existsSync(staticPath), `missing static fallback ${layer.id}-static.webp`);
    const buf = fs.readFileSync(animPath);
    assert.ok(buf.includes(Buffer.from('ANIM')) && buf.includes(Buffer.from('ANMF')), `${layer.id}.webp is not animated WebP`);
  }
  const visSrc = fs.readFileSync(path.join(root, 'src', 'components', 'AmbientLayerVisual.tsx'), 'utf8');
  const studioSrc = fs.readFileSync(path.join(root, 'src', 'components', 'AmbientStudio.tsx'), 'utf8');
  assert.ok(visSrc.includes('ambient-3d/${layerId}.webp') && visSrc.includes('-static.webp'));
  assert.ok(studioSrc.includes('ambient-live-banner') && studioSrc.includes('AmbientLayerVisual'));
});

test('ambient v1.2.16: 10 real studio .ogg loops exist, are valid Ogg/Vorbis, and stay under 4.5 MB total', () => {
  const realIds = ['rain', 'heavy_rain', 'thunder', 'forest', 'wind', 'ocean', 'hearth', 'cafe', 'library', 'fan'];
  const audioDir = path.join(root, 'public', 'ambient-audio');
  let totalBytes = 0;
  for (const id of realIds) {
    assert.equal(AMBIENT_SAMPLE_URLS[id], `./ambient-audio/${id}.ogg`);
    const filePath = path.join(audioDir, `${id}.ogg`);
    assert.ok(fs.existsSync(filePath), `missing studio audio ${id}.ogg`);
    const size = fs.statSync(filePath).size;
    assert.ok(size > 20 * 1024 && size < 500 * 1024, `${id}.ogg size ${size} bytes out of range`);
    const hdr = fs.readFileSync(filePath).subarray(0, 4).toString('ascii');
    assert.equal(hdr, 'OggS', `${id}.ogg missing OggS header`);
    totalBytes += size;
  }
  assert.ok(totalBytes < 4.5 * 1024 * 1024, `ambient-audio total ${totalBytes} exceeds 4.5 MB`);
});

console.log(`\nAll ${passed} Ambient Studio tests passed!`);
