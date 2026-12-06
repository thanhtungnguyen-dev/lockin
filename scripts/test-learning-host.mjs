import assert from 'node:assert/strict';
import { appReducer, createEmptyState } from '../src/store.ts';
import { exportBackupJson, parseAndValidateBackup } from '../src/lib/backup.ts';
import { inspectHostLearningDay, parseTopicsLines } from '../src/lib/learning-host.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const today = '2026-11-26';

test('host: empty state starts with zero demo learning data', () => {
  const s = createEmptyState('vi');
  assert.equal(s.learning.goals.length, 0);
  assert.equal(s.learning.missions.length, 0);
  assert.equal(s.learning.planLinks.length, 0);
  assert.equal(s.learning.activeGoalId, null);
});

test('host: parseTopicsLines strips bullets/duplicates cleanly', () => {
  const topics = parseTopicsLines('- Bayes Rule\n1. Markov Chains\n- Bayes Rule\n  \nLikelihood Ratio');
  assert.deepEqual(topics, ['Bayes Rule', 'Markov Chains', 'Likelihood Ratio']);
});

test('host: create goal -> plan mission -> atomic Plan link -> moving Plan done does NOT auto-complete mission', () => {
  let s = createEmptyState('vi');
  s = appReducer(s, {
    type: 'LEARNING_CREATE_GOAL',
    input: {
      title: 'CPSC 329',
      outcome: 'Pass final crypto assessment',
      level: 'intermediate',
      dailyMinutes: 50,
      topicsText: 'AES Modes\nRSA Signatures\nDiffie-Hellman',
      studyNotes: 'Focus on security proofs',
      today,
    },
  });

  assert.equal(s.learning.goals.length, 1);
  const goal = s.learning.goals[0];
  assert.equal(goal.learningTopics.length, 3);
  assert.equal(s.learning.activeGoalId, goal.id);
  assert.equal(s.learning.notesByGoalId[goal.id], 'Focus on security proofs');

  s = appReducer(s, { type: 'LEARNING_PLAN_MISSION', goalId: goal.id, today });
  assert.equal(s.learning.missions.length, 1);
  const mission = s.learning.missions[0];
  assert.equal(mission.status, 'active');

  // Atomic Plan item creation + link
  s = appReducer(s, { type: 'LEARNING_CREATE_PLAN_LINK', missionId: mission.id, today });
  assert.equal(s.plan.items.length, 1);
  assert.equal(s.learning.planLinks.length, 1);
  const planItem = s.plan.items[0];
  assert.equal(s.learning.planLinks[0].planItemId, planItem.id);
  assert.equal(s.learning.planLinks[0].missionId, mission.id);

  // Idempotent second call must not create duplicate Plan items or links
  const sAgain = appReducer(s, { type: 'LEARNING_CREATE_PLAN_LINK', missionId: mission.id, today });
  assert.equal(sAgain.plan.items.length, 1);
  assert.equal(sAgain.learning.planLinks.length, 1);

  // Step toggle mirrors onto PlanItem checklist without completing mission
  const firstStep = mission.steps[0];
  s = appReducer(s, {
    type: 'LEARNING_TOGGLE_STEP',
    missionId: mission.id,
    stepId: firstStep.id,
    completed: true,
  });
  const updatedPlanItem = s.plan.items[0];
  assert.equal(updatedPlanItem.checklist.find((c) => c.id === firstStep.id)?.done, true);

  // Moving Plan card to Done MUST NOT auto-complete the mission
  s = appReducer(s, {
    type: 'PLAN_MOVE',
    id: planItem.id,
    status: 'done',
    today,
  });
  assert.equal(s.plan.items[0].status, 'done');
  assert.equal(s.learning.missions[0].status, 'active');
  const day = inspectHostLearningDay(s, today);
  assert.ok(day.planLinkIssues.some((i) => i.kind === 'card-done-before-mission'));
});

test('host: PLAN_DELETE prunes dangling planLinks automatically', () => {
  let s = createEmptyState('en');
  s = appReducer(s, {
    type: 'LEARNING_CREATE_GOAL',
    input: {
      title: 'MATH 271',
      outcome: 'Master proofs',
      level: 'beginner',
      topicsText: 'Induction\nGraph Theory',
      today,
    },
  });
  s = appReducer(s, { type: 'LEARNING_PLAN_MISSION', today });
  const missionId = s.learning.missions[0].id;
  s = appReducer(s, { type: 'LEARNING_CREATE_PLAN_LINK', missionId, today });
  const planId = s.plan.items[0].id;
  assert.equal(s.learning.planLinks.length, 1);

  s = appReducer(s, { type: 'PLAN_DELETE', id: planId });
  assert.equal(s.plan.items.length, 0);
  assert.equal(s.learning.planLinks.length, 0);
});

test('host: complete with 4-choice feedback updates mastery atomically & respects outcomes', () => {
  const outcomes = [
    { outcome: 'weak', expectedMinDelta: -10, checkWeak: true },
    { outcome: 'assisted', expectedMinDelta: 1, checkWeak: false },
    { outcome: 'success', expectedMinDelta: 5, checkWeak: false },
    { outcome: 'strong-success', expectedMinDelta: 10, checkWeak: false },
  ];

  for (const cfg of outcomes) {
    let s = createEmptyState('vi');
    s = appReducer(s, {
      type: 'LEARNING_CREATE_GOAL',
      input: {
        title: `Goal-${cfg.outcome}`,
        outcome: 'Mastery',
        level: 'intermediate',
        topicsText: 'Topic A',
        today,
      },
    });
    s = appReducer(s, { type: 'LEARNING_PLAN_MISSION', today });
    const m = s.learning.missions[0];
    s = appReducer(s, {
      type: 'LEARNING_COMPLETE_WITH_FEEDBACK',
      input: {
        missionId: m.id,
        summary: 'Practiced core concepts thoroughly.',
        outcome: cfg.outcome,
        today,
      },
    });
    const completed = s.learning.missions[0];
    assert.equal(completed.status, 'completed');
    assert.ok(completed.feedback);
    const topic = s.learning.goals[0].learningTopics[0];
    assert.equal(topic.attemptCount, 1);
    if (cfg.checkWeak) {
      assert.equal(topic.status, 'weak');
    } else {
      assert.ok(topic.mastery >= cfg.expectedMinDelta);
    }
  }
});

test('host: backup roundtrip + legacy backup import preserves existing learning cleanly', () => {
  let s = createEmptyState('vi');
  s = appReducer(s, {
    type: 'LEARNING_CREATE_GOAL',
    input: {
      title: 'CPSC 355',
      outcome: 'ARM64 Mastery',
      level: 'intermediate',
      topicsText: 'Stack Frame\nBitwise Ops',
      studyNotes: 'Use callee-saved registers x19-x28',
      today,
    },
  });

  const rawJson = exportBackupJson(s);
  const parsed = parseAndValidateBackup(rawJson);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.state.learning?.goals.length, 1);

  // Legacy backup without learning field must still parse and not crash IMPORT_STATE
  const obj = JSON.parse(rawJson);
  delete obj.state.learning;
  const legacyParsed = parseAndValidateBackup(JSON.stringify(obj));
  assert.equal(legacyParsed.ok, true);
  assert.equal(legacyParsed.state.learning, undefined);

  const restored = appReducer(s, { type: 'IMPORT_STATE', state: legacyParsed.state });
  assert.equal(restored.learning.goals.length, 1);

  // Deleting goal clears goals, missions, notes, and links
  const goalId = restored.learning.goals[0].id;
  const cleaned = appReducer(restored, { type: 'LEARNING_DELETE_GOAL', goalId });
  assert.equal(cleaned.learning.goals.length, 0);
  assert.equal(cleaned.learning.activeGoalId, null);
  assert.equal(Object.keys(cleaned.learning.notesByGoalId).length, 0);
});

console.log(`\nAll ${passed} learning-host tests passed.`);
