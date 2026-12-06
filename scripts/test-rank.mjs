import assert from 'node:assert/strict';
import {
  RANK_TIERS,
  computeCanonicalLifetimeFocusSec,
  computeRankMilestones,
  detectRankUp,
  getRankProgress,
} from '../src/lib/rank.ts';
import { appReducer, createSeedState } from '../src/store.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const EXPECTED_RANKS = [
  ['rookie', 0],
  ['spark', 5],
  ['grinder', 15],
  ['locked_in', 40],
  ['iron_will', 80],
  ['flow', 150],
  ['deep_focus', 300],
  ['elite', 500],
  ['ascendant', 800],
  ['master', 1200],
  ['grandmaster', 2000],
  ['legend', 3500],
  ['mythic', 5000],
  ['immortal', 7500],
  ['zenith', 10000],
];

test('rank: all 15 tiers match exact IDs, hour thresholds, and minSec values', () => {
  assert.equal(RANK_TIERS.length, 15);
  RANK_TIERS.forEach((tier, i) => {
    const [expectedId, expectedHours] = EXPECTED_RANKS[i];
    assert.equal(tier.id, expectedId);
    assert.equal(tier.minHours, expectedHours);
    assert.equal(tier.minSec, expectedHours * 3600);
    assert.ok(tier.accentColor.startsWith('#'));
    assert.ok(tier.tierGroup.length > 0);
  });
});

test('rank: exact +/- 1 second boundary accuracy across all 15 ranks', () => {
  // 0 seconds -> rookie
  const zero = getRankProgress(0);
  assert.equal(zero.currentRank.id, 'rookie');
  assert.equal(zero.currentIndex, 0);
  assert.equal(zero.nextRank?.id, 'spark');
  assert.equal(zero.progressRatio, 0);
  assert.equal(zero.remainingSec, 5 * 3600);
  assert.equal(zero.isMaxRank, false);
  assert.deepEqual(zero.unlockedRankIds, ['rookie']);

  for (let i = 1; i < RANK_TIERS.length; i++) {
    const prevTier = RANK_TIERS[i - 1];
    const tier = RANK_TIERS[i];

    const justBefore = getRankProgress(tier.minSec - 1);
    assert.equal(
      justBefore.currentRank.id,
      prevTier.id,
      `1s before ${tier.id} (${tier.minSec - 1}s) must still be ${prevTier.id}`
    );
    assert.equal(justBefore.remainingSec, 1);

    const exact = getRankProgress(tier.minSec);
    assert.equal(exact.currentRank.id, tier.id, `exact ${tier.minSec}s must unlock ${tier.id}`);
    assert.equal(exact.currentIndex, i);
    assert.equal(exact.unlockedRankIds.length, i + 1);
    assert.equal(exact.unlockedRankIds[i], tier.id);

    const justAfter = getRankProgress(tier.minSec + 1);
    assert.equal(justAfter.currentRank.id, tier.id);
  }

  // Max rank (zenith)
  const zenith = getRankProgress(10000 * 3600 + 5000);
  assert.equal(zenith.currentRank.id, 'zenith');
  assert.equal(zenith.nextRank, null);
  assert.equal(zenith.isMaxRank, true);
  assert.equal(zenith.progressRatio, 1);
  assert.equal(zenith.remainingSec, 0);
  assert.equal(zenith.unlockedRankIds.length, 15);
});

test('rank: computeCanonicalLifetimeFocusSec sanitizes invalid/negative/NaN entries and sums deterministically', () => {
  const total = computeCanonicalLifetimeFocusSec({
    '2026-01-01': 3600,
    '2026-01-02': 1800.9,
    '2026-01-03': -500,
    '2026-01-04': Number.NaN,
    '2026-01-05': Number.POSITIVE_INFINITY,
    '2026-01-06': 0,
  });
  assert.equal(total, 5400);
  assert.equal(computeCanonicalLifetimeFocusSec(null), 0);
  assert.equal(computeCanonicalLifetimeFocusSec(undefined), 0);
});

test('rank: detectRankUp fires once per rank and respects celebratedRanks', () => {
  const up = detectRankUp(5 * 3600 - 1, 5 * 3600, ['rookie']);
  assert.equal(up?.fromRank.id, 'rookie');
  assert.equal(up?.toRank.id, 'spark');

  // Already celebrated -> null
  assert.equal(detectRankUp(5 * 3600 - 1, 5 * 3600, ['rookie', 'spark']), null);

  // Same rank -> null
  assert.equal(detectRankUp(6 * 3600, 7 * 3600, ['rookie']), null);

  // Multi-rank jump -> reports final reached rank
  const jump = detectRankUp(0, 40 * 3600, ['rookie']);
  assert.equal(jump?.fromRank.id, 'rookie');
  assert.equal(jump?.toRank.id, 'locked_in');
});

test('rank: MARK_RANK_CELEBRATED deduplicates celebratedRanks and FOCUS_STOP credits session.creditedSec cleanly', () => {
  const today = '2026-12-01';
  let st = createSeedState(today, 'vi');
  st = appReducer(st, { type: 'MARK_RANK_CELEBRATED', rankIds: ['rookie', 'spark'] });
  st = appReducer(st, { type: 'MARK_RANK_CELEBRATED', rankIds: ['spark', 'grinder'] });
  assert.deepEqual(st.stats.celebratedRanks, ['rookie', 'spark', 'grinder']);

  // FOCUS_STOP after 5 minutes credits BOTH focus.daily AND session.creditedSec
  const startNow = 1_700_000_000_000;
  const beforeDaily = st.focus.daily[today] ?? 0;
  st = appReducer(st, { type: 'FOCUS_START', preset: '25/5', now: startNow });
  st = appReducer(st, { type: 'FOCUS_STOP', now: startNow + 300_000, today });
  assert.equal(st.focus.daily[today], beforeDaily + 300);
  assert.equal(st.focus.sessions[0].status, 'cancelled');
  assert.equal(st.focus.sessions[0].creditedSec, 300);
});

test('rank: computeRankMilestones computes first_session, 10h/100h/1000h, best_day, and current_streak', () => {
  const today = '2026-12-01';
  const st = createSeedState(today, 'vi');
  st.focus.daily = {
    '2026-11-29': 3600, // 1h
    '2026-11-30': 7200, // 2h
    '2026-12-01': 36000, // 10h
  };
  const milestones = computeRankMilestones(st, today);
  const byId = Object.fromEntries(milestones.map((m) => [m.id, m]));
  assert.equal(byId.first_session.unlocked, true);
  assert.equal(byId.hours_10.unlocked, true);
  assert.equal(byId.hours_100.unlocked, false);
  assert.equal(byId.hours_1000.unlocked, false);
  assert.equal(byId.best_day.unlocked, true);
  assert.equal(byId.best_day.value, 36000);
  assert.equal(byId.best_day.dateKey, '2026-12-01');
  assert.ok(byId.current_streak.unlocked && byId.current_streak.value >= 3);
});

console.log(`\nAll ${passed} LockIn Rank tests passed!`);
