import assert from 'node:assert/strict';
import {
  LEARNING_ENGINE_CONTRACT,
  acceptPortableMission,
  adjustPortableMission,
  completePortableMission,
  deferPortableMission,
  editPortableChecklist,
  inspectLearningPlan,
  planPortableMission,
  recordPortableFeedback,
  setPortableStepCompletion,
} from '../src/domain/learning/portable-learning.ts';
import {
  inspectLockInStudyDay,
  lockInPlanDraft,
  readLockInLearningContext,
} from '../src/domain/learning/lockin-context.ts';
import { syncLearningTopics } from '../src/domain/learning/learning-map.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const today = '2026-11-26';
const createdAt = '2026-11-26T12:00:00.000Z';

function makeGoal(id = 'goal-1', subject = 'Probability & Inference') {
  const topics = syncLearningTopics(
    id,
    subject,
    [
      {
        id: `learning-topic:${id}:1`,
        title: 'Bayes Theorem',
        status: 'unseen',
        mastery: 0,
        lastStudiedAt: null,
        nextReviewDate: null,
        attemptCount: 0,
        successCount: 0,
        sourceReferences: [],
      },
      {
        id: `learning-topic:${id}:2`,
        title: 'Maximum Likelihood',
        status: 'unseen',
        mastery: 0,
        lastStudiedAt: null,
        nextReviewDate: null,
        attemptCount: 0,
        successCount: 0,
        sourceReferences: [],
      },
    ],
    []
  );
  return {
    id,
    category: 'learning',
    subject,
    currentLevel: 'intermediate',
    desiredOutcome: 'Solve inference problems independently',
    minutesPerDay: 45,
    daysPerWeek: 5,
    deadline: '',
    referenceFiles: [],
    courseDetails: [],
    learningTopics: topics,
    status: 'active',
    position: 0,
    createdAt,
    completedAt: null,
  };
}

function makePortableState(goals = [makeGoal()]) {
  return {
    goals,
    missions: [],
    mood: 'moderate',
    moodDate: today,
    weeklyReviews: [],
    creditedFocus: [],
    studyCalendar: { mode: 'offset', minutes: 0 },
  };
}

test('portable: empty state inspects cleanly as rest', () => {
  const report = inspectLearningPlan(makePortableState([]), today);
  assert.equal(report.contractVersion, LEARNING_ENGINE_CONTRACT);
  assert.equal(report.nextAction, 'rest');
  assert.deepEqual(report.activeMissionIds, []);
});

test('portable: plan -> accept is deterministic and idempotent', () => {
  const base = makePortableState();
  const req = { goalId: 'goal-1', dateKey: today, createdAt, intent: 'recommended' };
  const preview = planPortableMission(base, req);
  assert.ok(preview);
  assert.equal(preview.rewardEligible, false);
  assert.equal(preview.evidencePolicy, 'optional');
  assert.ok(preview.steps.length >= 2);

  const accepted = acceptPortableMission(base, req, preview);
  assert.equal(accepted.missions.length, 1);
  const retried = acceptPortableMission(accepted, req, preview);
  assert.equal(retried, accepted);
});

test('portable: checklist edit, step completion, completion & feedback update mastery', () => {
  const base = makePortableState();
  const req = { goalId: 'goal-1', dateKey: today, createdAt, intent: 'recommended' };
  const preview = planPortableMission(base, req);
  let st = acceptPortableMission(base, req, preview);
  const missionId = preview.id;

  const customStepId = `${missionId}:custom:1`;
  st = editPortableChecklist(st, missionId, {
    type: 'add',
    id: customStepId,
    title: 'Solve 2 Bayes numerical problems',
    instruction: 'Without notes',
    minutes: 10,
  });
  let active = st.missions.find((m) => m.id === missionId);
  assert.ok(active.steps.some((s) => s.id === customStepId));

  // Complete before all steps -> must throw
  assert.throws(() =>
    completePortableMission(st, missionId, {
      reflection: 'Started',
      evidenceUrl: '',
      submittedAt: '2026-11-26T13:00:00.000Z',
    })
  );

  for (const step of active.steps) {
    st = setPortableStepCompletion(st, missionId, step.id, true);
  }
  st = completePortableMission(st, missionId, {
    reflection: 'Solved 2 Bayes theorem problems without notes.',
    evidenceUrl: '',
    submittedAt: '2026-11-26T13:00:00.000Z',
  });
  st = recordPortableFeedback(st, missionId, {
    difficulty: 'too-easy',
    confidence: 5,
    reasons: ['independent'],
    submittedAt: '2026-11-26T13:05:00.000Z',
  });

  const updatedMission = st.missions.find((m) => m.id === missionId);
  assert.equal(updatedMission.status, 'completed');
  assert.equal(updatedMission.completedDay, today);
  const topic = st.goals[0].learningTopics.find((t) => t.id === updatedMission.topicId);
  assert.ok(topic.mastery > 0);
  assert.equal(topic.attemptCount, 1);
  assert.ok(topic.nextReviewDate);
});

test('portable: defer marks abandoned/skipped without completion mastery', () => {
  const base = makePortableState();
  const req = { goalId: 'goal-1', dateKey: today, createdAt, intent: 'recommended' };
  const preview = planPortableMission(base, req);
  const st = acceptPortableMission(base, req, preview);
  const deferred = deferPortableMission(st, preview.id, {
    dateKey: today,
    createdAt: '2026-11-26T14:00:00.000Z',
  });
  const m = deferred.missions.find((x) => x.id === preview.id);
  assert.equal(m.status, 'abandoned');
  assert.equal(m.carryoverDecision, 'skipped');
  assert.equal(m.deferredDay, today);
  assert.equal(deferred.goals[0].learningTopics[0].attemptCount, 0);
});

test('portable: adjust less-time replaces untouched mission, blocked after progress starts', () => {
  const base = makePortableState();
  const req = { goalId: 'goal-1', dateKey: today, createdAt, intent: 'recommended' };
  const preview = planPortableMission(base, req);
  const st = acceptPortableMission(base, req, preview);
  const adjusted = adjustPortableMission(st, preview.id, 'less-time', {
    dateKey: today,
    createdAt: '2026-11-26T12:15:00.000Z',
  });
  assert.equal(adjusted.missions.length, 2);
  const replacement = adjusted.missions.find((m) => m.replacementOf === preview.id);
  assert.ok(replacement);
  assert.equal(replacement.status, 'active');

  // Completing a step blocks further adjustment
  const progressed = setPortableStepCompletion(adjusted, replacement.id, replacement.steps[0].id, true);
  const noop = adjustPortableMission(progressed, replacement.id, 'more-challenge', {
    dateKey: today,
    createdAt: '2026-11-26T12:20:00.000Z',
  });
  assert.equal(noop, progressed);
});

test('lockin-context: reads Focus credit accurately and detects card-done-before-mission', () => {
  const base = makePortableState();
  const req = { goalId: 'goal-1', dateKey: today, createdAt, intent: 'recommended' };
  const preview = planPortableMission(base, req);
  const st = acceptPortableMission(base, req, preview);
  const draft = lockInPlanDraft(preview, today);
  assert.equal(draft.status, 'ready');
  assert.equal(draft.checklist.length, preview.steps.length);

  const snapshot = {
    plan: {
      items: [
        {
          id: 'plan-1',
          number: 1,
          ...draft,
          status: 'done',
          doneAt: today,
        },
      ],
    },
    focus: {
      sessions: [
        {
          id: 'sess-1',
          phase: 'focus',
          status: 'done',
          taskId: 'plan-1',
          creditedSec: 1500,
          completedFocusDay: today,
        },
      ],
      daily: { [today]: 1500 },
      goalMinutes: 180,
    },
    cards: [],
    settings: { dailyReviewCap: 30, tz: { mode: 'offset', minutes: 0 } },
    stats: { reviewLog: {} },
  };
  const ctx = readLockInLearningContext(
    snapshot,
    st,
    [{ planItemId: 'plan-1', goalId: 'goal-1', missionId: preview.id }],
    today
  );
  assert.equal(ctx.state.creditedFocus.length, 1);
  assert.equal(ctx.state.creditedFocus[0].creditedSeconds, 1500);
  assert.equal(ctx.diagnostics.attributedSecondsToday, 1500);
  assert.ok(
    ctx.planLinkIssues.some(
      (i) => i.planItemId === 'plan-1' && i.kind === 'card-done-before-mission'
    )
  );

  const day = inspectLockInStudyDay(
    snapshot,
    st,
    [{ planItemId: 'plan-1', goalId: 'goal-1', missionId: preview.id }],
    today
  );
  assert.equal(day.action.kind, 'resume-mission');
});

console.log(`\nAll ${passed} learning-engine tests passed.`);
