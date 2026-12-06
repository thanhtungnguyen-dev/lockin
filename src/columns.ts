import type { Card, ColumnId, ColumnMeta } from './types';

export const COLUMNS: ColumnMeta[] = [
  {
    id: 'backlog',
    title: 'Việc',
    shortTitle: 'Việc',
    description: 'Tất cả việc cần làm và học',
    hue: 258,
    isRepetition: false,
    group: 'today-work',
  },
  {
    id: 'today',
    title: 'Hôm nay',
    shortTitle: 'Hôm nay',
    description: 'Ưu tiên xử lý và ôn trong ngày',
    hue: 35,
    isRepetition: false,
    group: 'today-work',
  },
  {
    id: 'r1',
    title: 'Lần 1 · sau 1 ngày',
    shortTitle: '1 ngày',
    description: 'Ôn lại sau 1 ngày',
    round: 1,
    days: 1,
    stageIndex: 1,
    hue: 75,
    isRepetition: true,
    group: 'spaced-schedule',
  },
  {
    id: 'r3',
    title: 'Lần 2 · sau 3 ngày',
    shortTitle: '3 ngày',
    description: 'Ôn lại sau 3 ngày',
    round: 2,
    days: 3,
    stageIndex: 2,
    hue: 135,
    isRepetition: true,
    group: 'spaced-schedule',
  },
  {
    id: 'r7',
    title: 'Lần 3 · sau 7 ngày',
    shortTitle: '7 ngày',
    description: 'Ôn lại sau 1 tuần',
    round: 3,
    days: 7,
    stageIndex: 3,
    hue: 185,
    isRepetition: true,
    group: 'spaced-schedule',
  },
  {
    id: 'r14',
    title: 'Lần 4 · sau 14 ngày',
    shortTitle: '14 ngày',
    description: 'Ôn lại sau 2 tuần',
    round: 4,
    days: 14,
    stageIndex: 4,
    hue: 325,
    isRepetition: true,
    group: 'spaced-schedule',
  },
  {
    id: 'r30',
    title: 'Lần 5 · sau 30 ngày',
    shortTitle: '30 ngày',
    description: 'Củng cố sau 1 tháng',
    round: 5,
    days: 30,
    stageIndex: 5,
    hue: 290,
    isRepetition: true,
    group: 'spaced-schedule',
  },
  {
    id: 'done',
    title: 'Đã thuộc',
    shortTitle: 'Đã thuộc',
    description: 'Đã ghi nhớ vững vàng',
    stageIndex: 5,
    hue: 155,
    isRepetition: false,
    group: 'spaced-schedule',
  },
];

export const COLUMN_MAP: Record<ColumnId, ColumnMeta> = COLUMNS.reduce(
  (acc, col) => {
    acc[col.id] = col;
    return acc;
  },
  {} as Record<ColumnId, ColumnMeta>
);

export const REP_SEQUENCE: ColumnId[] = ['r1', 'r3', 'r7', 'r14', 'r30', 'done'];

export function isRepetitionColumn(colId: ColumnId): boolean {
  return COLUMN_MAP[colId].isRepetition;
}

export function getNextRepetitionTarget(card: Card): ColumnId {
  if (card.cameFrom && isRepetitionColumn(card.cameFrom)) {
    const idx = REP_SEQUENCE.indexOf(card.cameFrom);
    if (idx !== -1 && idx + 1 < REP_SEQUENCE.length) {
      return REP_SEQUENCE[idx + 1];
    }
  }
  if (card.stage >= 1 && card.stage <= 5) {
    return REP_SEQUENCE[Math.min(card.stage, REP_SEQUENCE.length - 1)];
  }
  return 'r1';
}

export function getEasyTarget(card: Card): ColumnId {
  if (card.cameFrom && isRepetitionColumn(card.cameFrom)) {
    const idx = REP_SEQUENCE.indexOf(card.cameFrom);
    if (idx !== -1) {
      return REP_SEQUENCE[Math.min(idx + 2, REP_SEQUENCE.length - 1)];
    }
  }
  if (card.stage >= 1 && card.stage <= 5) {
    return REP_SEQUENCE[Math.min(card.stage + 1, REP_SEQUENCE.length - 1)];
  }
  return 'r3';
}

export function getRoundChipLabel(colId?: ColumnId): string | null {
  if (!colId || !isRepetitionColumn(colId)) return null;
  const meta = COLUMN_MAP[colId];
  return `Từ Lần ${meta.round} · ${meta.days} ngày`;
}
