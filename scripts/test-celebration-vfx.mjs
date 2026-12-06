import assert from 'node:assert/strict';
import { IGNITION_MS, resolveCelebrationVfxBudget } from '../src/lib/celebration-vfx.ts';
import { resolveRankVfxBudget } from '../src/lib/rank-vfx.ts';

assert.equal(IGNITION_MS, 900);
for (const profile of ['ultra', 'balanced', 'battery_saver']) {
  for (const intensity of ['off', 'minimal', 'balanced', 'enhanced']) {
    const rank = resolveRankVfxBudget(intensity, profile);
    const reduced = resolveCelebrationVfxBudget(intensity, profile, true, 'goal', 60);
    assert.equal(reduced.kind, 'off');
    assert.equal(reduced.particleCount, 0);
    assert.equal(reduced.fpsCap, 0);

    const budget = resolveCelebrationVfxBudget(intensity, profile, false, 'focus', 49);
    if (intensity === 'off') {
      assert.equal(budget.kind, 'off');
    } else if (intensity === 'minimal' || profile === 'battery_saver') {
      assert.equal(budget.kind, 'shockwave');
      assert.equal(budget.dprCap, 1);
      assert.equal(budget.particleCount, 0);
      assert.ok(budget.fpsCap <= rank.fpsCap && budget.fpsCap <= 30);
    } else {
      assert.equal(budget.kind, 'full');
      assert.equal(budget.dprCap, 2);
      assert.equal(budget.particleCount, rank.particleCount);
      assert.equal(budget.fpsCap, rank.fpsCap);
    }
  }
}
const standard = resolveCelebrationVfxBudget('enhanced', 'ultra', false, 'focus', 49);
assert.equal(standard.strength, 1);
assert.equal(standard.fpsCap, 60);
for (const [mode, minutes] of [['focus', 50], ['goal', 0], ['all-done', 0]]) {
  const boosted = resolveCelebrationVfxBudget('enhanced', 'ultra', false, mode, minutes);
  assert.equal(boosted.strength, 1.35);
  assert.equal(boosted.particleCount, Math.round(standard.particleCount * 1.35));
}
console.log('Celebration VFX rank budget, reduced modes, and milestone boost passed');
