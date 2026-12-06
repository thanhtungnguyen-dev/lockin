/**
 * Quỹ thời gian giải trí (Leisure bank).
 *
 * - Mỗi phiên Focus hoàn thành cộng đúng số phút nghỉ của phiên vào quỹ (50/10 → +10 phút).
 *   Người dùng có thể nghỉ ngay (trừ lại từ quỹ) hoặc cất để dùng sau.
 * - Thưởng mục tiêu ngày, chỉ khi tổng Focus trong ngày từ 2 giờ trở lên:
 *   đạt mục tiêu → +30 phút; đạt x2 mục tiêu → thêm +1 giờ 30 (tổng thưởng ngày 2 giờ).
 *   Mỗi mức chỉ cộng một lần mỗi ngày (lưu theo `goalTier[day]`).
 * - Rút quỹ: trừ ngay số giây đã chọn và bắt đầu đồng hồ giải trí theo giờ thật.
 *   Dừng sớm thì phần còn lại quay về quỹ.
 *
 * Mọi hàm đều thuần (không đọc Date.now) để reducer và test dùng chung.
 */

export const LEISURE_MIN_DAY_FOCUS_SEC = 2 * 60 * 60;
/** Tổng thưởng của ngày theo mức: 0 = chưa đạt, 1 = đạt mục tiêu, 2 = đạt x2 mục tiêu. */
export const GOAL_BONUS_TOTAL_SEC: Record<LeisureGoalTier, number> = {
  0: 0,
  1: 30 * 60,
  2: 120 * 60,
};
export const LEISURE_HISTORY_LIMIT = 150;
const GOAL_TIER_DAYS_KEPT = 60;

export type LeisureGoalTier = 0 | 1 | 2;

export type LeisureEntryKind =
  /** + phút nghỉ kiếm được khi xong một phiên Focus. */
  | 'session'
  /** + thưởng đạt mục tiêu ngày. */
  | 'goal'
  /** + thưởng đạt x2 mục tiêu ngày (+1 giờ 30 sau mức x1, tổng 2 giờ). */
  | 'goal2'
  /** − dùng ngay làm giờ nghỉ giữa phiên. */
  | 'break'
  /** − rút ra để giải trí. */
  | 'spend';

export interface LeisureEntry {
  id: string;
  kind: LeisureEntryKind;
  /** Có dấu: dương là nhận vào, âm là dùng. */
  sec: number;
  at: number;
  day: string;
  /** Độ dài phiên Focus (với `session`). */
  focusMinutes?: number;
  /** Số giây dự định ban đầu (với `spend` / `break` khi dừng sớm). */
  plannedSec?: number;
}

export interface LeisureRun {
  entryId: string;
  startedAt: number;
  endsAt: number;
  /** Tổng số giây đã rút cho lượt này (kể cả phần cộng thêm). */
  sec: number;
}

export interface LeisureState {
  balanceSec: number;
  history: LeisureEntry[];
  goalTier: Record<string, LeisureGoalTier>;
  run: LeisureRun | null;
}

export function freshLeisure(): LeisureState {
  return { balanceSec: 0, history: [], goalTier: {}, run: null };
}

const KINDS = new Set<LeisureEntryKind>(['session', 'goal', 'goal2', 'break', 'spend']);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function finite(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

/** Đọc dữ liệu đã lưu (hoặc từ bản sao lưu) một cách an toàn; dữ liệu cũ không có quỹ → quỹ rỗng. */
export function normalizeLeisure(raw: unknown): LeisureState {
  const base = freshLeisure();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Record<keyof LeisureState, unknown>>;

  const history: LeisureEntry[] = [];
  if (Array.isArray(r.history)) {
    for (const e of r.history) {
      if (!e || typeof e !== 'object') continue;
      const x = e as Partial<LeisureEntry>;
      if (typeof x.id !== 'string' || !KINDS.has(x.kind as LeisureEntryKind)) continue;
      if (!finite(x.sec) || !finite(x.at) || typeof x.day !== 'string') continue;
      history.push({
        id: x.id,
        kind: x.kind as LeisureEntryKind,
        sec: Math.round(x.sec),
        at: x.at,
        day: x.day,
        ...(finite(x.focusMinutes) ? { focusMinutes: x.focusMinutes } : {}),
        ...(finite(x.plannedSec) ? { plannedSec: x.plannedSec } : {}),
      });
      if (history.length >= LEISURE_HISTORY_LIMIT) break;
    }
  }

  const goalTier: Record<string, LeisureGoalTier> = {};
  if (r.goalTier && typeof r.goalTier === 'object') {
    for (const [day, tier] of Object.entries(r.goalTier as Record<string, unknown>)) {
      if (DAY_RE.test(day) && (tier === 1 || tier === 2)) goalTier[day] = tier;
    }
  }

  let run: LeisureRun | null = null;
  if (r.run && typeof r.run === 'object') {
    const x = r.run as Partial<LeisureRun>;
    if (
      typeof x.entryId === 'string' &&
      finite(x.startedAt) &&
      finite(x.endsAt) &&
      finite(x.sec) &&
      x.endsAt >= x.startedAt &&
      x.sec > 0
    ) {
      run = { entryId: x.entryId, startedAt: x.startedAt, endsAt: x.endsAt, sec: Math.round(x.sec) };
    }
  }

  return {
    balanceSec: finite(r.balanceSec) ? Math.max(0, Math.round(r.balanceSec)) : 0,
    history,
    goalTier,
    run,
  };
}

/** Mức thưởng mục tiêu ngày cho tổng giây Focus của ngày. */
export function goalBonusTier(daySec: number, goalMinutes: number): LeisureGoalTier {
  if (!finite(daySec) || daySec < LEISURE_MIN_DAY_FOCUS_SEC) return 0;
  const goalSec = Math.max(60, Math.round((finite(goalMinutes) ? goalMinutes : 0) * 60));
  if (daySec >= goalSec * 2) return 2;
  if (daySec >= goalSec) return 1;
  return 0;
}

function pushEntry(history: LeisureEntry[], entry: LeisureEntry): LeisureEntry[] {
  return [entry, ...history].slice(0, LEISURE_HISTORY_LIMIT);
}

function pruneGoalTier(goalTier: Record<string, LeisureGoalTier>): Record<string, LeisureGoalTier> {
  const days = Object.keys(goalTier).sort();
  if (days.length <= GOAL_TIER_DAYS_KEPT) return goalTier;
  const keep = days.slice(-GOAL_TIER_DAYS_KEPT);
  const next: Record<string, LeisureGoalTier> = {};
  for (const d of keep) next[d] = goalTier[d];
  return next;
}

/**
 * Cộng phần thưởng mục tiêu ngày còn thiếu. Gọi sau mỗi lần cộng giây Focus vào `daily[day]`.
 * Không bao giờ cộng một mức hai lần, kể cả khi mục tiêu bị đổi trong ngày.
 */
export function settleGoalBonus(
  leisure: LeisureState,
  day: string,
  daySec: number,
  goalMinutes: number,
  now: number
): LeisureState {
  const prev = leisure.goalTier[day] ?? 0;
  const tier = goalBonusTier(daySec, goalMinutes);
  if (tier <= prev) return leisure;
  const delta = GOAL_BONUS_TOTAL_SEC[tier] - GOAL_BONUS_TOTAL_SEC[prev];
  return {
    ...leisure,
    balanceSec: leisure.balanceSec + delta,
    goalTier: pruneGoalTier({ ...leisure.goalTier, [day]: tier }),
    history: pushEntry(leisure.history, {
      id: `${tier === 2 ? 'goal2' : 'goal'}:${day}`,
      kind: tier === 2 ? 'goal2' : 'goal',
      sec: delta,
      at: now,
      day,
    }),
  };
}

/** + phút nghỉ của phiên vừa hoàn thành. Gọi lại với cùng phiên không cộng thêm. */
export function creditSession(
  leisure: LeisureState,
  input: { sessionId: string; focusMinutes: number; breakMinutes: number; day: string; now: number }
): LeisureState {
  const sec = Math.max(0, Math.round(input.breakMinutes * 60));
  const id = `session:${input.sessionId}`;
  if (sec <= 0 || leisure.history.some((e) => e.id === id)) return leisure;
  return {
    ...leisure,
    balanceSec: leisure.balanceSec + sec,
    history: pushEntry(leisure.history, {
      id,
      kind: 'session',
      sec,
      at: input.now,
      day: input.day,
      focusMinutes: input.focusMinutes,
    }),
  };
}

/** − dùng ngay số phút nghỉ của phiên (bấm "Nghỉ ngay"). */
export function spendForBreak(
  leisure: LeisureState,
  input: { sessionId: string; breakSec: number; day: string; now: number }
): LeisureState {
  const id = `break:${input.sessionId}`;
  if (leisure.history.some((e) => e.id === id)) return leisure;
  const sec = Math.max(0, Math.min(leisure.balanceSec, Math.round(input.breakSec)));
  if (sec <= 0) return leisure;
  return {
    ...leisure,
    balanceSec: leisure.balanceSec - sec,
    history: pushEntry(leisure.history, {
      id,
      kind: 'break',
      sec: -sec,
      at: input.now,
      day: input.day,
      plannedSec: sec,
    }),
  };
}

/** Trả lại phần nghỉ chưa dùng khi kết thúc giờ nghỉ sớm. */
export function refundBreak(leisure: LeisureState, sessionId: string, remainingSec: number): LeisureState {
  const id = `break:${sessionId}`;
  const entry = leisure.history.find((e) => e.id === id);
  if (!entry) return leisure;
  const refund = Math.max(0, Math.min(-entry.sec, Math.floor(remainingSec)));
  if (refund <= 0) return leisure;
  const usedSec = -entry.sec - refund;
  return {
    ...leisure,
    balanceSec: leisure.balanceSec + refund,
    history:
      usedSec <= 0
        ? leisure.history.filter((e) => e.id !== id)
        : leisure.history.map((e) => (e.id === id ? { ...e, sec: -usedSec } : e)),
  };
}

/** Rút `sec` giây khỏi quỹ và bắt đầu đồng hồ giải trí. */
export function startLeisure(
  leisure: LeisureState,
  input: { sec: number; day: string; now: number }
): LeisureState {
  if (leisure.run) return leisure;
  const sec = Math.min(leisure.balanceSec, Math.round(input.sec));
  if (!(sec > 0)) return leisure;
  const entryId = `spend:${input.now}`;
  return {
    ...leisure,
    balanceSec: leisure.balanceSec - sec,
    history: pushEntry(leisure.history, {
      id: entryId,
      kind: 'spend',
      sec: -sec,
      at: input.now,
      day: input.day,
      plannedSec: sec,
    }),
    run: { entryId, startedAt: input.now, endsAt: input.now + sec * 1000, sec },
  };
}

/** Rút thêm thời gian cho lượt giải trí đang chạy. */
export function extendLeisure(leisure: LeisureState, addSec: number, now: number): LeisureState {
  const run = leisure.run;
  if (!run || now >= run.endsAt) return leisure;
  const sec = Math.min(leisure.balanceSec, Math.round(addSec));
  if (!(sec > 0)) return leisure;
  return {
    ...leisure,
    balanceSec: leisure.balanceSec - sec,
    history: leisure.history.map((e) =>
      e.id === run.entryId ? { ...e, sec: e.sec - sec, plannedSec: (e.plannedSec ?? -e.sec) + sec } : e
    ),
    run: { ...run, endsAt: run.endsAt + sec * 1000, sec: run.sec + sec },
  };
}

/** Dừng lượt giải trí: phần chưa dùng quay lại quỹ. */
export function stopLeisure(leisure: LeisureState, now: number): LeisureState {
  const run = leisure.run;
  if (!run) return leisure;
  const remaining = Math.max(0, Math.min(run.sec, Math.floor((run.endsAt - now) / 1000)));
  const usedSec = run.sec - remaining;
  return {
    ...leisure,
    balanceSec: leisure.balanceSec + remaining,
    run: null,
    history:
      usedSec <= 0
        ? leisure.history.filter((e) => e.id !== run.entryId)
        : leisure.history.map((e) => (e.id === run.entryId ? { ...e, sec: -usedSec } : e)),
  };
}

/** Kết thúc lượt giải trí đã hết giờ (không hoàn lại gì). */
export function finishLeisure(leisure: LeisureState, now: number): LeisureState {
  if (!leisure.run || now < leisure.run.endsAt) return leisure;
  return { ...leisure, run: null };
}

export function leisureRemainingMs(leisure: LeisureState | undefined, now: number): number {
  if (!leisure?.run) return 0;
  return Math.max(0, leisure.run.endsAt - now);
}

/** Tổng nhận / dùng trong một ngày (để hiển thị). */
export function summarizeLeisureDay(
  leisure: LeisureState,
  day: string
): { earnedSec: number; spentSec: number } {
  let earnedSec = 0;
  let spentSec = 0;
  for (const e of leisure.history) {
    if (e.day !== day) continue;
    if (e.sec > 0) earnedSec += e.sec;
    else spentSec += -e.sec;
  }
  return { earnedSec, spentSec };
}

/**
 * Còn bao nhiêu giây Focus nữa để lên mức thưởng kế tiếp hôm nay (null nếu đã nhận đủ).
 */
export function nextGoalBonus(
  leisure: LeisureState,
  day: string,
  daySec: number,
  goalMinutes: number
): { tier: 1 | 2; needSec: number; rewardSec: number } | null {
  const have = leisure.goalTier[day] ?? 0;
  if (have >= 2) return null;
  const goalSec = Math.max(60, Math.round(goalMinutes * 60));
  const nextTier: 1 | 2 = have === 0 && goalSec * 2 > LEISURE_MIN_DAY_FOCUS_SEC ? 1 : 2;
  const targetSec = Math.max(LEISURE_MIN_DAY_FOCUS_SEC, nextTier === 1 ? goalSec : goalSec * 2);
  return {
    tier: nextTier,
    needSec: Math.max(0, targetSec - daySec),
    rewardSec: GOAL_BONUS_TOTAL_SEC[nextTier] - GOAL_BONUS_TOTAL_SEC[have],
  };
}
