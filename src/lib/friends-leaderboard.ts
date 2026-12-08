/**
 * Daily leaderboard (FEATURES.friendsLeaderboard, on).
 *
 * Pure logic only: today's standings, rank change after a focus session, and which rows the
 * rank-slam overlay shows. The UI lives in components/FriendsRankUp.tsx (overlay) and
 * components/DailyLeaderboard.tsx (the board in the Rank view).
 *
 * Until LockIn has accounts, the board is filled by 10 built-in rivals (`rivalStandings`): they
 * grow with your own focus today but stop at fixed ceilings (#10 at 1h ... Final Boss at 2h30),
 * so every session past the first hour climbs the board. v1.1 swaps them for real friends through
 * `FriendsSource`. See docs/v1.1-friends-leaderboard.md.
 */

export interface FriendStanding {
  id: string;
  name: string;
  /** Focus minutes today (the user's own time zone; the board starts over at midnight). */
  minutes: number;
  /** Avatar tint (0-359) used when there is no picture. */
  hue: number;
  avatarUrl?: string;
  isMe?: boolean;
  /** Built-in rivals only: icon key for the avatar (see DailyLeaderboard / FriendsRankUp). */
  badge?: RivalBadge;
  /** Built-in rivals only: the most minutes this rival reaches in a day. */
  cap?: number;
  /** Built-in rivals only: the rank-1 rival gets the boss treatment. */
  boss?: boolean;
}

/** Where friends' focus for the day comes from. v1.1: replace the demo with a backend call. */
export interface FriendsSource {
  /**
   * Friends only (never the current user), for the local day `day` (YYYY-MM-DD).
   * `myMinutes` is your own focus that day: the built-in rivals grow with it; real friends ignore it.
   */
  dailyFriends(day: string, myMinutes: number): FriendStanding[];
}

export const ME_ID = 'me';

/** Sort: more minutes first. On a tie the friend stays ahead: you must beat them to pass. */
export function sortStandings(list: readonly FriendStanding[]): FriendStanding[] {
  return [...list].sort((a, b) => {
    if (b.minutes !== a.minutes) return b.minutes - a.minutes;
    if (Boolean(a.isMe) !== Boolean(b.isMe)) return a.isMe ? 1 : -1;
    return a.name.localeCompare(b.name);
  });
}

export function standingsWithMe(friends: readonly FriendStanding[], myMinutes: number, myName: string): FriendStanding[] {
  const others = friends.filter((f) => f.id !== ME_ID && !f.isMe);
  return sortStandings([...others, { id: ME_ID, name: myName, minutes: Math.max(0, Math.floor(myMinutes)), hue: 262, isMe: true }]);
}

/** 1-based rank of `id` in a sorted list, or 0 when absent. */
export function rankOf(list: readonly FriendStanding[], id = ME_ID): number {
  return list.findIndex((f) => f.id === id) + 1;
}

export interface RankChange {
  from: number;
  to: number;
  before: FriendStanding[];
  after: FriendStanding[];
  /** Friends you passed, best first (as they stand after the session). */
  passed: FriendStanding[];
  total: number;
}

/**
 * Compares your rank for the day before and after a session. Returns null unless you climbed.
 * Rank 1 is the top. `friendsAfter` is the board after the session (the built-in rivals grow
 * with your focus, so it differs from `friendsBefore`); it defaults to the same list.
 */
export function computeRankChange(
  friendsBefore: readonly FriendStanding[],
  minutesBefore: number,
  minutesAfter: number,
  myName: string,
  friendsAfter: readonly FriendStanding[] = friendsBefore,
): RankChange | null {
  if (!(minutesAfter > minutesBefore) || friendsBefore.length === 0) return null;
  const before = standingsWithMe(friendsBefore, minutesBefore, myName);
  const after = standingsWithMe(friendsAfter, minutesAfter, myName);
  const from = rankOf(before);
  const to = rankOf(after);
  if (!(to < from)) return null;
  // Passed = ahead of you before, behind you after.
  const aheadBefore = new Set(before.slice(0, from - 1).map((f) => f.id));
  const passed = after.slice(to).filter((f) => aheadBefore.has(f.id));
  return { from, to, before, after, passed, total: after.length };
}

export const isTopTen = (rank: number) => rank >= 1 && rank <= 10;

/** How big the moment is: beating the #1 (the Final Boss), reaching the podium, or a climb. */
export type ClimbTier = 'boss' | 'podium' | 'climb';
export function climbTier(to: number): ClimbTier {
  if (to === 1) return 'boss';
  if (to >= 2 && to <= 3) return 'podium';
  return 'climb';
}

/** Focus minutes between you and `target` on the board right now (enough to pass at today's numbers). */
export function minutesToPass(target: FriendStanding, myMinutes: number): number {
  return Math.max(1, Math.floor(target.minutes) + 1 - Math.floor(myMinutes));
}

/** The standing right above you, or null when you are #1. */
export function nextAbove(list: readonly FriendStanding[]): FriendStanding | null {
  const r = rankOf(list);
  return r > 1 ? list[r - 2] : null;
}

/**
 * Board positions (1-based) the overlay shows. The same positions are used before and after the
 * slam, so every row you passed stays on screen while it slides down one place.
 * Small climbs: podium + everything from one above the new rank to one below the old rank.
 * Big climbs (more than `maxSpan` places): podium + around the new rank + around the old rank.
 */
export function visiblePositions(total: number, from: number, to: number, maxSpan = 8): number[] {
  const set = new Set<number>();
  const add = (a: number, b: number) => {
    for (let p = Math.max(1, a); p <= Math.min(total, b); p++) set.add(p);
  };
  add(1, 3);
  if (from - to <= maxSpan) add(to - 1, from + 1);
  else {
    add(to - 1, to + 2);
    add(from - 1, from + 1);
  }
  return [...set].sort((a, b) => a - b);
}

/** Positions with a gap marker (`null`) wherever the list skips places. */
export function withGaps(positions: readonly number[]): Array<number | null> {
  const out: Array<number | null> = [];
  positions.forEach((p, i) => {
    if (i > 0 && p - positions[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}

/* ---------------------------------------------------------------------------------------------- */
/* Built-in rivals (until accounts exist)                                                          */
/* ---------------------------------------------------------------------------------------------- */

export type RivalBadge =
  | 'boss' | 'swords' | 'timer' | 'flame' | 'hourglass'
  | 'moon' | 'cap' | 'bed' | 'phone' | 'calendar';

interface RivalSpec {
  id: string;
  vi: string;
  en: string;
  /** Ceiling for the day, in minutes. */
  cap: number;
  /** How far ahead of you the rival runs until it reaches its ceiling. */
  lead: number;
  hue: number;
  badge: RivalBadge;
}

/**
 * Best first. Ceilings: #10 stops at 1h, #5 at 1h50, the Final Boss at 2h30; the places in
 * between step 10 minutes apart, so each extra 10 minutes past the first hour passes one rival.
 * A 50-minute session never passes anyone (#10 is already at 1h); the second one lands around #6-#7.
 */
export const RIVALS: readonly RivalSpec[] = [
  { id: 'rival-boss', vi: 'Final Boss - Trùm Cuối', en: 'Final Boss', cap: 150, lead: 46, hue: 8, badge: 'boss' },
  { id: 'rival-right-hand', vi: 'Cánh Tay Phải Của Trùm', en: "The Boss's Right Hand", cap: 140, lead: 42, hue: 330, badge: 'swords' },
  { id: 'rival-deadline', vi: 'Thánh Chạy Deadline', en: 'Deadline Speedrunner', cap: 130, lead: 38, hue: 28, badge: 'timer' },
  { id: 'rival-bookworm', vi: 'Mọt Sách Hệ Lửa', en: 'Fire-Type Bookworm', cap: 120, lead: 34, hue: 48, badge: 'flame' },
  { id: 'rival-pomodoro', vi: 'Chiến Thần Pomodoro', en: 'Pomodoro Warlord', cap: 110, lead: 30, hue: 150, badge: 'hourglass' },
  { id: 'rival-owl', vi: 'Cú Đêm Thức Trắng', en: 'All-Nighter Owl', cap: 100, lead: 26, hue: 232, badge: 'moon' },
  { id: 'rival-apprentice', vi: 'Học Bá Tập Sự', en: 'Apprentice Nerd', cap: 90, lead: 22, hue: 196, badge: 'cap' },
  { id: 'rival-napper', vi: 'Thần Ngủ Gật Bàn Đầu', en: 'Front-Row Napper', cap: 80, lead: 18, hue: 270, badge: 'bed' },
  { id: 'rival-scroller', vi: 'Vua Lướt TikTok Hoàn Lương', en: 'Reformed Scroll King', cap: 70, lead: 14, hue: 300, badge: 'phone' },
  { id: 'rival-tomorrow', vi: 'Chuyên Gia Để Mai Tính', en: 'Do-It-Tomorrow Expert', cap: 60, lead: 10, hue: 90, badge: 'calendar' },
];

/** The rivals' standings for today, given your own focus minutes today. */
export function rivalStandings(myMinutes: number, language: 'vi' | 'en' = 'vi'): FriendStanding[] {
  const me = Math.max(0, Math.floor(myMinutes));
  return RIVALS.map((r, i) => ({
    id: r.id,
    name: language === 'en' ? r.en : r.vi,
    minutes: Math.min(r.cap, r.lead + me),
    hue: r.hue,
    badge: r.badge,
    cap: r.cap,
    boss: i === 0,
  }));
}

export function rivalsSource(language: 'vi' | 'en' = 'vi'): FriendsSource {
  return { dailyFriends: (_day, myMinutes) => rivalStandings(myMinutes, language) };
}

/** Rank change for the built-in rivals between two totals for the day. */
export function rivalRankChange(
  minutesBefore: number,
  minutesAfter: number,
  myName: string,
  language: 'vi' | 'en' = 'vi',
): RankChange | null {
  return computeRankChange(
    rivalStandings(minutesBefore, language),
    minutesBefore,
    minutesAfter,
    myName,
    rivalStandings(minutesAfter, language),
  );
}

/** Minutes that put you at `rank` on the rivals board (preview helper). */
export function rivalMinutesForRank(rank: number): number {
  const total = RIVALS.length + 1;
  const r = Math.min(Math.max(1, Math.round(rank)), total);
  if (r === total) return 30;
  // Rank r means you passed rivals r..10 (by board position), i.e. beat the ceiling of position r.
  return RIVALS[r - 1].cap + 4;
}

/** Preview: a rivals climb from `from` to `to`. */
export function rivalDemoChange(from: number, to: number, myName: string, language: 'vi' | 'en' = 'vi'): RankChange | null {
  const total = RIVALS.length + 1;
  const f = Math.min(Math.max(2, from), total);
  const t = Math.min(Math.max(1, to), f - 1);
  return rivalRankChange(rivalMinutesForRank(f), rivalMinutesForRank(t), myName, language);
}

/* ---------------------------------------------------------------------------------------------- */
/* Demo data (dev preview only)                                                                    */
/* ---------------------------------------------------------------------------------------------- */

const DEMO_NAMES = [
  'Minh Anh', 'Khoa', 'Thảo Vy', 'Gia Bảo', 'Ngọc Hân', 'Đức Huy',
  'Linh Chi', 'Quang', 'Bảo Ngọc', 'Tuấn Kiệt', 'Mai Phương', 'Hoàng Nam',
];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic fake friends: same day -> same board, so reloads don't reshuffle ranks. */
export const demoFriendsSource: FriendsSource = {
  dailyFriends(weekStart: string, _myMinutes = 0) {
    const seed = hash(weekStart);
    return DEMO_NAMES.map((name, i) => {
      const h = hash(`${weekStart}:${name}`);
      // Spread from ~14h down to ~40m so most climbs cross one or two friends.
      const minutes = Math.round(840 - i * 68 + ((h % 41) - 20) + (seed % 7));
      return { id: `demo-${i}`, name, minutes: Math.max(20, minutes), hue: (h % 360 + i * 29) % 360 };
    });
  },
};

/** Builds a demo board where you sit exactly at `from` and a session moves you to `to`. */
export function demoRankChange(from: number, to: number, myName: string, weekStart = '2026-11-30'): RankChange | null {
  const friends = demoFriendsSource.dailyFriends(weekStart, 0);
  const sorted = sortStandings(friends);
  const total = sorted.length + 1;
  const f = Math.min(Math.max(2, from), total);
  const t = Math.min(Math.max(1, to), f - 1);
  // Sit just below the friend at position f-1, then land just above the friend now at position t.
  const before = sorted[f - 2].minutes - 3;
  const after = sorted[t - 1].minutes + 4;
  return computeRankChange(friends, before, after, myName);
}

/* ---------------------------------------------------------------------------------------------- */
/* Display helpers                                                                                 */
/* ---------------------------------------------------------------------------------------------- */

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function formatFocusMinutes(min: number, en: boolean) {
  const v = Math.max(0, Math.round(min));
  const h = Math.floor(v / 60);
  const m = v % 60;
  if (!h) return en ? `${m}m` : `${m}p`;
  return en ? `${h}h ${String(m).padStart(2, '0')}m` : `${h}g ${String(m).padStart(2, '0')}p`;
}

/* ---------------------------------------------------------------------------------------------- */
/* Weekly personal race (Today vs last 7 days + All-time Personal Best)                           */
/* ---------------------------------------------------------------------------------------------- */

const PERSONAL_BADGES: readonly RivalBadge[] = ['timer', 'flame', 'hourglass', 'moon', 'cap', 'calendar'];
const PERSONAL_HUES = [210, 185, 152, 28, 322, 290] as const;

function parseDayKeyLocal(dayKey: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dayKey || '').trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt;
}

function formatDayKeyLocal(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function weekdayShort(dt: Date, en: boolean): string {
  const dow = dt.getDay();
  if (en) return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dow] ?? '';
  return ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][dow] ?? '';
}

function shortDateLabel(dt: Date, en: boolean): string {
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return en ? `${mm}/${dd}` : `${dd}/${mm}`;
}

export interface WeeklyPersonalResult {
  board: FriendStanding[];
  weeklyBestMinutes: number;
  allTimeBestMinutes: number;
}

export function buildWeeklyPersonalStandings(
  dailyFocus: Readonly<Record<string, number>> | undefined,
  todayKey: string,
  myMinutes: number,
  language: 'vi' | 'en' = 'vi',
  myName?: string
): WeeklyPersonalResult {
  const en = language === 'en';
  const anchor = parseDayKeyLocal(todayKey) ?? new Date();
  const safeMyMin = Math.max(0, Math.floor(myMinutes));
  const map = dailyFocus ?? {};

  const windowKeys = new Set<string>();
  const pastEntries: FriendStanding[] = [];
  let weeklyPastBest = 0;

  for (let offset = 0; offset < 7; offset++) {
    const dt = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - offset);
    const key = formatDayKeyLocal(dt);
    windowKeys.add(key);

    if (offset === 0) continue;

    const min = Math.max(0, Math.floor((Number(map[key]) || 0) / 60));
    if (min > weeklyPastBest) weeklyPastBest = min;
    const wd = weekdayShort(dt, en);
    const sd = shortDateLabel(dt, en);
    const label =
      offset === 1
        ? en
          ? `Yesterday (${wd})`
          : `Hôm qua (${wd})`
        : `${wd} · ${sd}`;

    pastEntries.push({
      id: `self-day-${key}`,
      name: label,
      minutes: min,
      hue: PERSONAL_HUES[(offset - 1) % PERSONAL_HUES.length],
      badge: PERSONAL_BADGES[(offset - 1) % PERSONAL_BADGES.length],
    });
  }

  let allTimeBestMinutes = Math.max(safeMyMin, weeklyPastBest);
  let olderBestKey = '';
  let olderBestMin = 0;
  for (const [k, sec] of Object.entries(map)) {
    if (k === formatDayKeyLocal(anchor)) continue;
    const min = Math.max(0, Math.floor((Number(sec) || 0) / 60));
    if (min > allTimeBestMinutes) allTimeBestMinutes = min;
    if (!windowKeys.has(k) && min > olderBestMin) {
      olderBestMin = min;
      olderBestKey = k;
    }
  }

  if (olderBestMin > 0 && olderBestMin > weeklyPastBest) {
    const parsedBest = parseDayKeyLocal(olderBestKey);
    const dateSuffix = parsedBest ? shortDateLabel(parsedBest, en) : olderBestKey;
    pastEntries.push({
      id: `self-best-${olderBestKey}`,
      name: en ? `Personal Best · ${dateSuffix}` : `Kỷ lục cá nhân · ${dateSuffix}`,
      minutes: olderBestMin,
      hue: 42,
      badge: 'boss',
      boss: true,
    });
  }

  const todayLabel = myName?.trim()
    ? en
      ? `Today · ${myName.trim()}`
      : `Hôm nay · ${myName.trim()}`
    : en
      ? 'Today'
      : 'Hôm nay';

  return {
    board: standingsWithMe(pastEntries, safeMyMin, todayLabel),
    weeklyBestMinutes: Math.max(safeMyMin, weeklyPastBest),
    allTimeBestMinutes,
  };
}
