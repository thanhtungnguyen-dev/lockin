import { memo, useEffect, useMemo, useRef, useState, type Dispatch } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  ExternalLink,
  FileText,
  GraduationCap,
  Kanban,
  Link2Off,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatDuration, formatShortDate, getStrings, type AppLanguage } from '../lib/i18n';
import { findMatchingMemoryCardForTopic } from '../lib/ecosystem';
import {
  inspectHostLearningDay,
  type LearningOutcomeChoice,
  type ManualGoalInput,
} from '../lib/learning-host';
import { getPlanColumnText } from '../lib/plan';
import { playStepSpark } from '../lib/sound';
import '../styles/ui-harmony.css';
import type { AppAction } from '../store';
import type { AppState, PlanItem } from '../types';
import { LearningGoalForm } from './LearningGoalForm';

export interface LearningViewProps {
  state: AppState;
  todayKey: string;
  language: AppLanguage;
  dispatch: Dispatch<AppAction>;
  onStartFocus: (planItem?: PlanItem) => void;
  onJumpToPlan: () => void;
  onToast: (text: string, hue: number) => void;
  initialPrefillPlanId?: string;
  onClearPrefillPlan?: () => void;
  onCreateMemoryCard?: (subject: string, topicTitle: string, note?: string) => void;
}

const OUTCOME_OPTIONS: readonly LearningOutcomeChoice[] = [
  'weak',
  'assisted',
  'success',
  'strong-success',
];

function LearningViewImpl({
  state,
  todayKey,
  language,
  dispatch,
  onStartFocus,
  onJumpToPlan,
  onToast,
  initialPrefillPlanId,
  onClearPrefillPlan,
  onCreateMemoryCard,
}: LearningViewProps) {
  const s = getStrings(language);
  const L = s.learning;

  const [goalFormOpen, setGoalFormOpen] = useState(false);
  const [prefillPlanId, setPrefillPlanId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [newStepTitle, setNewStepTitle] = useState('');
  const [completeDrawerOpen, setCompleteDrawerOpen] = useState(false);
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [selectedOutcome, setSelectedOutcome] = useState<LearningOutcomeChoice>('success');
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [sparkingStepId, setSparkingStepId] = useState<string | null>(null);
  const [masteredFlash, setMasteredFlash] = useState(false);
  const sparkTimerRef = useRef<number | null>(null);
  const masteredTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (sparkTimerRef.current !== null) window.clearTimeout(sparkTimerRef.current);
      if (masteredTimerRef.current !== null) window.clearTimeout(masteredTimerRef.current);
    };
  }, []);

  const dayReport = useMemo(() => inspectHostLearningDay(state, todayKey), [state, todayKey]);
  const { goals, missions, planLinks, notesByGoalId, activeGoalId } = state.learning;

  const activeGoal = useMemo(
    () =>
      goals.find((g) => g.id === activeGoalId) ??
      goals.find((g) => g.status === 'active') ??
      goals[0] ??
      null,
    [goals, activeGoalId]
  );

  const [notesDraft, setNotesDraft] = useState('');
  useEffect(() => {
    setNotesDraft(activeGoal ? (notesByGoalId[activeGoal.id] ?? '') : '');
    setConfirmDeleteId(null);
    setCompleteDrawerOpen(false);
    setEvidenceSummary('');
    setSelectedOutcome('success');
  }, [activeGoal, notesByGoalId]);

  const activeMission = useMemo(
    () =>
      activeGoal
        ? missions.find((m) => m.goalId === activeGoal.id && m.status === 'active') ?? null
        : null,
    [missions, activeGoal]
  );

  const linkedPlanItem = useMemo(() => {
    if (!activeMission) return undefined;
    const link = planLinks.find((l) => l.missionId === activeMission.id);
    if (!link) return undefined;
    return state.plan.items.find((p) => p.id === link.planItemId);
  }, [activeMission, planLinks, state.plan.items]);

  const unlinkedOpenPlanItems = useMemo(() => {
    const linkedIds = new Set(planLinks.map((l) => l.planItemId));
    return state.plan.items.filter((item) => item.status !== 'done' && !linkedIds.has(item.id));
  }, [state.plan.items, planLinks]);

  const focusTodaySec = state.focus.daily[todayKey] ?? 0;

  const openGoalModal = (planItemId = '') => {
    setPrefillPlanId(planItemId);
    setGoalFormOpen(true);
  };

  const handleCreateGoal = (input: ManualGoalInput) => {
    dispatch({ type: 'LEARNING_CREATE_GOAL', input });
    onToast(
      language === 'en' ? `Created study goal: ${input.title}` : `Đã tạo mục tiêu: ${input.title}`,
      145
    );
  };

  const handleAddStep = () => {
    if (!activeMission) return;
    const clean = newStepTitle.trim();
    if (!clean) return;
    const stepId = `${activeMission.id}:custom:${Date.now().toString(36)}`;
    dispatch({
      type: 'LEARNING_EDIT_CHECKLIST',
      missionId: activeMission.id,
      action: {
        type: 'add',
        id: stepId,
        title: clean,
        instruction: clean,
        minutes: 10,
      },
    });
    setNewStepTitle('');
  };

  const handleCompleteSubmit = () => {
    if (!activeMission) return;
    const outcome = selectedOutcome;
    dispatch({
      type: 'LEARNING_COMPLETE_WITH_FEEDBACK',
      input: {
        missionId: activeMission.id,
        summary: evidenceSummary.trim(),
        outcome,
        today: todayKey,
      },
    });
    if (outcome === 'strong-success') {
      if (masteredTimerRef.current !== null) window.clearTimeout(masteredTimerRef.current);
      setMasteredFlash(true);
      masteredTimerRef.current = window.setTimeout(() => {
        setMasteredFlash(false);
        masteredTimerRef.current = null;
      }, 700);
    }
    setCompleteDrawerOpen(false);
    setEvidenceSummary('');
    onToast(
      language === 'en'
        ? `Mission completed (${L.outcomes[outcome].label})`
        : `Đã hoàn thành nhiệm vụ (${L.outcomes[outcome].label})`,
      145
    );
  };

  const totalSteps = activeMission?.steps.length ?? 0;
  const doneSteps = activeMission?.steps.filter((step) => step.completed).length ?? 0;
  const unfinishedSteps = totalSteps - doneSteps;
  const canAdjustActive = Boolean(
    activeMission &&
      activeMission.evidencePolicy === 'optional' &&
      !activeMission.learningTargetKey?.startsWith('source:') &&
      activeMission.steps.every((step) => !step.completed)
  );
  const activeEstimatedMin =
    activeMission?.steps.reduce((sum, step) => sum + step.minutes, 0) ?? activeGoal?.minutesPerDay ?? 45;

  const masteredCount = activeGoal
    ? activeGoal.learningTopics.filter(
        (t) => t.status === 'mastered' || t.status === 'comfortable'
      ).length
    : 0;

  return (
    <div className="learning-shell">
      <section className="learning-hero">
        <div className="learning-hero-top">
          <div className="learning-hero-copy">
            <div className="learning-eyebrow-row">
              <span className="learning-badge">
                <GraduationCap size={14} strokeWidth={2} aria-hidden="true" />
                {L.badge}
              </span>
              <span className="learning-status-pill">
                <Sparkles size={13} strokeWidth={2} aria-hidden="true" />
                {L.nextAction[dayReport.plan.nextAction]}
              </span>
            </div>
            <h1 className="learning-hero-title">{L.title}</h1>
            <p className="learning-hero-sub">{L.subtitle}</p>
          </div>

          <div className="learning-hero-metrics">
            <div className="learning-metric-chip">
              <Clock3 size={14} strokeWidth={2} aria-hidden="true" />
              <div>
                <span className="learning-metric-label">{L.todayFocusLabel}</span>
                <strong className="learning-metric-val tabular-nums">
                  {formatDuration(focusTodaySec, language)}
                </strong>
              </div>
            </div>
            <div className="learning-metric-chip">
              <CalendarClock size={14} strokeWidth={2} aria-hidden="true" />
              <div>
                <span className="learning-metric-label">
                  {activeGoal ? L.topicMapTitle : L.dueReviewsLabel(dayReport.plan.dueReviews)}
                </span>
                <strong className="learning-metric-val tabular-nums">
                  {activeGoal
                    ? `${masteredCount}/${activeGoal.learningTopics.length}`
                    : String(dayReport.plan.dueReviews)}
                </strong>
              </div>
            </div>
          </div>
        </div>

        {goals.length > 0 && (
          <div className="learning-goal-bar">
            <div className="learning-goal-pills" role="tablist" aria-label={L.goalsTitle}>
              {goals.map((g) => {
                const isSelected = activeGoal?.id === g.id;
                const doneTopics = g.learningTopics.filter(
                  (t) => t.status === 'comfortable' || t.status === 'mastered'
                ).length;
                const totalTopics = Math.max(1, g.learningTopics.length);
                const ringCirc = 56.55;
                const ringOffset = ringCirc * (1 - doneTopics / totalTopics);
                return (
                  <button
                    key={g.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`learning-goal-pill${isSelected ? ' is-active' : ''}${
                      g.status === 'completed' ? ' is-completed' : ''
                    }`}
                    onClick={() => dispatch({ type: 'LEARNING_SET_ACTIVE_GOAL', goalId: g.id })}
                  >
                    <svg className="uh-progress-ring" viewBox="0 0 24 24" aria-hidden="true">
                      <circle className="uh-progress-ring-track" cx="12" cy="12" r="9" />
                      <circle
                        className="uh-progress-ring-fill"
                        cx="12"
                        cy="12"
                        r="9"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <span className="learning-goal-pill-name">{g.subject}</span>
                    <span className="learning-goal-pill-meta tabular-nums">
                      {doneTopics}/{g.learningTopics.length}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                className="learning-add-goal-btn"
                onClick={() => openGoalModal('')}
                data-testid="learning-new-goal-btn"
              >
                <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
                {L.newGoalBtn}
              </button>
            </div>

            {activeGoal && (
              <div className="learning-goal-actions">
                <span className={`learning-status-tag is-${activeGoal.status}`}>
                  {L.goalStatus[activeGoal.status]}
                </span>
                {activeGoal.status !== 'completed' && (
                  <button
                    type="button"
                    className="btn-ghost learning-compact-btn"
                    onClick={() =>
                      dispatch({
                        type: 'LEARNING_UPDATE_GOAL_STATUS',
                        goalId: activeGoal.id,
                        status: activeGoal.status === 'active' ? 'queued' : 'active',
                        today: todayKey,
                      })
                    }
                  >
                    {activeGoal.status === 'active' ? (
                      <Pause size={13} strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <Play size={13} strokeWidth={2} aria-hidden="true" />
                    )}
                    {activeGoal.status === 'active' ? L.pauseGoalBtn : L.resumeGoalBtn}
                  </button>
                )}
                {activeGoal.status === 'active' && (
                  <button
                    type="button"
                    className="btn-ghost learning-compact-btn"
                    onClick={() =>
                      dispatch({
                        type: 'LEARNING_UPDATE_GOAL_STATUS',
                        goalId: activeGoal.id,
                        status: 'completed',
                        today: todayKey,
                      })
                    }
                  >
                    <CheckCircle2 size={13} strokeWidth={2} aria-hidden="true" />
                    {L.finishGoalBtn}
                  </button>
                )}
                {confirmDeleteId === activeGoal.id ? (
                  <div className="learning-delete-confirm">
                    <button
                      type="button"
                      className="btn-danger learning-compact-btn"
                      onClick={() => {
                        dispatch({ type: 'LEARNING_DELETE_GOAL', goalId: activeGoal.id });
                        setConfirmDeleteId(null);
                      }}
                    >
                      {L.deleteGoalBtn}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost learning-compact-btn"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      {L.cancel}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn-ghost learning-compact-btn"
                    onClick={() => setConfirmDeleteId(activeGoal.id)}
                    title={L.deleteGoalBtn}
                  >
                    <Trash2 size={13} strokeWidth={2} aria-hidden="true" />
                    {L.deleteGoalBtn}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {goals.length === 0 ? (
        <section className="learning-empty-card uh-empty-card" data-testid="learning-empty-state">
          <div className="uh-mochi-hero-wrap" aria-hidden="true">
            <svg
              className="uh-mochi-hero"
              viewBox="0 0 96 96"
              width={92}
              height={92}
              fill="none"
            >
              <defs>
                <radialGradient id="uhMochiWarmGrad" cx="42%" cy="32%" r="68%">
                  <stop offset="0%" stopColor="#fffaf4" />
                  <stop offset="68%" stopColor="#ffe8d6" />
                  <stop offset="100%" stopColor="#f5cbb0" />
                </radialGradient>
              </defs>
              <ellipse cx="48" cy="83" rx="26" ry="5.5" fill="rgba(15, 23, 42, 0.12)" />
              <path d="M48 22 C48 15 54 11 59 13 C56 19 52 21 48 22 Z" fill="#64c481" />
              <path d="M48 22 C47 16 42 13 38 15 C41 20 45 21 48 22 Z" fill="#46a965" />
              <path
                d="M18 54 C18 33 30 22 48 22 C66 22 78 33 78 54 C78 72 67 80 48 80 C29 80 18 72 18 54 Z"
                fill="url(#uhMochiWarmGrad)"
                stroke="rgba(180, 120, 88, 0.25)"
                strokeWidth="1.5"
              />
              <ellipse cx="33" cy="56" rx="5.5" ry="3.2" fill="#ff9682" opacity="0.6" />
              <ellipse cx="63" cy="56" rx="5.5" ry="3.2" fill="#ff9682" opacity="0.6" />
              <circle cx="38" cy="48" r="3.8" fill="#3a2820" />
              <circle cx="58" cy="48" r="3.8" fill="#3a2820" />
              <circle cx="39.3" cy="46.6" r="1.3" fill="#ffffff" />
              <circle cx="59.3" cy="46.6" r="1.3" fill="#ffffff" />
              <path
                d="M43 56 Q48 61 53 56"
                stroke="#3a2820"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
          </div>
          <h2 className="learning-empty-title">{L.emptyTitle}</h2>
          <p className="learning-empty-body">{L.emptyBody}</p>
          <button
            type="button"
            className="btn btn-primary learning-empty-cta"
            onClick={() => openGoalModal('')}
            data-testid="learning-empty-create-btn"
          >
            <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
            {L.emptyCta}
          </button>

          {unlinkedOpenPlanItems.length > 0 && (
            <div className="learning-prefill-box">
              <span className="learning-prefill-label">{L.emptyPrefillHint}</span>
              <div className="learning-prefill-chips">
                {unlinkedOpenPlanItems.slice(0, 5).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="learning-prefill-chip"
                    onClick={() => openGoalModal(item.id)}
                  >
                    <Kanban size={13} strokeWidth={2} aria-hidden="true" />
                    <span>
                      #{item.number} {item.title}
                    </span>
                    <ArrowRight size={12} strokeWidth={2} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : (
        <div className="learning-grid">
          <div className="learning-col-main">
            {dayReport.planLinkIssues.some((issue) => issue.kind !== 'inactive-mission') && (
              <div className="learning-warning-card" role="status">
                <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />
                <div>
                  <strong className="learning-warning-title">{L.linkWarningTitle}</strong>
                  <p className="learning-warning-desc">
                    {L.linkWarningDesc(
                      dayReport.planLinkIssues.filter((issue) => issue.kind !== 'inactive-mission')
                        .length
                    )}
                  </p>
                </div>
              </div>
            )}

            <section
              className={`learning-card${masteredFlash ? ' is-mastered-flash' : ''}`}
              data-testid="learning-mission-card"
            >
              <div className="learning-card-head">
                <div>
                  <span className="learning-section-kicker">{L.missionTitle}</span>
                  {activeGoal && <h2 className="learning-goal-heading">{activeGoal.desiredOutcome}</h2>}
                </div>
                {activeMission && (
                  <div className="learning-mission-meta">
                    <span className="learning-kind-badge">{L.kindLabels[activeMission.kind]}</span>
                    <span className="learning-time-pill tabular-nums">
                      {L.estimatedMinutes(activeEstimatedMin)}
                    </span>
                  </div>
                )}
              </div>

              {!activeMission ? (
                <div className="learning-plan-prompt">
                  <p className="learning-muted-copy">{L.acceptReadyHint}</p>
                  {dayReport.plan.recommendation &&
                    dayReport.plan.recommendation.goalId === activeGoal?.id && (
                      <div className="learning-recommend-preview">
                        <strong>{dayReport.plan.recommendation.topicTitle}</strong>
                        <ul className="learning-reason-list">
                          {dayReport.plan.recommendation.reasons.map((reason, idx) => (
                            <li key={idx}>{reason}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  <div className="learning-prompt-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      data-testid="learning-plan-mission-btn"
                      disabled={!activeGoal || activeGoal.status !== 'active'}
                      onClick={() =>
                        dispatch({
                          type: 'LEARNING_PLAN_MISSION',
                          goalId: activeGoal?.id,
                          today: todayKey,
                        })
                      }
                    >
                      <Sparkles size={15} strokeWidth={2} aria-hidden="true" />
                      {L.planMissionBtn}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="learning-mission-body">
                  <div className="learning-mission-summary">
                    <h3 className="learning-mission-title">{activeMission.title}</h3>
                    <p className="learning-mission-objective">{activeMission.objective}</p>
                    {activeMission.recommendationReasons.length > 0 && (
                      <div className="learning-reasons-wrap">
                        <span className="learning-reason-tag-label">{L.reasonLabel}:</span>
                        {activeMission.recommendationReasons.map((reason, i) => (
                          <span key={i} className="learning-reason-pill">
                            {reason}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="learning-checklist-block">
                    <div className="learning-checklist-head">
                      <span className="learning-checklist-title">{L.stepsTitle}</span>
                      <span className="learning-checklist-progress tabular-nums">
                        {L.stepsProgress(doneSteps, totalSteps)}
                      </span>
                    </div>
                    {totalSteps > 0 && (
                      <div className="learning-mission-progress-wrap" aria-hidden="true">
                        <div className="learning-mission-progress-track">
                          <div
                            className="learning-mission-progress-fill"
                            style={{ transform: `scaleX(${doneSteps / totalSteps})` }}
                          />
                        </div>
                      </div>
                    )}

                    <ul className="learning-checklist">
                      {activeMission.steps.map((step) => {
                        const canRemove = !step.completed && totalSteps > 2 && unfinishedSteps > 1;
                        return (
                          <li
                            key={step.id}
                            className={`learning-step-item${step.completed ? ' is-done' : ''}${
                              sparkingStepId === step.id ? ' is-sparking' : ''
                            }`}
                          >
                            <button
                              type="button"
                              className="learning-step-toggle"
                              onClick={() => {
                                const nextDone = !step.completed;
                                dispatch({
                                  type: 'LEARNING_TOGGLE_STEP',
                                  missionId: activeMission.id,
                                  stepId: step.id,
                                  completed: nextDone,
                                });
                                if (nextDone) {
                                  playStepSpark(doneSteps + 1);
                                  if (sparkTimerRef.current !== null) {
                                    window.clearTimeout(sparkTimerRef.current);
                                  }
                                  setSparkingStepId(step.id);
                                  sparkTimerRef.current = window.setTimeout(() => {
                                    setSparkingStepId((cur) => (cur === step.id ? null : cur));
                                    sparkTimerRef.current = null;
                                  }, 500);
                                }
                              }}
                              aria-pressed={step.completed}
                            >
                              <span className="learning-step-check" aria-hidden="true">
                                {step.completed && <Check size={12} strokeWidth={2.5} />}
                              </span>
                              <span className="learning-step-text">
                                <strong>{step.title}</strong>
                                {step.instruction && step.instruction !== step.title && (
                                  <span className="learning-step-inst">{step.instruction}</span>
                                )}
                              </span>
                              <span className="learning-step-min tabular-nums">{step.minutes}m</span>
                            </button>
                            {canRemove && (
                              <button
                                type="button"
                                className="btn-ghost learning-step-remove"
                                aria-label={L.removeStepAria}
                                onClick={() =>
                                  dispatch({
                                    type: 'LEARNING_EDIT_CHECKLIST',
                                    missionId: activeMission.id,
                                    action: { type: 'remove', id: step.id },
                                  })
                                }
                              >
                                <Trash2 size={13} strokeWidth={1.9} aria-hidden="true" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>

                    <div className="learning-add-step-row">
                      <input
                        type="text"
                        className="learning-input learning-add-step-input"
                        aria-label={L.addStepPlaceholder}
                        value={newStepTitle}
                        onChange={(e) => setNewStepTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddStep();
                          }
                        }}
                        placeholder={L.addStepPlaceholder}
                      />
                      <button
                        type="button"
                        className="btn-secondary learning-compact-btn"
                        disabled={!newStepTitle.trim()}
                        onClick={handleAddStep}
                      >
                        <Plus size={14} strokeWidth={2} aria-hidden="true" />
                        {L.addStepBtn}
                      </button>
                    </div>
                  </div>

                  <div className="learning-mission-actions">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => onStartFocus(linkedPlanItem)}
                    >
                      <Play size={14} strokeWidth={2} aria-hidden="true" />
                      {L.startFocusBtn}
                    </button>

                    {!linkedPlanItem ? (
                      <button
                        type="button"
                        className="btn-secondary"
                        data-testid="learning-send-to-plan-btn"
                        onClick={() => {
                          dispatch({
                            type: 'LEARNING_CREATE_PLAN_LINK',
                            missionId: activeMission.id,
                            today: todayKey,
                          });
                          onToast(
                            language === 'en'
                              ? 'Added mission card to Plan board'
                              : 'Đã đưa nhiệm vụ sang bảng Plan',
                            195
                          );
                        }}
                      >
                        <Kanban size={14} strokeWidth={2} aria-hidden="true" />
                        {L.sendToPlanBtn}
                      </button>
                    ) : (
                      <div className="learning-linked-plan-group" data-testid="learning-linked-plan-badge">
                        <span className="learning-linked-badge">
                          <Kanban size={13} strokeWidth={2} aria-hidden="true" />
                          {L.linkedPlanBadge(
                            linkedPlanItem.number,
                            getPlanColumnText(linkedPlanItem.status, language).title
                          )}
                        </span>
                        <button
                          type="button"
                          className="btn-ghost learning-compact-btn"
                          onClick={onJumpToPlan}
                        >
                          <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
                          {L.openPlanBtn}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost learning-compact-btn"
                          onClick={() =>
                            dispatch({
                              type: 'LEARNING_UNLINK_PLAN_ITEM',
                              planItemId: linkedPlanItem.id,
                            })
                          }
                          title={L.unlinkPlanBtn}
                        >
                          <Link2Off size={13} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn-primary learning-complete-trigger"
                      data-testid="learning-open-complete-btn"
                      onClick={() => setCompleteDrawerOpen((prev) => !prev)}
                    >
                      <CheckCircle2 size={15} strokeWidth={2} aria-hidden="true" />
                      {L.completeMissionBtn}
                    </button>
                  </div>

                  <div className="learning-adjust-row">
                    {canAdjustActive && (
                      <>
                        <span className="learning-adjust-label">{L.adjustLabel}:</span>
                        <button
                          type="button"
                          className="learning-chip-btn"
                          onClick={() =>
                            dispatch({
                              type: 'LEARNING_ADJUST_MISSION',
                              missionId: activeMission.id,
                              adjustment: 'less-time',
                              today: todayKey,
                            })
                          }
                        >
                          {L.adjustShorter}
                        </button>
                        {activeMission.difficulty !== 'hard' && (
                          <button
                            type="button"
                            className="learning-chip-btn"
                            onClick={() =>
                              dispatch({
                                type: 'LEARNING_ADJUST_MISSION',
                                missionId: activeMission.id,
                                adjustment: 'more-challenge',
                                today: todayKey,
                              })
                            }
                          >
                            {L.adjustHarder}
                          </button>
                        )}
                        <button
                          type="button"
                          className="learning-chip-btn"
                          onClick={() =>
                            dispatch({
                              type: 'LEARNING_ADJUST_MISSION',
                              missionId: activeMission.id,
                              adjustment: 'different-topic',
                              today: todayKey,
                            })
                          }
                        >
                          {L.adjustEasier}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="learning-chip-btn"
                      onClick={() =>
                        dispatch({
                          type: 'LEARNING_DEFER_MISSION',
                          missionId: activeMission.id,
                          today: todayKey,
                        })
                      }
                    >
                      <RotateCcw size={12} strokeWidth={2} aria-hidden="true" />
                      {L.deferBtn}
                    </button>
                  </div>

                  {completeDrawerOpen && (
                    <div className="learning-complete-drawer" data-testid="learning-complete-drawer">
                      <h4 className="learning-drawer-title">{L.completeDrawerTitle}</h4>
                      <p className="learning-drawer-hint">{L.completeDrawerHint}</p>

                      <label className="learning-field">
                        <span className="learning-label">{L.evidenceLabel}</span>
                        <textarea
                          className="learning-textarea"
                          rows={2}
                          value={evidenceSummary}
                          onChange={(e) => setEvidenceSummary(e.target.value)}
                          placeholder={L.evidencePlaceholder}
                        />
                      </label>

                      <div className="learning-outcome-block">
                        <span className="learning-label">{L.feedbackTitle}</span>
                        <div className="learning-outcome-grid">
                          {OUTCOME_OPTIONS.map((choice) => {
                            const copy = L.outcomes[choice];
                            const isPicked = selectedOutcome === choice;
                            return (
                              <button
                                key={choice}
                                type="button"
                                data-outcome={choice}
                                className={`learning-outcome-card${isPicked ? ' is-selected' : ''}`}
                                onClick={() => setSelectedOutcome(choice)}
                              >
                                <strong>{copy.label}</strong>
                                <span>{copy.hint}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="learning-drawer-foot">
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => setCompleteDrawerOpen(false)}
                        >
                          {L.cancel}
                        </button>
                        <button
                          type="button"
                          className="btn-primary"
                          data-testid="learning-submit-complete-btn"
                          onClick={handleCompleteSubmit}
                        >
                          <CheckCircle2 size={15} strokeWidth={2} aria-hidden="true" />
                          {L.submitCompleteBtn}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          <aside className="learning-col-side">
            {activeGoal && (
              <section className="learning-card" data-testid="learning-topic-map">
                <div className="learning-card-head">
                  <h2 className="learning-side-title">{L.topicMapTitle}</h2>
                  <span className="learning-muted-hint tabular-nums">
                    {L.topicCountLabel(activeGoal.learningTopics.length)}
                  </span>
                </div>

                <ul className="learning-topic-list">
                  {activeGoal.learningTopics.map((topic) => {
                    const matchedCard = onCreateMemoryCard
                      ? findMatchingMemoryCardForTopic(state.cards, activeGoal.subject, topic.title)
                      : undefined;
                    return (
                      <li key={topic.id} className="learning-topic-row" data-repaired={topic.lastStudiedDay===todayKey && Boolean(topic.nextReviewDate && topic.nextReviewDate>todayKey)} data-cracked={Boolean(topic.nextReviewDate && topic.nextReviewDate<todayKey)}>
                        <div className="learning-topic-top">
                          <span className="learning-topic-name">{topic.title}</span>
                          <span className={`learning-mastery-pill is-${topic.status}`}>
                            {L.masteryStatus[topic.status]}
                          </span>
                        </div>
                        <div className="learning-topic-bar-row">
                          <div className="learning-topic-bar-track" aria-hidden="true">
                            <div
                              className="learning-topic-bar-fill"
                              style={{ width: `${Math.max(4, topic.mastery)}%` }}
                            />
                          </div>
                          <span className="learning-topic-pct tabular-nums">{topic.mastery}%</span>
                        </div>
                        <div className="learning-topic-sub">
                          <span className="tabular-nums">{L.attemptsLabel(topic.attemptCount)}</span>
                          {topic.nextReviewDate && (
                            <span>
                              {L.nextReviewPrefix}: {formatShortDate(topic.nextReviewDate, language)}
                            </span>
                          )}
                          {onCreateMemoryCard &&
                            (matchedCard ? (
                              <span
                                className="learning-topic-in-memory"
                                data-testid="learning-topic-in-memory"
                              >
                                <Check size={11} strokeWidth={2.4} aria-hidden="true" />
                                {language === 'en' ? 'In Memory' : 'Đã có thẻ'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="learning-topic-card-btn"
                                data-testid="learning-topic-card-btn"
                                onClick={() =>
                                  onCreateMemoryCard(
                                    activeGoal.subject,
                                    topic.title,
                                    activeGoal.desiredOutcome
                                  )
                                }
                              >
                                <Plus size={11} strokeWidth={2.3} aria-hidden="true" />
                                {language === 'en' ? 'Card' : 'Thẻ ôn'}
                              </button>
                            ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {activeGoal && (
              <section className="learning-card">
                <button
                  type="button"
                  className="learning-notes-toggle"
                  onClick={() => setNotesExpanded((prev) => !prev)}
                  aria-expanded={notesExpanded}
                >
                  <span className="learning-notes-head">
                    <FileText size={15} strokeWidth={2} aria-hidden="true" />
                    <span className="learning-side-title">{L.notesPanelTitle}</span>
                  </span>
                  <span className="learning-muted-hint learning-notes-chevron">
                    {notesExpanded ? L.notesToggleHide : L.notesToggleShow}
                    {notesExpanded ? (
                      <ChevronUp size={15} strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={15} strokeWidth={2} aria-hidden="true" />
                    )}
                  </span>
                </button>

                {notesExpanded && (
                  <div className="learning-notes-body">
                    <textarea
                      className="learning-textarea"
                      rows={5}
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      placeholder={L.notesEmptyHint}
                    />
                    <div className="learning-notes-foot">
                      <button
                        type="button"
                        className="btn-secondary learning-compact-btn"
                        onClick={() => {
                          dispatch({
                            type: 'LEARNING_UPDATE_NOTES',
                            goalId: activeGoal.id,
                            notes: notesDraft,
                          });
                          onToast(L.notesSavedToast, 195);
                        }}
                      >
                        {L.saveNotesBtn}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            <section className="learning-card learning-bridge-note">
              <div className="learning-bridge-head">
                <Kanban size={15} strokeWidth={2} aria-hidden="true" />
                <strong>{L.openPlanHintTitle}</strong>
              </div>
              <p className="learning-muted-copy">
                {L.openPlanHintCount(dayReport.openPlanItems.length)}
              </p>
            </section>
          </aside>
        </div>
      )}

      <LearningGoalForm
        open={goalFormOpen || Boolean(initialPrefillPlanId)}
        todayKey={todayKey}
        language={language}
        unlinkedPlanItems={unlinkedOpenPlanItems}
        initialPrefillPlanId={prefillPlanId || initialPrefillPlanId || ''}
        onClose={() => {
          setGoalFormOpen(false);
          setPrefillPlanId('');
          onClearPrefillPlan?.();
        }}
        onCreate={handleCreateGoal}
      />
    </div>
  );
}

export const LearningView = memo(LearningViewImpl);
