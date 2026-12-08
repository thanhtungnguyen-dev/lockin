import assert from 'node:assert/strict';
import {
  buildStudyHeatmap,
  computeGoldenFocusHours,
} from '../src/lib/study-insights.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('study-insights: buildStudyHeatmap produces 26x7 aligned grid with accurate streak & levels', () => {
  const daily = {
    '2026-12-05': 1800, // 30m -> level 2
    '2026-12-06': 5400, // 90m -> level 3
    '2026-12-07': 9000, // 150m -> level 4
  };
  const reviews = {
    '2026-12-04': { remember: 5, easy: 0, forget: 0 }, // 15 pts -> level 1
  };
  const hm = buildStudyHeatmap(daily, reviews, '2026-12-07', 26);
  assert.equal(hm.cells.length, 26 * 7);
  assert.equal(hm.activeDays, 4);
  assert.equal(hm.longestStreak, 4);
  assert.equal(hm.totalFocusSec, 16200);
});

test('study-insights: computeGoldenFocusHours detects highest-quality study window', () => {
  const eveningA = new Date(2026, 11, 5, 20, 30).getTime();
  const eveningB = new Date(2026, 11, 6, 21, 0).getTime();
  const afternoon = new Date(2026, 11, 6, 14, 0).getTime();

  const res = computeGoldenFocusHours(
    [
      { id: '1', phase: 'focus', status: 'done', focusMinutes: 25, breakMinutes: 5, startedAt: eveningA, endsAt: eveningA + 1500000, creditedSec: 1500, quality: { score: 96, focusedSec: 1450, totalSec: 1500, phoneAlerts: 0, lookingAwayAlerts: 0, awayAlerts: 0, drowsyAlerts: 0, postureAlerts: 0 } },
      { id: '2', phase: 'focus', status: 'done', focusMinutes: 25, breakMinutes: 5, startedAt: eveningB, endsAt: eveningB + 1500000, creditedSec: 1500, quality: { score: 92, focusedSec: 1400, totalSec: 1500, phoneAlerts: 0, lookingAwayAlerts: 0, awayAlerts: 0, drowsyAlerts: 0, postureAlerts: 0 } },
      { id: '3', phase: 'focus', status: 'done', focusMinutes: 25, breakMinutes: 5, startedAt: afternoon, endsAt: afternoon + 1500000, creditedSec: 1500, quality: { score: 68, focusedSec: 1000, totalSec: 1500, phoneAlerts: 2, lookingAwayAlerts: 1, awayAlerts: 0, drowsyAlerts: 0, postureAlerts: 0 } },
    ],
    'vi'
  );
  assert.ok(res);
  assert.equal(res.avgQuality, 94);
  assert.ok(res.improvementPct && res.improvementPct > 20);
  assert.ok(res.insightText.includes('18:00–22:00'));
});

console.log(`\nAll ${passed} study-insights tests passed.`);
