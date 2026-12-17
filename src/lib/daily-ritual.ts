import type { PlanItem } from '../types';
import { award, comboRate, emptyDay, freshRewards, type Rewards } from './collection';

/** Daily Welcome-Back check-in, Mochi Bond and momentum helpers. Pure and idempotent. */

export const CHECKIN_MIN_GEMS = 15;
export const CHECKIN_MAX_GEMS = 40;
export const CHECKIN_BOND_XP = 5;
export const FOCUS_BOND_XP = 2;

export interface CheckinGift {
  gems: number;
  xp: number;
  bond: number;
}

/** +15..+40 Gems scaling with the streak (+2 per streak day) and a small XP burst (10..30). */
export function checkinReward(streak: number): CheckinGift {
  const s = Math.max(0, Math.floor(Number.isFinite(streak) ? streak : 0));
  return {
    gems: Math.min(CHECKIN_MAX_GEMS, CHECKIN_MIN_GEMS + s * 2),
    xp: 10 + Math.min(s, 10) * 2,
    bond: CHECKIN_BOND_XP,
  };
}

export const hasClaimedCheckin = (r: Rewards | undefined, today: string) =>
  Boolean(r) && r!.lastCheckinDay === today;

/** Grants the daily check-in once per day. Returns the same object when already claimed. */
export function claimDailyCheckin(r: Rewards, today: string, streak: number): Rewards {
  if (!today || r.lastCheckinDay === today) return r;
  const gift = checkinReward(streak);
  const day = { ...(r.days[today] ?? emptyDay()) };
  day.xp += gift.xp;
  return {
    ...r,
    xp: r.xp + gift.xp,
    gems: r.gems + gift.gems,
    days: { ...r.days, [today]: day },
    lastCheckinDay: today,
    mochiBondXp: r.mochiBondXp + gift.bond,
  };
}

export function addMochiBond(r: Rewards, amount: number): Rewards {
  const n = Math.max(0, Math.floor(amount));
  return n ? { ...r, mochiBondXp: r.mochiBondXp + n } : r;
}

export interface MochiBond {
  level: number;
  into: number;
  need: number;
  pct: number;
}

/** Bond level n needs 20 + 10 * (n - 1) XP to reach level n + 1. */
export function mochiBond(xp: number): MochiBond {
  let left = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  let level = 1;
  let need = 20;
  while (left >= need && level < 99) {
    left -= need;
    level++;
    need += 10;
  }
  return { level, into: left, need, pct: Math.round((left / need) * 100) };
}

export type MomentumLaunch =
  | { kind: 'task'; minutes: 25; taskId: string; title: string; number: number }
  | { kind: 'saver'; minutes: 5 }
  | { kind: 'review'; count: number };

/** In progress → Ready Plan items first, then by priority (same order as the Focus task picker). */
export function pickTopPlanTask(items: readonly PlanItem[]): PlanItem | undefined {
  const priRank = { top: 0, high: 1, low: 2 } as const;
  return items
    .filter((i) => i.status === 'in_progress' || i.status === 'ready')
    .sort(
      (a, b) =>
        (a.status === 'in_progress' ? 0 : 1) - (b.status === 'in_progress' ? 0 : 1) ||
        (a.priority ? priRank[a.priority] : 3) - (b.priority ? priRank[b.priority] : 3),
    )[0];
}

export function pickMomentumLaunch(input: {
  topTask?: PlanItem;
  dueCount: number;
  streak: number;
  todayFocusMin: number;
}): MomentumLaunch {
  const { topTask, dueCount, streak, todayFocusMin } = input;
  if (todayFocusMin <= 0 && streak > 0 && !topTask) return { kind: 'saver', minutes: 5 };
  if (topTask)
    return { kind: 'task', minutes: 25, taskId: topTask.id, title: topTask.title, number: topTask.number };
  if (dueCount > 0) return { kind: 'review', count: dueCount };
  return { kind: 'saver', minutes: 5 };
}

export function momentumLabel(launch: MomentumLaunch, en: boolean): string {
  if (launch.kind === 'task') {
    const t = launch.title.length > 28 ? `${launch.title.slice(0, 27)}…` : launch.title;
    return en ? `Start 25m on ${t}` : `Bắt đầu 25 phút: ${t}`;
  }
  if (launch.kind === 'review')
    return en ? `Review ${launch.count} due cards` : `Ôn ${launch.count} thẻ đến hạn`;
  return en ? '5m Streak Saver' : '5 phút giữ chuỗi';
}

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';
export const dayPart = (hour: number): DayPart =>
  hour >= 5 && hour < 12 ? 'morning' : hour < 18 && hour >= 12 ? 'afternoon' : hour >= 18 && hour < 22 ? 'evening' : 'night';

export function welcomeCopy(input: {
  en: boolean;
  hour: number;
  streak: number;
  dueCount: number;
  claimed: boolean;
}): { title: string; hook: string } {
  const { en, hour, streak, dueCount, claimed } = input;
  const part = dayPart(hour);
  const title = en
    ? { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Burning the midnight oil' }[part]
    : { morning: 'Chào buổi sáng', afternoon: 'Chào buổi chiều', evening: 'Chào buổi tối', night: 'Khuya rồi' }[part];
  let hook: string;
  if (claimed)
    hook = en ? 'Mochi is happy you are here. Ready for a quick win?' : 'Mochi vui vì bạn đã quay lại. Làm nhanh một phiên nhé?';
  else if (streak >= 3)
    hook = en
      ? `Mochi kept your ${streak}-day streak warm. Grab today's spark!`
      : `Mochi đã giữ ấm chuỗi ${streak} ngày. Nhận tia sáng hôm nay nhé!`;
  else if (dueCount > 0)
    hook = en
      ? `Mochi saved ${dueCount} card${dueCount === 1 ? '' : 's'} for you and a small gift.`
      : `Mochi để dành ${dueCount} thẻ và một món quà nhỏ cho bạn.`;
  else hook = en ? 'Mochi missed you. A small gift is waiting.' : 'Mochi nhớ bạn. Có một món quà nhỏ đang chờ.';
  return { title, hook };
}

export interface MomentumStats {
  comboX: number;
  chain: number;
  fever: boolean;
  projectedXp: number;
  projectedGems: number;
  blocks: number;
  minutes: number;
  questDone: boolean;
}

/** Live momentum for the Focus Room strip: next-block combo plus the XP/Gems this block would pay. */
export function momentumStats(rewards: Rewards | undefined, today: string, minutes: number): MomentumStats {
  const r = rewards ?? freshRewards();
  const chain = r.lastDay === today ? r.chain : 0;
  const preview = award(r, today, 'focus', Math.max(0, minutes));
  const day = r.days[today] ?? emptyDay();
  return {
    comboX: comboRate(chain + 1),
    chain,
    fever: preview.fever,
    projectedXp: preview.lastXP,
    projectedGems: preview.lastGems,
    blocks: day.blocks,
    minutes: day.minutes,
    questDone: day.quest,
  };
}
