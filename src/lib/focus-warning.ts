/**
 * Pure escalation logic for the blocking "strict" focus warning.
 *
 * Kept free of React / DOM so it can be unit-tested with plain `node`
 * (see scripts/test-focus-warning.mjs).
 */
import type { VoiceCategory } from './voice-scripts';

export type FocusWarningKind = 'phone' | 'away' | 'looking_away' | 'drowsy';
export type FocusWarningLevel = 1 | 2 | 3;

/** How long the user must press-and-hold the recommit button. */
export const WARNING_HOLD_MS = 1500;
/** While a level 2+ warning stays open, the chime repeats at this interval. */
export const WARNING_REPEAT_MS = 10_000;
/** Level 2+ voice lines repeat every Nth chime. */
export const WARNING_VOICE_EVERY_N_REPEATS = 2;
/** Loudness multiplier for escalated voice lines. */
export const WARNING_VOICE_BOOST = 1.25;

/** The urgent-pause escape hatch stays hidden this long so dismissing it is never a reflex. */
export const EMERGENCY_EXIT_DELAY_MS = 10_000;

export interface ActiveFocusWarning {
  /** Stable id for the open warning (changes only when a fresh warning opens). */
  id: string;
  kind: FocusWarningKind;
  /** Highest alertCount seen while the warning has been open. */
  alertCount: number;
  /** Distracted seconds reported by the latest alert. */
  distractedSec: number;
  /** Wall-clock ms when the latest alert arrived. */
  updatedAtMs: number;
  /** Wall-clock ms when this warning first opened (never changes while it stays open). */
  openedAtMs: number;
  /** True once the focus timer was paused by this warning (level 3+). */
  timerPaused: boolean;
}

export interface IncomingWarningAlert {
  kind: FocusWarningKind;
  alertCount: number;
  distractedSec: number;
  nowMs: number;
}

export function getWarningLevel(alertCount: number): FocusWarningLevel {
  if (!Number.isFinite(alertCount) || alertCount <= 1) return 1;
  return alertCount >= 3 ? 3 : 2;
}

/** Level 3+ pauses the focus timer until the user recommits. */
export function shouldPauseTimer(level: FocusWarningLevel): boolean {
  return level >= 3;
}

/** Level 2+ keeps chiming (and re-speaking) while the overlay stays open. */
export function shouldRepeatAlert(level: FocusWarningLevel): boolean {
  return level >= 2;
}

/** Level 2+ is spoken with the stronger, louder lines. */
export function getWarningVoiceCategory(
  kind: FocusWarningKind,
  level: FocusWarningLevel
): VoiceCategory {
  if (level >= 2) return 'warning_strong';
  return kind === 'drowsy' ? 'drowsy' : kind;
}

/**
 * Opens a new warning or escalates the open one. A later alert never lowers
 * the level, and the open warning's identity is preserved so the UI does not
 * flash/re-animate on every escalation.
 */
export function mergeWarning(
  prev: ActiveFocusWarning | null,
  incoming: IncomingWarningAlert,
  makeId: () => string
): ActiveFocusWarning {
  if (!prev) {
    return {
      id: makeId(),
      kind: incoming.kind,
      alertCount: Math.max(1, incoming.alertCount),
      distractedSec: incoming.distractedSec,
      updatedAtMs: incoming.nowMs,
      openedAtMs: incoming.nowMs,
      timerPaused: false,
    };
  }
  return {
    ...prev,
    kind: incoming.kind,
    alertCount: Math.max(prev.alertCount, incoming.alertCount),
    distractedSec: Math.max(prev.distractedSec, incoming.distractedSec),
    updatedAtMs: incoming.nowMs,
  };
}

/** True when the camera guard is producing a trustworthy live verdict. */
export function isGuardLive(status: string): boolean {
  return status === 'watching' || status === 'distracted';
}

export interface RecommitInput {
  kind: FocusWarningKind;
  guardStatus: string;
  /** Distraction reason currently reported by the guard (null = cleared). */
  guardReason: string | null;
  guardDrowsy: boolean;
}

/**
 * The recommit button is enabled only once the camera sees the user is back.
 * When the guard is unavailable (camera off / denied / error / still starting),
 * the press-and-hold alone is enough.
 */
export function isCameraConfirmed(input: RecommitInput): boolean {
  if (!isGuardLive(input.guardStatus)) return true;
  if (input.kind === 'drowsy') return !input.guardDrowsy;
  return input.guardStatus !== 'distracted' && input.guardReason === null;
}

export function holdProgress(heldMs: number, holdMs: number = WARNING_HOLD_MS): number {
  if (!Number.isFinite(heldMs) || heldMs <= 0) return 0;
  return Math.min(1, heldMs / holdMs);
}

/** Seconds shown as "distracted for" — alert value plus time since it arrived. */
export function displayedDistractedSec(warning: ActiveFocusWarning, nowMs: number): number {
  const extra = Math.max(0, Math.floor((nowMs - warning.updatedAtMs) / 1000));
  return Math.max(1, Math.round(warning.distractedSec) + extra);
}

/** "45s", "1m 30s" (vi: "45 giây", "1 phút 30 giây"). */
export function formatWarningDuration(totalSec: number, lang: 'vi' | 'en'): string {
  const sec = Math.max(1, Math.round(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (lang === 'en') {
    if (m === 0) return `${s}s`;
    return s === 0 ? `${m}m` : `${m}m ${s}s`;
  }
  if (m === 0) return `${s} giây`;
  return s === 0 ? `${m} phút` : `${m} phút ${s} giây`;
}

/** True once the warning has been open long enough for the emergency exit to be offered. */
export function isEmergencyExitAvailable(
  openedAtMs: number,
  nowMs: number,
  delayMs: number = EMERGENCY_EXIT_DELAY_MS
): boolean {
  return Number.isFinite(openedAtMs) && Number.isFinite(nowMs) && nowMs - openedAtMs >= delayMs;
}
