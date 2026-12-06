import assert from 'node:assert/strict';
import { appReducer, createSeedState } from '../src/store.ts';
import { checklistProgress, columnEstimate, creditPlanFocus, formatFocusedShort, movePlanItem, planFocusRatio } from '../src/lib/plan.ts';
import { exportBackupJson, parseAndValidateBackup } from '../src/lib/backup.ts';
import { buildDndAccessibility, onlySelfKeyDown } from '../src/lib/dnd.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const today = '2026-11-26';
const mk = (id, status, extra = {}) => ({ id, number: Number(id.slice(1)), title: id, status, createdAt: today, ...extra });
const ids = (items) => items.map((i) => `${i.id}:${i.status}`);

test('plan: seed has items in several columns and a valid nextNumber', () => {
  const s = createSeedState(today, 'vi');
  assert.ok(s.plan.items.length >= 4);
  assert.ok(s.plan.nextNumber > Math.max(...s.plan.items.map((i) => i.number)));
});

test('move: to another column, dropped on a card → inserted before it', () => {
  const items = [mk('a1', 'backlog'), mk('a2', 'backlog'), mk('a3', 'ready')];
  assert.deepEqual(ids(movePlanItem(items, 'a3', 'backlog', 'a2', today)), ['a1:backlog', 'a3:backlog', 'a2:backlog']);
});

test('move: dropped on an empty column → appended to that column', () => {
  const items = [mk('a1', 'backlog'), mk('a2', 'ready')];
  assert.deepEqual(ids(movePlanItem(items, 'a1', 'in_review', undefined, today)), ['a2:ready', 'a1:in_review']);
});

test('move: reorder down within the same column lands after the target', () => {
  const items = [mk('a1', 'backlog'), mk('a2', 'backlog'), mk('a3', 'backlog')];
  assert.deepEqual(ids(movePlanItem(items, 'a1', 'backlog', 'a3', today)), ['a2:backlog', 'a3:backlog', 'a1:backlog']);
});

test('move: reorder up within the same column lands before the target', () => {
  const items = [mk('a1', 'backlog'), mk('a2', 'backlog'), mk('a3', 'backlog')];
  assert.deepEqual(ids(movePlanItem(items, 'a3', 'backlog', 'a1', today)), ['a3:backlog', 'a1:backlog', 'a2:backlog']);
});

test('move: dropping on itself / unknown id changes nothing (same array)', () => {
  const items = [mk('a1', 'backlog')];
  assert.equal(movePlanItem(items, 'a1', 'backlog', 'a1', today), items);
  assert.equal(movePlanItem(items, 'zz', 'done', undefined, today), items);
});

test('move: entering Done stamps doneAt; leaving Done clears it', () => {
  let items = movePlanItem([mk('a1', 'in_review')], 'a1', 'done', undefined, today);
  assert.equal(items[0].doneAt, today);
  items = movePlanItem(items, 'a1', 'in_progress', undefined, '2026-11-27');
  assert.equal(items[0].doneAt, undefined);
});

test('reducer: PLAN_ADD puts the item on top of its column with the next #number', () => {
  const s = createSeedState(today, 'vi');
  const n = s.plan.nextNumber;
  const next = appReducer(s, { type: 'PLAN_ADD', title: '  Việc mới  ', status: 'ready', today });
  const firstReady = next.plan.items.find((i) => i.status === 'ready');
  assert.equal(firstReady.title, 'Việc mới');
  assert.equal(firstReady.number, n);
  assert.equal(next.plan.nextNumber, n + 1);
  assert.equal(appReducer(s, { type: 'PLAN_ADD', title: '   ', status: 'ready', today }), s, 'blank title ignored');
});

test('reducer: PLAN_UPDATE edits fields, clears priority with null, drops bad estimate', () => {
  const s = createSeedState(today, 'vi');
  const id = s.plan.items[0].id;
  let next = appReducer(s, { type: 'PLAN_UPDATE', id, patch: { title: 'X', priority: null, estimate: -3 } });
  const it = next.plan.items.find((i) => i.id === id);
  assert.equal(it.title, 'X');
  assert.equal(it.priority, undefined);
  assert.equal(it.estimate, undefined);
  next = appReducer(next, { type: 'PLAN_UPDATE', id, patch: { title: '   ' } });
  assert.equal(next.plan.items.find((i) => i.id === id).title, 'X', 'blank title keeps old one');
});

test('reducer: PLAN_TOGGLE_CHECK flips one step; progress follows', () => {
  const s = createSeedState(today, 'vi');
  const item = s.plan.items.find((i) => i.checklist?.length);
  const before = checklistProgress(item);
  const next = appReducer(s, { type: 'PLAN_TOGGLE_CHECK', id: item.id, checkId: item.checklist.find((c) => !c.done).id });
  assert.equal(checklistProgress(next.plan.items.find((i) => i.id === item.id)).done, before.done + 1);
});

test('reducer: PLAN_DELETE removes only that item', () => {
  const s = createSeedState(today, 'vi');
  const next = appReducer(s, { type: 'PLAN_DELETE', id: s.plan.items[0].id });
  assert.equal(next.plan.items.length, s.plan.items.length - 1);
});

test('estimate: sums one column only', () => {
  const items = [mk('a1', 'backlog', { estimate: 2 }), mk('a2', 'backlog', { estimate: 1.5 }), mk('a3', 'ready', { estimate: 4 })];
  assert.equal(columnEstimate(items, 'backlog'), 3.5);
  assert.equal(columnEstimate(items, 'done'), 0);
});

test('backup: plan round-trips; old backup without plan keeps the current plan', () => {
  const s = createSeedState(today, 'vi');
  const parsed = parseAndValidateBackup(exportBackupJson(s));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.state.plan.items.length, s.plan.items.length);
  const old = structuredClone(s);
  delete old.plan;
  const parsedOld = parseAndValidateBackup(JSON.stringify(old));
  assert.equal(parsedOld.ok, true);
  const current = appReducer(s, { type: 'PLAN_ADD', title: 'giữ lại', status: 'backlog', today });
  const restored = appReducer(current, { type: 'IMPORT_STATE', state: parsedOld.state });
  assert.ok(restored.plan.items.some((i) => i.title === 'giữ lại'));
});

test('backup: plan item with unknown status → invalid_schema', () => {
  const s = createSeedState(today, 'vi');
  s.plan.items[0].status = 'someday';
  assert.equal(parseAndValidateBackup(JSON.stringify(s)).ok, false);
});

test('dnd: Space on a child (checkbox/button) never starts a keyboard drag; on the card it does', () => {
  let started = 0;
  const l = onlySelfKeyDown({ onKeyDown: () => { started += 1; }, onPointerDown: () => {} });
  const card = {};
  l.onKeyDown({ target: {}, currentTarget: card });
  assert.equal(started, 0);
  l.onKeyDown({ target: card, currentTarget: card });
  assert.equal(started, 1);
  assert.equal(onlySelfKeyDown(undefined), undefined);
});

test('dnd: screen-reader announcements are Vietnamese and use titles, not ids', () => {
  const a = buildDndAccessibility('vi', (id) => (id === 'x' ? 'Viết báo cáo' : undefined), (id) => (id === 'col' ? 'Đang làm' : undefined));
  assert.equal(a.announcements.onDragEnd({ active: { id: 'x' }, over: { id: 'col' } }), 'Đã thả Viết báo cáo vào cột Đang làm.');
  assert.doesNotMatch(a.announcements.onDragStart({ active: { id: 'x' } }), /plan-|Draggable/);
});

console.log(`\nAll ${passed} plan board tests passed!`);
