import assert from 'node:assert/strict';
import {
  buildRetentionSparkline,
  estimateCardRetention,
  summarizeDeckRetention,
} from '../src/lib/forgetting-curve.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('forgetting-curve: freshly reviewed high-stage card has strong retention', () => {
  const card = {
    id: 'c1',
    title: 'Spaced Repetition',
    column: 'r14',
    stage: 3,
    createdAt: '2026-11-01T00:00:00Z',
    history: [{ date: '2026-12-06', result: 'easy' }],
  };
  const est = estimateCardRetention(card, '2026-12-07');
  assert.ok(est.pct >= 90);
  assert.equal(est.status, 'strong');
  assert.equal(est.daysSince, 1);
});

test('forgetting-curve: neglected stage-0 card decays into at_risk status', () => {
  const card = {
    id: 'c2',
    title: 'Neglected Formula',
    column: 'r1',
    stage: 0,
    createdAt: '2026-11-20T00:00:00Z',
    history: [{ date: '2026-11-25', result: 'forget' }],
  };
  const est = estimateCardRetention(card, '2026-12-07');
  assert.ok(est.pct < 48);
  assert.equal(est.status, 'at_risk');
});

test('forgetting-curve: sparkline returns 7 monotonically decreasing points & summary averages deck', () => {
  const spark = buildRetentionSparkline(7, 3);
  assert.equal(spark.length, 7);
  assert.equal(spark[0].pct, 100);
  assert.ok(spark[6].pct < spark[0].pct);

  const summary = summarizeDeckRetention(
    [
      { id: '1', title: 'A', column: 'r3', stage: 2, createdAt: '2026-12-06', history: [] },
      { id: '2', title: 'B', column: 'r1', stage: 0, createdAt: '2026-11-01', history: [] },
    ],
    '2026-12-07'
  );
  assert.equal(summary.strongCount, 1);
  assert.equal(summary.atRiskCount, 1);
  assert.ok(summary.avgPct > 30 && summary.avgPct < 90);
});

console.log(`\nAll ${passed} forgetting-curve tests passed.`);
