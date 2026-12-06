import type { AppState, RankId } from '../types';
import { calculateStreak } from './stats';
import { dateKeyFrom } from './time';

export type RankTierGroup = 'starter' | 'momentum' | 'mastery' | 'mythic' | 'apex';

export interface RankTier {
  id: RankId;
  minHours: number;
  minSec: number;
  accentColor: string;
  tierGroup: RankTierGroup;
}

export interface RankProgress {
  currentRank: RankTier;
  currentIndex: number;
  nextRank: RankTier | null;
  totalSec: number;
  totalHours: number;
  progressRatio: number;
  remainingSec: number;
  isMaxRank: boolean;
  unlockedRankIds: RankId[];
}

export interface RankUpEvent {
  fromRank: RankTier;
  toRank: RankTier;
}

export type RankMilestoneId =
  | 'first_session'
  | 'hours_10'
  | 'hours_100'
  | 'hours_1000'
  | 'best_day'
  | 'current_streak';

export interface RankMilestone {
  id: RankMilestoneId;
  unlocked: boolean;
  value: number;
  target?: number;
  dateKey?: string;
}

export const RANK_TIERS: readonly RankTier[] = [
  { id: 'rookie', minHours: 0, minSec: 0, accentColor: '#8c7a6b', tierGroup: 'starter' },
  { id: 'spark', minHours: 5, minSec: 5 * 3600, accentColor: '#d97706', tierGroup: 'starter' },
  { id: 'grinder', minHours: 15, minSec: 15 * 3600, accentColor: '#ea580c', tierGroup: 'starter' },
  { id: 'locked_in', minHours: 40, minSec: 40 * 3600, accentColor: '#c2410c', tierGroup: 'momentum' },
  { id: 'iron_will', minHours: 80, minSec: 80 * 3600, accentColor: '#475569', tierGroup: 'momentum' },
  { id: 'flow', minHours: 150, minSec: 150 * 3600, accentColor: '#0284c7', tierGroup: 'momentum' },
  { id: 'deep_focus', minHours: 300, minSec: 300 * 3600, accentColor: '#2563eb', tierGroup: 'mastery' },
  { id: 'elite', minHours: 500, minSec: 500 * 3600, accentColor: '#4f46e5', tierGroup: 'mastery' },
  { id: 'ascendant', minHours: 800, minSec: 800 * 3600, accentColor: '#7c3aed', tierGroup: 'mastery' },
  { id: 'master', minHours: 1200, minSec: 1200 * 3600, accentColor: '#9333ea', tierGroup: 'mythic' },
  { id: 'grandmaster', minHours: 2000, minSec: 2000 * 3600, accentColor: '#c026d3', tierGroup: 'mythic' },
  { id: 'legend', minHours: 3500, minSec: 3500 * 3600, accentColor: '#db2777', tierGroup: 'mythic' },
  { id: 'mythic', minHours: 5000, minSec: 5000 * 3600, accentColor: '#e11d48', tierGroup: 'apex' },
  { id: 'immortal', minHours: 7500, minSec: 7500 * 3600, accentColor: '#f59e0b', tierGroup: 'apex' },
  { id: 'zenith', minHours: 10000, minSec: 10000 * 3600, accentColor: '#fbbf24', tierGroup: 'apex' },
] as const;

/**
 * Deterministic canonical lifetime credited focus seconds summed across all historical daily records.
 * Sanitizes invalid / negative / NaN values and applies zero camera, quality, or streak penalties.
 */
export function computeCanonicalLifetimeFocusSec(
  daily: Record<string, number> | null | undefined
): number {
  if (!daily || typeof daily !== 'object') return 0;
  let total = 0;
  for (const raw of Object.values(daily)) {
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) continue;
    total += Math.floor(raw);
  }
  return total;
}

export function getRankProgress(totalSec: number): RankProgress {
  const safeSec =
    typeof totalSec === 'number' && Number.isFinite(totalSec) && totalSec > 0
      ? Math.floor(totalSec)
      : 0;

  let currentIndex = 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i -= 1) {
    if (safeSec >= RANK_TIERS[i].minSec) {
      currentIndex = i;
      break;
    }
  }

  const currentRank = RANK_TIERS[currentIndex];
  const nextRank = currentIndex + 1 < RANK_TIERS.length ? RANK_TIERS[currentIndex + 1] : null;
  const isMaxRank = nextRank === null;

  let progressRatio = 1;
  let remainingSec = 0;
  if (nextRank) {
    const span = Math.max(1, nextRank.minSec - currentRank.minSec);
    progressRatio = Math.max(0, Math.min(1, (safeSec - currentRank.minSec) / span));
    remainingSec = Math.max(0, nextRank.minSec - safeSec);
  }

  const unlockedRankIds: RankId[] = RANK_TIERS.slice(0, currentIndex + 1).map((t) => t.id);

  return {
    currentRank,
    currentIndex,
    nextRank,
    totalSec: safeSec,
    totalHours: safeSec / 3600,
    progressRatio,
    remainingSec,
    isMaxRank,
    unlockedRankIds,
  };
}

/**
 * Detects a rank-up transition from `prevSec` to `nextSec`.
 * Fires at most once per rank when `celebratedRanks` is supplied.
 */
export function detectRankUp(
  prevSec: number,
  nextSec: number,
  celebratedRanks?: readonly RankId[]
): RankUpEvent | null {
  const prev = getRankProgress(prevSec);
  const next = getRankProgress(nextSec);
  if (next.currentIndex <= prev.currentIndex) {
    return null;
  }
  if (celebratedRanks && celebratedRanks.includes(next.currentRank.id)) {
    return null;
  }
  return {
    fromRank: prev.currentRank,
    toRank: next.currentRank,
  };
}

export function computeRankMilestones(state: AppState, todayKey?: string): RankMilestone[] {
  const totalSec = computeCanonicalLifetimeFocusSec(state.focus.daily);
  const hasCreditedSession =
    totalSec > 0 ||
    state.focus.sessions.some((s) => s.phase === 'focus' && s.creditedSec > 0);

  let bestDaySec = 0;
  let bestDayKey: string | undefined;
  for (const [dayKey, sec] of Object.entries(state.focus.daily ?? {})) {
    if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) continue;
    const floored = Math.floor(sec);
    if (floored > bestDaySec) {
      bestDaySec = floored;
      bestDayKey = dayKey;
    }
  }

  const resolvedToday = todayKey ?? dateKeyFrom(Date.now(), state.settings.tz);
  const streakDays = calculateStreak(state, resolvedToday);

  return [
    {
      id: 'first_session',
      unlocked: hasCreditedSession,
      value: hasCreditedSession ? 1 : 0,
      target: 1,
    },
    {
      id: 'hours_10',
      unlocked: totalSec >= 10 * 3600,
      value: totalSec,
      target: 10 * 3600,
    },
    {
      id: 'hours_100',
      unlocked: totalSec >= 100 * 3600,
      value: totalSec,
      target: 100 * 3600,
    },
    {
      id: 'hours_1000',
      unlocked: totalSec >= 1000 * 3600,
      value: totalSec,
      target: 1000 * 3600,
    },
    {
      id: 'best_day',
      unlocked: bestDaySec > 0,
      value: bestDaySec,
      dateKey: bestDayKey,
    },
    {
      id: 'current_streak',
      unlocked: streakDays > 0,
      value: streakDays,
    },
  ];
}
