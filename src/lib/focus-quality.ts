import type { DailyQualityAggregate, FocusSessionQuality } from '../types';

export type FocusQualityAlertKind = 'phone' | 'looking_away' | 'away' | 'drowsy' | 'posture';

const MAX_DELTA_SEC = 5;

const ALERT_PENALTIES: Record<FocusQualityAlertKind, number> = {
  phone: 4,
  away: 3,
  looking_away: 2,
  drowsy: 2,
  posture: 1,
};

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Pure per-session Focus Quality % & distraction telemetry aggregator.
 * Computes an honest 0..100 score from actual focused time ratio minus small
 * fair penalties for confirmed distraction/drowsiness/posture reminders.
 */
export class FocusQualityTracker {
  private lastTimestampMs: number | null = null;
  private totalSec = 0;
  private focusedSec = 0;
  private phoneAlerts = 0;
  private lookingAwayAlerts = 0;
  private awayAlerts = 0;
  private drowsyAlerts = 0;
  private postureAlerts = 0;

  public reset(): void {
    this.lastTimestampMs = null;
    this.totalSec = 0;
    this.focusedSec = 0;
    this.phoneAlerts = 0;
    this.lookingAwayAlerts = 0;
    this.awayAlerts = 0;
    this.drowsyAlerts = 0;
    this.postureAlerts = 0;
  }

  public recordSample(timestampMs: number, isFocused: boolean): FocusSessionQuality {
    let dtSec = 0;
    if (this.lastTimestampMs !== null && timestampMs > this.lastTimestampMs) {
      dtSec = Math.min((timestampMs - this.lastTimestampMs) / 1000, MAX_DELTA_SEC);
    }
    if (this.lastTimestampMs === null || timestampMs > this.lastTimestampMs) {
      this.lastTimestampMs = timestampMs;
    }

    if (dtSec > 0) {
      this.totalSec += dtSec;
      if (isFocused) {
        this.focusedSec += dtSec;
      }
    }

    return this.getSnapshot();
  }

  public recordAlert(kind: FocusQualityAlertKind): FocusSessionQuality {
    switch (kind) {
      case 'phone':
        this.phoneAlerts += 1;
        break;
      case 'looking_away':
        this.lookingAwayAlerts += 1;
        break;
      case 'away':
        this.awayAlerts += 1;
        break;
      case 'drowsy':
        this.drowsyAlerts += 1;
        break;
      case 'posture':
        this.postureAlerts += 1;
        break;
    }
    return this.getSnapshot();
  }

  public getSnapshot(): FocusSessionQuality {
    const baseRatio = this.totalSec > 0 ? (this.focusedSec / this.totalSec) * 100 : 100;
    const penalty =
      this.phoneAlerts * ALERT_PENALTIES.phone +
      this.awayAlerts * ALERT_PENALTIES.away +
      this.lookingAwayAlerts * ALERT_PENALTIES.looking_away +
      this.drowsyAlerts * ALERT_PENALTIES.drowsy +
      this.postureAlerts * ALERT_PENALTIES.posture;

    return {
      score: clampScore(baseRatio - penalty),
      focusedSec: Math.round(this.focusedSec),
      totalSec: Math.round(this.totalSec),
      phoneAlerts: this.phoneAlerts,
      lookingAwayAlerts: this.lookingAwayAlerts,
      awayAlerts: this.awayAlerts,
      drowsyAlerts: this.drowsyAlerts,
      postureAlerts: this.postureAlerts,
    };
  }
}

export function createInitialSessionQuality(): FocusSessionQuality {
  return {
    score: 100,
    focusedSec: 0,
    totalSec: 0,
    phoneAlerts: 0,
    lookingAwayAlerts: 0,
    awayAlerts: 0,
    drowsyAlerts: 0,
    postureAlerts: 0,
  };
}

export function computeDailyAverageQuality(
  entry: DailyQualityAggregate | undefined
): number | null {
  if (!entry || entry.count <= 0) return null;
  return clampScore(entry.scoreSum / entry.count);
}

/**
 * A session's quality only counts when the camera actually observed a meaningful part of it
 * (guard on, camera allowed). Otherwise an unmeasured session would be stored as a fake 100%.
 */
export function measuredQualityOrUndefined(
  quality: FocusSessionQuality | null | undefined,
  expectedSec = 0
): FocusSessionQuality | undefined {
  if (!quality || !Number.isFinite(quality.score)) return undefined;
  const minSec = Math.max(60, expectedSec * 0.3);
  return quality.totalSec >= minSec ? quality : undefined;
}
