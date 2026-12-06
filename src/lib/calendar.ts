/**
 * Strict monthly calendar grid builder.
 *
 * Guarantees:
 * - Monday-first week layout (`weekdayMon0`: 0 = Mon .. 6 = Sun).
 * - Only dates belonging to `(year, month)` appear in `cells`.
 * - Leading and trailing out-of-month slots are `null` (never overflow days).
 * - Dynamic row count (`4 | 5 | 6`) sized to fit the month exactly.
 */

export interface StrictCalendarCell {
  key: string; // YYYY-MM-DD
  day: number; // 1..31
  month: number; // 1..12
  year: number;
  weekdayMon0: number; // 0 = Mon .. 6 = Sun
}

export interface StrictMonthGrid {
  year: number;
  month: number; // 1..12
  daysInMonth: number;
  leadingEmpty: number;
  trailingEmpty: number;
  rowCount: 4 | 5 | 6;
  cells: Array<StrictCalendarCell | null>;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function daysInCalendarMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function shiftYearMonth(
  year: number,
  month: number,
  delta: number
): { year: number; month: number } {
  const zeroBased = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = (((zeroBased % 12) + 12) % 12) + 1;
  return { year: nextYear, month: nextMonth };
}

export function buildStrictMonthGrid(year: number, month: number): StrictMonthGrid {
  const normalized = shiftYearMonth(year, month, 0);
  const y = normalized.year;
  const m = normalized.month;

  const daysInMonth = daysInCalendarMonth(y, m);
  const firstUtcDay = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0 = Sun .. 6 = Sat
  const leadingEmpty = (firstUtcDay + 6) % 7; // 0 = Mon .. 6 = Sun

  const usedSlots = leadingEmpty + daysInMonth;
  const rawRows = Math.ceil(usedSlots / 7);
  const rowCount: 4 | 5 | 6 = rawRows <= 4 ? 4 : rawRows === 5 ? 5 : 6;
  const totalSlots = rowCount * 7;
  const trailingEmpty = totalSlots - usedSlots;

  const cells: Array<StrictCalendarCell | null> = [];
  for (let i = 0; i < leadingEmpty; i += 1) {
    cells.push(null);
  }

  const ymPrefix = `${String(y).padStart(4, '0')}-${pad2(m)}`;
  for (let day = 1; day <= daysInMonth; day += 1) {
    const weekdayMon0 = (leadingEmpty + day - 1) % 7;
    cells.push({
      key: `${ymPrefix}-${pad2(day)}`,
      day,
      month: m,
      year: y,
      weekdayMon0,
    });
  }

  for (let i = 0; i < trailingEmpty; i += 1) {
    cells.push(null);
  }

  return {
    year: y,
    month: m,
    daysInMonth,
    leadingEmpty,
    trailingEmpty,
    rowCount,
    cells,
  };
}
