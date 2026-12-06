import { resolveRankVfxBudget } from './rank-vfx';
import type { PerformanceProfile, RankEffectIntensity } from '../types';

export const IGNITION_MS = 900;

export function resolveCelebrationVfxBudget(
  intensity: RankEffectIntensity,
  performanceProfile: PerformanceProfile,
  prefersReduced: boolean,
  mode: 'focus' | 'goal' | 'all-done',
  focusMinutes = 0,
) {
  const rank = resolveRankVfxBudget(intensity, performanceProfile, prefersReduced);
  const strength = mode === 'focus' && focusMinutes < 50 ? 1 : 1.35;
  if (!rank.enabled) {
    return { kind: 'off', strength, particleCount: 0, fpsCap: 0, dprCap: 1 } as const;
  }
  if (!rank.allowCanvas || intensity === 'minimal' || performanceProfile === 'battery_saver') {
    return { kind: 'shockwave', strength, particleCount: 0, fpsCap: Math.min(30, rank.fpsCap), dprCap: 1 } as const;
  }
  return {
    kind: 'full',
    strength,
    particleCount: Math.round(rank.particleCount * strength),
    fpsCap: rank.fpsCap,
    dprCap: 2,
  } as const;
}
