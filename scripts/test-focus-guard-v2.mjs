import assert from 'node:assert/strict';
import { FocusGuardTracker } from '../src/lib/focus-guard.ts';
import { FocusQualityTracker } from '../src/lib/focus-quality.ts';
import {
  STUDY_PROFILES,
  applyStudyProfile,
  resolveFocusGuardRules,
} from '../src/lib/study-profiles.ts';
import { createDefaultSettings, mergeSettingsWithDefaults } from '../src/store.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('focus-guard v2: safe defaults have phone/away/lookingAway ON and headDown/drowsiness/posture OFF', () => {
  const s = createDefaultSettings('vi');
  assert.equal(s.focusGuardVersion, 2);
  assert.equal(s.studyProfile, 'mixed');
  assert.equal(s.phoneDetectionEnabled, true);
  assert.equal(s.awayDetectionEnabled, true);
  assert.equal(s.lookingAwayEnabled, true);
  assert.equal(s.headDownMonitoringEnabled, false);
  assert.equal(s.drowsinessEnabled, false);
  assert.equal(s.postureGuardEnabled, false);
});

test('focus-guard v2: legacy settings without focusGuardVersion migrate safely once; v2 preserves explicit user choices', () => {
  const base = createDefaultSettings('vi');
  const legacy = {
    drowsinessEnabled: true,
    postureGuardEnabled: true,
    focusGuardEnabled: true,
  };
  const migrated = mergeSettingsWithDefaults(base, legacy, { migrateLegacyFocusGuard: true });
  assert.equal(migrated.focusGuardVersion, 2);
  assert.equal(migrated.focusGuardMigratedNotice, true);
  assert.equal(migrated.studyProfile, 'mixed');
  assert.equal(migrated.phoneDetectionEnabled, true);
  assert.equal(migrated.awayDetectionEnabled, true);
  assert.equal(migrated.lookingAwayEnabled, true);
  assert.equal(migrated.headDownMonitoringEnabled, false);
  assert.equal(migrated.drowsinessEnabled, false);
  assert.equal(migrated.postureGuardEnabled, false);

  // Once focusGuardVersion === 2, explicit opt-in toggles are preserved verbatim
  const v2Custom = {
    focusGuardVersion: 2,
    studyProfile: 'custom',
    phoneDetectionEnabled: false,
    awayDetectionEnabled: true,
    lookingAwayEnabled: false,
    headDownMonitoringEnabled: true,
    drowsinessEnabled: true,
    postureGuardEnabled: true,
  };
  const preserved = mergeSettingsWithDefaults(base, v2Custom, { migrateLegacyFocusGuard: true });
  assert.equal(preserved.focusGuardVersion, 2);
  assert.equal(preserved.focusGuardMigratedNotice, undefined);
  assert.equal(preserved.phoneDetectionEnabled, false);
  assert.equal(preserved.lookingAwayEnabled, false);
  assert.equal(preserved.headDownMonitoringEnabled, true);
  assert.equal(preserved.drowsinessEnabled, true);
  assert.equal(preserved.postureGuardEnabled, true);
});

test('focus-guard v2: mandatory head-down protection — 120s deep paper study never alerts or penalizes quality', () => {
  const tracker = new FocusGuardTracker({
    thresholdSec: 15,
    headDownMonitoringEnabled: false,
    eyesDownCountsAsLookingAway: true, // even if set, headDownMonitoringEnabled=false MUST block it
  });
  const quality = new FocusQualityTracker();

  for (let s = 0; s <= 120; s++) {
    const step = tracker.update({
      timestampMs: s * 1000,
      hasFace: s % 10 < 7, // mix of extreme head-down pitch AND face dipping out of frame while seated
      hasPerson: true,
      yawDeg: 2,
      pitchDeg: 62, // well beyond pitchDownLimitDeg (50)
      eyeLookDown: 0.9,
      eyeLookSide: 0.1,
    });
    quality.recordSample(s * 1000, !step.isDistracted);
    assert.equal(step.isDistracted, false, `head-down paper study must stay focused at s=${s}`);
    assert.equal(step.reason, null);
    assert.equal(step.triggerAlert, null);
  }
  assert.equal(quality.getSnapshot().score, 100);
});

test('focus-guard v2: disabling phoneDetectionEnabled never accumulates phoneSec or alerts', () => {
  const tracker = new FocusGuardTracker({
    phoneThresholdSec: 5,
    phoneDetectionEnabled: false,
  });
  for (let s = 0; s <= 30; s++) {
    const step = tracker.update({
      timestampMs: s * 1000,
      hasFace: true,
      yawDeg: 0,
      pitchDeg: 15,
      hasPerson: true,
      hasPhone: true,
      phoneScore: 0.92,
      phoneAreaRatio: 0.05,
      phoneCenterX: 0.5,
      phoneCenterY: 0.6,
      phoneNearHand: true,
      phoneNearPerson: true,
    });
    assert.equal(step.isDistracted, false);
    assert.equal(step.phoneSec, 0);
    assert.equal(step.triggerAlert, null);
    assert.equal(step.phoneSampleValid, false);
  }
});

test('focus-guard v2: disabling awayDetectionEnabled never triggers away or auto-pause', () => {
  const tracker = new FocusGuardTracker({
    thresholdSec: 10,
    awayAutoPauseSec: 20,
    awayDetectionEnabled: false,
  });
  for (let s = 0; s <= 40; s++) {
    const step = tracker.update({
      timestampMs: s * 1000,
      hasFace: false,
      hasPerson: false,
    });
    assert.equal(step.isDistracted, false);
    assert.equal(step.continuousAwaySec, 0);
    assert.equal(step.shouldAutoPause, false);
    assert.equal(step.triggerAlert, null);
  }
});

test('focus-guard v2: disabling lookingAwayEnabled never triggers looking_away on sideways yaw/gaze', () => {
  const tracker = new FocusGuardTracker({
    thresholdSec: 10,
    lookingAwayEnabled: false,
  });
  for (let s = 0; s <= 30; s++) {
    const step = tracker.update({
      timestampMs: s * 1000,
      hasFace: true,
      yawDeg: 55,
      pitchDeg: -35,
      eyeLookSide: 0.95,
    });
    assert.equal(step.isDistracted, false);
    assert.equal(step.distractedSec, 0);
    assert.equal(step.triggerAlert, null);
  }
});

test('focus-guard v2: study profiles expose distinct tolerances and applyStudyProfile/resolveFocusGuardRules work', () => {
  assert.deepEqual(Object.keys(STUDY_PROFILES).sort(), [
    'custom',
    'digital',
    'mixed',
    'paper',
    'video_lecture',
  ]);
  const base = createDefaultSettings('en');
  const digitalPatch = applyStudyProfile(base, 'digital');
  const paperPatch = applyStudyProfile(base, 'paper');
  const lecturePatch = applyStudyProfile(base, 'video_lecture');

  const digitalRules = resolveFocusGuardRules({ ...base, ...digitalPatch });
  const paperRules = resolveFocusGuardRules({ ...base, ...paperPatch });
  const lectureRules = resolveFocusGuardRules({ ...base, ...lecturePatch });

  assert.ok(digitalRules.yawLimitDeg < paperRules.yawLimitDeg);
  assert.ok(lectureRules.recoveryHoldSec > digitalRules.recoveryHoldSec);
  assert.equal(paperRules.headDownMonitoringEnabled, false);
  assert.equal(digitalRules.drowsinessEnabled, false);
  assert.equal(digitalRules.postureGuardEnabled, false);
});

test('focus-guard v2: updateConfig toggles rules live and clears active disabled distraction', () => {
  const tracker = new FocusGuardTracker({ thresholdSec: 10, lookingAwayEnabled: true });
  for (let s = 0; s <= 5; s++) {
    tracker.update({ timestampMs: s * 1000, hasFace: true, yawDeg: 45, pitchDeg: 0 });
  }
  assert.equal(tracker.getSnapshot().reason, 'looking_away');
  tracker.updateConfig({ lookingAwayEnabled: false });
  assert.equal(tracker.getSnapshot().reason, null);
  assert.equal(tracker.getSnapshot().distractedSec, 0);
});

console.log(`\nAll ${passed} Focus Guard 2.0 tests passed!`);
