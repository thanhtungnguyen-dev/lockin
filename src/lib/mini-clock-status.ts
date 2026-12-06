/**
 * The personal status line on the floating mini clock ("Tùng đang tập trung, đừng làm phiền nha").
 * Pure: the renderer picks the line and sends it to the mini clock window as plain text.
 */
import type { AppLanguage } from '../types';

export type MiniClockStatusMode = 'fun' | 'calm' | 'custom' | 'off';

export interface MiniClockPrefs {
  /** Show your account avatar (or Mochi) inside the progress ring. */
  showAvatar: boolean;
  statusMode: MiniClockStatusMode;
  /** Used when statusMode is 'custom'. */
  customStatus: string;
}

export const DEFAULT_MINI_CLOCK_PREFS: MiniClockPrefs = {
  showAvatar: true,
  statusMode: 'fun',
  customStatus: '',
};

export const MINI_CLOCK_CUSTOM_MAX = 48;

export function resolveMiniClockPrefs(p: Partial<MiniClockPrefs> | undefined | null): MiniClockPrefs {
  const mode = p?.statusMode;
  return {
    showAvatar: p?.showAvatar ?? DEFAULT_MINI_CLOCK_PREFS.showAvatar,
    statusMode: mode === 'calm' || mode === 'custom' || mode === 'off' || mode === 'fun' ? mode : 'fun',
    customStatus: typeof p?.customStatus === 'string' ? p.customStatus.slice(0, MINI_CLOCK_CUSTOM_MAX) : '',
  };
}

type Line = (name: string) => string;

/** Focus, fun. `{name}` is the display name, or "Mình"/"I" style copy when there is none. */
const FUN_VI: Line[] = [
  (n) => `${n} đang tập trung, đừng làm phiền nha`,
  (n) => `${n} đang cày, có gì nhắn sau nhé`,
  () => 'Chế độ không làm phiền: BẬT',
  () => 'Ai gõ cửa bây giờ sẽ bị Mochi cắn',
  (n) => `${n} đang bận làm người giỏi`,
  () => 'Đang nạp kiến thức, đừng rút phích',
  () => 'Không nhận việc vặt lúc này',
  (n) => `Suỵt… ${n} đang vào guồng`,
];
const FUN_EN: Line[] = [
  (n) => `${n} is focusing. Please don't disturb`,
  (n) => `${n} is grinding. Message later`,
  () => 'Do not disturb: ON',
  () => 'Knock now and Mochi bites',
  (n) => `${n} is busy getting smarter`,
  () => 'Loading knowledge. Do not unplug',
  () => 'Not taking side quests right now',
  (n) => `Shh… ${n} is in the zone`,
];
const CALM_VI: Line[] = [(n) => `${n} đang tập trung`];
const CALM_EN: Line[] = [(n) => `${n} is focusing`];

export interface MiniClockStatusInput {
  prefs: MiniClockPrefs;
  /** Display name; empty means no name was set. */
  name: string;
  phase: 'focus' | 'break';
  status: 'active' | 'paused' | 'break-offer';
  lang: AppLanguage;
  /** Changes every ~45 s so the fun line rotates. */
  seed: number;
}

export function miniClockStatusLine(input: MiniClockStatusInput): string {
  const { prefs, phase, status, lang, seed } = input;
  const en = lang === 'en';
  if (prefs.statusMode === 'off') return '';
  if (status === 'paused') {
    return prefs.statusMode === 'fun'
      ? en ? 'Grabbing water, back in a sec' : 'Đi rót nước, quay lại liền'
      : en ? 'Back in a moment' : 'Sẽ quay lại ngay';
  }
  if (phase === 'break') {
    return prefs.statusMode === 'fun'
      ? en ? 'On a break. Stretch those legs' : 'Đang nghỉ giải lao, duỗi chân tí'
      : en ? 'On a break' : 'Đang nghỉ giải lao';
  }
  if (prefs.statusMode === 'custom') {
    const own = prefs.customStatus.trim();
    if (own) return own.slice(0, MINI_CLOCK_CUSTOM_MAX);
  }
  const name = input.name.trim() || (en ? 'Someone' : 'Chủ nhân');
  const pool = prefs.statusMode === 'calm' ? (en ? CALM_EN : CALM_VI) : en ? FUN_EN : FUN_VI;
  const i = ((Math.floor(seed) % pool.length) + pool.length) % pool.length;
  return pool[i](name);
}
