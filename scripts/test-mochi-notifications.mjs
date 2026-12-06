import assert from 'node:assert/strict';
import { ALL_APP_LOGO_MOODS } from '../src/lib/app-logo-mood.ts';
import {
  buildMochiHookLine,
  buildMochiStreakNotification,
  buildMochiTestNotification,
  notificationSeed,
} from '../src/lib/mochi-notifications.ts';

for (const mood of ALL_APP_LOGO_MOODS) {
  for (const language of ['vi', 'en']) {
    const res = buildMochiStreakNotification({
      mood,
      consecutiveFocusDays: mood.startsWith('focus-') ? Number(mood.split('-')[1]) : 0,
      consecutiveMissedDays: mood.startsWith('miss-') ? Number(mood.split('-')[1]) : 0,
      stage: 'watch',
      language,
      seed: 0,
    });
    assert.equal(res.mood, mood);
    assert.ok(res.title.trim().length > 4);
    assert.ok(res.body.trim().length > 10);
  }
}

// Specific hilarious 7-day missed checks in both VI & EN
{
  const vi7 = buildMochiStreakNotification({
    mood: 'miss-7',
    consecutiveFocusDays: 0,
    consecutiveMissedDays: 7,
    stage: 'watch',
    language: 'vi',
    seed: 0,
  });
  assert.ok(vi7.title.includes('7'));
  assert.ok(vi7.body.includes('lười biếng'));

  const en7 = buildMochiStreakNotification({
    mood: 'miss-7',
    consecutiveFocusDays: 0,
    consecutiveMissedDays: 7,
    stage: 'watch',
    language: 'en',
    seed: 0,
  });
  assert.ok(en7.title.includes('7'));
  assert.ok(en7.body.toLowerCase().includes('lazy'));
}

// Late-night red stage urgency
{
  const redVi = buildMochiStreakNotification({
    mood: 'miss-1',
    consecutiveFocusDays: 0,
    consecutiveMissedDays: 1,
    stage: 'red',
    language: 'vi',
    seed: 1,
  });
  assert.ok(redVi.title.length > 0 && redVi.body.length > 0);
}

// Test notification includes time + dueCount
{
  const testEn = buildMochiTestNotification({
    mood: 'focus-3',
    consecutiveFocusDays: 3,
    consecutiveMissedDays: 0,
    language: 'en',
    timeText: '09:30',
    dueCount: 4,
    seed: 0,
  });
  assert.ok(testEn.body.includes('09:30'));
  assert.ok(testEn.body.includes('4 cards due'));
}

// Duolingo-style personal hook: goal closest first, then Leisure bank, then due cards.
{
  assert.equal(buildMochiHookLine(undefined, 'vi'), null);
  assert.equal(buildMochiHookLine({}, 'vi'), null);
  assert.equal(buildMochiHookLine({ goalLeftMin: 12, leisureMin: 50, dueCount: 9 }, 'vi'), 'Chỉ còn 12 phút nữa là chạm mục tiêu hôm nay.');
  assert.equal(buildMochiHookLine({ goalLeftMin: 120, leisureMin: 50, dueCount: 9 }, 'vi'), 'Quỹ giải trí đang giữ 50 phút cho bạn.');
  assert.equal(buildMochiHookLine({ goalLeftMin: 0, leisureMin: 5, dueCount: 9 }, 'en'), '9 cards are waiting, about 4 min of review.');
  assert.equal(buildMochiHookLine({ goalLeftMin: -30, leisureMin: 0, dueCount: 0 }, 'en'), null);
  const withCtx = buildMochiStreakNotification({ mood: 'miss-1', consecutiveFocusDays: 0, consecutiveMissedDays: 1, stage: 'watch', language: 'vi', seed: 0, context: { goalLeftMin: 20 } });
  assert.ok(withCtx.body.endsWith('Chỉ còn 20 phút nữa là chạm mục tiêu hôm nay.'));
}

// Streak at risk uses the real streak number; long absence gets the honest "reminders aren't working" copy.
{
  const red = buildMochiStreakNotification({ mood: 'miss-1', consecutiveFocusDays: 0, consecutiveMissedDays: 1, stage: 'red', language: 'vi', seed: 0, context: { streakDays: 12 } });
  assert.ok(red.title.includes('12'));
  const redEn = buildMochiStreakNotification({ mood: 'miss-1', consecutiveFocusDays: 0, consecutiveMissedDays: 1, stage: 'red', language: 'en', seed: 0, context: { streakDays: 12 } });
  assert.ok(redEn.title.includes('12-day'));
  const ghost = buildMochiStreakNotification({ mood: 'miss-7', consecutiveFocusDays: 0, consecutiveMissedDays: 20, stage: 'watch', language: 'vi', seed: 0 });
  assert.ok(ghost.body.includes('20 ngày'));
  assert.ok(!/ngừng gửi/.test(ghost.body), 'never promise to stop reminders we keep sending');
}

// Seed: stable within a day + stage, varies across days.
{
  assert.equal(notificationSeed('2026-12-06', 'red'), notificationSeed('2026-12-06', 'red'));
  const seeds = new Set(['01', '02', '03', '04', '05', '06', '07'].map((d) => notificationSeed(`2026-12-${d}`, 'watch') % 3));
  assert.ok(seeds.size >= 2, 'copy rotates across a week');
}

console.log('TEST_MOCHI_NOTIFICATIONS_OK');
