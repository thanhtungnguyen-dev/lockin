/**
 * Anki-style daily review cap.
 *
 * "Review load today" = review cards currently sitting in Today + reviews already done today
 * (remember / forget / easy from the review log). Once that load reaches the cap, due cards stay
 * in their column and come back on following days, oldest due date first. New cards are never capped.
 */
import type { Card } from '../types';

export const REVIEW_CAP_OPTIONS = [0, 10, 20, 30, 50] as const;
export const DEFAULT_REVIEW_CAP = 30;

/** 0 (or anything invalid) means "no limit". */
export function normalizeReviewCap(value: unknown): number {
  return typeof value === 'number' && (REVIEW_CAP_OPTIONS as readonly number[]).includes(value)
    ? value
    : DEFAULT_REVIEW_CAP;
}

/** How many more due cards may enter Today right now (`Infinity` when unlimited). */
export function reviewCapRemaining(cap: number, reviewCardsInToday: number, reviewedToday: number): number {
  if (!Number.isFinite(cap) || cap <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(0, cap - Math.max(0, reviewCardsInToday) - Math.max(0, reviewedToday));
}

/** Oldest due date first; ties keep their original (stable) order. */
export function sortDueOldestFirst<T extends Pick<Card, 'dueAt'>>(cards: readonly T[]): T[] {
  return cards
    .map((card, index) => ({ card, index }))
    .sort((a, b) => {
      const da = a.card.dueAt ?? '';
      const db = b.card.dueAt ?? '';
      return da < db ? -1 : da > db ? 1 : a.index - b.index;
    })
    .map((x) => x.card);
}

export interface DuePlan<T> {
  /** Due cards allowed to return today, oldest first. */
  returnable: T[];
  /** Due cards held back until a following day. */
  deferred: T[];
}

export function planDueReturns<T extends Pick<Card, 'dueAt'>>(
  dueCards: readonly T[],
  cap: number,
  reviewCardsInToday: number,
  reviewedToday: number
): DuePlan<T> {
  const sorted = sortDueOldestFirst(dueCards);
  const room = reviewCapRemaining(cap, reviewCardsInToday, reviewedToday);
  if (room === Number.POSITIVE_INFINITY) return { returnable: sorted, deferred: [] };
  return { returnable: sorted.slice(0, room), deferred: sorted.slice(room) };
}
