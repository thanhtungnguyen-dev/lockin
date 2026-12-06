import {
  acceptPortableMission,
  adjustPortableMission,
  completePortableMission,
  deferPortableMission,
  editPortableChecklist,
  planPortableMission,
  recordPortableFeedback,
  setPortableStepCompletion,
  type PortableLearningState,
} from '../domain/learning/portable-learning';
import {
  inspectLockInStudyDay,
  lockInPlanDraft,
  type LockInLearningBase,
  type LockInLearningSnapshot,
  type LockInPlanLink,
} from '../domain/learning/lockin-context';
import { quickMissionFeedback, syncLearningTopics } from '../domain/learning/learning-map';
import { studyDateKey } from '../domain/learning/study-calendar';
import type { ChecklistAction } from '../domain/learning/mission-checklist';
import type {
  DailyMission,
  GoalStatus,
  LearnerMood,
  LearningGoal,
  LearningLevel,
  LearningOutcomeQuality,
  LearningTopic,
  MissionAdjustment,
  MissionFeedback,
  WeeklyReview,
} from '../domain/learning/types';
import type { AppState, PlanChecklistItem, PlanItem } from '../types';

export type LearningState = Omit<
  PortableLearningState,
  'creditedFocus' | 'workspaceFocusBudget' | 'studyCalendar' | 'prioritizeUrgentWork'
> & {
  activeGoalId: string | null;
  planLinks: LockInPlanLink[];
  notesByGoalId: Record<string, string>;
};

export type LearningOutcomeChoice = LearningOutcomeQuality;

export interface ManualGoalInput {
  title: string;
  outcome: string;
  level: LearningLevel;
  dailyMinutes?: number;
  deadline?: string;
  topicsText: string;
  studyNotes?: string;
  prefillPlanItemId?: string;
  today: string;
}

export interface CompleteMissionWithFeedbackInput {
  missionId: string;
  summary: string;
  outcome: LearningOutcomeChoice;
  confidence?: 1 | 2 | 3 | 4 | 5;
  today: string;
}

const VALID_MOODS = new Set<LearnerMood>(['good', 'moderate', 'struggling', 'tired']);
const VALID_LEVELS = new Set<LearningLevel>(['beginner', 'intermediate', 'advanced']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function makeId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Produces an ISO timestamp whose studyDateKey matches `today` under the host calendar,
 * and is never earlier than `minTimestampMs` (e.g. mission.createdAt).
 */
export function resolveStudyTimestamp(
  today: string,
  tz: AppState['settings']['tz'],
  minTimestampMs = 0
): string {
  const nowMs = Date.now();
  const baseMs = Math.max(nowMs, minTimestampMs);
  const candidate = new Date(baseMs).toISOString();
  if (studyDateKey(candidate, tz) === today) {
    return candidate;
  }
  const [year, month, day] = today.split('-').map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return candidate;
  }
  let targetMs: number;
  if (tz.mode === 'offset') {
    targetMs = Date.UTC(year, month - 1, day, 12, 0, 0) - tz.minutes * 60_000;
  } else {
    targetMs = new Date(year, month - 1, day, 12, 0, 0).getTime();
  }
  const finalMs = Math.max(targetMs, minTimestampMs);
  return new Date(finalMs).toISOString();
}

export function createEmptyLearningState(): LearningState {
  return {
    goals: [],
    missions: [],
    mood: 'moderate',
    moodDate: null,
    weeklyReviews: [],
    activeGoalId: null,
    planLinks: [],
    notesByGoalId: {},
  };
}

export function normalizeLearningState(raw: unknown): LearningState {
  if (!isRecord(raw)) return createEmptyLearningState();
  const rawGoals = Array.isArray(raw.goals) ? (raw.goals as LearningGoal[]) : [];
  const goals: LearningGoal[] = rawGoals
    .filter((g) => isRecord(g) && typeof g.id === 'string' && typeof g.subject === 'string')
    .map((g, idx) => ({
      ...g,
      category: 'learning' as const,
      currentLevel: VALID_LEVELS.has(g.currentLevel) ? g.currentLevel : 'intermediate',
      desiredOutcome: typeof g.desiredOutcome === 'string' ? g.desiredOutcome : '',
      minutesPerDay:
        typeof g.minutesPerDay === 'number' && Number.isFinite(g.minutesPerDay)
          ? Math.max(10, Math.min(360, Math.round(g.minutesPerDay)))
          : 45,
      daysPerWeek:
        typeof g.daysPerWeek === 'number' && Number.isFinite(g.daysPerWeek)
          ? Math.max(1, Math.min(7, Math.round(g.daysPerWeek)))
          : 5,
      deadline: typeof g.deadline === 'string' ? g.deadline : '',
      referenceFiles: [],
      courseDetails: Array.isArray(g.courseDetails) ? g.courseDetails : [],
      learningTopics: syncLearningTopics(g.id, g.subject, g.learningTopics, g.courseDetails),
      status:
        g.status === 'queued' || g.status === 'completed' || g.status === 'archived'
          ? g.status
          : 'active',
      position: typeof g.position === 'number' && Number.isFinite(g.position) ? g.position : idx,
      createdAt: typeof g.createdAt === 'string' ? g.createdAt : new Date().toISOString(),
      completedAt: typeof g.completedAt === 'string' ? g.completedAt : null,
    }));

  const goalIds = new Set(goals.map((g) => g.id));
  const rawMissions = Array.isArray(raw.missions) ? (raw.missions as DailyMission[]) : [];
  const missions = rawMissions.filter(
    (m) =>
      isRecord(m) &&
      typeof m.id === 'string' &&
      typeof m.goalId === 'string' &&
      goalIds.has(m.goalId) &&
      Array.isArray(m.steps)
  );

  const missionIds = new Set(missions.map((m) => m.id));
  const rawLinks = Array.isArray(raw.planLinks) ? (raw.planLinks as LockInPlanLink[]) : [];
  const planLinks = rawLinks.filter(
    (l) =>
      isRecord(l) &&
      typeof l.planItemId === 'string' &&
      l.planItemId.length > 0 &&
      typeof l.goalId === 'string' &&
      goalIds.has(l.goalId) &&
      (l.missionId === undefined ||
        (typeof l.missionId === 'string' && missionIds.has(l.missionId)))
  );

  const notesByGoalId: Record<string, string> = {};
  if (isRecord(raw.notesByGoalId)) {
    for (const [k, v] of Object.entries(raw.notesByGoalId)) {
      if (goalIds.has(k) && typeof v === 'string') {
        notesByGoalId[k] = v;
      }
    }
  }

  const mood: LearnerMood = VALID_MOODS.has(raw.mood as LearnerMood)
    ? (raw.mood as LearnerMood)
    : 'moderate';
  const moodDate = typeof raw.moodDate === 'string' ? raw.moodDate : null;
  const weeklyReviews = Array.isArray(raw.weeklyReviews)
    ? (raw.weeklyReviews as WeeklyReview[])
    : [];

  const activeGoalId =
    typeof raw.activeGoalId === 'string' && goalIds.has(raw.activeGoalId)
      ? raw.activeGoalId
      : (goals.find((g) => g.status === 'active')?.id ?? goals[0]?.id ?? null);

  return {
    goals,
    missions,
    mood,
    moodDate,
    weeklyReviews,
    activeGoalId,
    planLinks,
    notesByGoalId,
  };
}

export function buildLockInLearningSnapshot(state: AppState): LockInLearningSnapshot {
  return {
    plan: {
      items: state.plan.items,
    },
    focus: {
      sessions: state.focus.sessions,
      daily: state.focus.daily,
      goalMinutes: state.focus.goalMinutes,
    },
    cards: state.cards.map((c) => ({
      id: c.id,
      column: c.column,
      ...(c.dueAt ? { dueAt: c.dueAt } : {}),
      ...(c.isReview ? { isReview: true } : {}),
    })),
    settings: {
      dailyReviewCap: state.settings.dailyReviewCap,
      tz: state.settings.tz,
    },
    stats: {
      reviewLog: state.stats.reviewLog,
    },
  };
}

function toLearningBase(learning: LearningState): LockInLearningBase {
  return {
    goals: learning.goals,
    missions: learning.missions,
    mood: learning.mood,
    moodDate: learning.moodDate,
    weeklyReviews: learning.weeklyReviews,
  };
}

export function inspectHostLearningDay(state: AppState, today: string) {
  const snapshot = buildLockInLearningSnapshot(state);
  return inspectLockInStudyDay(snapshot, toLearningBase(state.learning), state.learning.planLinks, today);
}

export function parseTopicsLines(rawText: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of rawText.replace(/\r\n?/g, '\n').split('\n')) {
    const cleaned = line.replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, '').trim();
    if (!cleaned) continue;
    const key = cleaned.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

export function createManualGoalTx(state: AppState, input: ManualGoalInput): AppState {
  const subject = input.title.trim();
  if (!subject) return state;

  const id = makeId('goal');
  const createdAt = resolveStudyTimestamp(input.today, state.settings.tz);
  const parsedLines = parseTopicsLines(input.topicsText);
  const initialTopics: LearningTopic[] = parsedLines.map((line, index) => ({
    id: `learning-topic:${id}:${index + 1}`,
    title: line,
    status: 'unseen',
    mastery: 0,
    lastStudiedAt: null,
    nextReviewDate: null,
    attemptCount: 0,
    successCount: 0,
    sourceReferences: [],
  }));

  const dailyMinutes =
    typeof input.dailyMinutes === 'number' && Number.isFinite(input.dailyMinutes)
      ? Math.max(15, Math.min(360, Math.round(input.dailyMinutes)))
      : 45;
  const maxPos = state.learning.goals.reduce((m, g) => Math.max(m, g.position), -1);

  const goal: LearningGoal = {
    id,
    category: 'learning',
    subject,
    currentLevel: input.level,
    desiredOutcome: input.outcome.trim() || subject,
    minutesPerDay: dailyMinutes,
    daysPerWeek: 5,
    deadline: input.deadline?.trim() ?? '',
    referenceFiles: [],
    courseDetails: [],
    learningTopics: syncLearningTopics(id, subject, initialTopics, []),
    status: 'active',
    position: maxPos + 1,
    createdAt,
    completedAt: null,
  };

  const trimmedNotes = input.studyNotes?.trim();
  const nextNotes = trimmedNotes
    ? { ...state.learning.notesByGoalId, [id]: trimmedNotes }
    : state.learning.notesByGoalId;

  let nextLinks = state.learning.planLinks;
  if (
    input.prefillPlanItemId &&
    state.plan.items.some((item) => item.id === input.prefillPlanItemId)
  ) {
    const exists = nextLinks.some((l) => l.planItemId === input.prefillPlanItemId);
    if (!exists) {
      nextLinks = [...nextLinks, { planItemId: input.prefillPlanItemId, goalId: id }];
    }
  }

  return {
    ...state,
    learning: {
      ...state.learning,
      goals: [...state.learning.goals, goal],
      activeGoalId: id,
      notesByGoalId: nextNotes,
      planLinks: nextLinks,
    },
  };
}

export function setActiveGoalTx(state: AppState, goalId: string): AppState {
  if (!state.learning.goals.some((g) => g.id === goalId)) return state;
  if (state.learning.activeGoalId === goalId) return state;
  return {
    ...state,
    learning: {
      ...state.learning,
      activeGoalId: goalId,
    },
  };
}

export function updateGoalStatusTx(
  state: AppState,
  goalId: string,
  status: GoalStatus,
  today: string
): AppState {
  const target = state.learning.goals.find((g) => g.id === goalId);
  if (!target || target.status === status) return state;
  const completedAt =
    status === 'completed' ? resolveStudyTimestamp(today, state.settings.tz) : null;
  return {
    ...state,
    learning: {
      ...state.learning,
      goals: state.learning.goals.map((g) =>
        g.id === goalId ? { ...g, status, completedAt } : g
      ),
    },
  };
}

export function updateGoalNotesTx(state: AppState, goalId: string, notes: string): AppState {
  if (!state.learning.goals.some((g) => g.id === goalId)) return state;
  const trimmed = notes.trim();
  const nextNotes = { ...state.learning.notesByGoalId };
  if (trimmed) {
    nextNotes[goalId] = notes;
  } else {
    delete nextNotes[goalId];
  }
  return {
    ...state,
    learning: {
      ...state.learning,
      notesByGoalId: nextNotes,
    },
  };
}

export function deleteGoalTx(state: AppState, goalId: string): AppState {
  if (!state.learning.goals.some((g) => g.id === goalId)) return state;
  const nextGoals = state.learning.goals.filter((g) => g.id !== goalId);
  const nextMissions = state.learning.missions.filter((m) => m.goalId !== goalId);
  const nextLinks = state.learning.planLinks.filter((l) => l.goalId !== goalId);
  const nextNotes = { ...state.learning.notesByGoalId };
  delete nextNotes[goalId];
  const nextActive =
    state.learning.activeGoalId === goalId
      ? (nextGoals.find((g) => g.status === 'active')?.id ?? nextGoals[0]?.id ?? null)
      : state.learning.activeGoalId;

  return {
    ...state,
    learning: {
      ...state.learning,
      goals: nextGoals,
      missions: nextMissions,
      planLinks: nextLinks,
      notesByGoalId: nextNotes,
      activeGoalId: nextActive,
    },
  };
}

function mergePortableIntoLearning(
  prev: LearningState,
  nextPortable: PortableLearningState
): LearningState {
  return {
    ...prev,
    goals: nextPortable.goals,
    missions: nextPortable.missions,
    mood: nextPortable.mood,
    moodDate: nextPortable.moodDate,
    weeklyReviews: nextPortable.weeklyReviews,
  };
}

export function planAndAcceptMissionTx(
  state: AppState,
  input: { goalId?: string; today: string; intent?: 'recommended' | 'extra'; mood?: LearnerMood }
): AppState {
  const goalId =
    input.goalId ??
    state.learning.activeGoalId ??
    state.learning.goals.find((g) => g.status === 'active')?.id;
  if (!goalId) return state;

  const baseState = input.mood
    ? {
        ...state,
        learning: {
          ...state.learning,
          mood: input.mood,
          moodDate: input.today,
        },
      }
    : state;

  const context = inspectHostLearningDay(baseState, input.today);
  const existingActive = context.state.missions.find(
    (m) => m.goalId === goalId && m.status === 'active'
  );
  if (existingActive) return baseState;

  const createdAt = resolveStudyTimestamp(input.today, baseState.settings.tz);
  const req = {
    goalId,
    dateKey: input.today,
    createdAt,
    intent: input.intent ?? ('recommended' as const),
  };

  let preview = planPortableMission(context.state, req);
  if (!preview && req.intent === 'recommended') {
    const extraReq = { ...req, intent: 'extra' as const };
    preview = planPortableMission(context.state, extraReq);
    if (!preview) return baseState;
    const accepted = acceptPortableMission(context.state, extraReq, preview);
    return {
      ...baseState,
      learning: mergePortableIntoLearning(baseState.learning, accepted),
    };
  }
  if (!preview) return baseState;

  const accepted = acceptPortableMission(context.state, req, preview);
  return {
    ...baseState,
    learning: mergePortableIntoLearning(baseState.learning, accepted),
  };
}

export function toggleMissionStepTx(
  state: AppState,
  missionId: string,
  stepId: string,
  completed: boolean
): AppState {
  const portableInput: PortableLearningState = {
    ...toLearningBase(state.learning),
    creditedFocus: [],
  };
  const nextPortable = setPortableStepCompletion(portableInput, missionId, stepId, completed);
  if (nextPortable === portableInput) return state;

  const nextLearning = mergePortableIntoLearning(state.learning, nextPortable);
  const mission = nextLearning.missions.find((m) => m.id === missionId);
  const step = mission?.steps.find((s) => s.id === stepId);
  const linkedPlanIds = new Set(
    nextLearning.planLinks.filter((l) => l.missionId === missionId).map((l) => l.planItemId)
  );

  if (!step || linkedPlanIds.size === 0) {
    return { ...state, learning: nextLearning };
  }

  // Mirror checklist state onto linked PlanItem(s) without altering Plan status or mission completion.
  const nextItems = state.plan.items.map((item) => {
    if (!linkedPlanIds.has(item.id) || !item.checklist) return item;
    return {
      ...item,
      checklist: item.checklist.map((c) =>
        c.id === stepId || c.text === step.title ? { ...c, done: completed } : c
      ),
    };
  });

  return {
    ...state,
    plan: { ...state.plan, items: nextItems },
    learning: nextLearning,
  };
}

export function editMissionChecklistTx(
  state: AppState,
  missionId: string,
  action: ChecklistAction
): AppState {
  const portableInput: PortableLearningState = {
    ...toLearningBase(state.learning),
    creditedFocus: [],
  };
  const nextPortable = editPortableChecklist(portableInput, missionId, action, {});
  if (nextPortable === portableInput) return state;

  const nextLearning = mergePortableIntoLearning(state.learning, nextPortable);
  const updatedMission = nextLearning.missions.find((m) => m.id === missionId);
  const linkedPlanIds = new Set(
    nextLearning.planLinks.filter((l) => l.missionId === missionId).map((l) => l.planItemId)
  );
  if (!updatedMission || linkedPlanIds.size === 0) {
    return { ...state, learning: nextLearning };
  }

  const syncedChecklist: PlanChecklistItem[] = updatedMission.steps.map((s) => ({
    id: s.id,
    text: s.title,
    done: s.completed,
  }));

  return {
    ...state,
    plan: {
      ...state.plan,
      items: state.plan.items.map((item) =>
        linkedPlanIds.has(item.id) ? { ...item, checklist: syncedChecklist } : item
      ),
    },
    learning: nextLearning,
  };
}

export function mapOutcomeChoiceToFeedback(
  outcome: LearningOutcomeChoice,
  submittedAt: string,
  confidenceOverride?: 1 | 2 | 3 | 4 | 5
): MissionFeedback {
  const base = quickMissionFeedback(outcome, submittedAt);
  return confidenceOverride ? { ...base, confidence: confidenceOverride } : base;
}

export function completeMissionWithFeedbackTx(
  state: AppState,
  input: CompleteMissionWithFeedbackInput
): AppState {
  const mission = state.learning.missions.find((m) => m.id === input.missionId);
  if (!mission || mission.status !== 'active') return state;

  const context = inspectHostLearningDay(state, input.today);
  let working: PortableLearningState = context.state;

  // Ensure every mission step is checked off inside the completion transaction when submitted cleanly.
  const preparedMission = working.missions.find((m) => m.id === input.missionId);
  if (preparedMission && !preparedMission.steps.every((s) => s.completed)) {
    for (const step of preparedMission.steps) {
      if (!step.completed) {
        working = setPortableStepCompletion(working, input.missionId, step.id, true);
      }
    }
  }

  const minMs = Math.max(0, Date.parse(mission.createdAt) || 0);
  const completedAt = resolveStudyTimestamp(input.today, state.settings.tz, minMs);

  const afterComplete = completePortableMission(working, input.missionId, {
    reflection: input.summary.trim(),
    evidenceUrl: '',
    submittedAt: completedAt,
  });

  const feedback = mapOutcomeChoiceToFeedback(input.outcome, completedAt, input.confidence);
  const afterFeedback = recordPortableFeedback(afterComplete, input.missionId, feedback);

  return {
    ...state,
    learning: mergePortableIntoLearning(state.learning, afterFeedback),
  };
}

export function deferMissionTx(state: AppState, missionId: string, today: string): AppState {
  const mission = state.learning.missions.find((m) => m.id === missionId);
  if (!mission || mission.status !== 'active') return state;

  const context = inspectHostLearningDay(state, today);
  const createdAt = resolveStudyTimestamp(
    today,
    state.settings.tz,
    Math.max(0, Date.parse(mission.createdAt) || 0)
  );
  const nextPortable = deferPortableMission(context.state, missionId, { dateKey: today, createdAt });
  if (nextPortable === context.state) return state;

  return {
    ...state,
    learning: mergePortableIntoLearning(state.learning, nextPortable),
  };
}

export function adjustMissionTx(
  state: AppState,
  missionId: string,
  adjustment: MissionAdjustment,
  today: string
): AppState {
  const mission = state.learning.missions.find((m) => m.id === missionId);
  if (!mission || mission.status !== 'active') return state;

  const context = inspectHostLearningDay(state, today);
  const createdAt = resolveStudyTimestamp(
    today,
    state.settings.tz,
    Math.max(0, Date.parse(mission.createdAt) || 0)
  );
  const nextPortable = adjustPortableMission(context.state, missionId, adjustment, {
    dateKey: today,
    createdAt,
  });
  if (nextPortable === context.state) return state;

  const nextLearning = mergePortableIntoLearning(state.learning, nextPortable);
  const replacement = nextLearning.missions.find((m) => m.replacementOf === missionId);
  if (!replacement) {
    return { ...state, learning: nextLearning };
  }

  // Re-point any active mission links cleanly to the replacement mission & refresh its checklist.
  const syncedChecklist: PlanChecklistItem[] = replacement.steps.map((s) => ({
    id: s.id,
    text: s.title,
    done: s.completed,
  }));
  const remappedPlanIds = new Set(
    nextLearning.planLinks.filter((l) => l.missionId === missionId).map((l) => l.planItemId)
  );

  return {
    ...state,
    plan: remappedPlanIds.size
      ? {
          ...state.plan,
          items: state.plan.items.map((item) =>
            remappedPlanIds.has(item.id)
              ? {
                  ...item,
                  title: replacement.title,
                  note: replacement.objective,
                  checklist: syncedChecklist,
                }
              : item
          ),
        }
      : state.plan,
    learning: {
      ...nextLearning,
      planLinks: nextLearning.planLinks.map((l) =>
        l.missionId === missionId ? { ...l, missionId: replacement.id } : l
      ),
    },
  };
}

export function createPlanLinkFromMissionTx(
  state: AppState,
  missionId: string,
  today: string
): AppState {
  const mission = state.learning.missions.find((m) => m.id === missionId);
  if (!mission || mission.status !== 'active') return state;

  // Idempotent guard: do not duplicate if a PlanItem is already linked to this mission.
  const existingLink = state.learning.planLinks.find(
    (l) => l.missionId === missionId && state.plan.items.some((p) => p.id === l.planItemId)
  );
  if (existingLink) return state;

  const draft = lockInPlanDraft(mission, today);
  const planItemId = makeId('plan-learn');
  const newItem: PlanItem = {
    id: planItemId,
    number: state.plan.nextNumber,
    title: draft.title,
    note: draft.note,
    tag: draft.tag,
    status: draft.status,
    estimate: Number.isFinite(draft.estimate) && draft.estimate > 0 ? draft.estimate : undefined,
    checklist: draft.checklist.map((c) => ({ id: c.id, text: c.text, done: c.done })),
    createdAt: draft.createdAt,
  };

  return {
    ...state,
    plan: {
      items: [newItem, ...state.plan.items],
      nextNumber: state.plan.nextNumber + 1,
    },
    learning: {
      ...state.learning,
      planLinks: [
        ...state.learning.planLinks.filter((l) => l.missionId !== missionId),
        { planItemId, goalId: mission.goalId, missionId: mission.id },
      ],
    },
  };
}

export function attachPlanItemToLearningTx(
  state: AppState,
  planItemId: string,
  goalId: string,
  missionId?: string
): AppState {
  if (!state.plan.items.some((i) => i.id === planItemId)) return state;
  if (!state.learning.goals.some((g) => g.id === goalId)) return state;
  if (missionId && state.learning.missions.find((m) => m.id === missionId)?.goalId !== goalId) {
    return state;
  }

  const nextLink: LockInPlanLink = { planItemId, goalId, ...(missionId ? { missionId } : {}) };
  const withoutExisting = state.learning.planLinks.filter((l) => l.planItemId !== planItemId);
  return {
    ...state,
    learning: {
      ...state.learning,
      planLinks: [...withoutExisting, nextLink],
    },
  };
}

export function unlinkPlanLinkTx(state: AppState, planItemId: string): AppState {
  const next = prunePlanLinksForDeletedPlanItem(state.learning, planItemId);
  if (next === state.learning) return state;
  return { ...state, learning: next };
}

export function prunePlanLinksForDeletedPlanItem(
  learning: LearningState,
  planItemId: string
): LearningState {
  const nextLinks = learning.planLinks.filter((l) => l.planItemId !== planItemId);
  if (nextLinks.length === learning.planLinks.length) return learning;
  return {
    ...learning,
    planLinks: nextLinks,
  };
}
