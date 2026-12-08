import assert from 'node:assert/strict';
import { computeExamPace, normalizeExams } from '../src/lib/exam-countdown.ts';
import { buildWeeklyReport } from '../src/lib/weekly-report.ts';
import { createEmptyState, appReducer as reducer } from '../src/store.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
}

test('normalizeExams validates, clamps, and sorts ascending by examDate', () => {
  const res = normalizeExams([
    { id: 'e2', title: 'Final', examDate: '2026-12-20', targetBlocks: 20, createdAt: '2026-12-08' },
    { id: 'e1', title: 'Midterm', examDate: '2026-12-12', targetBlocks: 8, createdAt: '2026-12-08' },
    { id: 'bad', title: '', examDate: 'invalid' },
  ]);
  assert.equal(res.length, 2);
  assert.equal(res[0].id, 'e1');
  assert.equal(res[1].id, 'e2');
});

test('computeExamPace reports green, amber, red, done, and past accurately', () => {
  const base = createEmptyState('en');
  const green = computeExamPace(
    { id: 'g', title: 'Easy', examDate: '2026-12-18', targetBlocks: 10, createdAt: '2026-12-08' },
    '2026-12-08',
    base
  );
  assert.equal(green.daysLeft, 10);
  assert.equal(green.blocksPerDay, 1);
  assert.equal(green.status, 'green');

  const amber = computeExamPace(
    { id: 'a', title: 'Medium', examDate: '2026-12-12', targetBlocks: 12, createdAt: '2026-12-08' },
    '2026-12-08',
    base
  );
  assert.equal(amber.blocksPerDay, 3);
  assert.equal(amber.status, 'amber');

  const red = computeExamPace(
    { id: 'r', title: 'Crunch', examDate: '2026-12-10', targetBlocks: 15, createdAt: '2026-12-08' },
    '2026-12-08',
    base
  );
  assert.equal(red.status, 'red');

  const past = computeExamPace(
    { id: 'p', title: 'Past', examDate: '2026-12-01', targetBlocks: 5, createdAt: '2026-11-20' },
    '2026-12-08',
    base
  );
  assert.equal(past.status, 'past');

  const done = computeExamPace(
    { id: 'd', title: 'Done', examDate: '2026-12-12', targetBlocks: 4, completedBlocks: 4, createdAt: '2026-12-08' },
    '2026-12-08',
    base
  );
  assert.equal(done.status, 'done');
  assert.equal(done.progressPct, 100);
});

test('Store actions ADD_CARDS_BULK, EXAM_ADD/UPDATE/DELETE, FOCUS_SET_REFLECTION & WeeklyReport.reflections work', () => {
  let state = createEmptyState('en');
  const today = '2026-12-08';

  state = reducer(state, {
    type: 'ADD_CARDS_BULK',
    cards: [
      { title: 'Card A', note: 'Def A', tag: 'Bio' },
      { title: 'Card B', note: 'Def B' },
    ],
    column: 'today',
    today,
  });
  assert.equal(state.cards.length, 2);
  assert.equal(state.cards[0].column, 'today');

  state = reducer(state, {
    type: 'EXAM_ADD',
    exam: { title: 'Bio Midterm', examDate: '2026-12-15', subject: 'Bio', targetBlocks: 10 },
    today,
  });
  assert.equal(state.exams?.length, 1);
  const examId = state.exams[0].id;

  state = reducer(state, {
    type: 'EXAM_UPDATE',
    id: examId,
    patch: { targetBlocks: 14 },
  });
  assert.equal(state.exams[0].targetBlocks, 14);

  const startedAt = Date.UTC(2026, 11, 8, 14, 0, 0);
  state = {
    ...state,
    focus: {
      ...state.focus,
      sessions: [
        {
          id: 'sess-1',
          phase: 'focus',
          status: 'done',
          focusMinutes: 50,
          breakMinutes: 10,
          startedAt,
          endsAt: startedAt + 50 * 60_000,
          creditedSec: 3000,
          completedFocusDay: '2026-12-08',
          quality: {
            score: 94,
            focusedSec: 2820,
            totalSec: 3000,
            phoneAlerts: 0,
            lookingAwayAlerts: 1,
            awayAlerts: 0,
            drowsyAlerts: 0,
            postureAlerts: 0,
          },
        },
      ],
    },
  };

  state = reducer(state, {
    type: 'FOCUS_SET_REFLECTION',
    sessionId: 'sess-1',
    reflection: 'Finished Chapter 4 Bio flashcards',
  });
  assert.equal(state.focus.sessions[0].reflection, 'Finished Chapter 4 Bio flashcards');

  const report = buildWeeklyReport(state, '2026-12-07', '2026-12-08', 'UTC', 'en');
  assert.equal(report.reflections.length, 1);
  assert.equal(report.reflections[0].text, 'Finished Chapter 4 Bio flashcards');
  assert.equal(report.reflections[0].quality, 94);

  state = reducer(state, { type: 'EXAM_DELETE', id: examId });
  assert.equal(state.exams?.length, 0);
});

console.log(`exam countdown & bulk/reflection tests: ${passed}/${passed} PASS`);
