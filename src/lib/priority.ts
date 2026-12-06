import type { AppLanguage, CardPriority } from '../types';

/**
 * Plan-style priority for cards (replaces the old "Hay quên" leech label).
 *  - top:  Quan trọng nhất — làm trước tiên
 *  - high: Quan trọng
 *  - low:  Dư thời gian thì làm
 */
export const PRIORITY_ORDER: CardPriority[] = ['top', 'high', 'low'];

const LABELS: Record<AppLanguage, Record<CardPriority, { label: string; short: string; hint: string }>> = {
  vi: {
    top: { label: 'Quan trọng nhất', short: 'Quan trọng nhất', hint: 'Làm việc này trước tiên' },
    high: { label: 'Quan trọng', short: 'Quan trọng', hint: 'Nên làm trong hôm nay' },
    low: { label: 'Dư thời gian thì làm', short: 'Khi rảnh', hint: 'Làm khi còn dư thời gian' },
  },
  en: {
    top: { label: 'Top priority', short: 'Top priority', hint: 'Do this first' },
    high: { label: 'Important', short: 'Important', hint: 'Should get done today' },
    low: { label: 'If time allows', short: 'If time', hint: 'Do it when you have spare time' },
  },
};

export function getPriorityLabel(priority: CardPriority, lang: AppLanguage = 'vi') {
  return (LABELS[lang] ?? LABELS.vi)[priority];
}

export function priorityNoneLabel(lang: AppLanguage = 'vi'): string {
  return lang === 'en' ? 'No priority' : 'Không ưu tiên';
}

/** Cycles none → top → high → low → none (used by the card's quick flag button). */
export function nextPriority(current: CardPriority | undefined): CardPriority | null {
  if (!current) return 'top';
  const idx = PRIORITY_ORDER.indexOf(current);
  return idx >= 0 && idx < PRIORITY_ORDER.length - 1 ? PRIORITY_ORDER[idx + 1] : null;
}

export function isValidPriority(value: unknown): value is CardPriority {
  return value === 'top' || value === 'high' || value === 'low';
}

export interface PrioritySummary {
  top: number;
  high: number;
  low: number;
}

/** Counts open (not mastered / not done) cards and plan items per priority. */
export function getPrioritySummary(
  items: readonly { priority?: CardPriority; column?: string; status?: string }[]
): PrioritySummary {
  const out: PrioritySummary = { top: 0, high: 0, low: 0 };
  for (const c of items) {
    if (c.column === 'done' || c.status === 'done' || !c.priority) continue;
    out[c.priority] += 1;
  }
  return out;
}

export function prioritySummaryText(sum: PrioritySummary, lang: AppLanguage = 'vi') {
  if (lang === 'en') {
    return {
      label: 'Priorities',
      value: sum.top > 0 ? `${sum.top} top` : sum.high > 0 ? `${sum.high} important` : 'None set',
      sub:
        sum.top > 0 && sum.high > 0
          ? `+${sum.high} important`
          : sum.top + sum.high === 0
            ? 'Flag a card to plan your day'
            : sum.low > 0
              ? `${sum.low} if time allows`
              : '',
    };
  }
  return {
    label: 'Việc ưu tiên',
    value:
      sum.top > 0 ? `${sum.top} quan trọng nhất` : sum.high > 0 ? `${sum.high} quan trọng` : 'Chưa đánh dấu',
    sub:
      sum.top > 0 && sum.high > 0
        ? `+${sum.high} quan trọng`
        : sum.top + sum.high === 0
          ? 'Gắn cờ thẻ để lên kế hoạch'
          : sum.low > 0
            ? `${sum.low} việc khi rảnh`
            : '',
  };
}
