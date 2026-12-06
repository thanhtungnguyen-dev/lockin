import { COLUMN_MAP, isRepetitionColumn } from '../columns';
import type { AppState, Card, ColumnId, FocusSession, ReviewLogDay } from '../types';
import { addDays, dateKeyFrom, formatVietnameseDate } from './time';

export function totalReviewsForDay(log?: ReviewLogDay): number {
  if (!log) return 0;
  return log.remember + log.forget + log.easy;
}

export function isActiveDay(state: AppState, key: string): boolean {
  const reviews = totalReviewsForDay(state.stats.reviewLog[key]);
  const focusSec = state.focus.daily[key] ?? 0;
  return reviews >= 1 || focusSec >= 25 * 60 || Boolean(state.rewards?.days[key]?.blocks) || Boolean(state.rewards?.frozen.includes(key));
}

export function calculateStreak(state: AppState, today: string): number {
  let cursor = today;
  if (!isActiveDay(state, today)) {
    const yesterday = addDays(today, -1);
    if (!isActiveDay(state, yesterday)) return 0;
    cursor = yesterday;
  }

  let streak = 0;
  while (streak < 365 && isActiveDay(state, cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function calculateRetentionRate(
  reviewLog: Record<string, ReviewLogDay>,
  todayKey: string,
  days = 30
): { rate: number | null; total: number } {
  const span = Math.max(1, days);
  const startKey = addDays(todayKey, -(span - 1));
  let remembered = 0;
  let total = 0;

  for (const [key, log] of Object.entries(reviewLog)) {
    if (!log) continue;
    if (key < startKey || key > todayKey) continue;
    const dayRemember = log.remember + log.easy;
    const dayTotal = dayRemember + log.forget;
    remembered += dayRemember;
    total += dayTotal;
  }

  if (total === 0) {
    return { rate: null, total: 0 };
  }
  return {
    rate: Math.round((remembered / total) * 100),
    total,
  };
}

export function getCardForgetCount(card: Card): number {
  let count = 0;
  for (const entry of card.history) {
    if (entry.result === 'forget') count += 1;
  }
  return count;
}

export function isLeechCard(card: Card): boolean {
  if (card.column === 'done') return false;
  return getCardForgetCount(card) >= 3;
}

export interface DistractionSummary {
  phone: number;
  lookingAway: number;
  away: number;
  drowsy: number;
  posture: number;
  total: number;
  sessionsMeasured: number;
}

export function summarizeDistractions(
  sessions: FocusSession[],
  todayKey: string,
  days = 7
): DistractionSummary {
  const span = Math.max(1, days);
  const startKey = addDays(todayKey, -(span - 1));
  let phone = 0;
  let lookingAway = 0;
  let away = 0;
  let drowsy = 0;
  let posture = 0;
  let sessionsMeasured = 0;

  for (const session of sessions) {
    const q = session.quality;
    if (!q) continue;
    const dayKey = session.completedFocusDay ?? dateKeyFrom(session.startedAt, { mode: 'auto' });
    if (dayKey < startKey || dayKey > todayKey) continue;
    sessionsMeasured += 1;
    phone += q.phoneAlerts;
    lookingAway += q.lookingAwayAlerts;
    away += q.awayAlerts;
    drowsy += q.drowsyAlerts;
    posture += q.postureAlerts;
  }

  return {
    phone,
    lookingAway,
    away,
    drowsy,
    posture,
    total: phone + lookingAway + away + drowsy + posture,
    sessionsMeasured,
  };
}

export interface UpcomingRoundGroup {
  colId: ColumnId;
  round: number;
  days: number;
  hue: number;
  count: number;
  titles: string[];
}

export interface UpcomingDaySummary {
  dateKey: string;
  formattedDate: string;
  isToday: boolean;
  total: number;
  groups: UpcomingRoundGroup[];
}

export function getUpcomingReviews(
  cards: Card[],
  today: string,
  daysCount = 7
): UpcomingDaySummary[] {
  const result: UpcomingDaySummary[] = [];

  for (let offset = 0; offset < daysCount; offset++) {
    const key = addDays(today, offset);
    const matching = cards.filter((c) => {
      if (offset === 0) {
        if (c.column === 'today' && c.isReview) return true;
        return isRepetitionColumn(c.column) && c.dueAt !== undefined && c.dueAt <= key;
      }
      return isRepetitionColumn(c.column) && c.dueAt === key;
    });

    const groupMap = new Map<ColumnId, UpcomingRoundGroup>();
    for (const c of matching) {
      const sourceCol = c.column === 'today' ? c.cameFrom ?? 'r1' : c.column;
      const meta = COLUMN_MAP[sourceCol];
      if (!meta.isRepetition || !meta.round || !meta.days) continue;

      const existing = groupMap.get(sourceCol);
      if (existing) {
        existing.count += 1;
        existing.titles.push(c.title);
      } else {
        groupMap.set(sourceCol, {
          colId: sourceCol,
          round: meta.round,
          days: meta.days,
          hue: meta.hue,
          count: 1,
          titles: [c.title],
        });
      }
    }

    const groups = [...groupMap.values()].sort((a, b) => a.round - b.round);
    result.push({
      dateKey: key,
      formattedDate: formatVietnameseDate(key),
      isToday: offset === 0,
      total: matching.length,
      groups,
    });
  }

  return result;
}
