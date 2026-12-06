import assert from 'node:assert/strict';
import {
  DEFAULT_EFFECT_SETTINGS,
  musicIntensityFor,
  normalizeEffectSettings,
  resolveEffectGate,
} from '../src/lib/effect-settings.ts';
import { createDefaultSettings, mergeSettingsWithDefaults } from '../src/store.ts';

// ---------- defaults ----------
const defaults = createDefaultSettings('vi');
assert.equal(defaults.effects.tier, 'ultra', 'default tier is Ultra');
assert.deepEqual(defaults.effects, DEFAULT_EFFECT_SETTINGS);
assert.notEqual(defaults.effects, DEFAULT_EFFECT_SETTINGS, 'defaults are a copy, not the shared constant');

// ---------- migration from old saves ----------
{
  // v1.1 save: no `effects` object at all.
  const legacy = { ...defaults };
  delete legacy.effects;
  const loaded = mergeSettingsWithDefaults(createDefaultSettings('vi'), legacy, { migrateEffects: true, migrateLegacyFocusGuard: true });
  assert.equal(loaded.effects.tier, 'ultra', 'old save with enhanced rank intensity lands on Ultra');
  assert.equal(loaded.musicVfxMode, legacy.musicVfxMode, 'other settings untouched');

  const quiet = { ...legacy, rankEffectIntensity: 'minimal' };
  assert.equal(
    mergeSettingsWithDefaults(createDefaultSettings('vi'), quiet, { migrateEffects: true }).effects.tier,
    'minimal',
    'a user who had turned rank effects down keeps a calm tier',
  );
  const off = { ...legacy, rankEffectIntensity: 'off' };
  const offLoaded = mergeSettingsWithDefaults(createDefaultSettings('vi'), off, { migrateEffects: true });
  assert.equal(offLoaded.effects.tier, 'minimal');
  assert.equal(offLoaded.effects.rankHolo, false, 'rank effects off -> holo off');
}

// Partial / corrupted effects objects are repaired field by field.
{
  const fixed = normalizeEffectSettings({ tier: 'nope', celebration: false, debugHud: 'yes' });
  assert.equal(fixed.tier, 'ultra');
  assert.equal(fixed.celebration, false);
  assert.equal(fixed.debugHud, false);
  assert.equal(fixed.version, 1);
  assert.deepEqual(normalizeEffectSettings(null), DEFAULT_EFFECT_SETTINGS);
}

// A settings patch (UPDATE_SETTINGS) never resets effects.
{
  const current = { ...defaults, effects: { ...defaults.effects, tier: 'balanced', rewardOrbs: false } };
  const patched = mergeSettingsWithDefaults(current, { rankEffectIntensity: 'minimal' });
  assert.equal(patched.effects.tier, 'balanced', 'unrelated patch keeps the tier');
  assert.equal(patched.effects.rewardOrbs, false);
  const tierPatch = mergeSettingsWithDefaults(current, { effects: { ...current.effects, tier: 'minimal' } });
  assert.equal(tierPatch.effects.tier, 'minimal');
}

// Round trip through JSON (what the app writes to disk).
{
  const custom = { ...defaults, effects: { ...defaults.effects, tier: 'enhanced', debugHud: true } };
  const reloaded = mergeSettingsWithDefaults(createDefaultSettings('vi'), JSON.parse(JSON.stringify(custom)), { migrateEffects: true });
  assert.deepEqual(reloaded.effects, custom.effects);
}

// ---------- gates ----------
{
  const exam = resolveEffectGate({ tier: 'ultra', exam: true, reducedMotion: false });
  assert.deepEqual(exam, { enabled: false, scale: 0, allowContinuousMotion: false, allowShake: false, allowParticles: false }, 'Exam mode disables everything');
  assert.equal(musicIntensityFor(exam, 'vivid'), 0, 'no music effects in Exam mode');

  const reduced = resolveEffectGate({ tier: 'ultra', exam: false, reducedMotion: true });
  assert.equal(reduced.allowShake, false, 'reduced motion: no shake');
  assert.equal(reduced.allowContinuousMotion, false, 'reduced motion: near-static');
  assert.equal(reduced.allowParticles, false);
  assert.ok(reduced.scale <= 0.3);

  const minimal = resolveEffectGate({ tier: 'minimal', exam: false, reducedMotion: false });
  assert.equal(minimal.allowContinuousMotion, false, 'Minimal tier is near-static');
  assert.equal(minimal.allowShake, false);

  const ultra = resolveEffectGate({ tier: 'ultra', exam: false, reducedMotion: false });
  assert.ok(ultra.enabled && ultra.allowShake && ultra.allowParticles && ultra.scale === 1, 'Ultra = everything');

  const order = ['minimal', 'balanced', 'enhanced', 'ultra'].map(
    (tier) => resolveEffectGate({ tier, exam: false, reducedMotion: false }).scale,
  );
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], 'tiers increase monotonically');
  assert.ok(musicIntensityFor(ultra, 'subtle') < musicIntensityFor(ultra, 'vivid'));
}

console.log('Effect settings defaults (Ultra), migration, patch safety, Exam / reduced-motion / tier gates passed');
