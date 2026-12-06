import { isRepetitionColumn } from '../columns';
import { studyDateKey } from '../domain/learning/study-calendar';
import type { DailyMission, LearningGoal } from '../domain/learning/types';
import type { AppLanguage, AppState, Card, NavView } from '../types';
import { inspectHostLearningDay } from './learning-host';

export interface EcosystemNextStep {
  kind:
    | 'resume-focus'
    | 'resume-mission'
    | 'plan-mission'
    | 'review-memory'
    | 'open-plan'
    | 'rest';
  label: string;
  detail?: string;
  targetView: NavView;
  goalId?: string;
  planItemId?: string;
}

export interface PlanLearningLinkInfo {
  goalId: string;
  goalSubject: string;
  missionId?: string;
  missionTitle?: string;
  missionStatus?: string;
}

export interface EcosystemPulse {
  nextStep: EcosystemNextStep | null;
  activeGoal: LearningGoal | null;
  activeMission: DailyMission | null;
  planLinkByPlanId: Record<string, PlanLearningLinkInfo>;
  stats: {
    activeGoals: number;
    masteredTopics: number;
    totalTopics: number;
    completedMissionsToday: number;
    completedMissionsTotal: number;
    dueMemoryCards: number;
    openPlanItems: number;
  };
}

export interface LearningCalendarDueTopic {
  goalId: string;
  goalSubject: string;
  topicTitle: string;
}

export interface LearningCalendarMap {
  completedByDay: Record<string, DailyMission[]>;
  dueTopicsByDay: Record<string, LearningCalendarDueTopic[]>;
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

/**
 * Matches an existing spaced-repetition memory card against a learning goal's topic
 * using normalized case-insensitive title checks.
 */
export function findMatchingMemoryCardForTopic(
  cards: readonly Card[],
  subject: string,
  topicTitle: string
): Card | undefined {
  const normTopic = normalizeText(topicTitle);
  if (!normTopic) return undefined;
  const normSubject = normalizeText(subject);
  const candidates = new Set<string>([normTopic]);
  if (normSubject) {
    candidates.add(`${normSubject}: ${normTopic}`);
    candidates.add(`${normSubject} - ${normTopic}`);
    candidates.add(`${normSubject} — ${normTopic}`);
  }
  return cards.find((card) => {
    const normTitle = normalizeText(card.title);
    return candidates.has(normTitle);
  });
}

/**
 * Aggregates completed Learning missions and scheduled topic review dates by YYYY-MM-DD key
 * for the unified Calendar view.
 */
export function buildLearningCalendarMap(state: AppState): LearningCalendarMap {
  const completedByDay: Record<string, DailyMission[]> = {};
  const dueTopicsByDay: Record<string, LearningCalendarDueTopic[]> = {};

  const tz = state.settings.tz;
  for (const mission of state.learning.missions) {
    if (mission.status !== 'completed') continue;
    const dayKey =
      mission.completedDay && DATE_KEY_RE.test(mission.completedDay)
        ? mission.completedDay
        : mission.completedAt
          ? studyDateKey(mission.completedAt, tz)
          : mission.date;
    if (!DATE_KEY_RE.test(dayKey)) continue;
    if (!completedByDay[dayKey]) completedByDay[dayKey] = [];
    completedByDay[dayKey].push(mission);
  }

  for (const goal of state.learning.goals) {
    if (goal.status === 'archived') continue;
    for (const topic of goal.learningTopics) {
      if (!topic.nextReviewDate || !DATE_KEY_RE.test(topic.nextReviewDate)) continue;
      if (!dueTopicsByDay[topic.nextReviewDate]) dueTopicsByDay[topic.nextReviewDate] = [];
      dueTopicsByDay[topic.nextReviewDate].push({
        goalId: goal.id,
        goalSubject: goal.subject,
        topicTitle: topic.title,
      });
    }
  }

  return { completedByDay, dueTopicsByDay };
}

/**
 * Builds the cross-app Ecosystem Pulse connecting Focus, Learning, Plan, and Memory.
 * Returns `nextStep: null` on a completely empty fresh workspace so empty launch stays calm.
 */
export function buildEcosystemPulse(
  state: AppState,
  todayKey: string,
  language: AppLanguage
): EcosystemPulse {
  const en = language === 'en';
  const dayReport = inspectHostLearningDay(state, todayKey);
  const { goals, missions, planLinks, activeGoalId } = state.learning;

  const goalById = new Map(goals.map((g) => [g.id, g]));
  const missionById = new Map(missions.map((m) => [m.id, m]));

  const planLinkByPlanId: Record<string, PlanLearningLinkInfo> = {};
  for (const link of planLinks) {
    const goal = goalById.get(link.goalId);
    if (!goal) continue;
    const mission = link.missionId ? missionById.get(link.missionId) : undefined;
    planLinkByPlanId[link.planItemId] = {
      goalId: goal.id,
      goalSubject: goal.subject,
      ...(mission
        ? {
            missionId: mission.id,
            missionTitle: mission.title,
            missionStatus: mission.status,
          }
        : {}),
    };
  }

  const activeGoal =
    goals.find((g) => g.id === activeGoalId) ??
    goals.find((g) => g.status === 'active') ??
    null;

  const activeMission =
    (activeGoal
      ? missions.find((m) => m.goalId === activeGoal.id && m.status === 'active')
      : undefined) ??
    missions.find((m) => m.status === 'active') ??
    null;

  const activeGoals = goals.filter((g) => g.status === 'active').length;
  let masteredTopics = 0;
  let totalTopics = 0;
  for (const goal of goals) {
    totalTopics += goal.learningTopics.length;
    for (const topic of goal.learningTopics) {
      if (topic.status === 'mastered' || topic.status === 'comfortable') {
        masteredTopics += 1;
      }
    }
  }

  const tz = state.settings.tz;
  let completedMissionsToday = 0;
  let completedMissionsTotal = 0;
  for (const m of missions) {
    if (m.status !== 'completed') continue;
    completedMissionsTotal += 1;
    const dayKey =
      m.completedDay && DATE_KEY_RE.test(m.completedDay)
        ? m.completedDay
        : m.completedAt
          ? studyDateKey(m.completedAt, tz)
          : m.date;
    if (dayKey === todayKey) {
      completedMissionsToday += 1;
    }
  }

  const dueMemoryCards = state.cards.filter(
    (c) =>
      c.column === 'today' ||
      (isRepetitionColumn(c.column) && c.dueAt !== undefined && c.dueAt <= todayKey)
  ).length;

  const openPlans = state.plan.items.filter((i) => i.status !== 'done');
  const openPlanItems = openPlans.length;

  const openFocus = state.focus.sessions.find(
    (s) => s.status === 'active' || s.status === 'paused' || s.status === 'break-offer'
  );

  const isFreshEmpty =
    state.cards.length === 0 &&
    state.plan.items.length === 0 &&
    goals.length === 0 &&
    !openFocus;

  let nextStep: EcosystemNextStep | null = null;

  if (!isFreshEmpty) {
    if (openFocus) {
      const linkedTask = openFocus.taskId
        ? state.plan.items.find((p) => p.id === openFocus.taskId)
        : undefined;
      nextStep = {
        kind: 'resume-focus',
        label: en ? 'Return to Focus Room' : 'Quay lại phòng Focus',
        detail:
          linkedTask?.title ??
          (openFocus.phase === 'break'
            ? en
              ? 'Break timer running'
              : 'Đang trong giờ nghỉ'
            : en
              ? 'Focus session active'
              : 'Phiên tập trung đang chạy'),
        targetView: 'focus',
        planItemId: linkedTask?.id,
      };
    } else if (activeMission) {
      const doneCount = activeMission.steps.filter((s) => s.completed).length;
      nextStep = {
        kind: 'resume-mission',
        label: en ? 'Continue mission' : 'Tiếp tục nhiệm vụ',
        detail: `${activeMission.title} (${doneCount}/${activeMission.steps.length})`,
        targetView: 'learning',
        goalId: activeMission.goalId,
      };
    } else if (activeGoal && activeGoal.status === 'active' && dayReport.plan.nextAction !== 'rest') {
      nextStep = {
        kind: 'plan-mission',
        label: en ? 'Plan today’s mission' : 'Lập nhiệm vụ hôm nay',
        detail: dayReport.plan.recommendation?.topicTitle ?? activeGoal.subject,
        targetView: 'learning',
        goalId: activeGoal.id,
      };
    } else if (dueMemoryCards > 0) {
      nextStep = {
        kind: 'review-memory',
        label: en ? `Review ${dueMemoryCards} due cards` : `Ôn ${dueMemoryCards} thẻ đến hạn`,
        detail: en ? 'Spaced repetition ready' : 'Lặp lại ngắt quãng sẵn sàng',
        targetView: 'board',
      };
    } else if (openPlanItems > 0) {
      const priorityPick =
        openPlans.find((i) => i.status === 'in_progress') ??
        openPlans.find((i) => i.status === 'ready') ??
        openPlans[0];
      nextStep = {
        kind: 'open-plan',
        label: en ? 'Focus next plan item' : 'Bắt đầu việc trong Plan',
        detail: priorityPick.title,
        targetView: 'board',
        planItemId: priorityPick.id,
      };
    } else {
      nextStep = {
        kind: 'rest',
        label: en ? 'All caught up today' : 'Hôm nay đã hoàn tất',
        detail:
          completedMissionsToday > 0
            ? en
              ? `${completedMissionsToday} mission completed today`
              : `Đã xong ${completedMissionsToday} nhiệm vụ hôm nay`
            : undefined,
        targetView: goals.length > 0 ? 'learning' : 'board',
      };
    }
  }

  return {
    nextStep,
    activeGoal,
    activeMission,
    planLinkByPlanId,
    stats: {
      activeGoals,
      masteredTopics,
      totalTopics,
      completedMissionsToday,
      completedMissionsTotal,
      dueMemoryCards,
      openPlanItems,
    },
  };
}
