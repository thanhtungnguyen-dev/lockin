import assert from "node:assert/strict";
import {
  freshRewards,
  readRewards,
  award,
  openChest,
  acquire,
  emptyDay,
  settleDay,
  findItem,
  weekStart,
} from "../src/lib/collection.ts";
import { createEmptyState, appReducer } from "../src/store.ts";

const today = "2026-12-03";
const fresh = freshRewards();
let r = fresh;
for (let n = 1; n <= 10; n++) {
  const before = r;
  r = award(r, today, "correct");
  if (n === 2) assert.equal(r.xp - before.xp, 15);
  if (n === 5) assert.deepEqual([r.chain, r.fever, r.lastXP], [5, true, 60]);
}
r = award(award(r, today, "focus", 15), today, "focus", 15);
assert.equal(r.days[today].quest, true);
assert.equal(r.chests, 3);
assert.equal(award(r, today, "focus", 15).chests, 4);
assert.equal(award(r, today, "miss").chain, 0);
assert.equal(award(fresh, today, "focus", 45).fever, true);
assert.equal(award(r, today, "focus", 45, true).fever, false);
let loot = { ...fresh, chests: 6 };
for (let n = 0; n < 4; n++) loot = openChest(loot, 0.99, 0.1);
assert.equal(loot.pity, 4);
assert.ok(loot.duplicate > 0);
loot = openChest(loot, 0.99, 0.1);
assert.equal(findItem(loot.lastDrop).rarity, "Epic");
assert.equal(loot.pity, 0);
assert.equal(findItem(openChest(loot, 0.01, 0.1).lastDrop).rarity, "Legendary");
assert.equal(openChest(fresh, 0, 0), fresh);
assert.equal(openChest(loot, NaN, 0.1), loot);
const shield = acquire({ ...fresh, gems: 75 }, "freeze", today);
const settled = settleDay(shield, today, (d) => d === "2026-12-01");
assert.deepEqual([settled.freezes, settled.frozen], [0, ["2026-12-02"]]);
assert.equal(
  settleDay(settled, today, (d) => d === "2026-12-01"),
  settled,
);
assert.equal(weekStart(today), "2026-11-30");
const weekly = settleDay(
  { ...fresh, days: { "2026-11-26": { ...emptyDay(), xp: 20 } } },
  today,
  () => false,
);
assert.equal(weekly.gems, 40);
assert.equal(settleDay(weekly, today, () => false).gems, 40);
const boosted = award(
  acquire({ ...fresh, gems: 40 }, "boost", today),
  today,
  "correct",
);
assert.deepEqual([boosted.lastXP, boosted.boosts], [20, 0]);
const cosmetic = acquire({ ...fresh, gems: 450 }, "cyber", today);
assert.deepEqual(readRewards(JSON.parse(JSON.stringify(cosmetic))), cosmetic);
assert.deepEqual(readRewards(undefined), fresh);
const start = Date.UTC(2026, 11, 3, 17);
const finish = { type: "FOCUS_TICK_END", now: start + 5 * 60000, today };
function fiveMinutes(camera, exam = false) {
  const state = createEmptyState("en");
  state.settings.focusGuardEnabled = camera;
  state.rewards = { ...fresh, exam };
  const running = appReducer(state, {
    type: "FOCUS_START",
    preset: "25/5",
    now: start,
    quickFive: true,
  });
  assert.equal(running.focus.sessions[0].focusMinutes, 5);
  const completed = appReducer(running, finish);
  assert.equal(appReducer(completed, finish), completed);
  return completed;
}
const completed = fiveMinutes(false);
assert.equal(completed.rewards.chests, 1);
assert.deepEqual(completed.rewards, fiveMinutes(true).rewards);
assert.equal(completed.rewards.xp, fiveMinutes(false, true).rewards.xp);
const action = { type: "COLLECTION_OPEN", expected: 0, roll: 0.99, pick: 0.1 };
const opened = appReducer(completed, action);
assert.equal(appReducer(opened, action), opened);
console.log(
  "Collection rewards, camera parity, Exam, idempotency, quests, pity, boosts, freeze, rival and save migration passed",
);

const { exportBackupJson, parseAndValidateBackup } = await import("../src/lib/backup.ts");
const { createSeedState } = await import("../src/store.ts");
const legacy = createSeedState(today, "vi");
delete legacy.rewards;
legacy.focus.daily[today] = 1617;
const restored = parseAndValidateBackup(exportBackupJson(legacy));
assert.equal(restored.ok, true);
const migrated = appReducer(createEmptyState("en"), {type: "IMPORT_STATE", state: restored.state});
assert.deepEqual(migrated.cards, legacy.cards);
assert.deepEqual(migrated.focus.daily, legacy.focus.daily);
assert.equal(migrated.settings.language, "vi");
assert.deepEqual(migrated.rewards, fresh);
const current = {...migrated, rewards: opened.rewards};
const roundTrip = parseAndValidateBackup(exportBackupJson(current));
assert.equal(roundTrip.ok, true);
assert.deepEqual(roundTrip.state.rewards, current.rewards);
console.log("Legacy study history and current wallet survive backup export and import");
