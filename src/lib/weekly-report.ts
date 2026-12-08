/**
 * Weekly report: pure computation over data the app already stores (no DOM, no React).
 * A week is Monday–Sunday in the user's timezone. Everything is keyed by `yyyy-mm-dd`.
 */
import type { AppLanguage, AppState, Card, FocusSession, PlanItem } from '../types';
import { addDays, dateKeyFrom, getZonedParts, weekdayOf, type TzSetting } from './time';

export type DayBucket = 'morning' | 'afternoon' | 'evening' | 'night';
export const DAY_BUCKETS: readonly DayBucket[] = ['morning', 'afternoon', 'evening', 'night'];

export interface WeekRange {
  startKey: string;
  endKey: string;
  days: string[];
}

export interface DistractionCounts {
  phone: number;
  lookingAway: number;
  away: number;
  drowsy: number;
  posture: number;
  total: number;
  sessionsMeasured: number;
}

export interface WeekFocusTotals {
  totalSec: number;
  sessions: number;
  /** Average of the daily quality aggregates; `null` when nothing was camera-measured. */
  avgQuality: number | null;
}

export interface BucketStat {
  bucket: DayBucket;
  sessions: number;
  sec: number;
  /** Average measured quality %, `null` if no measured session in the bucket. */
  avgQuality: number | null;
}

export interface PlanWeekItem {
  id: string;
  title: string;
  focusedSec: number;
  estimateSec: number | null;
  done: boolean;
}

export type InsightKind = 'bestTime' | 'phone' | 'focus' | 'plan' | 'memory' | 'empty';
export interface Insight {
  kind: InsightKind;
  text: string;
}

export interface WeeklyReport {
  range: WeekRange;
  isCurrentWeek: boolean;
  goalSecWeek: number;
  daily: { key: string; sec: number; isBest: boolean; isToday: boolean }[];
  bestDayKey: string | null;
  focus: WeekFocusTotals;
  prevFocus: WeekFocusTotals;
  /** Whole-percent change of focus time vs previous week; `null` when the previous week had none. */
  focusDeltaPct: number | null;
  buckets: BucketStat[];
  bestBucket: BucketStat | null;
  distractions: DistractionCounts;
  prevDistractions: DistractionCounts;
  plan: {
    completed: PlanWeekItem[];
    topFocused: PlanWeekItem[];
    focusedSecTotal: number;
  };
  memory: {
    reviews: number;
    remember: number;
    easy: number;
    forget: number;
    /** (remember + easy) / reviews, whole percent; `null` with no reviews. */
    retentionPct: number | null;
    masteredCards: number;
  };
  reflections: {
    id: string;
    day: string;
    focusMinutes: number;
    quality: number | null;
    text: string;
    taskTitle?: string;
  }[];
  /** True when the week has no focus, review or Plan activity at all. */
  isEmpty: boolean;
  insights: Insight[];
}

/** Monday of the week containing `key`. */
export function weekStartKey(key: string): string {
  const wd = weekdayOf(key); // 0 = Sunday
  return addDays(key, -((wd + 6) % 7));
}

export function weekRange(anyKey: string): WeekRange {
  const startKey = weekStartKey(anyKey);
  const days = Array.from({ length: 7 }, (_, i) => addDays(startKey, i));
  return { startKey, endKey: days[6], days };
}

/** morning 05–11, afternoon 12–16, evening 17–21, night 22–04 (local hour). */
export function bucketOfHour(hour: number): DayBucket {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

function sessionDayKey(session: FocusSession, tz: TzSetting): string {
  return session.completedFocusDay ?? dateKeyFrom(session.startedAt, tz);
}

function inRange(key: string, range: WeekRange): boolean {
  return key >= range.startKey && key <= range.endKey;
}

/** Seconds a focus session really contributed. Cancelled sessions only keep what was credited. */
function sessionFocusSec(session: FocusSession): number {
  const finished = session.completedFocusDay !== undefined || session.status === 'cancelled';
  if (!finished) return 0;
  return session.creditedSec > 0 ? session.creditedSec : session.quality?.totalSec ?? 0;
}

function focusTotals(state: AppState, range: WeekRange): WeekFocusTotals {
  let totalSec = 0;
  let scoreSum = 0;
  let count = 0;
  for (const key of range.days) {
    totalSec += state.focus.daily[key] ?? 0;
    const q = state.focus.dailyQuality?.[key];
    if (q && q.count > 0) {
      scoreSum += q.scoreSum;
      count += q.count;
    }
  }
  let sessions = 0;
  for (const s of state.focus.sessions) {
    if (s.completedFocusDay !== undefined && inRange(s.completedFocusDay, range)) sessions += 1;
  }
  return {
    totalSec,
    sessions,
    avgQuality: count > 0 ? Math.round(scoreSum / count) : null,
  };
}

function distractionCounts(state: AppState, range: WeekRange, tz: TzSetting): DistractionCounts {
  const out: DistractionCounts = {
    phone: 0,
    lookingAway: 0,
    away: 0,
    drowsy: 0,
    posture: 0,
    total: 0,
    sessionsMeasured: 0,
  };
  for (const s of state.focus.sessions) {
    const q = s.quality;
    if (!q || !inRange(sessionDayKey(s, tz), range)) continue;
    out.sessionsMeasured += 1;
    out.phone += q.phoneAlerts;
    out.lookingAway += q.lookingAwayAlerts;
    out.away += q.awayAlerts;
    out.drowsy += q.drowsyAlerts;
    out.posture += q.postureAlerts;
  }
  out.total = out.phone + out.lookingAway + out.away + out.drowsy + out.posture;
  return out;
}

function bucketStats(state: AppState, range: WeekRange, tz: TzSetting): BucketStat[] {
  const acc = new Map<DayBucket, { sessions: number; sec: number; q: number; qn: number }>();
  for (const b of DAY_BUCKETS) acc.set(b, { sessions: 0, sec: 0, q: 0, qn: 0 });
  for (const s of state.focus.sessions) {
    if (!inRange(sessionDayKey(s, tz), range)) continue;
    const sec = sessionFocusSec(s);
    if (sec <= 0) continue;
    const bucket = bucketOfHour(getZonedParts(s.startedAt, tz).hour);
    const a = acc.get(bucket)!;
    a.sessions += 1;
    a.sec += sec;
    if (s.quality && Number.isFinite(s.quality.score)) {
      a.q += s.quality.score;
      a.qn += 1;
    }
  }
  return DAY_BUCKETS.map((bucket) => {
    const a = acc.get(bucket)!;
    return {
      bucket,
      sessions: a.sessions,
      sec: a.sec,
      avgQuality: a.qn > 0 ? Math.round(a.q / a.qn) : null,
    };
  });
}

/** Best by measured quality (needs a real sample), otherwise by focused time. */
export function pickBestBucket(stats: readonly BucketStat[]): BucketStat | null {
  const active = stats.filter((b) => b.sessions > 0);
  if (active.length === 0) return null;
  const measured = active.filter((b) => b.avgQuality !== null);
  if (measured.length > 0) {
    return [...measured].sort(
      (a, b) => (b.avgQuality ?? 0) - (a.avgQuality ?? 0) || b.sec - a.sec
    )[0];
  }
  return [...active].sort((a, b) => b.sec - a.sec)[0];
}

export function pctChange(cur: number, prev: number): number | null {
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

function planWeek(state: AppState, range: WeekRange, tz: TzSetting) {
  const touched = new Set<string>();
  for (const s of state.focus.sessions) {
    if (s.taskId && inRange(sessionDayKey(s, tz), range)) touched.add(s.taskId);
  }
  const toItem = (i: PlanItem): PlanWeekItem => ({
    id: i.id,
    title: i.title,
    focusedSec: i.focusedSec ?? 0,
    estimateSec: i.estimate && i.estimate > 0 ? Math.round(i.estimate * 3600) : null,
    done: i.status === 'done',
  });
  const completed = state.plan.items
    .filter((i) => i.status === 'done' && i.doneAt !== undefined && inRange(i.doneAt, range))
    .map(toItem);
  const topFocused = state.plan.items
    .filter((i) => (i.focusedSec ?? 0) > 0 && (touched.has(i.id) || completed.some((c) => c.id === i.id)))
    .map(toItem)
    .sort((a, b) => b.focusedSec - a.focusedSec)
    .slice(0, 5);
  return {
    completed,
    topFocused,
    focusedSecTotal: topFocused.reduce((sum, i) => sum + i.focusedSec, 0),
  };
}

function memoryWeek(state: AppState, range: WeekRange) {
  let remember = 0;
  let easy = 0;
  let forget = 0;
  for (const key of range.days) {
    const log = state.stats.reviewLog[key];
    if (!log) continue;
    remember += log.remember;
    easy += log.easy;
    forget += log.forget;
  }
  const reviews = remember + easy + forget;
  const masteredCards = state.cards.filter((c: Card) => {
    if (c.column !== 'done') return false;
    const last = c.history[c.history.length - 1];
    return Boolean(last && inRange(last.date, range));
  }).length;
  return {
    reviews,
    remember,
    easy,
    forget,
    retentionPct: reviews > 0 ? Math.round(((remember + easy) / reviews) * 100) : null,
    masteredCards,
  };
}

const BUCKET_NAME: Record<AppLanguage, Record<DayBucket, string>> = {
  vi: { morning: 'buổi sáng', afternoon: 'buổi chiều', evening: 'buổi tối', night: 'đêm khuya' },
  en: { morning: 'the morning', afternoon: 'the afternoon', evening: 'the evening', night: 'late at night' },
};
export function bucketLabel(bucket: DayBucket, lang: AppLanguage): string {
  return BUCKET_NAME[lang][bucket];
}

function buildInsights(r: Omit<WeeklyReport, 'insights'>, lang: AppLanguage): Insight[] {
  const vi = lang !== 'en';
  const out: Insight[] = [];
  if (r.isEmpty) {
    out.push({
      kind: 'empty',
      text: vi
        ? 'Tuần này chưa có hoạt động nào. Bắt đầu một phiên Focus ngắn để lấy đà nhé.'
        : 'No activity this week yet. Start a short Focus session to build momentum.',
    });
    return out;
  }
  if (r.bestBucket && r.bestBucket.avgQuality !== null) {
    const name = bucketLabel(r.bestBucket.bucket, lang);
    out.push({
      kind: 'bestTime',
      text: vi
        ? `Bạn tập trung tốt nhất ${name} (${r.bestBucket.avgQuality}%).`
        : `You focus best in ${name} (${r.bestBucket.avgQuality}%).`,
    });
  }
  const phoneDelta = pctChange(r.distractions.phone, r.prevDistractions.phone);
  if (phoneDelta !== null && phoneDelta !== 0) {
    const abs = Math.abs(phoneDelta);
    out.push({
      kind: 'phone',
      text: vi
        ? `Số lần cầm điện thoại ${phoneDelta < 0 ? 'giảm' : 'tăng'} ${abs}% so với tuần trước.`
        : `Phone pick-ups ${phoneDelta < 0 ? 'dropped' : 'rose'} ${abs}% vs last week.`,
    });
  } else if (r.prevDistractions.phone > 0 && r.distractions.phone === 0) {
    out.push({
      kind: 'phone',
      text: vi ? 'Tuần này bạn không cầm điện thoại lần nào. Tuyệt vời!' : 'No phone pick-ups this week. Great!',
    });
  }
  if (r.focusDeltaPct !== null && r.focusDeltaPct !== 0) {
    const abs = Math.abs(r.focusDeltaPct);
    out.push({
      kind: 'focus',
      text: vi
        ? `Thời gian tập trung ${r.focusDeltaPct > 0 ? 'tăng' : 'giảm'} ${abs}% so với tuần trước.`
        : `Focus time ${r.focusDeltaPct > 0 ? 'rose' : 'fell'} ${abs}% vs last week.`,
    });
  }
  if (r.plan.completed.length > 0) {
    const n = r.plan.completed.length;
    out.push({
      kind: 'plan',
      text: vi ? `Bạn hoàn thành ${n} việc trong Plan.` : `You finished ${n} Plan ${n === 1 ? 'item' : 'items'}.`,
    });
  }
  return out.slice(0, 2);
}

export function buildWeeklyReport(
  state: AppState,
  weekStart: string,
  todayKey: string,
  tz: TzSetting,
  lang: AppLanguage = 'vi'
): WeeklyReport {
  const range = weekRange(weekStart);
  const prevRange = weekRange(addDays(range.startKey, -7));
  const focus = focusTotals(state, range);
  const prevFocus = focusTotals(state, prevRange);

  const secs = range.days.map((key) => state.focus.daily[key] ?? 0);
  const maxSec = Math.max(0, ...secs);
  const bestIdx = maxSec > 0 ? secs.indexOf(maxSec) : -1;
  const daily = range.days.map((key, i) => ({
    key,
    sec: secs[i],
    isBest: i === bestIdx,
    isToday: key === todayKey,
  }));

  const buckets = bucketStats(state, range, tz);
  const plan = planWeek(state, range, tz);
  const memory = memoryWeek(state, range);
  const distractions = distractionCounts(state, range, tz);
  const planTitleById = new Map<string, string>();
  for (const item of state.plan.items) {
    planTitleById.set(item.id, item.title);
  }
  const reflections = state.focus.sessions
    .filter((s) => {
      if (s.phase !== 'focus' || s.status !== 'done') return false;
      const text = s.reflection?.trim();
      if (!text) return false;
      const day = s.completedFocusDay || dateKeyFrom(s.startedAt, tz);
      return inRange(day, range);
    })
    .map((s) => ({
      id: s.id,
      day: s.completedFocusDay || dateKeyFrom(s.startedAt, tz),
      focusMinutes: s.focusMinutes,
      quality: s.quality ? Math.round(s.quality.score) : null,
      text: s.reflection!.trim(),
      ...(s.taskId && planTitleById.has(s.taskId) ? { taskTitle: planTitleById.get(s.taskId) } : {}),
    }))
    .slice(-12)
    .reverse();

  const base: Omit<WeeklyReport, 'insights'> = {
    range,
    isCurrentWeek: inRange(todayKey, range),
    goalSecWeek: Math.max(0, state.focus.goalMinutes) * 60 * 7,
    daily,
    bestDayKey: bestIdx >= 0 ? range.days[bestIdx] : null,
    focus,
    prevFocus,
    focusDeltaPct: pctChange(focus.totalSec, prevFocus.totalSec),
    buckets,
    bestBucket: pickBestBucket(buckets),
    distractions,
    prevDistractions: distractionCounts(state, prevRange, tz),
    plan,
    memory,
    reflections,
    isEmpty:
      focus.totalSec === 0 &&
      buckets.every((b) => b.sessions === 0) &&
      memory.reviews === 0 &&
      plan.completed.length === 0,
  };
  return { ...base, insights: buildInsights(base, lang) };
}

/** Key of the last finished week's Monday (used to nudge "your report is ready"). */
export function previousWeekStart(todayKey: string): string {
  return addDays(weekStartKey(todayKey), -7);
}
