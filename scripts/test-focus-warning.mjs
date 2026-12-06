import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  displayedDistractedSec,
  formatWarningDuration,
  EMERGENCY_EXIT_DELAY_MS,
  getWarningLevel,
  isEmergencyExitAvailable,
  getWarningVoiceCategory,
  holdProgress,
  isCameraConfirmed,
  isGuardLive,
  mergeWarning,
  shouldPauseTimer,
  shouldRepeatAlert,
  WARNING_HOLD_MS,
} from '../src/lib/focus-warning.ts';
import { appReducer, createSeedState } from '../src/store.ts';
import { allVoiceLines, VOICE_SCRIPTS, VOICE_SCRIPTS_EN } from '../src/lib/voice-scripts.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

test('level: 1st alert = 1, 2nd = 2, 3rd+ = 3', () => {
  assert.equal(getWarningLevel(1), 1);
  assert.equal(getWarningLevel(2), 2);
  assert.equal(getWarningLevel(3), 3);
  assert.equal(getWarningLevel(9), 3);
  assert.equal(getWarningLevel(0), 1);
  assert.equal(getWarningLevel(Number.NaN), 1);
});

test('escalation: only level 3+ pauses the timer; level 2+ repeats', () => {
  assert.equal(shouldPauseTimer(1), false);
  assert.equal(shouldPauseTimer(2), false);
  assert.equal(shouldPauseTimer(3), true);
  assert.equal(shouldRepeatAlert(1), false);
  assert.equal(shouldRepeatAlert(2), true);
  assert.equal(shouldRepeatAlert(3), true);
});

test('voice: level 1 keeps existing lines, level 2+ uses strong lines', () => {
  assert.equal(getWarningVoiceCategory('phone', 1), 'phone');
  assert.equal(getWarningVoiceCategory('away', 1), 'away');
  assert.equal(getWarningVoiceCategory('looking_away', 1), 'looking_away');
  assert.equal(getWarningVoiceCategory('drowsy', 1), 'drowsy');
  assert.equal(getWarningVoiceCategory('phone', 2), 'warning_strong');
  assert.equal(getWarningVoiceCategory('drowsy', 3), 'warning_strong');
  assert.ok(VOICE_SCRIPTS.warning_strong.length >= 3);
  assert.ok(VOICE_SCRIPTS_EN.warning_strong.length >= 3);
});

test('merge: opens, escalates without lowering level, keeps identity', () => {
  let n = 0;
  const makeId = () => `w${(n += 1)}`;
  const a = mergeWarning(null, { kind: 'phone', alertCount: 1, distractedSec: 15, nowMs: 1000 }, makeId);
  assert.equal(a.id, 'w1');
  assert.equal(a.alertCount, 1);
  assert.equal(a.timerPaused, false);
  const b = mergeWarning(a, { kind: 'phone', alertCount: 2, distractedSec: 60, nowMs: 5000 }, makeId);
  assert.equal(b.id, 'w1');
  assert.equal(b.alertCount, 2);
  assert.equal(b.distractedSec, 60);
  assert.equal(b.updatedAtMs, 5000);
  const c = mergeWarning(b, { kind: 'away', alertCount: 1, distractedSec: 5, nowMs: 6000 }, makeId);
  assert.equal(c.alertCount, 2, 'a new episode count never lowers the level');
  assert.equal(c.distractedSec, 60);
  assert.equal(c.kind, 'away');
  assert.equal(n, 1);
});

test('merge: preserves the timerPaused flag', () => {
  const open = mergeWarning(null, { kind: 'away', alertCount: 3, distractedSec: 100, nowMs: 0 }, () => 'x');
  const paused = { ...open, timerPaused: true };
  const next = mergeWarning(paused, { kind: 'away', alertCount: 4, distractedSec: 130, nowMs: 30_000 }, () => 'y');
  assert.equal(next.timerPaused, true);
  assert.equal(next.id, 'x');
});

test('recommit gate: camera must see the user back while the guard is live', () => {
  const base = { kind: 'phone', guardReason: 'phone', guardDrowsy: false };
  assert.equal(isCameraConfirmed({ ...base, guardStatus: 'distracted' }), false);
  assert.equal(isCameraConfirmed({ ...base, guardStatus: 'watching', guardReason: 'phone' }), false);
  assert.equal(isCameraConfirmed({ ...base, guardStatus: 'watching', guardReason: null }), true);
});

test('recommit gate: guard unavailable -> hold alone is enough', () => {
  for (const status of ['idle', 'starting', 'denied', 'unsupported', 'error']) {
    assert.equal(isGuardLive(status), false);
    assert.equal(
      isCameraConfirmed({ kind: 'away', guardStatus: status, guardReason: null, guardDrowsy: false }),
      true,
      status
    );
  }
});

test('recommit gate: drowsy warnings wait for the drowsy flag to clear', () => {
  const base = { kind: 'drowsy', guardStatus: 'watching', guardReason: null };
  assert.equal(isCameraConfirmed({ ...base, guardDrowsy: true }), false);
  assert.equal(isCameraConfirmed({ ...base, guardDrowsy: false }), true);
});

test('hold progress clamps to 0..1', () => {
  assert.equal(holdProgress(-5), 0);
  assert.equal(holdProgress(0), 0);
  assert.equal(holdProgress(WARNING_HOLD_MS / 2), 0.5);
  assert.equal(holdProgress(WARNING_HOLD_MS * 4), 1);
  assert.equal(holdProgress(Number.NaN), 0);
});

test('displayed distracted seconds grow with time since the alert', () => {
  const w = mergeWarning(null, { kind: 'away', alertCount: 1, distractedSec: 90, nowMs: 10_000 }, () => 'a');
  assert.equal(displayedDistractedSec(w, 10_000), 90);
  assert.equal(displayedDistractedSec(w, 17_400), 97);
  assert.equal(displayedDistractedSec(w, 0), 90);
});

test('duration formatting (vi + en)', () => {
  assert.equal(formatWarningDuration(0.2, 'vi'), '1 giây');
  assert.equal(formatWarningDuration(45, 'en'), '45s');
  assert.equal(formatWarningDuration(90, 'en'), '1m 30s');
  assert.equal(formatWarningDuration(120, 'vi'), '2 phút');
  assert.equal(formatWarningDuration(75, 'vi'), '1 phút 15 giây');
});

test('voice: strong lines have unique ids and bundled clips', () => {
  const ids = allVoiceLines().map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const l of [...VOICE_SCRIPTS.warning_strong, ...VOICE_SCRIPTS_EN.warning_strong]) {
    assert.ok(existsSync(`public/voice/${l.id}.mp3`), `missing clip ${l.id}`);
  }
});

test('emergency exit: hidden until the delay has passed, then available', () => {
  assert.equal(EMERGENCY_EXIT_DELAY_MS, 10_000);
  assert.equal(isEmergencyExitAvailable(1000, 1000), false);
  assert.equal(isEmergencyExitAvailable(1000, 10_999), false);
  assert.equal(isEmergencyExitAvailable(1000, 11_000), true);
  assert.equal(isEmergencyExitAvailable(1000, 60_000), true);
  assert.equal(isEmergencyExitAvailable(Number.NaN, 60_000), false);
  assert.equal(isEmergencyExitAvailable(1000, 5000, 3000), true, 'custom delay');
});

test('emergency exit: openedAtMs is fixed when the warning escalates', () => {
  const a = mergeWarning(null, { kind: 'phone', alertCount: 1, distractedSec: 10, nowMs: 5000 }, () => 'w');
  const b = mergeWarning(a, { kind: 'phone', alertCount: 2, distractedSec: 60, nowMs: 65_000 }, () => 'w2');
  assert.equal(b.openedAtMs, 5000);
  assert.equal(isEmergencyExitAvailable(b.openedAtMs, 65_000), true, 'timer runs from the first alert, not the latest');
});

test('emergency exit: reducer pauses the active session and counts it', () => {
  const st = createSeedState('2026-11-26', 'vi');
  const started = appReducer(st, { type: 'FOCUS_START', preset: '25/5', now: 1_000_000 });
  const out = appReducer(started, { type: 'FOCUS_EMERGENCY_PAUSE', now: 1_000_000 + 5 * 60_000 });
  const sess = out.focus.sessions[0];
  assert.equal(sess.status, 'paused');
  assert.equal(sess.remainingMs, 20 * 60_000);
  assert.equal(sess.emergencyExits, 1);
  const again = appReducer(out, { type: 'FOCUS_EMERGENCY_PAUSE', now: 1_000_000 + 6 * 60_000 });
  assert.equal(again.focus.sessions[0].emergencyExits, 2);
  assert.equal(again.focus.sessions[0].remainingMs, 20 * 60_000, 'remaining time of a paused session is kept');
});

console.log(`\nAll ${passed} focus-warning tests passed!`);
