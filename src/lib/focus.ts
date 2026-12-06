import type { AppState, FocusPresetKey, FocusSession, Settings } from '../types';

export const FOCUS_PRESETS: Record<
  Exclude<FocusPresetKey, 'custom'>,
  { focusMinutes: number; breakMinutes: number; label: string }
> = {
  '25/5': { focusMinutes: 25, breakMinutes: 5, label: '25 / 5 phút' },
  '50/10': { focusMinutes: 50, breakMinutes: 10, label: '50 / 10 phút' },
  '90/15': { focusMinutes: 90, breakMinutes: 15, label: '90 / 15 phút' },
};

export const GOAL_PRESET_MINUTES = [60, 180, 300, 420, 540];

export function resolvePresetDurations(
  preset: FocusPresetKey,
  settings: Pick<Settings, 'customFocus' | 'customBreak'>
): { focusMinutes: number; breakMinutes: number } {
  if (preset === 'custom') {
    return {
      focusMinutes: Math.max(5, Math.min(180, settings.customFocus || 45)),
      breakMinutes: Math.max(1, Math.min(60, settings.customBreak || 10)),
    };
  }
  return FOCUS_PRESETS[preset];
}

export function getActiveFocusSession(sessions: FocusSession[]): FocusSession | null {
  return (
    sessions.find(
      (s) => s.status === 'active' || s.status === 'paused' || s.status === 'break-offer'
    ) ?? null
  );
}

export function focusRemainingMs(session: FocusSession | null, now: number): number {
  if (!session) return 0;
  if (session.status === 'paused') return Math.max(0, session.remainingMs ?? 0);
  if (session.status === 'active') return Math.max(0, session.endsAt - now);
  return 0;
}

export function focusElapsedSeconds(session: FocusSession, now: number): number {
  if (session.phase !== 'focus') return 0;
  const totalMs = session.focusMinutes * 60_000;
  if (session.status === 'break-offer' || session.status === 'done') {
    return session.focusMinutes * 60;
  }
  const rem =
    session.status === 'paused'
      ? Math.max(0, session.remainingMs ?? totalMs)
      : Math.max(0, session.endsAt - now);
  const elapsedMs = Math.max(0, Math.min(totalMs, totalMs - rem));
  return Math.floor(elapsedMs / 1000);
}

export function liveFocusSeconds(state: AppState, now: number, today: string): number {
  const base = state.focus.daily[today] ?? 0;
  const active = getActiveFocusSession(state.focus.sessions);
  if (!active || active.phase !== 'focus') return base;
  if (active.status !== 'active' && active.status !== 'paused') return base;
  const elapsed = focusElapsedSeconds(active, now);
  const uncredited = Math.max(0, elapsed - active.creditedSec);
  return base + uncredited;
}

export function countTodayCompletedSessions(
  sessions: FocusSession[],
  todayKey: string
): number {
  const fallbackStartMs = new Date(
    Number(todayKey.slice(0, 4)),
    Number(todayKey.slice(5, 7)) - 1,
    Number(todayKey.slice(8, 10))
  ).getTime();

  return sessions.filter((s) => {
    if (s.completedFocusDay) {
      return s.completedFocusDay === todayKey;
    }
    return (
      s.phase === 'focus' &&
      (s.status === 'done' || s.status === 'break-offer') &&
      s.startedAt >= fallbackStartMs
    );
  }).length;
}
