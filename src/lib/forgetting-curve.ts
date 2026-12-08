import { diffDays } from './time';
import type { Card } from '../types';

export interface CardRetentionEstimate {
  pct: number;
  daysSince: number;
  stabilityDays: number;
  status: 'strong' | 'fading' | 'at_risk';
}

// Base stability (in days) per spaced-repetition stage (0..5)
const STAGE_STABILITY_DAYS = [1.5, 3, 7, 14, 28, 60];

export function estimateCardRetention(card: Card, todayKey: string): CardRetentionEstimate {
  const stageIdx = Math.max(0, Math.min(5, Math.round(card.stage || 0)));
  let stabilityDays = STAGE_STABILITY_DAYS[stageIdx];

  const history = Array.isArray(card.history) ? card.history : [];
  let easyCount = 0;
  let forgetCount = 0;
  for (const h of history) {
    if (h.result === 'easy') easyCount += 1;
    else if (h.result === 'forget') forgetCount += 1;
  }

  // Easy boosts memory stability; repeated forgetting reduces it
  stabilityDays = Math.max(1, stabilityDays * Math.pow(1.18, Math.min(4, easyCount)) * Math.pow(0.78, Math.min(4, forgetCount)));

  const lastDate =
    history.length > 0
      ? history[history.length - 1].date
      : card.createdAt
        ? card.createdAt.slice(0, 10)
        : todayKey;

  let daysSince = 0;
  try {
    daysSince = Math.max(0, diffDays(lastDate, todayKey));
  } catch {
    daysSince = 0;
  }

  // Ebbinghaus exponential decay: R(t) = exp(-t / S)
  const raw = Math.exp(-daysSince / stabilityDays);
  const pct = Math.max(8, Math.min(100, Math.round(raw * 100)));
  const status: CardRetentionEstimate['status'] =
    pct >= 75 ? 'strong' : pct >= 48 ? 'fading' : 'at_risk';

  return {
    pct,
    daysSince,
    stabilityDays: Math.round(stabilityDays * 10) / 10,
    status,
  };
}

export function buildRetentionSparkline(
  stabilityDays: number,
  daysSince: number
): Array<{ day: number; pct: number }> {
  const safeS = Math.max(1, stabilityDays);
  const maxDay = Math.max(7, Math.ceil(Math.max(daysSince + 2, safeS * 1.6)));
  const points: Array<{ day: number; pct: number }> = [];
  for (let i = 0; i <= 6; i += 1) {
    const day = Math.round((i / 6) * maxDay * 10) / 10;
    const pct = Math.max(5, Math.min(100, Math.round(Math.exp(-day / safeS) * 100)));
    points.push({ day, pct });
  }
  return points;
}

export function summarizeDeckRetention(
  cards: ReadonlyArray<Card>,
  todayKey: string
): { avgPct: number; atRiskCount: number; strongCount: number } {
  if (!cards || cards.length === 0) {
    return { avgPct: 100, atRiskCount: 0, strongCount: 0 };
  }
  let sum = 0;
  let atRiskCount = 0;
  let strongCount = 0;
  for (const card of cards) {
    const est = estimateCardRetention(card, todayKey);
    sum += est.pct;
    if (est.status === 'at_risk') atRiskCount += 1;
    else if (est.status === 'strong') strongCount += 1;
  }
  return {
    avgPct: Math.round(sum / cards.length),
    atRiskCount,
    strongCount,
  };
}
