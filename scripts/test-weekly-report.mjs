import assert from 'node:assert/strict';
import { createSeedState } from '../src/store.ts';
import {
  bucketOfHour,
  buildWeeklyReport,
  pctChange,
  pickBestBucket,
  previousWeekStart,
  weekRange,
  weekStartKey,
} from '../src/lib/weekly-report.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

// 2026-11-26 is a Thursday. Week = Mon 2026-11-23 .. Sun 2026-11-29.
const TZ = { mode: 'offset', minutes: 0 };
const today = '2026-11-26';
const ms = (key, hh = 9, mm = 0) =>
  Date.parse(`${key}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`);
const q = (score, extra = {}) => ({
  score,
  focusedSec: 1400,
  totalSec: 1500,
  phoneAlerts: 0,
  lookingAwayAlerts: 0,
  awayAlerts: 0,
  drowsyAlerts: 0,
  postureAlerts: 0,
  ...extra,
});
const session = (id, key, hh, extra = {}) => ({
  id,
  phase: 'break',
  status: 'done',
  focusMinutes: 25,
  breakMinutes: 5,
  startedAt: ms(key, hh),
  endsAt: ms(key, hh) + 1_500_000,
  creditedSec: 1500,
  completedFocusDay: key,
  ...extra,
});

function base(overrides = {}) {
  const st = createSeedState(today, 'vi');
  return {
    ...st,
    focus: { sessions: [], daily: {}, goalMinutes: 180, dailyQuality: {}, ...overrides.focus },
    stats: { ...st.stats, reviewLog: {}, ...overrides.stats },
    plan: { items: [], nextNumber: 1, ...overrides.plan },
    cards: overrides.cards ?? [],
  };
}

test('week: Monday-Sunday range, Sunday belongs to the week that started before it', () => {
  assert.equal(weekStartKey('2026-11-26'), '2026-11-23');
  assert.equal(weekStartKey('2026-11-23'), '2026-11-23');
  assert.equal(weekStartKey('2026-11-29'), '2026-11-23', 'Sunday');
  assert.equal(weekStartKey('2026-11-30'), '2026-11-30', 'next Monday');
  const r = weekRange('2026-11-27');
  assert.equal(r.days.length, 7);
  assert.equal(r.startKey, '2026-11-23');
  assert.equal(r.endKey, '2026-11-29');
  assert.equal(previousWeekStart('2026-11-26'), '2026-11-16');
});

test('buckets: hour boundaries', () => {
  assert.equal(bucketOfHour(5), 'morning');
  assert.equal(bucketOfHour(11), 'morning');
  assert.equal(bucketOfHour(12), 'afternoon');
  assert.equal(bucketOfHour(16), 'afternoon');
  assert.equal(bucketOfHour(17), 'evening');
  assert.equal(bucketOfHour(21), 'evening');
  assert.equal(bucketOfHour(22), 'night');
  assert.equal(bucketOfHour(3), 'night');
});

test('pctChange: null without a baseline, rounds, signs', () => {
  assert.equal(pctChange(10, 0), null);
  assert.equal(pctChange(150, 100), 50);
  assert.equal(pctChange(60, 100), -40);
  assert.equal(pctChange(0, 100), -100);
});

test('empty week: isEmpty, zero totals, one friendly insight', () => {
  const r = buildWeeklyReport(base(), '2026-11-23', today, TZ);
  assert.equal(r.isEmpty, true);
  assert.equal(r.focus.totalSec, 0);
  assert.equal(r.bestDayKey, null);
  assert.equal(r.insights.length, 1);
  assert.equal(r.insights[0].kind, 'empty');
  assert.equal(r.goalSecWeek, 180 * 60 * 7);
});

test('focus totals, best day, delta vs previous week, quality averages', () => {
  const st = base({
    focus: {
      daily: { '2026-11-23': 3600, '2026-11-25': 7200, '2026-11-26': 1800, '2026-11-16': 6000, '2026-11-17': 6000 },
      dailyQuality: {
        '2026-11-23': { scoreSum: 180, count: 2 },
        '2026-11-25': { scoreSum: 90, count: 1 },
        '2026-11-16': { scoreSum: 70, count: 1 },
      },
      sessions: [session('a', '2026-11-23', 9), session('b', '2026-11-25', 9), session('c', '2026-11-16', 9)],
    },
  });
  const r = buildWeeklyReport(st, '2026-11-23', today, TZ);
  assert.equal(r.focus.totalSec, 3600 + 7200 + 1800);
  assert.equal(r.prevFocus.totalSec, 12000);
  assert.equal(r.focusDeltaPct, Math.round(((12600 - 12000) / 12000) * 100));
  assert.equal(r.bestDayKey, '2026-11-25');
  assert.equal(r.daily.filter((d) => d.isBest).length, 1);
  assert.equal(r.daily.find((d) => d.key === '2026-11-26').isToday, true);
  assert.equal(r.focus.sessions, 2);
  assert.equal(r.prevFocus.sessions, 1);
  assert.equal(r.focus.avgQuality, 90);
  assert.equal(r.prevFocus.avgQuality, 70);
  assert.equal(r.isCurrentWeek, true);
});

test('best time of day prefers measured quality, falls back to focused time', () => {
  const st = base({
    focus: {
      sessions: [
        session('m', '2026-11-23', 8, { quality: q(92) }),
        session('m2', '2026-11-24', 10, { quality: q(88) }),
        session('e', '2026-11-25', 19, { quality: q(70) }),
        session('n', '2026-11-25', 23, { quality: q(95), creditedSec: 600 }),
      ],
    },
  });
  const r = buildWeeklyReport(st, '2026-11-23', today, TZ);
  const morning = r.buckets.find((b) => b.bucket === 'morning');
  assert.equal(morning.sessions, 2);
  assert.equal(morning.avgQuality, 90);
  assert.equal(r.bestBucket.bucket, 'night', 'highest measured average wins');
  assert.equal(r.insights[0].kind, 'bestTime');
  assert.match(r.insights[0].text, /đêm khuya \(95%\)/);

  const unmeasured = pickBestBucket([
    { bucket: 'morning', sessions: 1, sec: 600, avgQuality: null },
    { bucket: 'evening', sessions: 2, sec: 3000, avgQuality: null },
  ]);
  assert.equal(unmeasured.bucket, 'evening');
  assert.equal(pickBestBucket([{ bucket: 'morning', sessions: 0, sec: 0, avgQuality: null }]), null);
});

test('session start hour respects the configured timezone', () => {
  const st = base({ focus: { sessions: [session('x', '2026-11-23', 23, { quality: q(80) })] } });
  const utc = buildWeeklyReport(st, '2026-11-23', today, { mode: 'offset', minutes: 0 });
  assert.equal(utc.bestBucket.bucket, 'night');
  const plus7 = buildWeeklyReport(st, '2026-11-23', today, { mode: 'offset', minutes: 7 * 60 });
  assert.equal(plus7.bestBucket.bucket, 'morning', '23:00Z is 06:00 in UTC+7');
});

test('distractions: this week vs previous week + phone insight', () => {
  const st = base({
    focus: {
      sessions: [
        session('a', '2026-11-24', 9, { quality: q(80, { phoneAlerts: 3, lookingAwayAlerts: 2, drowsyAlerts: 1 }) }),
        session('b', '2026-11-17', 9, { quality: q(80, { phoneAlerts: 5, awayAlerts: 2, postureAlerts: 4 }) }),
      ],
    },
  });
  const r = buildWeeklyReport(st, '2026-11-23', today, TZ);
  assert.deepEqual(
    [r.distractions.phone, r.distractions.lookingAway, r.distractions.away, r.distractions.drowsy, r.distractions.posture],
    [3, 2, 0, 1, 0]
  );
  assert.equal(r.distractions.total, 6);
  assert.equal(r.prevDistractions.phone, 5);
  assert.equal(r.prevDistractions.total, 11);
  const phone = r.insights.find((i) => i.kind === 'phone');
  assert.match(phone.text, /giảm 40%/);
  assert.ok(r.insights.length <= 2);
});

test('plan: completed this week by doneAt, top focused items with estimate vs actual', () => {
  const st = base({
    plan: {
      items: [
        { id: 'p1', number: 1, title: 'A', status: 'done', createdAt: '2026-11-01', doneAt: '2026-11-25', estimate: 2, focusedSec: 9000 },
        { id: 'p2', number: 2, title: 'B', status: 'in_progress', createdAt: '2026-11-01', focusedSec: 1200 },
        { id: 'p3', number: 3, title: 'C', status: 'done', createdAt: '2026-11-01', doneAt: '2026-11-10' },
        { id: 'p4', number: 4, title: 'D', status: 'ready', createdAt: '2026-11-01', focusedSec: 5000 },
      ],
      nextNumber: 5,
    },
    focus: { sessions: [session('s', '2026-11-24', 9, { taskId: 'p2' })] },
  });
  const r = buildWeeklyReport(st, '2026-11-23', today, TZ);
  assert.deepEqual(r.plan.completed.map((i) => i.id), ['p1']);
  assert.deepEqual(r.plan.topFocused.map((i) => i.id), ['p1', 'p2'], 'p4 had no session this week; p3 was done in another week');
  assert.equal(r.plan.topFocused[0].estimateSec, 7200);
  assert.equal(r.plan.topFocused[1].estimateSec, null);
  assert.ok(r.insights.some((i) => i.kind === 'plan'));
});

test('memory: reviews, retention % and mastered cards in the week', () => {
  const st = base({
    stats: { reviewLog: { '2026-11-23': { remember: 6, forget: 2, easy: 2 }, '2026-11-30': { remember: 99, forget: 0, easy: 0 } } },
    cards: [
      { id: 'c1', title: 'x', column: 'done', stage: 5, createdAt: '2026-10-01', history: [{ date: '2026-11-24', result: 'remember' }] },
      { id: 'c2', title: 'y', column: 'done', stage: 5, createdAt: '2026-10-01', history: [{ date: '2026-11-02', result: 'easy' }] },
      { id: 'c3', title: 'z', column: 'r3', stage: 2, createdAt: '2026-10-01', history: [{ date: '2026-11-24', result: 'remember' }] },
    ],
  });
  const r = buildWeeklyReport(st, '2026-11-23', today, TZ);
  assert.equal(r.memory.reviews, 10);
  assert.equal(r.memory.retentionPct, 80);
  assert.equal(r.memory.masteredCards, 1);
  assert.equal(r.isEmpty, false);
});

test('english insights', () => {
  const st = base({ focus: { sessions: [session('a', '2026-11-23', 8, { quality: q(91) })] } });
  const r = buildWeeklyReport(st, '2026-11-23', today, TZ, 'en');
  assert.match(r.insights[0].text, /focus best in the morning \(91%\)/);
});

console.log(`\nAll ${passed} weekly-report tests passed!`);
