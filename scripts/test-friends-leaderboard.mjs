import assert from 'node:assert/strict';
import {
  ME_ID,
  computeRankChange,
  demoFriendsSource,
  demoRankChange,
  isTopTen,
  rankOf,
  sortStandings,
  standingsWithMe,
  visiblePositions,
  withGaps,
  RIVALS,
  climbTier,
  minutesToPass,
  nextAbove,
  rivalDemoChange,
  rivalMinutesForRank,
  rivalRankChange,
  rivalStandings,
  buildWeeklyPersonalStandings,
} from '../src/lib/friends-leaderboard.ts';
import { FEATURES, isFeatureOn } from '../src/lib/features.ts';

const friends = [
  { id: 'a', name: 'An', minutes: 600, hue: 10 },
  { id: 'b', name: 'Bình', minutes: 420, hue: 40 },
  { id: 'c', name: 'Chi', minutes: 300, hue: 80 },
  { id: 'd', name: 'Dũng', minutes: 120, hue: 120 },
];

// The daily leaderboard is on (built-in rivals until accounts exist).
assert.equal(FEATURES.friendsLeaderboard, true);
assert.equal(isFeatureOn('friendsLeaderboard'), true);

// Sorting: more minutes first; on a tie the friend stays ahead.
{
  const list = standingsWithMe(friends, 300, 'Bạn');
  assert.deepEqual(list.map((f) => f.id), ['a', 'b', 'c', ME_ID, 'd']);
  assert.equal(rankOf(list), 4);
  assert.equal(rankOf(list, 'zzz'), 0);
  assert.equal(sortStandings([{ id: 'x', name: 'B', minutes: 5, hue: 0 }, { id: 'y', name: 'A', minutes: 5, hue: 0 }])[0].id, 'y');
}

// Climb by one: 8 -> 7 style.
{
  const ch = computeRankChange(friends, 290, 305, 'Bạn');
  assert.ok(ch);
  assert.equal(ch.from, 4);
  assert.equal(ch.to, 3);
  assert.deepEqual(ch.passed.map((f) => f.id), ['c']);
  assert.equal(ch.total, 5);
  assert.equal(rankOf(ch.before), 4);
  assert.equal(rankOf(ch.after), 3);
}

// Climb several places at once.
{
  const ch = computeRankChange(friends, 100, 500, 'Bạn');
  assert.equal(ch.from, 5);
  assert.equal(ch.to, 2);
  assert.deepEqual(ch.passed.map((f) => f.id), ['b', 'c', 'd']);
}

// No climb -> null (more minutes but still behind, no minutes, fewer minutes, no friends).
assert.equal(computeRankChange(friends, 130, 200, 'Bạn'), null);
assert.equal(computeRankChange(friends, 200, 200, 'Bạn'), null);
assert.equal(computeRankChange(friends, 400, 100, 'Bạn'), null);
assert.equal(computeRankChange([], 0, 999, 'Bạn'), null);
// Equal minutes is not a pass.
assert.equal(computeRankChange(friends, 299, 300, 'Bạn'), null);
// Already first: nothing to climb.
assert.equal(computeRankChange(friends, 700, 800, 'Bạn'), null);
// A stale "me" row inside the friends list is ignored.
{
  const ch = computeRankChange([...friends, { id: ME_ID, name: 'old', minutes: 9999, hue: 0, isMe: true }], 290, 305, 'Bạn');
  assert.equal(ch.to, 3);
  assert.equal(ch.after.filter((f) => f.isMe).length, 1);
}

// Top 10.
assert.equal(isTopTen(10), true);
assert.equal(isTopTen(11), false);
assert.equal(isTopTen(1), true);
assert.equal(isTopTen(0), false);

// Visible rows: podium + the climb, same positions before and after.
assert.deepEqual(visiblePositions(13, 8, 7), [1, 2, 3, 6, 7, 8, 9]);
assert.deepEqual(visiblePositions(13, 3, 2), [1, 2, 3, 4]);
assert.deepEqual(visiblePositions(13, 13, 12), [1, 2, 3, 11, 12, 13]);
assert.deepEqual(visiblePositions(40, 30, 5), [1, 2, 3, 4, 5, 6, 7, 29, 30, 31], 'big climbs show both ends');
assert.deepEqual(withGaps([1, 2, 3, 6, 7]), [1, 2, 3, null, 6, 7]);
assert.deepEqual(withGaps([1, 2, 3, 4]), [1, 2, 3, 4]);
// Every row you passed stays visible during a small climb.
{
  const ch = computeRankChange(friends, 100, 500, 'Bạn');
  const pos = visiblePositions(ch.total, ch.from, ch.to);
  for (const f of ch.passed) assert.ok(pos.includes(rankOf(ch.after, f.id)), f.name);
  for (const f of ch.passed) assert.ok(pos.includes(rankOf(ch.before, f.id)), f.name);
}

// Demo data: deterministic per week, and demoRankChange lands exactly where asked.
{
  const a = demoFriendsSource.dailyFriends('2026-11-30');
  const b = demoFriendsSource.dailyFriends('2026-11-30');
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.map((f) => f.minutes), demoFriendsSource.dailyFriends('2026-12-07').map((f) => f.minutes));
  assert.ok(a.every((f) => f.minutes >= 20 && !f.isMe));
  for (const [from, to] of [[8, 7], [12, 6], [2, 1], [13, 1], [5, 4]]) {
    const ch = demoRankChange(from, to, 'Bạn');
    assert.ok(ch, `${from}->${to}`);
    assert.equal(ch.from, from);
    assert.equal(ch.to, to);
  }
  // Out-of-range input is clamped, never throws.
  const clamped = demoRankChange(99, 50, 'Bạn');
  assert.equal(clamped.from, 13);
  assert.equal(clamped.to, 12);
}

// Built-in rivals: ceilings #10 = 1h, #5 = 1h50, #1 (Final Boss) = 2h30, 10 minutes apart.
{
  assert.equal(RIVALS.length, 10);
  assert.equal(RIVALS[0].cap, 150);
  assert.equal(RIVALS[4].cap, 110);
  assert.equal(RIVALS[9].cap, 60);
  for (let i = 1; i < RIVALS.length; i++) {
    assert.equal(RIVALS[i - 1].cap - RIVALS[i].cap, 10, 'ceilings step 10 minutes');
    assert.ok(RIVALS[i - 1].lead > RIVALS[i].lead, 'better rivals run further ahead');
  }
  assert.match(RIVALS[0].vi, /Trùm Cuối/);
  const rankAt = (u) => rankOf(standingsWithMe(rivalStandings(u), u, 'Bạn'));
  assert.equal(rankAt(0), 11);
  assert.equal(rankAt(50), 11, 'one 50-minute session passes nobody');
  assert.equal(rankAt(60), 11, 'a tie with #10 keeps them ahead');
  assert.equal(rankAt(61), 10);
  assert.equal(rankAt(100), 7);
  assert.equal(rankAt(150), 2, 'a tie with the Final Boss keeps the boss ahead');
  assert.equal(rankAt(151), 1);
  // Rivals grow with you, never past their ceiling, and keep their order.
  for (const u of [0, 30, 55, 90, 140, 400]) {
    const list = rivalStandings(u);
    list.forEach((r, i) => {
      assert.ok(r.minutes <= RIVALS[i].cap);
      assert.ok(r.minutes >= Math.min(RIVALS[i].cap, u));
      if (i) assert.ok(list[i - 1].minutes > r.minutes, `order at ${u}`);
    });
  }
  assert.equal(rivalStandings(400)[0].minutes, 150);
  assert.equal(rivalStandings(0, 'en')[0].name, 'Final Boss');
  assert.ok(rivalStandings(0)[0].boss && !rivalStandings(0)[1].boss);

  // Second 50-minute session: 11 -> 7, passing the four bottom rivals.
  const ch = rivalRankChange(50, 100, 'Bạn');
  assert.equal(ch.from, 11);
  assert.equal(ch.to, 7);
  assert.deepEqual(ch.passed.map((f) => f.id), ['rival-apprentice', 'rival-napper', 'rival-scroller', 'rival-tomorrow']);
  assert.equal(rivalRankChange(100, 150, 'Bạn').to, 2);
  const boss = rivalRankChange(150, 200, 'Bạn');
  assert.equal(boss.to, 1);
  assert.deepEqual(boss.passed.map((f) => f.id), ['rival-boss']);
  assert.equal(rivalRankChange(10, 50, 'Bạn'), null);

  // Honest "minutes to pass": a rival keeps pace until its ceiling.
  const at100 = standingsWithMe(rivalStandings(100), 100, 'Bạn');
  const above = nextAbove(at100);
  assert.equal(above.id, 'rival-owl');
  assert.equal(minutesToPass(above, 100), 1);
  assert.equal(minutesToPass(rivalStandings(30)[9], 30), 11);
  assert.equal(minutesToPass({ id: 'x', name: 'x', minutes: 50, hue: 0 }, 20), 31);
  assert.equal(nextAbove(standingsWithMe(rivalStandings(300), 300, 'Bạn')), null);

  // Preview helper lands where asked.
  for (const [from, to] of [[11, 7], [8, 7], [2, 1], [11, 1], [4, 3]]) {
    const d = rivalDemoChange(from, to, 'Bạn');
    assert.equal(d.from, from, `${from}->${to}`);
    assert.equal(d.to, to, `${from}->${to}`);
  }
  assert.equal(rivalMinutesForRank(1), 154);
}

// Celebration tiers.
assert.equal(climbTier(1), 'boss');
assert.equal(climbTier(2), 'podium');
assert.equal(climbTier(3), 'podium');
assert.equal(climbTier(4), 'climb');
assert.equal(climbTier(10), 'climb');

// Weekly personal race (VS Yourself 7d + All-time Personal Best).
{
  const daily = {
    '2026-12-07': 45 * 60, // Yesterday: 45m
    '2026-12-06': 90 * 60, // 2 days ago: 90m
    '2026-11-15': 150 * 60, // Older all-time record: 150m
  };
  const race = buildWeeklyPersonalStandings(daily, '2026-12-08', 60, 'vi', 'Tùng');
  // 7 days (Today + 6 past days) + 1 all-time Personal Best row = 8 entries
  assert.equal(race.board.length, 8);
  assert.equal(race.board[0].boss, true);
  assert.equal(race.board[0].minutes, 150);
  assert.equal(race.board[1].minutes, 90);
  assert.equal(race.board[2].isMe, true);
  assert.equal(race.board[2].minutes, 60);
  assert.equal(race.weeklyBestMinutes, 90);
  assert.equal(race.allTimeBestMinutes, 150);

  // Tie with yesterday (45m vs 45m): yesterday stays ahead until you beat it
  const tie = buildWeeklyPersonalStandings({ '2026-12-07': 45 * 60 }, '2026-12-08', 45, 'en');
  assert.equal(tie.board[0].isMe, undefined);
  assert.equal(tie.board[1].isMe, true);
}

console.log('friends leaderboard tests passed');
