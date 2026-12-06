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
} from '../src/lib/friends-leaderboard.ts';
import { FEATURES, isFeatureOn } from '../src/lib/features.ts';

const friends = [
  { id: 'a', name: 'An', minutes: 600, hue: 10 },
  { id: 'b', name: 'Bình', minutes: 420, hue: 40 },
  { id: 'c', name: 'Chi', minutes: 300, hue: 80 },
  { id: 'd', name: 'Dũng', minutes: 120, hue: 120 },
];

// The feature ships hidden.
assert.equal(FEATURES.friendsLeaderboard, false);
assert.equal(isFeatureOn('friendsLeaderboard'), false, 'no dev override outside vite dev');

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
  const a = demoFriendsSource.weeklyFriends('2026-11-30');
  const b = demoFriendsSource.weeklyFriends('2026-11-30');
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.map((f) => f.minutes), demoFriendsSource.weeklyFriends('2026-12-07').map((f) => f.minutes));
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

console.log('friends leaderboard tests passed');
