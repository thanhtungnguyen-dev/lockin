import assert from 'node:assert/strict';
import { appReducer, createSeedState } from '../src/store.ts';
import {
  DEFAULT_REVIEW_CAP,
  normalizeReviewCap,
  planDueReturns,
  reviewCapRemaining,
  sortDueOldestFirst,
} from '../src/lib/review-cap.ts';
import { exportBackupJson, parseAndValidateBackup } from '../src/lib/backup.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const today = '2026-11-26';
const due = (id, dueAt, extra = {}) => ({
  id, title: id, column: 'r1', stage: 1, dueAt, createdAt: '2026-10-01', history: [], ...extra,
});

test('cap: remaining = cap - review cards in Today - reviews done today (never negative)', () => {
  assert.equal(reviewCapRemaining(30, 5, 10), 15);
  assert.equal(reviewCapRemaining(10, 8, 5), 0);
  assert.equal(reviewCapRemaining(0, 100, 100), Infinity, '0 = unlimited');
  assert.equal(reviewCapRemaining(Number.NaN, 1, 1), Infinity);
});

test('cap: normalize keeps allowed options, falls back to the default', () => {
  for (const n of [0, 10, 20, 30, 50]) assert.equal(normalizeReviewCap(n), n);
  assert.equal(normalizeReviewCap(7), DEFAULT_REVIEW_CAP);
  assert.equal(normalizeReviewCap('20'), DEFAULT_REVIEW_CAP);
  assert.equal(normalizeReviewCap(undefined), DEFAULT_REVIEW_CAP);
});

test('order: oldest due first, stable for equal dates', () => {
  const cards = [due('c', '2026-11-25'), due('a', '2026-11-20'), due('d', '2026-11-25'), due('b', '2026-11-20')];
  assert.deepEqual(sortDueOldestFirst(cards).map((c) => c.id), ['a', 'b', 'c', 'd']);
});

test('plan: caps the returnable set and defers the rest in due order', () => {
  const cards = [due('new', '2026-11-26'), due('old', '2026-11-18'), due('mid', '2026-11-22')];
  const p = planDueReturns(cards, 10, 8, 0);
  assert.deepEqual(p.returnable.map((c) => c.id), ['old', 'mid']);
  assert.deepEqual(p.deferred.map((c) => c.id), ['new']);
  const none = planDueReturns(cards, 10, 6, 4);
  assert.equal(none.returnable.length, 0);
  assert.equal(none.deferred.length, 3);
  const unlimited = planDueReturns(cards, 0, 99, 99);
  assert.equal(unlimited.returnable.length, 3);
  assert.equal(unlimited.deferred.length, 0);
});

function stateWith(cap, cards, reviewLog = {}) {
  const st = createSeedState(today, 'vi');
  return { ...st, settings: { ...st.settings, dailyReviewCap: cap }, cards, stats: { ...st.stats, reviewLog } };
}

test('reducer: RETURN_DUE_CARD stops once review load reaches the cap', () => {
  const inToday = Array.from({ length: 3 }, (_, i) => ({ ...due(`t${i}`, '2026-11-01', { column: 'today', isReview: true, cameFrom: 'r1' }) }));
  const st = stateWith(4, [...inToday, due('x', '2026-11-20'), due('y', '2026-11-21')]);
  const one = appReducer(st, { type: 'RETURN_DUE_CARD', cardId: 'x', today });
  assert.equal(one.cards.find((c) => c.id === 'x').column, 'today');
  const two = appReducer(one, { type: 'RETURN_DUE_CARD', cardId: 'y', today });
  assert.equal(two.cards.find((c) => c.id === 'y').column, 'r1', 'cap of 4 reached');
});

test('reducer: reviews already done today count against the cap', () => {
  const st = stateWith(5, [due('x', '2026-11-20')], { [today]: { remember: 3, forget: 1, easy: 1 } });
  const out = appReducer(st, { type: 'RETURN_DUE_CARD', cardId: 'x', today });
  assert.equal(out.cards[0].column, 'r1');
});

test('reducer: cap 0 = unlimited, new cards are not capped', () => {
  const inToday = Array.from({ length: 80 }, (_, i) => due(`t${i}`, '2026-11-01', { column: 'today', isReview: true }));
  const st = stateWith(0, [...inToday, due('x', '2026-11-20')]);
  assert.equal(appReducer(st, { type: 'RETURN_DUE_CARD', cardId: 'x', today }).cards[0].column, 'today');
  const capped = stateWith(10, inToday);
  const added = appReducer(capped, { type: 'ADD_CARD', title: 'Thẻ mới', column: 'today', today });
  assert.ok(added.cards.some((c) => c.title === 'Thẻ mới' && c.column === 'today'));
});

test('settings: default is 30 and survives a backup round-trip; invalid values fall back', () => {
  const st = createSeedState(today, 'vi');
  assert.equal(st.settings.dailyReviewCap, 30);
  const ok = parseAndValidateBackup(exportBackupJson({ ...st, settings: { ...st.settings, dailyReviewCap: 20, theme: 'dark' } }));
  assert.equal(ok.ok, true);
  assert.equal(ok.state.settings.dailyReviewCap, 20);
  assert.equal(ok.state.settings.theme, 'dark');
  const bad = parseAndValidateBackup(exportBackupJson({ ...st, settings: { ...st.settings, dailyReviewCap: 7, theme: 'neon' } }));
  assert.equal(bad.state.settings.dailyReviewCap, 30);
  assert.equal(bad.state.settings.theme, 'light');
});

console.log(`\nAll ${passed} review-cap tests passed!`);
