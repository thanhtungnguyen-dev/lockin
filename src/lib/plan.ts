import type { AppLanguage, PlanItem, PlanStatus } from '../types';

/**
 * Plan board (kanban kiểu GitHub Projects): Backlog → Sẵn sàng → Đang làm → Đang review → Xong.
 * Pure helpers only — the reducer in store.ts uses these.
 */

export interface PlanColumnMeta {
  id: PlanStatus;
  /** Ring/dot color hue (oklch). */
  hue: number;
  /** WIP limit shown as "n / limit"; undefined = no limit. */
  limit?: number;
}

export const PLAN_COLUMNS: PlanColumnMeta[] = [
  { id: 'backlog', hue: 195, limit: 30 },
  { id: 'ready', hue: 262 },
  { id: 'in_progress', hue: 70, limit: 3 },
  { id: 'in_review', hue: 300, limit: 5 },
  { id: 'done', hue: 150 },
];

export const PLAN_STATUS_IDS = PLAN_COLUMNS.map((c) => c.id);

const PLAN_TEXT = {
  vi: {
    backlog: { title: 'Chờ làm', desc: 'Việc chưa bắt đầu' },
    ready: { title: 'Sẵn sàng', desc: 'Đã rõ ràng, có thể bắt tay làm' },
    in_progress: { title: 'Đang làm', desc: 'Đang tập trung xử lý' },
    in_review: { title: 'Kiểm tra lại', desc: 'Xem lại trước khi chốt xong' },
    done: { title: 'Xong', desc: 'Đã hoàn thành' },
  },
  en: {
    backlog: { title: 'Backlog', desc: "This item hasn't been started" },
    ready: { title: 'Ready', desc: 'This is ready to be picked up' },
    in_progress: { title: 'In progress', desc: 'This is actively being worked on' },
    in_review: { title: 'In review', desc: 'This item is in review' },
    done: { title: 'Done', desc: 'This has been completed' },
  },
} as const;

export function getPlanColumnText(id: PlanStatus, lang: AppLanguage = 'vi') {
  return (PLAN_TEXT[lang] ?? PLAN_TEXT.vi)[id];
}

export function isPlanStatus(value: unknown): value is PlanStatus {
  return typeof value === 'string' && (PLAN_STATUS_IDS as string[]).includes(value);
}

export function checklistProgress(item: PlanItem): { done: number; total: number; pct: number } {
  const total = item.checklist?.length ?? 0;
  const done = item.checklist?.filter((c) => c.done).length ?? 0;
  return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
}

export function columnEstimate(items: readonly PlanItem[], status: PlanStatus): number {
  let sum = 0;
  for (const it of items) if (it.status === status && it.estimate) sum += it.estimate;
  return Math.round(sum * 10) / 10;
}

/**
 * Moves `id` into `status`, placed just before `overId` (an item of that column) or at the end.
 * Returns the same array when nothing changes.
 */
export function movePlanItem(
  items: readonly PlanItem[],
  id: string,
  status: PlanStatus,
  overId: string | undefined,
  today: string
): PlanItem[] {
  const idx = items.findIndex((i) => i.id === id);
  if (idx < 0) return items as PlanItem[];
  const moving = items[idx];
  if (overId === id) return items as PlanItem[];
  const updated: PlanItem = {
    ...moving,
    status,
    doneAt: status === 'done' ? moving.doneAt ?? today : undefined,
  };
  const rest = items.filter((i) => i.id !== id);
  let insertAt: number;
  const overIdx = overId ? rest.findIndex((i) => i.id === overId && i.status === status) : -1;
  if (overIdx >= 0) {
    // Dropping lower in the same column → insert after the target, like a sortable list.
    const sameColumn = moving.status === status;
    const originalOverIdx = items.findIndex((i) => i.id === overId);
    insertAt = sameColumn && originalOverIdx > idx ? overIdx + 1 : overIdx;
  } else {
    let last = -1;
    rest.forEach((i, k) => {
      if (i.status === status) last = k;
    });
    insertAt = last >= 0 ? last + 1 : rest.length;
  }
  const next = [...rest.slice(0, insertAt), updated, ...rest.slice(insertAt)];
  const unchanged =
    moving.status === status && next.every((it, k) => it.id === items[k].id);
  return unchanged ? (items as PlanItem[]) : next;
}

let idCounter = 0;
export function newPlanId(prefix = 'plan'): string {
  idCounter = (idCounter + 1) % 1000;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createSeedPlan(today: string, lang: AppLanguage = 'vi'): PlanItem[] {
  const vi = lang !== 'en';
  const mk = (
    n: number,
    title: string,
    status: PlanStatus,
    extra: Partial<PlanItem> = {}
  ): PlanItem => ({
    id: `plan-seed-${n}`,
    number: n,
    title,
    status,
    createdAt: today,
    ...extra,
  });
  const steps = (texts: string[], doneCount = 0) =>
    texts.map((text, i) => ({ id: `chk-${i}-${text.length}`, text, done: i < doneCount }));
  return [
    mk(1, vi ? 'Hoàn thành đồ án môn học: phần thiết kế cơ sở dữ liệu' : 'Course project: database design', 'backlog', {
      tag: vi ? 'Đồ án' : 'Project',
      priority: 'top',
      estimate: 6,
      checklist: steps(
        vi
          ? ['Vẽ sơ đồ ERD', 'Chuẩn hoá 3NF', 'Viết script tạo bảng', 'Dữ liệu mẫu', 'Viết báo cáo']
          : ['Draw ERD', 'Normalize to 3NF', 'Write DDL script', 'Seed data', 'Write report']
      ),
    }),
    mk(2, vi ? 'Ôn tập chương 3–4 môn Mạng máy tính' : 'Review chapters 3–4 of Networking', 'backlog', {
      tag: vi ? 'Học' : 'Study',
      priority: 'high',
      estimate: 3,
    }),
    mk(3, vi ? 'Đọc thêm về React Server Components' : 'Read up on React Server Components', 'backlog', {
      tag: 'Frontend',
      priority: 'low',
      estimate: 1,
    }),
    mk(4, vi ? 'Chuẩn bị slide thuyết trình nhóm' : 'Prepare group presentation slides', 'ready', {
      tag: vi ? 'Nhóm' : 'Team',
      priority: 'high',
      estimate: 2,
      checklist: steps(vi ? ['Dàn ý', 'Thiết kế slide', 'Tập nói'] : ['Outline', 'Design slides', 'Rehearse']),
    }),
    mk(5, vi ? 'Luyện 20 bài thuật toán quy hoạch động' : 'Practice 20 dynamic programming problems', 'in_progress', {
      tag: vi ? 'Thuật toán' : 'Algorithms',
      priority: 'top',
      estimate: 4,
      checklist: steps(
        vi
          ? ['Knapsack', 'LIS', 'LCS', 'Edit distance', 'Coin change', 'Matrix chain']
          : ['Knapsack', 'LIS', 'LCS', 'Edit distance', 'Coin change', 'Matrix chain'],
        2
      ),
    }),
  ];
}

/** Credits real focused seconds to a Plan item (no-op for unknown ids / non-positive seconds). */
export function creditPlanFocus(
  items: readonly PlanItem[],
  taskId: string | undefined,
  sec: number
): PlanItem[] {
  if (!taskId || !Number.isFinite(sec) || sec <= 0) return items as PlanItem[];
  if (!items.some((i) => i.id === taskId)) return items as PlanItem[];
  return items.map((i) =>
    i.id === taskId ? { ...i, focusedSec: Math.round((i.focusedSec ?? 0) + sec) } : i
  );
}

/** "1g20" / "45p" / "0p" (vi) · "1h20" / "45m" (en) for a duration in seconds. */
export function formatFocusedShort(sec: number, lang: 'vi' | 'en' = 'vi'): string {
  const mins = Math.max(0, Math.round(sec / 60));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const hu = lang === 'en' ? 'h' : 'g';
  const mu = lang === 'en' ? 'm' : 'p';
  if (h === 0) return `${m}${mu}`;
  return m === 0 ? `${h}${hu}` : `${h}${hu}${String(m).padStart(2, '0')}`;
}

/** 0..1+ of the estimate already spent (1+ = over). `undefined` without an estimate. */
export function planFocusRatio(item: Pick<PlanItem, 'focusedSec' | 'estimate'>): number | undefined {
  if (!item.estimate || item.estimate <= 0) return undefined;
  return (item.focusedSec ?? 0) / (item.estimate * 3600);
}
