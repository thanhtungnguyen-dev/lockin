import assert from 'node:assert/strict';
import {
  exportBackupJson,
  parseAndValidateBackup,
  parseBulkCardsImport,
} from '../src/lib/backup.ts';
import { appReducer, createEmptyState, createSeedState } from '../src/store.ts';
import { getPrioritySummary, nextPriority, prioritySummaryText } from '../src/lib/priority.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const today = '2026-11-26';
const seed = createSeedState(today, 'vi');

test('backup: export → parse round-trips cards, settings and focus', () => {
  const res = parseAndValidateBackup(exportBackupJson(seed));
  assert.equal(res.ok, true);
  assert.equal(res.state.cards.length, seed.cards.length);
  assert.deepEqual(res.state.cards.map((c) => c.id), seed.cards.map((c) => c.id));
  assert.equal(res.state.focus.goalMinutes, seed.focus.goalMinutes);
});

test('backup: a bare AppState (no envelope) is accepted', () => {
  assert.equal(parseAndValidateBackup(JSON.stringify(seed)).ok, true);
});

test('backup: broken JSON → invalid_json', () => {
  assert.deepEqual(parseAndValidateBackup('{ not json'), { ok: false, error: 'invalid_json' });
});

test('backup: wrong app / version envelope → invalid_schema', () => {
  const bad = JSON.stringify({ version: 9, app: 'Other', state: seed });
  assert.deepEqual(parseAndValidateBackup(bad), { ok: false, error: 'invalid_schema' });
});

test('backup: card with unknown column → invalid_schema', () => {
  const s = structuredClone(seed);
  s.cards[0].column = 'r99';
  assert.equal(parseAndValidateBackup(JSON.stringify(s)).ok, false);
});

test('backup: negative focus seconds → invalid_schema', () => {
  const s = structuredClone(seed);
  s.focus.daily[today] = -5;
  assert.equal(parseAndValidateBackup(JSON.stringify(s)).ok, false);
});

test('backup: random JSON (array / number) → invalid_schema', () => {
  assert.equal(parseAndValidateBackup('[1,2]').ok, false);
  assert.equal(parseAndValidateBackup('42').ok, false);
});

test('backup: IMPORT_STATE replaces state and fills missing settings with defaults', () => {
  const s = structuredClone(seed);
  s.cards = s.cards.slice(0, 2);
  delete s.settings.voiceEnabled;
  const parsed = parseAndValidateBackup(JSON.stringify(s));
  assert.equal(parsed.ok, true);
  const next = appReducer(createSeedState(today, 'vi'), { type: 'IMPORT_STATE', state: parsed.state });
  assert.equal(next.cards.length, 2);
  assert.equal(typeof next.settings.voiceEnabled, 'boolean');
});

test('backup: running session inside a backup is closed out on import (no fake completion)', () => {
  const s = structuredClone(seed);
  s.focus.sessions = [{ id: 'a', phase: 'focus', status: 'active', focusMinutes: 25, breakMinutes: 5, startedAt: 1, endsAt: 2, creditedSec: 0 }];
  const parsed = parseAndValidateBackup(JSON.stringify(s));
  assert.equal(parsed.ok, true);
  const next = appReducer(createSeedState(today, 'vi'), { type: 'IMPORT_STATE', state: parsed.state });
  assert.ok(next.focus.sessions.every((x) => x.status !== 'active' && x.status !== 'paused'));
});

test('priority: flag button cycles none → top → high → low → none', () => {
  assert.equal(nextPriority(undefined), 'top');
  assert.equal(nextPriority('top'), 'high');
  assert.equal(nextPriority('high'), 'low');
  assert.equal(nextPriority('low'), null);
});

test('priority: UPDATE_CARD sets, keeps (undefined) and clears (null) priority', () => {
  const id = seed.cards[0].id;
  let st = appReducer(seed, { type: 'UPDATE_CARD', id, title: 'a', priority: 'top' });
  assert.equal(st.cards[0].priority, 'top');
  st = appReducer(st, { type: 'UPDATE_CARD', id, title: 'b' });
  assert.equal(st.cards[0].priority, 'top', 'plain edit keeps priority');
  st = appReducer(st, { type: 'UPDATE_CARD', id, title: 'c', priority: null });
  assert.equal(st.cards[0].priority, undefined);
});

test('priority: summary ignores mastered cards and survives backup round-trip', () => {
  const s = structuredClone(seed);
  s.cards[0].priority = 'top';
  s.cards[1].priority = 'high';
  s.cards[2].priority = 'top';
  s.cards[2].column = 'done';
  assert.deepEqual(getPrioritySummary(s.cards), { top: 1, high: 1, low: 0 });
  assert.equal(prioritySummaryText(getPrioritySummary(s.cards)).value, '1 quan trọng nhất');
  const parsed = parseAndValidateBackup(exportBackupJson(s));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.state.cards[0].priority, 'top');
});

test('priority: invalid priority value in a backup → invalid_schema', () => {
  const s = structuredClone(seed);
  s.cards[0].priority = 'urgent!!';
  assert.equal(parseAndValidateBackup(JSON.stringify(s)).ok, false);
});

test('bulk import: CSV with header skip and quoted commas/escaped quotes', () => {
  const csv = [
    'title,note,tag',
    'Event Loop,Microtasks run before macrotasks,JS',
    '"HTTP/2, HTTP/3","Multiplexing, QUIC over ""UDP""",Network',
    'Plain CSV title,,',
  ].join('\n');
  assert.deepEqual(parseBulkCardsImport(csv), [
    { title: 'Event Loop', note: 'Microtasks run before macrotasks', tag: 'JS' },
    { title: 'HTTP/2, HTTP/3', note: 'Multiplexing, QUIC over "UDP"', tag: 'Network' },
    { title: 'Plain CSV title' },
  ]);
});

test('bulk import: TSV front/back with optional header and tag', () => {
  const tsv = [
    'front\tback\ttag',
    'Active Recall\tTest yourself before checking notes\tStudy',
    'Spaced Repetition\t1-3-7-14-30d schedule',
  ].join('\r\n');
  assert.deepEqual(parseBulkCardsImport(tsv), [
    { title: 'Active Recall', note: 'Test yourself before checking notes', tag: 'Study' },
    { title: 'Spaced Repetition', note: '1-3-7-14-30d schedule' },
  ]);
});

test('bulk import: Markdown bullets with ::, em-dash, and plain titles', () => {
  const md = [
    '- Trie lookup complexity :: O(L) where L is prefix length',
    '- Optimistic Locking — Use version column when contention is low',
    '* Master Theorem recurrence',
    '- [ ] B-Tree composite index order',
  ].join('\n');
  assert.deepEqual(parseBulkCardsImport(md), [
    { title: 'Trie lookup complexity', note: 'O(L) where L is prefix length' },
    { title: 'Optimistic Locking', note: 'Use version column when contention is low' },
    { title: 'Master Theorem recurrence' },
    { title: 'B-Tree composite index order' },
  ]);
});

test('clean state: createEmptyState & RESET_ALL start completely free of demo data', () => {
  const empty = createEmptyState('vi');
  assert.equal(empty.cards.length, 0);
  assert.equal(empty.plan.items.length, 0);
  assert.equal(empty.focus.sessions.length, 0);
  assert.deepEqual(empty.focus.daily, {});

  const reset = appReducer(createSeedState(today, 'vi'), { type: 'RESET_ALL', today });
  assert.equal(reset.cards.length, 0);
  assert.equal(reset.plan.items.length, 0);
  assert.equal(reset.focus.sessions.length, 0);
  assert.deepEqual(reset.focus.daily, {});
});

console.log(`\nAll ${passed} backup / priority tests passed!`);
