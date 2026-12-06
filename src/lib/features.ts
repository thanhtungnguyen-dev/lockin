/**
 * Feature flags.
 *
 * A flag that is `false` here ships fully built but invisible: no UI, no timers, no data writes.
 * Read the doc next to each flag before turning it on.
 *
 * Developer preview (dev server only, never in a packaged build):
 *   localStorage.setItem('lockin:ff:<flag>', '1')   then reload
 */
export const FEATURES = {
  /**
   * v1.1 — Friends leaderboard + "rank slam" animation after a focus session.
   * Hidden until LockIn has accounts and a backend that returns real friends' weekly focus.
   * Spec, hand-off notes and the switch-on checklist: docs/v1.1-friends-leaderboard.md
   */
  friendsLeaderboard: false,
} as const;

export type FeatureName = keyof typeof FEATURES;

function devOverride(name: FeatureName): boolean {
  try {
    if (!import.meta.env?.DEV) return false;
    return globalThis.localStorage?.getItem(`lockin:ff:${name}`) === '1';
  } catch {
    return false;
  }
}

export function isFeatureOn(name: FeatureName): boolean {
  return FEATURES[name] || devOverride(name);
}
