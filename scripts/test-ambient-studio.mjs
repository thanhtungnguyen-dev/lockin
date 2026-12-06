import assert from 'node:assert/strict';
import {
  AMBIENT_LAYERS,
  AMBIENT_PRESETS,
  AMBIENT_TRACKS,
  getAmbientMixerSnapshot,
  getAmbientState,
  setAmbientVolume,
  startAmbient,
  stopAllAmbient,
  stopAmbient,
  syncAmbientEngine,
} from '../src/lib/ambient.ts';
import { createDefaultSettings, mergeSettingsWithDefaults } from '../src/store.ts';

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

console.log(`\nAll ${passed} Ambient Studio tests passed!`);
