import assert from 'node:assert/strict';
import { createDefaultSettings } from '../src/store.ts';
import { resolvePerformanceCapabilities } from '../src/lib/performance.ts';
import { getRankVfxSpec } from '../src/lib/rank-vfx.ts';

const defaults = createDefaultSettings('vi');
assert.equal(defaults.performanceProfile, 'ultra', 'Default performanceProfile must be ultra');
assert.equal(defaults.rankEffectIntensity, 'enhanced', 'Default rankEffectIntensity must be enhanced');

const caps = resolvePerformanceCapabilities('ultra', false, 'enhanced');
assert.equal(
  caps.effectiveRankIntensity,
  'enhanced',
  'Ultra profile with enhanced rank intensity must resolve to enhanced',
);

assert.equal(getRankVfxSpec('deep_focus').style, 'blazing-flame');
assert.equal(getRankVfxSpec('master').style, 'solar-inferno');
assert.equal(getRankVfxSpec('mythic').style, 'prismatic-rainbow');
assert.equal(getRankVfxSpec('zenith').style, 'prismatic-rainbow');

console.log('test-vfx-polish: ALL PASSED');
