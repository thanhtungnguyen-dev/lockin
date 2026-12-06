import assert from 'node:assert/strict';
import {
  buildEcosystemPulse,
  buildLearningCalendarMap,
  findMatchingMemoryCardForTopic,
} from '../src/lib/ecosystem.ts';
import { appReducer, createEmptyState, createSeedState } from '../src/store.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const today = '2026-12-02';

test('ecosystem: fresh empty workspace returns nextStep: null so empty launch stays calm', () => {
  const empty = createEmptyState(today, 'vi');
  const pulse = buildEcosystemPulse(empty, today, 'vi');
  assert.equal(pulse.nextStep, null);
  assert.equal(pulse.activeGoal, null);
  assert.equal(pulse.activeMission, null);
  assert.deepEqual(pulse.planLinkByPlanId, {});
  assert.deepEqual(pulse.stats, {
    activeGoals: 0,
    masteredTopics: 0,
    totalTopics: 0,
    completedMissionsToday: 0,
    completedMissionsTotal: 0,
    dueMemoryCards: 0,
    openPlanItems: 0,
  });
});

test('ecosystem: active focus session takes top priority as resume-focus', () => {
  let state = createEmptyState(today, 'en');
  state = appReducer(state, {
    type: 'FOCUS_START',
    preset: '25/5',
    now: Date.parse('2026-12-02T10:00:00Z'),
  });
  const pulse = buildEcosystemPulse(state, today, 'en');
  assert.equal(pulse.nextStep?.kind, 'resume-focus');
  assert.equal(pulse.nextStep?.targetView, 'focus');
});

test('ecosystem: learning goal -> plan mission -> resume mission -> plan link -> single authority invariant', () => {
  let state = createEmptyState(today, 'vi');
  state = appReducer(state, {
    type: 'LEARNING_CREATE_GOAL',
    input: {
      title: 'Linear Algebra',
      outcome: 'Master eigenvalues and SVD',
      level: 'intermediate',
      dailyMinutes: 45,
      topicsText: 'Vector Spaces\nEigenvalues\nSVD',
      today,
    },
  });

  // Goal created, no mission yet -> plan-mission
  const pulseBeforeMission = buildEcosystemPulse(state, today, 'vi');
  assert.equal(pulseBeforeMission.nextStep?.kind, 'plan-mission');
  assert.equal(pulseBeforeMission.nextStep?.targetView, 'learning');
  assert.equal(pulseBeforeMission.stats.activeGoals, 1);
  assert.equal(pulseBeforeMission.stats.totalTopics, 3);
  assert.equal(pulseBeforeMission.stats.masteredTopics, 0);

  // Plan mission -> resume-mission
  const goalId = state.learning.goals[0].id;
  state = appReducer(state, { type: 'LEARNING_PLAN_MISSION', goalId, today });
  const mission = state.learning.missions[0];
  assert.ok(mission && mission.status === 'active');

  const pulseWithMission = buildEcosystemPulse(state, today, 'vi');
  assert.equal(pulseWithMission.nextStep?.kind, 'resume-mission');
  assert.equal(pulseWithMission.activeMission?.id, mission.id);

  // Send mission to Plan board -> planLinkByPlanId populated
  state = appReducer(state, {
    type: 'LEARNING_CREATE_PLAN_LINK',
    missionId: mission.id,
    today,
  });
  const linkedPlan = state.plan.items[0];
  const pulseLinked = buildEcosystemPulse(state, today, 'vi');
  assert.equal(pulseLinked.planLinkByPlanId[linkedPlan.id]?.goalId, goalId);
  assert.equal(pulseLinked.planLinkByPlanId[linkedPlan.id]?.goalSubject, 'Linear Algebra');
  assert.equal(pulseLinked.planLinkByPlanId[linkedPlan.id]?.missionId, mission.id);

  // Single-authority invariant: moving linked PlanItem to 'done' NEVER auto-completes the mission
  state = appReducer(state, {
    type: 'PLAN_MOVE',
    id: linkedPlan.id,
    status: 'done',
    today,
  });
  assert.equal(state.plan.items.find((p) => p.id === linkedPlan.id)?.status, 'done');
  assert.equal(
    state.learning.missions.find((m) => m.id === mission.id)?.status,
    'active',
    'Moving PlanItem to done must NEVER auto-complete a Learning mission'
  );
});

test('ecosystem: due memory cards and open plan items surface when no active learning mission', () => {
  let state = createEmptyState(today, 'en');
  state = appReducer(state, {
    type: 'ADD_CARD',
    title: 'Bayes Theorem',
    column: 'today',
    today,
  });
  const pulseMem = buildEcosystemPulse(state, today, 'en');
  assert.equal(pulseMem.nextStep?.kind, 'review-memory');
  assert.equal(pulseMem.stats.dueMemoryCards, 1);

  let planOnly = createEmptyState(today, 'en');
  planOnly = appReducer(planOnly, {
    type: 'PLAN_ADD',
    title: 'Draft report',
    status: 'in_progress',
    today,
  });
  const pulsePlan = buildEcosystemPulse(planOnly, today, 'en');
  assert.equal(pulsePlan.nextStep?.kind, 'open-plan');
  assert.equal(pulsePlan.nextStep?.planItemId, planOnly.plan.items[0].id);
  assert.equal(pulsePlan.stats.openPlanItems, 1);
});

test('ecosystem: buildLearningCalendarMap indexes completed missions and scheduled due topics by day', () => {
  let state = createEmptyState(today, 'vi');
  state = appReducer(state, {
    type: 'LEARNING_CREATE_GOAL',
    input: {
      title: 'Statistics',
      outcome: 'Pass midterms',
      level: 'beginner',
      topicsText: 'Distributions\nHypothesis Testing',
      today,
    },
  });
  const goalId = state.learning.goals[0].id;
  state = appReducer(state, { type: 'LEARNING_PLAN_MISSION', goalId, today });
  const missionId = state.learning.missions[0].id;
  state = appReducer(state, {
    type: 'LEARNING_COMPLETE_WITH_FEEDBACK',
    input: {
      missionId,
      summary: 'Worked 5 problems',
      outcome: 'success',
      today,
    },
  });

  const calMap = buildLearningCalendarMap(state);
  assert.equal(calMap.completedByDay[today]?.length, 1);
  assert.equal(calMap.completedByDay[today][0].id, missionId);

  const dueDays = Object.keys(calMap.dueTopicsByDay);
  assert.ok(dueDays.length >= 1, 'Expected at least one scheduled topic review date');
  const firstDue = calMap.dueTopicsByDay[dueDays[0]][0];
  assert.equal(firstDue.goalId, goalId);
  assert.equal(firstDue.goalSubject, 'Statistics');
});

test('ecosystem: findMatchingMemoryCardForTopic matches case-insensitively across plain and subject-prefixed titles', () => {
  const seed = createSeedState(today, 'en');
  const cards = [
    { ...seed.cards[0], id: 'c1', title: 'Eigenvalues' },
    { ...seed.cards[0], id: 'c2', title: 'Linear Algebra:   SVD  ' },
    { ...seed.cards[0], id: 'c3', title: 'Calculus — Chain Rule' },
  ];

  assert.equal(findMatchingMemoryCardForTopic(cards, 'Linear Algebra', 'eigenvalues')?.id, 'c1');
  assert.equal(findMatchingMemoryCardForTopic(cards, 'Linear Algebra', 'svd')?.id, 'c2');
  assert.equal(findMatchingMemoryCardForTopic(cards, 'Calculus', 'Chain Rule')?.id, 'c3');
  assert.equal(findMatchingMemoryCardForTopic(cards, 'Physics', 'Entropy'), undefined);
});

console.log(`\nAll ${passed} ecosystem tests passed!`);
