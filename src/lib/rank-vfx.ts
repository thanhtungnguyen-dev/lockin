import type { PerformanceProfile, RankEffectIntensity, RankId } from '../types';

export type RankVfxStyle =
  | 'metallic-spark'
  | 'electric-orbit'
  | 'blazing-flame'
  | 'solar-inferno'
  | 'prismatic-rainbow';

export interface RankVfxSpec {
  style: RankVfxStyle;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  particlePalette: readonly string[];
  badgeVi: string;
  badgeEn: string;
  /** Zenith and top prismatic tiers layer extra rising rainbow flame wisps. */
  prismaticFlames?: boolean;
}

export interface RankVfxBudget {
  enabled: boolean;
  allowCanvas: boolean;
  allow3DTilt: boolean;
  particleCount: number;
  fpsCap: number;
}

const RANK_VFX_SPECS: Record<RankId, RankVfxSpec> = {
  // Tier 1-3: metallic-spark (Rèn lửa nhẹ / Ember Spark)
  rookie: {
    style: 'metallic-spark',
    primaryColor: '#8d99ae',
    secondaryColor: '#d9e2ec',
    glowColor: 'rgba(141, 153, 174, 0.45)',
    particlePalette: ['#cbd5e1', '#94a3b8', '#fde68a'],
    badgeVi: 'Rèn lửa nhẹ',
    badgeEn: 'Ember Spark',
  },
  spark: {
    style: 'metallic-spark',
    primaryColor: '#f59e0b',
    secondaryColor: '#fef08a',
    glowColor: 'rgba(245, 158, 11, 0.5)',
    particlePalette: ['#fbbf24', '#fde68a', '#f97316'],
    badgeVi: 'Rèn lửa nhẹ',
    badgeEn: 'Ember Spark',
  },
  grinder: {
    style: 'metallic-spark',
    primaryColor: '#cd7f32',
    secondaryColor: '#f6ad55',
    glowColor: 'rgba(205, 127, 50, 0.5)',
    particlePalette: ['#ed8936', '#fbd38d', '#cbd5e1'],
    badgeVi: 'Rèn lửa nhẹ',
    badgeEn: 'Ember Spark',
  },

  // Tier 4-6: electric-orbit (Vòng năng lượng / Orbital Surge)
  locked_in: {
    style: 'electric-orbit',
    primaryColor: '#38bdf8',
    secondaryColor: '#a5f3fc',
    glowColor: 'rgba(56, 189, 248, 0.55)',
    particlePalette: ['#38bdf8', '#7dd3fc', '#e0f2fe', '#6366f1'],
    badgeVi: 'Vòng năng lượng',
    badgeEn: 'Orbital Surge',
  },
  iron_will: {
    style: 'electric-orbit',
    primaryColor: '#22d3ee',
    secondaryColor: '#99f6e4',
    glowColor: 'rgba(34, 211, 238, 0.55)',
    particlePalette: ['#22d3ee', '#5eead4', '#3b82f6', '#e0f2fe'],
    badgeVi: 'Vòng năng lượng',
    badgeEn: 'Orbital Surge',
  },
  flow: {
    style: 'electric-orbit',
    primaryColor: '#818cf8',
    secondaryColor: '#38bdf8',
    glowColor: 'rgba(129, 140, 248, 0.58)',
    particlePalette: ['#818cf8', '#38bdf8', '#c4b5fd', '#a5f3fc'],
    badgeVi: 'Vòng năng lượng',
    badgeEn: 'Orbital Surge',
  },

  // Tier 7-9: blazing-flame (Rực lửa / Blazing Flame)
  deep_focus: {
    style: 'blazing-flame',
    primaryColor: '#f97316',
    secondaryColor: '#fde047',
    glowColor: 'rgba(249, 115, 22, 0.62)',
    particlePalette: ['#ef4444', '#f97316', '#facc15', '#fef08a'],
    badgeVi: 'Rực lửa',
    badgeEn: 'Blazing Flame',
  },
  elite: {
    style: 'blazing-flame',
    primaryColor: '#ef4444',
    secondaryColor: '#fb923c',
    glowColor: 'rgba(239, 68, 68, 0.64)',
    particlePalette: ['#dc2626', '#f97316', '#fbbf24', '#fef3c7'],
    badgeVi: 'Rực lửa',
    badgeEn: 'Blazing Flame',
  },
  ascendant: {
    style: 'blazing-flame',
    primaryColor: '#fb7185',
    secondaryColor: '#fbbf24',
    glowColor: 'rgba(251, 113, 133, 0.64)',
    particlePalette: ['#f43f5e', '#fb923c', '#facc15', '#fffbeb'],
    badgeVi: 'Rực lửa',
    badgeEn: 'Blazing Flame',
  },

  // Tier 10-12: solar-inferno (Thái dương hỏa diệm / Solar Inferno)
  master: {
    style: 'solar-inferno',
    primaryColor: '#f59e0b',
    secondaryColor: '#fffbeb',
    glowColor: 'rgba(245, 158, 11, 0.7)',
    particlePalette: ['#f59e0b', '#fbbf24', '#ef4444', '#fff7ed'],
    badgeVi: 'Thái dương hỏa diệm',
    badgeEn: 'Solar Inferno',
  },
  grandmaster: {
    style: 'solar-inferno',
    primaryColor: '#ea580c',
    secondaryColor: '#fde047',
    glowColor: 'rgba(234, 88, 12, 0.72)',
    particlePalette: ['#ea580c', '#f59e0b', '#fef08a', '#ffffff'],
    badgeVi: 'Thái dương hỏa diệm',
    badgeEn: 'Solar Inferno',
  },
  legend: {
    style: 'solar-inferno',
    primaryColor: '#facc15',
    secondaryColor: '#fb7185',
    glowColor: 'rgba(250, 204, 21, 0.75)',
    particlePalette: ['#facc15', '#fb923c', '#f43f5e', '#ffffff'],
    badgeVi: 'Thái dương hỏa diệm',
    badgeEn: 'Solar Inferno',
  },

  // Tier 13-15: prismatic-rainbow (Bảy sắc cầu vồng / Prismatic Rainbow)
  mythic: {
    style: 'prismatic-rainbow',
    primaryColor: '#ec4899',
    secondaryColor: '#38bdf8',
    glowColor: 'rgba(236, 72, 153, 0.72)',
    particlePalette: [
      '#ff3b30',
      '#ff9500',
      '#ffcc00',
      '#34c759',
      '#00c7be',
      '#007aff',
      '#af52de',
    ],
    badgeVi: 'Bảy sắc cầu vồng',
    badgeEn: 'Prismatic Rainbow',
  },
  immortal: {
    style: 'prismatic-rainbow',
    primaryColor: '#a855f7',
    secondaryColor: '#22d3ee',
    glowColor: 'rgba(168, 85, 247, 0.76)',
    particlePalette: [
      '#ff3b30',
      '#ff9500',
      '#ffcc00',
      '#34c759',
      '#00c7be',
      '#007aff',
      '#af52de',
    ],
    badgeVi: 'Bảy sắc cầu vồng',
    badgeEn: 'Prismatic Rainbow',
  },
  zenith: {
    style: 'prismatic-rainbow',
    primaryColor: '#f43f5e',
    secondaryColor: '#22d3ee',
    glowColor: 'rgba(244, 63, 94, 0.8)',
    particlePalette: [
      '#ff3b30',
      '#ff9500',
      '#ffcc00',
      '#34c759',
      '#00c7be',
      '#007aff',
      '#af52de',
    ],
    badgeVi: 'Bảy sắc cầu vồng',
    badgeEn: 'Prismatic Rainbow',
    prismaticFlames: true,
  },
};

export function getRankVfxSpec(rankId: RankId): RankVfxSpec {
  return RANK_VFX_SPECS[rankId] ?? RANK_VFX_SPECS.rookie;
}

const INTENSITY_PARTICLES: Record<RankEffectIntensity, number> = {
  off: 0,
  minimal: 12,
  balanced: 32,
  enhanced: 64,
};

export function resolveRankVfxBudget(
  intensity: RankEffectIntensity,
  performanceProfile: PerformanceProfile = 'balanced',
  prefersReduced = false,
): RankVfxBudget {
  if (prefersReduced || intensity === 'off') {
    return {
      enabled: false,
      allowCanvas: false,
      allow3DTilt: false,
      particleCount: 0,
      fpsCap: 0,
    };
  }

  const baseParticles = INTENSITY_PARTICLES[intensity];

  if (performanceProfile === 'battery_saver') {
    return {
      enabled: true,
      allowCanvas: intensity !== 'minimal',
      allow3DTilt: false,
      particleCount: Math.max(6, Math.round(baseParticles * 0.45)),
      fpsCap: 24,
    };
  }

  if (performanceProfile === 'ultra') {
    return {
      enabled: true,
      allowCanvas: true,
      allow3DTilt: true,
      particleCount: Math.round(baseParticles * 1.5),
      fpsCap: 60,
    };
  }

  return {
    enabled: true,
    allowCanvas: intensity !== 'minimal',
    allow3DTilt: intensity !== 'minimal',
    particleCount: baseParticles,
    fpsCap: 45,
  };
}
