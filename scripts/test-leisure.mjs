import assert from 'node:assert/strict';
import {
  GOAL_BONUS_TOTAL_SEC,
  creditSession,
  extendLeisure,
  freshLeisure,
  goalBonusTier,
  nextGoalBonus,
  normalizeLeisure,
  refundBreak,
  settleGoalBonus,
  spendForBreak,
  startLeisure,
  stopLeisure,
  summarizeLeisureDay,
} from '../src/lib/leisure.ts';
import { appReducer, createEmptyState } from '../src/store.ts';
import { exportBackupJson, parseAndValidateBackup } from '../src/lib/backup.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const DAY = '2026-12-05';
const H = 3600;
const M = 60;
const T0 = Date.UTC(2026, 11, 5, 8, 0, 0);

// ---------- goal tier rule ----------
test('goal bonus: nothing below 2 hours even when the goal is reached', () => {
  assert.equal(goalBonusTier(119 * M, 60), 0); // x1 reached (and nearly x2) but < 2h
  assert.equal(goalBonusTier(2 * H - 1, 30), 0); // x4 the goal, still < 2h
  assert.equal(goalBonusTier(90 * M, 90), 0);
});

test('goal bonus: exactly 2 hours counts', () => {
  assert.equal(goalBonusTier(2 * H, 120), 1); // goal 2h reached exactly
  assert.equal(goalBonusTier(2 * H, 60), 2); // goal 1h → 2h is x2
  assert.equal(goalBonusTier(2 * H, 180), 0); // goal 3h not reached yet
});

test('goal bonus: x1 vs x2 tiers', () => {
  assert.equal(goalBonusTier(3 * H, 180), 1);
  assert.equal(goalBonusTier(6 * H - 1, 180), 1);
  assert.equal(goalBonusTier(6 * H, 180), 2);
  assert.equal(GOAL_BONUS_TOTAL_SEC[1], 30 * M);
  assert.equal(GOAL_BONUS_TOTAL_SEC[2], 120 * M);
});

test('settleGoalBonus: x1 gives +30m, x2 adds +1h30 (2h total), never twice', () => {
  let f = freshLeisure();
  f = settleGoalBonus(f, DAY, 1 * H, 180, T0);
  assert.equal(f.balanceSec, 0);
  f = settleGoalBonus(f, DAY, 3 * H, 180, T0 + 1);
  assert.equal(f.balanceSec, 30 * M);
  assert.equal(f.goalTier[DAY], 1);
  const again = settleGoalBonus(f, DAY, 4 * H, 180, T0 + 2);
  assert.equal(again, f, 'same tier must not award again');
  f = settleGoalBonus(f, DAY, 6 * H, 180, T0 + 3);
  assert.equal(f.balanceSec, 120 * M);
  assert.equal(f.history[0].kind, 'goal2');
  assert.equal(f.history[0].sec, 90 * M);
  assert.equal(settleGoalBonus(f, DAY, 9 * H, 180, T0 + 4), f, 'x2 only once');
});

test('settleGoalBonus: jumping straight to x2 pays the full 2h once', () => {
  const f = settleGoalBonus(freshLeisure(), DAY, 2 * H, 60, T0);
  assert.equal(f.balanceSec, 120 * M);
  assert.equal(f.history.length, 1);
});

test('settleGoalBonus: lowering the goal later the same day cannot re-award a tier', () => {
  let f = settleGoalBonus(freshLeisure(), DAY, 3 * H, 180, T0);
  f = settleGoalBonus(f, DAY, 3 * H, 150, T0 + 1); // still tier 1
  assert.equal(f.balanceSec, 30 * M);
});

test('settleGoalBonus: each day is separate', () => {
  let f = settleGoalBonus(freshLeisure(), DAY, 3 * H, 180, T0);
  f = settleGoalBonus(f, '2026-12-06', 3 * H, 180, T0 + 86_400_000);
  assert.equal(f.balanceSec, 60 * M);
});

// ---------- sessions, breaks, spending ----------
test('creditSession adds the break minutes once per session', () => {
  let f = creditSession(freshLeisure(), { sessionId: 's1', focusMinutes: 50, breakMinutes: 10, day: DAY, now: T0 });
  assert.equal(f.balanceSec, 10 * M);
  f = creditSession(f, { sessionId: 's1', focusMinutes: 50, breakMinutes: 10, day: DAY, now: T0 });
  assert.equal(f.balanceSec, 10 * M);
});

test('break now spends it; ending the break early refunds the rest', () => {
  let f = creditSession(freshLeisure(), { sessionId: 's1', focusMinutes: 50, breakMinutes: 10, day: DAY, now: T0 });
  f = spendForBreak(f, { sessionId: 's1', breakSec: 600, day: DAY, now: T0 });
  assert.equal(f.balanceSec, 0);
  f = refundBreak(f, 's1', 240.7);
  assert.equal(f.balanceSec, 240);
  assert.equal(f.history.find((e) => e.id === 'break:s1').sec, -360);
});

test('start / extend / stop leisure keeps the bank consistent', () => {
  let f = { ...freshLeisure(), balanceSec: 30 * M };
  f = startLeisure(f, { sec: 10 * M, day: DAY, now: T0 });
  assert.equal(f.balanceSec, 20 * M);
  assert.equal(f.run.endsAt, T0 + 10 * M * 1000);
  assert.equal(startLeisure(f, { sec: 60, day: DAY, now: T0 }), f, 'no double run');
  f = extendLeisure(f, 5 * M, T0 + 1000);
  assert.equal(f.balanceSec, 15 * M);
  assert.equal(f.run.sec, 15 * M);
  f = stopLeisure(f, T0 + 3 * M * 1000);
  assert.equal(f.run, null);
  assert.equal(f.balanceSec, 27 * M);
  assert.equal(f.history[0].sec, -3 * M);
  const day = summarizeLeisureDay(f, DAY);
  assert.equal(day.spentSec, 3 * M);
});

test('cannot withdraw more than the balance', () => {
  const f = startLeisure({ ...freshLeisure(), balanceSec: 100 }, { sec: 600, day: DAY, now: T0 });
  assert.equal(f.run.sec, 100);
  assert.equal(f.balanceSec, 0);
  assert.equal(startLeisure(freshLeisure(), { sec: 600, day: DAY, now: T0 }).run, null);
});

test('nextGoalBonus explains the next milestone', () => {
  const f = freshLeisure();
  assert.deepEqual(nextGoalBonus(f, DAY, 1 * H, 180), { tier: 1, needSec: 2 * H, rewardSec: 30 * M });
  assert.deepEqual(nextGoalBonus(f, DAY, 1 * H, 60), { tier: 2, needSec: 1 * H, rewardSec: 120 * M });
  assert.deepEqual(nextGoalBonus(f, DAY, 1 * H, 90), { tier: 1, needSec: 1 * H, rewardSec: 30 * M });
  const got1 = settleGoalBonus(f, DAY, 3 * H, 180, T0);
  assert.deepEqual(nextGoalBonus(got1, DAY, 3 * H, 180), { tier: 2, needSec: 3 * H, rewardSec: 90 * M });
  const got2 = settleGoalBonus(got1, DAY, 6 * H, 180, T0);
  assert.equal(nextGoalBonus(got2, DAY, 6 * H, 180), null);
});

// ---------- migration ----------
test('normalizeLeisure: old data and garbage become an empty bank', () => {
  assert.deepEqual(normalizeLeisure(undefined), freshLeisure());
  assert.deepEqual(normalizeLeisure('x'), freshLeisure());
  const n = normalizeLeisure({
    balanceSec: -50,
    history: [{ id: 'a', kind: 'nope', sec: 1, at: 1, day: DAY }, { id: 'b', kind: 'goal', sec: 1800, at: 1, day: DAY }],
    goalTier: { [DAY]: 1, bad: 2, '2026-12-01': 7 },
    run: { entryId: 'x', startedAt: 10, endsAt: 5, sec: 60 },
  });
  assert.equal(n.balanceSec, 0);
  assert.equal(n.history.length, 1);
  assert.deepEqual(n.goalTier, { [DAY]: 1 });
  assert.equal(n.run, null);
});

// ---------- reducer integration ----------
function runSession(state, { focusMinutes, breakMinutes, start, today = DAY }) {
  let s = appReducer(
    { ...state, settings: { ...state.settings, focusPreset: 'custom', customFocus: focusMinutes, customBreak: breakMinutes } },
    { type: 'FOCUS_START', preset: 'custom', now: start }
  );
  s = appReducer(s, { type: 'FOCUS_TICK_END', now: start + focusMinutes * 60_000, today });
  return s;
}

test('reducer: finishing a 50/10 session banks 10 minutes; skipping the break keeps them', () => {
  let s = runSession(createEmptyState(), { focusMinutes: 50, breakMinutes: 10, start: T0 });
  assert.equal(s.leisure.balanceSec, 10 * M);
  s = appReducer(s, { type: 'FOCUS_SKIP_BREAK' });
  assert.equal(s.leisure.balanceSec, 10 * M);
});

test('reducer: break now uses the session minutes; stopping the break early refunds', () => {
  let s = runSession(createEmptyState(), { focusMinutes: 50, breakMinutes: 10, start: T0 });
  const breakAt = T0 + 50 * 60_000;
  s = appReducer(s, { type: 'FOCUS_START_BREAK', now: breakAt });
  assert.equal(s.leisure.balanceSec, 0);
  s = appReducer(s, { type: 'FOCUS_STOP', now: breakAt + 4 * 60_000, today: DAY });
  assert.equal(s.leisure.balanceSec, 6 * M);
});

test('reducer: day bonus only after 2 hours, then x2, never twice', () => {
  let s = { ...createEmptyState(), focus: { ...createEmptyState().focus, goalMinutes: 60 } };
  // 90 minutes: goal x1 reached but < 2h → only session minutes.
  s = runSession(s, { focusMinutes: 90, breakMinutes: 15, start: T0 });
  s = appReducer(s, { type: 'FOCUS_SKIP_BREAK' });
  assert.equal(s.leisure.balanceSec, 15 * M);
  // +30 → exactly 2h = x2 of a 1h goal → both tiers at once: +2h.
  s = runSession(s, { focusMinutes: 30, breakMinutes: 5, start: T0 + 2 * H * 1000 });
  s = appReducer(s, { type: 'FOCUS_SKIP_BREAK' });
  assert.equal(s.focus.daily[DAY], 2 * H);
  assert.equal(s.leisure.balanceSec, (15 + 5 + 120) * M);
  // more focus the same day → no more bonus.
  s = runSession(s, { focusMinutes: 25, breakMinutes: 5, start: T0 + 4 * H * 1000 });
  assert.equal(s.leisure.balanceSec, (15 + 5 + 120 + 5) * M);
  assert.equal(s.leisure.history.filter((e) => e.kind === 'goal' || e.kind === 'goal2').length, 1);
});

test('reducer: stopping a focus session early credits the day bonus too (no session minutes)', () => {
  let s = createEmptyState(); // goal 3h
  s = { ...s, focus: { ...s.focus, daily: { [DAY]: 170 * M } } };
  s = appReducer(s, { type: 'FOCUS_START', preset: '25/5', now: T0 });
  s = appReducer(s, { type: 'FOCUS_STOP', now: T0 + 12 * 60_000, today: DAY });
  assert.equal(s.focus.daily[DAY], 182 * M);
  assert.equal(s.leisure.balanceSec, 30 * M);
});

test('reducer: no withdrawal during focus; starting focus ends leisure and refunds the rest', () => {
  let s = { ...createEmptyState(), leisure: { ...freshLeisure(), balanceSec: 20 * M } };
  s = appReducer(s, { type: 'LEISURE_START', sec: 10 * M, now: T0, today: DAY });
  assert.equal(s.leisure.balanceSec, 10 * M);
  s = appReducer(s, { type: 'FOCUS_START', preset: '25/5', now: T0 + 4 * 60_000 });
  assert.equal(s.leisure.run, null);
  assert.equal(s.leisure.balanceSec, 16 * M);
  const blocked = appReducer(s, { type: 'LEISURE_START', sec: 60, now: T0 + 5 * 60_000, today: DAY });
  assert.equal(blocked, s);
});

test('reducer: leisure that ran out finishes without refund', () => {
  let s = { ...createEmptyState(), leisure: { ...freshLeisure(), balanceSec: 5 * M } };
  s = appReducer(s, { type: 'LEISURE_START', sec: 5 * M, now: T0, today: DAY });
  assert.equal(appReducer(s, { type: 'LEISURE_FINISH', now: T0 + 1000 }), s, 'not yet over');
  s = appReducer(s, { type: 'LEISURE_FINISH', now: T0 + 5 * 60_000 });
  assert.equal(s.leisure.run, null);
  assert.equal(s.leisure.balanceSec, 0);
});

test('backup: leisure survives export/import; old backups keep the current bank', () => {
  const withBank = { ...createEmptyState(), leisure: { ...freshLeisure(), balanceSec: 42 * M } };
  const parsed = parseAndValidateBackup(exportBackupJson(withBank));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.state.leisure.balanceSec, 42 * M);
  const current = { ...createEmptyState(), leisure: { ...freshLeisure(), balanceSec: 7 * M } };
  const old = { ...createEmptyState() };
  delete old.leisure;
  const imported = appReducer(current, { type: 'IMPORT_STATE', state: old });
  assert.equal(imported.leisure.balanceSec, 7 * M);
});

console.log(`\n${passed} leisure tests passed`);
