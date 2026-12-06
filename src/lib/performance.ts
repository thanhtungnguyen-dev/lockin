import type { PerformanceProfile, RankEffectIntensity } from '../types';

export interface PerformanceCapabilities {
  maxBlurPx: number;
  allowVideoBackground: boolean;
  allowGlassSheen: boolean;
  effectiveRankIntensity: RankEffectIntensity;
  disableDecorativeMotion: boolean;
}

export const PERFORMANCE_PROFILES: Record<PerformanceProfile, PerformanceCapabilities> = {
  ultra: {
    maxBlurPx: 40,
    allowVideoBackground: true,
    allowGlassSheen: true,
    effectiveRankIntensity: 'enhanced',
    disableDecorativeMotion: false,
  },
  balanced: {
    maxBlurPx: 24,
    allowVideoBackground: true,
    allowGlassSheen: true,
    effectiveRankIntensity: 'balanced',
    disableDecorativeMotion: false,
  },
  battery_saver: {
    maxBlurPx: 12,
    allowVideoBackground: false,
    allowGlassSheen: false,
    effectiveRankIntensity: 'minimal',
    disableDecorativeMotion: true,
  },
};

export function isPerformanceProfile(value: unknown): value is PerformanceProfile {
  return value === 'ultra' || value === 'balanced' || value === 'battery_saver';
}

const RANK_INTENSITY_ORDER: readonly RankEffectIntensity[] = [
  'off',
  'minimal',
  'balanced',
  'enhanced',
];

export function capRankIntensity(
  requested: RankEffectIntensity,
  cap: RankEffectIntensity
): RankEffectIntensity {
  const reqIdx = RANK_INTENSITY_ORDER.indexOf(requested);
  const capIdx = RANK_INTENSITY_ORDER.indexOf(cap);
  return RANK_INTENSITY_ORDER[Math.min(Math.max(0, reqIdx), Math.max(0, capIdx))];
}

/**
 * Resolves effective visual & motion capabilities from the user's Performance Profile
 * and reduced-motion preference.
 */
export function resolvePerformanceCapabilities(
  profile: PerformanceProfile,
  reducedMotion: boolean,
  requestedRankIntensity?: RankEffectIntensity
): PerformanceCapabilities {
  const base = PERFORMANCE_PROFILES[isPerformanceProfile(profile) ? profile : 'balanced'];
  const rankCap: RankEffectIntensity = reducedMotion ? 'minimal' : base.effectiveRankIntensity;
  const effectiveRankIntensity = requestedRankIntensity
    ? capRankIntensity(requestedRankIntensity, rankCap)
    : rankCap;

  if (reducedMotion) {
    return {
      maxBlurPx: base.maxBlurPx,
      allowVideoBackground: false,
      allowGlassSheen: base.allowGlassSheen,
      effectiveRankIntensity,
      disableDecorativeMotion: true,
    };
  }

  return {
    ...base,
    effectiveRankIntensity,
  };
}
