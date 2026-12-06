import assert from 'node:assert/strict';
import { GLASS_PRESETS, resolveGlassCssVars } from '../src/lib/appearance.ts';
import {
  PERFORMANCE_PROFILES,
  resolvePerformanceCapabilities,
} from '../src/lib/performance.ts';
import {
  BUILT_IN_SCENES,
  applyStudySceneToSettings,
  captureSceneSnapshot,
  collectReferencedMediaKeys,
  createCustomScene,
  deleteCustomScene,
  duplicateStudyScene,
  renameCustomScene,
  restorePreviousScene,
} from '../src/lib/study-scenes.ts';
import { createDefaultSettings, mergeSettingsWithDefaults } from '../src/store.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('study-scenes: exports 6 curated offline built-in scenes with no external assetKeys', () => {
  assert.equal(BUILT_IN_SCENES.length, 6);
  assert.deepEqual(
    BUILT_IN_SCENES.map((s) => s.id),
    [
      'rainy_night',
      'morning_cafe',
      'forest_retreat',
      'midnight_coding',
      'deep_work',
      'minimal_workspace',
    ]
  );
  for (const scene of BUILT_IN_SCENES) {
    assert.equal(scene.builtIn, true);
    assert.equal(scene.snapshot.background.assetKey, null);
    assert.ok(
      scene.snapshot.background.kind === 'gradient' ||
        scene.snapshot.background.kind === 'original'
    );
  }
});

test('study-scenes: CRUD (create, rename, duplicate, delete) preserves built-ins and updates custom scenes', () => {
  const settings = createDefaultSettings('vi');
  const custom = createCustomScene(settings, '  Late Thesis Sprint  ');
  assert.equal(custom.name, 'Late Thesis Sprint');
  assert.equal(custom.builtIn, false);
  assert.ok(custom.id.startsWith('scene-'));

  let list = [custom];
  list = renameCustomScene(list, custom.id, 'Exam Week');
  assert.equal(list[0].name, 'Exam Week');
  assert.equal(list[0].snapshot.name, 'Exam Week');

  list = duplicateStudyScene(list, BUILT_IN_SCENES[0]);
  assert.equal(list.length, 2);
  assert.equal(list[1].builtIn, false);
  assert.ok(list[1].name.includes('(Copy)'));

  list = deleteCustomScene(list, custom.id);
  assert.equal(list.length, 1);
  assert.equal(list[0].builtIn, false);

  // Built-in scenes cannot be deleted by deleteCustomScene
  const withBuiltIn = [BUILT_IN_SCENES[0], ...list];
  assert.equal(deleteCustomScene(withBuiltIn, BUILT_IN_SCENES[0].id).length, withBuiltIn.length);
});

test('study-scenes: applyStudySceneToSettings + restorePreviousScene round-trips cleanly', () => {
  const base = createDefaultSettings('en');
  const customBg = {
    ...base.background,
    kind: 'image',
    assetKey: 'bg-custom-1.jpg',
    recent: [
      {
        assetKey: 'bg-recent-1.jpg',
        kind: 'image',
        name: 'recent.jpg',
        mime: 'image/jpeg',
        addedAt: '2026-12-01T00:00:00Z',
      },
    ],
  };
  const initial = mergeSettingsWithDefaults(base, {
    themeMode: 'light',
    background: customBg,
    performanceProfile: 'ultra',
  });

  const rainy = BUILT_IN_SCENES[0];
  const applied = mergeSettingsWithDefaults(
    initial,
    applyStudySceneToSettings(initial, rainy)
  );
  assert.equal(applied.activeSceneId, 'rainy_night');
  assert.equal(applied.themeMode, 'dark');
  assert.equal(applied.background.gradientId, 'midnight-indigo');
  assert.equal(applied.background.recent.length, 1); // recent preserved!
  assert.equal(applied.previousSceneSnapshot?.background.assetKey, 'bg-custom-1.jpg');

  const restorePatch = restorePreviousScene(applied);
  assert.ok(restorePatch !== null);
  const restored = mergeSettingsWithDefaults(applied, restorePatch);
  assert.equal(restored.activeSceneId, null);
  assert.equal(restored.previousSceneSnapshot, null);
  assert.equal(restored.themeMode, 'light');
  assert.equal(restored.background.kind, 'image');
  assert.equal(restored.background.assetKey, 'bg-custom-1.jpg');
  assert.equal(restored.performanceProfile, 'ultra');
});

test('study-scenes: HARD SAFETY RULE — apply & restore NEVER flip camera/guard/opt-in monitoring flags', () => {
  const base = createDefaultSettings('vi');
  const lockedOff = mergeSettingsWithDefaults(base, {
    focusGuardEnabled: false,
    headDownMonitoringEnabled: false,
    drowsinessEnabled: false,
    postureGuardEnabled: false,
  });

  for (const scene of BUILT_IN_SCENES) {
    const patch = applyStudySceneToSettings(lockedOff, scene);
    assert.equal('focusGuardEnabled' in patch, false);
    assert.equal('headDownMonitoringEnabled' in patch, false);
    assert.equal('drowsinessEnabled' in patch, false);
    assert.equal('postureGuardEnabled' in patch, false);

    const applied = mergeSettingsWithDefaults(lockedOff, patch);
    assert.equal(applied.focusGuardEnabled, false);
    assert.equal(applied.headDownMonitoringEnabled, false);
    assert.equal(applied.drowsinessEnabled, false);
    assert.equal(applied.postureGuardEnabled, false);

    const restorePatch = restorePreviousScene(applied);
    assert.ok(restorePatch !== null);
    assert.equal('focusGuardEnabled' in restorePatch, false);
    assert.equal('headDownMonitoringEnabled' in restorePatch, false);
    assert.equal('drowsinessEnabled' in restorePatch, false);
    assert.equal('postureGuardEnabled' in restorePatch, false);
  }
});

test('study-scenes: collectReferencedMediaKeys protects assets in bg, recent, scenes, and previousSnapshot', () => {
  const base = createDefaultSettings('vi');
  const sceneWithAsset = createCustomScene(
    mergeSettingsWithDefaults(base, {
      background: { ...base.background, kind: 'image', assetKey: 'bg-scene.png' },
    }),
    'Scene Asset'
  );
  const prevSnap = captureSceneSnapshot(
    mergeSettingsWithDefaults(base, {
      background: { ...base.background, kind: 'image', assetKey: 'bg-prev.webp' },
    })
  );
  const full = mergeSettingsWithDefaults(base, {
    background: {
      ...base.background,
      kind: 'image',
      assetKey: 'bg-current.jpg',
      recent: [
        {
          assetKey: 'bg-recent.jpg',
          kind: 'image',
          name: 'r.jpg',
          mime: 'image/jpeg',
          addedAt: '2026-12-01T00:00:00Z',
        },
      ],
    },
    studyScenes: [sceneWithAsset],
    previousSceneSnapshot: prevSnap,
  });

  const keys = collectReferencedMediaKeys(full);
  assert.deepEqual(
    [...keys].sort(),
    ['bg-current.jpg', 'bg-prev.webp', 'bg-recent.jpg', 'bg-scene.png']
  );
});

test('performance: defaults to ultra, resolves capabilities, and caps resolveGlassCssVars blur/sheen', () => {
  assert.equal(createDefaultSettings('vi').performanceProfile, 'ultra');
  assert.deepEqual(Object.keys(PERFORMANCE_PROFILES), ['ultra', 'balanced', 'battery_saver']);

  const ultra = resolvePerformanceCapabilities('ultra', false);
  assert.equal(ultra.maxBlurPx, 40);
  assert.equal(ultra.allowVideoBackground, true);
  assert.equal(ultra.allowGlassSheen, true);
  assert.equal(ultra.disableDecorativeMotion, false);

  const battery = resolvePerformanceCapabilities('battery_saver', false);
  assert.equal(battery.maxBlurPx, 12);
  assert.equal(battery.allowVideoBackground, false);
  assert.equal(battery.allowGlassSheen, false);
  assert.equal(battery.effectiveRankIntensity, 'minimal');
  assert.equal(battery.disableDecorativeMotion, true);

  const reduced = resolvePerformanceCapabilities('ultra', true);
  assert.equal(reduced.allowVideoBackground, false);
  assert.equal(reduced.disableDecorativeMotion, true);
  assert.equal(reduced.effectiveRankIntensity, 'minimal');

  // resolveGlassCssVars caps blur at perfCaps.maxBlurPx & suppresses sheen when disallowed
  const frostedFull = resolveGlassCssVars(GLASS_PRESETS.frosted, 'light', true, ultra);
  const frostedBattery = resolveGlassCssVars(GLASS_PRESETS.frosted, 'light', true, battery);
  assert.equal(frostedFull['--glass-blur'], '22px');
  assert.equal(frostedBattery['--glass-blur'], '12px');
  assert.ok(frostedFull['--glass-sheen'].startsWith('linear-gradient('));
  assert.equal(frostedBattery['--glass-sheen'], 'none');
});

console.log(`\nAll ${passed} Study Scenes & Performance tests passed!`);
