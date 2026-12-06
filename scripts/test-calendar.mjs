import assert from 'node:assert/strict';
import { buildStrictMonthGrid, shiftYearMonth } from '../src/lib/calendar.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('calendar: Dec 2026 has 31 in-month cards, 5 rows, Tue 1st -> Thu 31st, zero Nov/Jan overflow', () => {
  const grid = buildStrictMonthGrid(2026, 12);
  assert.equal(grid.year, 2026);
  assert.equal(grid.month, 12);
  assert.equal(grid.daysInMonth, 31);
  assert.equal(grid.rowCount, 5);
  assert.equal(grid.leadingEmpty, 1); // Mon is null, Tue is 1st
  assert.equal(grid.trailingEmpty, 3); // Fri, Sat, Sun are null
  assert.equal(grid.cells.length, 35);

  assert.equal(grid.cells[0], null);
  assert.deepEqual(grid.cells[1], {
    key: '2026-12-01',
    day: 1,
    month: 12,
    year: 2026,
    weekdayMon0: 1, // Tuesday
  });
  assert.deepEqual(grid.cells[31], {
    key: '2026-12-31',
    day: 31,
    month: 12,
    year: 2026,
    weekdayMon0: 3, // Thursday
  });
  assert.equal(grid.cells[32], null);
  assert.equal(grid.cells[33], null);
  assert.equal(grid.cells[34], null);

  const nonNull = grid.cells.filter((c) => c !== null);
  assert.equal(nonNull.length, 31);
  assert.ok(nonNull.every((c) => c.year === 2026 && c.month === 12));
  assert.ok(nonNull.every((c) => c.key.startsWith('2026-12-')));
});

test('calendar: Feb 2027 fits cleanly into 4 rows (Mon 1st -> Sun 28th)', () => {
  const grid = buildStrictMonthGrid(2027, 2);
  assert.equal(grid.daysInMonth, 28);
  assert.equal(grid.leadingEmpty, 0);
  assert.equal(grid.trailingEmpty, 0);
  assert.equal(grid.rowCount, 4);
  assert.equal(grid.cells.length, 28);
  assert.equal(grid.cells[0]?.weekdayMon0, 0);
  assert.equal(grid.cells[27]?.weekdayMon0, 6);
});

test('calendar: Aug 2026 requires 6 rows (Sat 1st -> Mon 31st)', () => {
  const grid = buildStrictMonthGrid(2026, 8);
  assert.equal(grid.daysInMonth, 31);
  assert.equal(grid.leadingEmpty, 5); // Saturday
  assert.equal(grid.trailingEmpty, 6);
  assert.equal(grid.rowCount, 6);
  assert.equal(grid.cells.length, 42);
  assert.equal(grid.cells[5]?.key, '2026-08-01');
  assert.equal(grid.cells[35]?.key, '2026-08-31');
  assert.equal(grid.cells[35]?.weekdayMon0, 0); // Monday
});

test('calendar: leap year rules (2024 leap, 2000 leap, 2100 non-leap, 2026 non-leap)', () => {
  assert.equal(buildStrictMonthGrid(2024, 2).daysInMonth, 29);
  assert.equal(buildStrictMonthGrid(2000, 2).daysInMonth, 29);
  assert.equal(buildStrictMonthGrid(2100, 2).daysInMonth, 28);
  assert.equal(buildStrictMonthGrid(2026, 2).daysInMonth, 28);
});

test('calendar: shiftYearMonth crosses year boundaries forward and backward accurately', () => {
  assert.deepEqual(shiftYearMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(shiftYearMonth(2026, 1, -1), { year: 2025, month: 12 });
  assert.deepEqual(shiftYearMonth(2026, 3, -15), { year: 2024, month: 12 });
  assert.deepEqual(shiftYearMonth(2026, 10, 14), { year: 2027, month: 12 });
  assert.deepEqual(shiftYearMonth(2026, 6, 0), { year: 2026, month: 6 });
});

test('calendar: all 7 weekdays (Mon=0..Sun=6) align with column index across a full year', () => {
  const seenWeekdays = new Set();
  for (let m = 1; m <= 12; m += 1) {
    const grid = buildStrictMonthGrid(2026, m);
    assert.equal(grid.cells.length, grid.rowCount * 7);
    grid.cells.forEach((cell, idx) => {
      if (cell) {
        assert.equal(cell.weekdayMon0, idx % 7);
        seenWeekdays.add(cell.weekdayMon0);
      }
    });
  }
  assert.deepEqual([...seenWeekdays].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6]);
});

console.log(`\nAll ${passed} calendar tests passed.`);
