import assert from 'node:assert/strict';
import {
  ALL_APP_LOGO_MOODS,
  isFocusDay,
  renderAppLogoSvgString,
  resolveAppLogoState,
} from '../src/lib/app-logo-mood.ts';

function makeState(daily = {}, rewardDays = {}) {
  return {
    focus: { daily },
    rewards: { days: rewardDays },
  };
}

// 1. Neutral when no focus days exist
{
  const res = resolveAppLogoState(makeState(), '2026-12-04');
  assert.equal(res.mood, 'neutral');
  assert.equal(res.consecutiveFocusDays, 0);
  assert.equal(res.consecutiveMissedDays, 0);
}

// 2. Focus streaks: 1, 3, 5, 7+
{
  const s1 = resolveAppLogoState(makeState({ '2026-12-04': 600 }), '2026-12-04');
  assert.equal(s1.mood, 'focus-1');
  assert.equal(s1.consecutiveFocusDays, 1);

  const s3 = resolveAppLogoState(
    makeState({ '2026-12-02': 300, '2026-12-03': 300, '2026-12-04': 300 }),
    '2026-12-04'
  );
  assert.equal(s3.mood, 'focus-3');
  assert.equal(s3.consecutiveFocusDays, 3);

  const s5 = resolveAppLogoState(
    makeState({
      '2026-11-30': 300,
      '2026-12-01': 300,
      '2026-12-02': 300,
      '2026-12-03': 300,
      '2026-12-04': 300,
    }),
    '2026-12-04'
  );
  assert.equal(s5.mood, 'focus-5');
  assert.equal(s5.consecutiveFocusDays, 5);

  const s7 = resolveAppLogoState(
    makeState(
      {
        '2026-11-28': 300,
        '2026-11-29': 300,
        '2026-11-30': 300,
        '2026-12-01': 300,
        '2026-12-02': 300,
        '2026-12-03': 300,
      },
      { '2026-12-04': { blocks: 1 } }
    ),
    '2026-12-04'
  );
  assert.equal(s7.mood, 'focus-7');
  assert.equal(s7.consecutiveFocusDays, 7);
  assert.equal(isFocusDay(makeState({}, { '2026-12-04': { blocks: 1 } }), '2026-12-04'), true);
}

// 3. Missed streaks: 1, 3, 5, 7+
{
  const m1 = resolveAppLogoState(makeState({ '2026-12-03': 600 }), '2026-12-04');
  assert.equal(m1.mood, 'miss-1');
  assert.equal(m1.consecutiveMissedDays, 1);

  const m3 = resolveAppLogoState(makeState({ '2026-12-01': 600 }), '2026-12-04');
  assert.equal(m3.mood, 'miss-3');
  assert.equal(m3.consecutiveMissedDays, 3);

  const m5 = resolveAppLogoState(makeState({ '2026-11-29': 600 }), '2026-12-04');
  assert.equal(m5.mood, 'miss-5');
  assert.equal(m5.consecutiveMissedDays, 5);

  const m7 = resolveAppLogoState(makeState({ '2026-11-27': 600 }), '2026-12-04');
  assert.equal(m7.mood, 'miss-7');
  assert.equal(m7.consecutiveMissedDays, 7);
}

// 4. All 9 SVG moods render cleanly with valid <svg> and scoped uids
{
  assert.equal(ALL_APP_LOGO_MOODS.length, 9);
  for (const mood of ALL_APP_LOGO_MOODS) {
    const svg = renderAppLogoSvgString(mood, `test-${mood}`);
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(svg.includes(`id="test-${mood}-bg"`));
    assert.ok(svg.endsWith('</svg>'));
  }
}

console.log('TEST_APP_LOGO_MOOD_OK');
