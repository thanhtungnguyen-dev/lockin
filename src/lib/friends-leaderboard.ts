/**
 * Friends leaderboard (v1.1, hidden behind FEATURES.friendsLeaderboard).
 *
 * Pure logic only: weekly standings, rank change after a focus session, and which rows the
 * rank-slam overlay shows. The UI lives in components/FriendsRankUp.tsx.
 *
 * Today the friends come from `demoFriendsSource` (deterministic fake data, dev preview only).
 * v1.1 swaps it for a backend implementation of `FriendsSource`; nothing else needs to change.
 * See docs/v1.1-friends-leaderboard.md.
 */

export interface FriendStanding {
  id: string;
  name: string;
  /** Focus minutes this week (Monday-based week, the user's own time zone). */
  minutes: number;
  /** Avatar tint (0-359) used when there is no picture. */
  hue: number;
  avatarUrl?: string;
  isMe?: boolean;
}

/** Where friends' weekly focus comes from. v1.1: replace the demo with a backend call. */
export interface FriendsSource {
  /** Friends only (never the current user), for the week that starts on `weekStart` (YYYY-MM-DD). */
  weeklyFriends(weekStart: string): FriendStanding[];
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
 * Compares your weekly rank before and after a session. Returns null unless you climbed.
 * Rank 1 is the top; "top 10" means `to <= 10`.
 */
export function computeRankChange(
  friends: readonly FriendStanding[],
  minutesBefore: number,
  minutesAfter: number,
  myName: string,
): RankChange | null {
  if (!(minutesAfter > minutesBefore) || friends.length === 0) return null;
  const before = standingsWithMe(friends, minutesBefore, myName);
  const after = standingsWithMe(friends, minutesAfter, myName);
  const from = rankOf(before);
  const to = rankOf(after);
  if (!(to < from)) return null;
  const passedIds = new Set(before.slice(to - 1, from - 1).map((f) => f.id));
  const passed = after.filter((f) => passedIds.has(f.id));
  return { from, to, before, after, passed, total: after.length };
}

export const isTopTen = (rank: number) => rank >= 1 && rank <= 10;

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

/** Deterministic fake friends: same week -> same board, so reloads don't reshuffle ranks. */
export const demoFriendsSource: FriendsSource = {
  weeklyFriends(weekStart: string) {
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
  const friends = demoFriendsSource.weeklyFriends(weekStart);
  const sorted = sortStandings(friends);
  const total = sorted.length + 1;
  const f = Math.min(Math.max(2, from), total);
  const t = Math.min(Math.max(1, to), f - 1);
  // Sit just below the friend at position f-1, then land just above the friend now at position t.
  const before = sorted[f - 2].minutes - 3;
  const after = sorted[t - 1].minutes + 4;
  return computeRankChange(friends, before, after, myName);
}
