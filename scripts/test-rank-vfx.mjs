import assert from 'node:assert/strict';
import { RANK_TIERS } from '../src/lib/rank.ts';
import { getRankVfxSpec, resolveRankVfxBudget } from '../src/lib/rank-vfx.ts';

// 1. All 15 RankIds must map to their expected VFX style and complete metadata
const expectedStyles = {
  rookie: 'metallic-spark',
  spark: 'metallic-spark',
  grinder: 'metallic-spark',
  locked_in: 'electric-orbit',
  iron_will: 'electric-orbit',
  flow: 'electric-orbit',
  deep_focus: 'blazing-flame',
  elite: 'blazing-flame',
  ascendant: 'blazing-flame',
  master: 'solar-inferno',
  grandmaster: 'solar-inferno',
  legend: 'solar-inferno',
  mythic: 'prismatic-rainbow',
  immortal: 'prismatic-rainbow',
  zenith: 'prismatic-rainbow',
};

assert.equal(RANK_TIERS.length, 15, 'Expected 15 rank tiers');

for (const tier of RANK_TIERS) {
  const spec = getRankVfxSpec(tier.id);
  assert.equal(spec.style, expectedStyles[tier.id], `Style mismatch for ${tier.id}`);
  assert.ok(spec.primaryColor.length > 0, `primaryColor missing for ${tier.id}`);
  assert.ok(spec.secondaryColor.length > 0, `secondaryColor missing for ${tier.id}`);
  assert.ok(spec.glowColor.length > 0, `glowColor missing for ${tier.id}`);
  assert.ok(spec.particlePalette.length >= 3, `particlePalette too small for ${tier.id}`);
  assert.ok(spec.badgeVi.length > 0, `badgeVi missing for ${tier.id}`);
  assert.ok(spec.badgeEn.length > 0, `badgeEn missing for ${tier.id}`);
}

const zenithSpec = getRankVfxSpec('zenith');
assert.equal(zenithSpec.prismaticFlames, true, 'Zenith must enable prismaticFlames');
assert.equal(zenithSpec.particlePalette.length, 7, 'Prismatic rainbow must expose 7 colors');

// 2. Budget gating: prefersReduced or intensity=off disables VFX completely
const reducedBudget = resolveRankVfxBudget('enhanced', 'ultra', true);
assert.deepEqual(reducedBudget, {
  enabled: false,
  allowCanvas: false,
  allow3DTilt: false,
  particleCount: 0,
  fpsCap: 0,
});

const offBudget = resolveRankVfxBudget('off', 'ultra', false);
assert.deepEqual(offBudget, {
  enabled: false,
  allowCanvas: false,
  allow3DTilt: false,
  particleCount: 0,
  fpsCap: 0,
});

// 3. Minimal disables canvas & 3D tilt on balanced, keeps lightweight enabled
const minimalBudget = resolveRankVfxBudget('minimal', 'balanced', false);
assert.equal(minimalBudget.enabled, true);
assert.equal(minimalBudget.allowCanvas, false);
assert.equal(minimalBudget.allow3DTilt, false);

// 4. Balanced & enhanced enable canvas and 3D tilt, scaling particles upward
const balancedBudget = resolveRankVfxBudget('balanced', 'balanced', false);
const enhancedBudget = resolveRankVfxBudget('enhanced', 'ultra', false);
assert.equal(balancedBudget.allowCanvas, true);
assert.equal(balancedBudget.allow3DTilt, true);
assert.equal(enhancedBudget.allowCanvas, true);
assert.equal(enhancedBudget.allow3DTilt, true);
assert.ok(enhancedBudget.particleCount > balancedBudget.particleCount);
assert.equal(enhancedBudget.fpsCap, 60);

// 5. Battery saver disables 3D tilt and caps fps at 24
const batteryBudget = resolveRankVfxBudget('enhanced', 'battery_saver', false);
assert.equal(batteryBudget.enabled, true);
assert.equal(batteryBudget.allow3DTilt, false);
assert.equal(batteryBudget.fpsCap, 24);
assert.ok(batteryBudget.particleCount < balancedBudget.particleCount);

console.log('test-rank-vfx: ALL PASSED (15 tiers + budget gating)');
