import type { AppLanguage } from './i18n';

export type FocusPetMood =
  | 'dropping' | 'idle' | 'watching' | 'pause-hover'
  | 'sleepy' | 'alert' | 'celebrating' | 'poof';

export interface FocusPetSignals {
  active: boolean;
  onBreak?: boolean;
  alert?: boolean;
  celebrating?: boolean;
  leaving?: boolean;
  landed?: boolean;
  pauseHovered?: boolean;
  pauseFocused?: boolean;
  idleLine?: number;
}

export const PET_DROP_MS = 720;
export const PET_IDLE_LINE_MS = 8500;

export function resolveFocusPetMood(signals: FocusPetSignals): FocusPetMood | null {
  if (signals.celebrating) return 'celebrating';
  if (signals.leaving) return 'poof';
  if (signals.onBreak) return 'sleepy';
  if (!signals.active) return null;
  if (signals.alert) return 'alert';
  if (!signals.landed) return 'dropping';
  if (signals.pauseHovered || signals.pauseFocused) return 'pause-hover';
  return signals.idleLine ? 'watching' : 'idle';
}

const DIALOGUE = {
  vi: {
    idle: ['Cố lên nào ✨', 'Ây, đang làm gì đó… 👀', 'Tôi đang nhìn bạn đấy… 🔍'],
    pause: [
      'Nhấn Pause là tui biến mất tiêu đó! 😱',
      'Có phải bận không mà Pause vậy -_-',
      'Lại lười chứ gìii 🤨',
    ],
    alert: 'Mình quay lại tập trung nhé.',
    celebrating: 'Xong một phiên rồi! ✨',
  },
  en: {
    idle: ['You’ve got this! ✨', 'Hey, what are you working on… 👀', 'I’m keeping an eye on you… 🔍'],
    pause: [
      'Hit Pause and I’ll disappear! 😱',
      'Pausing because you’re busy? -_-',
      'Slacking off again, huh? 🤨',
    ],
    alert: 'Let’s get back on track.',
    celebrating: 'You finished a session! ✨',
  },
} as const;

export function getFocusPetLine(mood: FocusPetMood, language: AppLanguage, index = 0) {
  const copy = DIALOGUE[language];
  if (mood === 'idle' || mood === 'watching') return copy.idle[index % copy.idle.length];
  if (mood === 'pause-hover') return copy.pause[index % copy.pause.length];
  if (mood === 'alert' || mood === 'celebrating') return copy[mood];
  return undefined;
}
