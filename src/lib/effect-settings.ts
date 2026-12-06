/**
 * Visual Effects settings: master tier + per-feature toggles, safe migration from older saves,
 * and the single gate every effect consults (Exam mode, reduced motion, tier).
 */
import type { MusicVfxIntensity, RankEffectIntensity } from '../types';

export type EffectTier = 'minimal' | 'balanced' | 'enhanced' | 'ultra';

export const EFFECT_TIERS: readonly EffectTier[] = ['minimal', 'balanced', 'enhanced', 'ultra'];

export interface EffectSettings {
  version: 1;
  /** Master intensity. Default Ultra. */
  tier: EffectTier;
  /** Mochi bobs / flicks / sways with the music. */
  petBeatSync: boolean;
  /** Full-screen celebration effects after a session / goal. */
  celebration: boolean;
  /** XP orbs flying to the rank pill. */
  rewardOrbs: boolean;
  /** Holographic foil + tilt on rank badges. */
  rankHolo: boolean;
  /** Let the governor lower quality when frames get slow. */
  autoQuality: boolean;
  /** Small fps / frame-time overlay. */
  debugHud: boolean;
}

export const DEFAULT_EFFECT_SETTINGS: EffectSettings = {
  version: 1,
  tier: 'ultra',
  petBeatSync: true,
  celebration: true,
  rewardOrbs: true,
  rankHolo: true,
  autoQuality: true,
  debugHud: false,
};

export function isEffectTier(v: unknown): v is EffectTier {
  return v === 'minimal' || v === 'balanced' || v === 'enhanced' || v === 'ultra';
}

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

/**
 * Normalise whatever is stored (missing, partial, corrupted) into a valid EffectSettings.
 * Saves from before v1.2 have no `effects` object: everyone starts on Ultra (the old default
 * was the maximum) unless they had explicitly turned rank effects down.
 */
export function normalizeEffectSettings(
  raw: unknown,
  legacy?: { rankEffectIntensity?: RankEffectIntensity },
): EffectSettings {
  const d = DEFAULT_EFFECT_SETTINGS;
  if (!raw || typeof raw !== 'object') {
    const r = legacy?.rankEffectIntensity;
    const tier: EffectTier = r === 'minimal' || r === 'off' ? 'minimal' : r === 'balanced' ? 'balanced' : d.tier;
    return { ...d, tier, rankHolo: r === 'off' ? false : d.rankHolo };
  }
  const o = raw as Partial<Record<keyof EffectSettings, unknown>>;
  return {
    version: 1,
    tier: isEffectTier(o.tier) ? o.tier : d.tier,
    petBeatSync: bool(o.petBeatSync, d.petBeatSync),
    celebration: bool(o.celebration, d.celebration),
    rewardOrbs: bool(o.rewardOrbs, d.rewardOrbs),
    rankHolo: bool(o.rankHolo, d.rankHolo),
    autoQuality: bool(o.autoQuality, d.autoQuality),
    debugHud: bool(o.debugHud, d.debugHud),
  };
}

export interface EffectGateInput {
  tier: EffectTier;
  exam: boolean;
  reducedMotion: boolean;
}

export interface EffectGate {
  /** Anything animated may run. False in Exam mode. */
  enabled: boolean;
  /** Overall multiplier for motion amplitude / particle counts (0..1). */
  scale: number;
  /** Continuous motion (loops, drifting particles) allowed. Minimal / reduced motion = near-static. */
  allowContinuousMotion: boolean;
  /** Screen / wallpaper shake allowed. */
  allowShake: boolean;
  /** Particles allowed (confetti, bokeh, orbs). */
  allowParticles: boolean;
}

const TIER_SCALE: Record<EffectTier, number> = {
  minimal: 0.3,
  balanced: 0.65,
  enhanced: 0.85,
  ultra: 1,
};

export function resolveEffectGate({ tier, exam, reducedMotion }: EffectGateInput): EffectGate {
  if (exam) {
    return { enabled: false, scale: 0, allowContinuousMotion: false, allowShake: false, allowParticles: false };
  }
  const t = isEffectTier(tier) ? tier : 'ultra';
  if (reducedMotion) {
    return {
      enabled: true,
      scale: Math.min(TIER_SCALE[t], 0.3),
      allowContinuousMotion: false,
      allowShake: false,
      allowParticles: false,
    };
  }
  return {
    enabled: true,
    scale: TIER_SCALE[t],
    allowContinuousMotion: t !== 'minimal',
    allowShake: t === 'enhanced' || t === 'ultra',
    allowParticles: t !== 'minimal',
  };
}

/** Music background intensity: tier gate x user's music intensity choice. */
export function musicIntensityFor(gate: EffectGate, vfxIntensity: MusicVfxIntensity): number {
  if (!gate.enabled) return 0;
  const user = vfxIntensity === 'subtle' ? 0.6 : vfxIntensity === 'normal' ? 0.85 : 1.1;
  return Math.round(gate.scale * user * 100) / 100;
}
