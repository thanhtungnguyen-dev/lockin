import assert from 'node:assert/strict';
import {
  BACKGROUND_GRADIENTS,
  GLASS_PRESETS,
  computeRecommendedResolution,
  evaluateMediaQuality,
  resolveGlassCssVars,
  sampleImageLuminance,
} from '../src/lib/appearance.ts';
import { exportBackupJson, parseAndValidateBackup } from '../src/lib/backup.ts';
import { appReducer, createDefaultSettings, createSeedState } from '../src/store.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

function parseRgbaAlpha(rgba) {
  const m = rgba.match(/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([0-9.]+)\s*\)/);
  assert.ok(m, `Expected rgba() string, got: ${rgba}`);
  return Number(m[1]);
}

test('appearance: all 6 GLASS_PRESETS exist and have genuinely distinct signatures', () => {
  const keys = ['original', 'soft', 'frosted', 'crystal', 'midnight', 'dark_glass'];
  assert.deepEqual(Object.keys(GLASS_PRESETS), keys);
  const signatures = new Set(
    keys.map((k) => {
      const p = GLASS_PRESETS[k];
      assert.equal(p.preset, k);
      return `${p.transparency}|${p.blurPx}|${p.dimming}|${p.tintStrength}|${p.borderVisibility}`;
    })
  );
  assert.equal(signatures.size, 6);
});

test('appearance: BACKGROUND_GRADIENTS has 6 curated gradients including default warm-cream', () => {
  assert.equal(BACKGROUND_GRADIENTS.length, 6);
  assert.ok(BACKGROUND_GRADIENTS.some((g) => g.id === 'warm-cream'));
  for (const g of BACKGROUND_GRADIENTS) {
    assert.ok(g.nameVi.length > 0 && g.nameEn.length > 0);
    assert.ok(g.css.includes('gradient'));
    assert.ok(g.avgLuminance >= 0 && g.avgLuminance <= 1);
  }
});

test('appearance: resolveGlassCssVars enforces readability floor when readabilityProtection is true', () => {
  const extremeGlass = {
    preset: 'custom',
    transparency: 0.85,
    blurPx: 18,
    dimming: 0.02,
    tintStrength: 0,
    borderVisibility: 0.5,
    intensity: 1,
    highlights: true,
    readabilityProtection: true,
  };

  const protectedLight = resolveGlassCssVars(extremeGlass, 'light', true);
  const protectedDark = resolveGlassCssVars(extremeGlass, 'dark', true);
  const unprotectedLight = resolveGlassCssVars(
    { ...extremeGlass, readabilityProtection: false },
    'light',
    true
  );

  for (const key of [
    '--glass-surface',
    '--glass-surface-strong',
    '--glass-surface-hover',
    '--glass-blur',
    '--glass-saturate',
    '--glass-border',
    '--glass-highlight',
    '--glass-highlight-soft',
    '--glass-sheen',
    '--glass-scrim',
  ]) {
    assert.ok(key in protectedLight, `Missing CSS var ${key}`);
  }

  assert.ok(parseRgbaAlpha(protectedLight['--glass-surface']) >= 0.66);
  assert.ok(parseRgbaAlpha(protectedLight['--glass-surface-strong']) >= 0.84);
  assert.ok(parseRgbaAlpha(protectedDark['--glass-surface']) >= 0.64);
  assert.ok(parseRgbaAlpha(protectedDark['--glass-surface-strong']) >= 0.78);
  assert.ok(parseRgbaAlpha(protectedLight['--glass-scrim']) >= 0.14);
  assert.ok(
    parseRgbaAlpha(unprotectedLight['--glass-surface']) <
      parseRgbaAlpha(protectedLight['--glass-surface'])
  );
  assert.ok(
    parseRgbaAlpha(unprotectedLight['--glass-surface-strong']) <
      parseRgbaAlpha(protectedLight['--glass-surface-strong'])
  );

  // Luminous glass presets & CSS vars
  const frostedLight = resolveGlassCssVars(GLASS_PRESETS.frosted, 'light', true);
  const frostedDark = resolveGlassCssVars(GLASS_PRESETS.frosted, 'dark', true);
  const frostedUnprotected = resolveGlassCssVars(
    { ...GLASS_PRESETS.frosted, readabilityProtection: false },
    'light',
    true
  );
  const softLight = resolveGlassCssVars(GLASS_PRESETS.soft, 'light', true);
  const crystalLight = resolveGlassCssVars(GLASS_PRESETS.crystal, 'light', true);
  const crystalDark = resolveGlassCssVars(GLASS_PRESETS.crystal, 'dark', true);
  const crystalUnprotected = resolveGlassCssVars(
    { ...GLASS_PRESETS.crystal, readabilityProtection: false },
    'light',
    true
  );
  const midnightDark = resolveGlassCssVars(GLASS_PRESETS.midnight, 'dark', true);

  assert.equal(frostedLight['--glass-saturate'], '1.48');
  assert.equal(crystalLight['--glass-saturate'], '1.72');
  assert.equal(midnightDark['--glass-saturate'], '1.5');
  assert.equal(softLight['--glass-saturate'], '1.22');
  assert.ok(frostedLight['--glass-sheen'].startsWith('linear-gradient(135deg,'));
  assert.equal(softLight['--glass-sheen'], 'none');
  assert.ok(parseRgbaAlpha(crystalLight['--glass-highlight-soft']) > 0);
  assert.equal(parseRgbaAlpha(softLight['--glass-highlight-soft']), 0);

  assert.ok(parseRgbaAlpha(frostedLight['--glass-surface']) >= 0.56);
  assert.ok(parseRgbaAlpha(frostedDark['--glass-surface']) >= 0.58);
  assert.ok(parseRgbaAlpha(frostedLight['--glass-surface-strong']) >= 0.78);
  assert.ok(parseRgbaAlpha(frostedDark['--glass-surface-strong']) >= 0.74);
  assert.ok(
    parseRgbaAlpha(frostedLight['--glass-surface']) >
      parseRgbaAlpha(frostedUnprotected['--glass-surface'])
  );

  assert.ok(parseRgbaAlpha(crystalLight['--glass-surface']) >= 0.42);
  assert.ok(parseRgbaAlpha(crystalDark['--glass-surface']) >= 0.44);
  assert.ok(parseRgbaAlpha(crystalLight['--glass-surface-strong']) >= 0.68);
  assert.ok(parseRgbaAlpha(crystalDark['--glass-surface-strong']) >= 0.64);
  assert.ok(parseRgbaAlpha(crystalLight['--glass-border']) <= 0.68);
  assert.ok(parseRgbaAlpha(crystalDark['--glass-border']) <= 0.36);
  assert.ok(
    parseRgbaAlpha(crystalLight['--glass-surface']) >
      parseRgbaAlpha(crystalUnprotected['--glass-surface'])
  );

  assert.ok(parseRgbaAlpha(midnightDark['--glass-surface']) >= 0.54);
  assert.ok(parseRgbaAlpha(midnightDark['--glass-surface-strong']) >= 0.72);

  // Dark Glass & Apple-clear 100% transparency
  const darkGlass = resolveGlassCssVars(GLASS_PRESETS.dark_glass, 'dark', true);
  assert.equal(darkGlass['--glass-saturate'], '1.75');
  assert.ok(parseRgbaAlpha(darkGlass['--glass-surface']) <= 0.34);

  const appleClear = resolveGlassCssVars(
    { ...GLASS_PRESETS.dark_glass, preset: 'custom', transparency: 1.0, tintStrength: 0 },
    'dark',
    true
  );
  assert.ok(parseRgbaAlpha(appleClear['--glass-surface']) <= 0.1);
});

test('appearance: computeRecommendedResolution scales once by DPR without double-counting', () => {
  // 1920x1080 CSS screen at 1.5x Windows scaling -> 2880x1620 physical (NOT 1.5^2 = 4320x2430)
  const rec = computeRecommendedResolution(1280, 720, 1920, 1080, 1.5);
  assert.equal(rec.windowTarget.width, 1920);
  assert.equal(rec.windowTarget.height, 1080);
  assert.equal(rec.windowTarget.aspect, '16:9');
  assert.equal(rec.fullscreenTarget.width, 2880);
  assert.equal(rec.fullscreenTarget.height, 1620);
  assert.equal(rec.fullscreenTarget.aspect, '16:9');
  assert.ok(rec.presets.length >= 3);
});

test('appearance: evaluateMediaQuality detects low resolution and stretch distortion accurately', () => {
  const sharpCover = evaluateMediaQuality(2560, 1440, 1920, 1080, 'cover');
  assert.equal(sharpCover.lowResolution, false);
  assert.equal(sharpCover.distorted, false);
  assert.equal(sharpCover.messageVi, null);
  assert.equal(sharpCover.messageEn, null);

  const lowRes = evaluateMediaQuality(800, 600, 1920, 1080, 'cover');
  assert.equal(lowRes.lowResolution, true);
  assert.equal(lowRes.distorted, false);
  assert.ok(lowRes.messageVi && lowRes.messageEn);

  // Portrait image stretched onto 16:9 desktop
  const stretched = evaluateMediaQuality(2000, 3000, 1920, 1080, 'stretch');
  assert.equal(stretched.lowResolution, false);
  assert.equal(stretched.distorted, true);
  assert.ok(stretched.aspectDiffRatio > 0.12);
  assert.ok(stretched.messageVi && stretched.messageEn);

  // Same portrait image in cover mode is NOT flagged as distorted
  const covered = evaluateMediaQuality(2000, 3000, 1920, 1080, 'cover');
  assert.equal(covered.distorted, false);
});

test('appearance: sampleImageLuminance safely falls back to 0.5 in Node/non-DOM env', () => {
  assert.equal(sampleImageLuminance({}), 0.5);
});

test('backup & store: exports app:"lockin", imports legacy OnTap/ontap & lockin backups, deep-merges settings', () => {
  const today = '2026-12-01';
  const seed = createSeedState(today, 'vi');

  // Export uses app: 'lockin'
  const exportedRaw = exportBackupJson(seed);
  const exportedObj = JSON.parse(exportedRaw);
  assert.equal(exportedObj.app, 'lockin');
  assert.equal(exportedObj.version, 2);

  const lockinRes = parseAndValidateBackup(exportedRaw);
  assert.equal(lockinRes.ok, true);

  // Legacy 'OnTap' and 'ontap' envelopes with partial/missing background & glass
  for (const legacyApp of ['OnTap', 'ontap']) {
    const legacyState = structuredClone(seed);
    delete legacyState.settings.background;
    delete legacyState.settings.glass;
    delete legacyState.settings.themeMode;
    delete legacyState.settings.launchMinimizedToTray;
    legacyState.settings.theme = 'dark';

    const raw = JSON.stringify({
      version: 2,
      exportedAt: '2026-11-26T00:00:00.000Z',
      app: legacyApp,
      state: legacyState,
    });

    const parsed = parseAndValidateBackup(raw);
    assert.equal(parsed.ok, true, `Expected legacy app "${legacyApp}" to be accepted`);
    assert.equal(parsed.state.settings.theme, 'dark');
    assert.equal(parsed.state.settings.themeMode, 'dark');
    assert.equal(parsed.state.settings.launchMinimizedToTray, false);
    assert.equal(parsed.state.settings.background.kind, 'original');
    assert.equal(parsed.state.settings.background.fit, 'cover');
    assert.equal(parsed.state.settings.glass.preset, 'original');
    assert.equal(parsed.state.settings.glass.readabilityProtection, true);
  }

  // UPDATE_SETTINGS deep-merges background & glass and syncs themeMode <-> theme
  let st = createSeedState(today, 'vi');
  st = appReducer(st, {
    type: 'UPDATE_SETTINGS',
    partial: {
      themeMode: 'dark',
      background: { ...st.settings.background, kind: 'gradient', gradientId: 'midnight-indigo' },
      glass: { ...st.settings.glass, preset: 'frosted', blurPx: 24 },
    },
  });
  assert.equal(st.settings.theme, 'dark');
  assert.equal(st.settings.themeMode, 'dark');
  assert.equal(st.settings.background.gradientId, 'midnight-indigo');
  assert.equal(st.settings.background.fit, 'cover');
  assert.equal(st.settings.glass.preset, 'frosted');
  assert.equal(st.settings.glass.readabilityProtection, true);

  // Defaults sanity check
  const defaults = createDefaultSettings('en');
  assert.equal(defaults.launchMinimizedToTray, false);
  assert.equal(defaults.themeMode, 'light');
  assert.equal(defaults.background.kind, 'original');
  assert.equal(defaults.glass.preset, 'original');
});

console.log(`\nAll ${passed} appearance & migration tests passed.`);
