import { memo } from 'react';
import { ArrowRight, Brain, Flag, Flame, GraduationCap, Search, Sparkles, Timer } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { EcosystemNextStep, EcosystemPulse } from '../lib/ecosystem';
import {
  formatDuration,
  formatGoal,
  getStrings,
  type AppLanguage,
} from '../lib/i18n';
import { prioritySummaryText, type PrioritySummary } from '../lib/priority';
import { MOTION_EASE } from '../motion';
import { AnimatedNumber } from './AnimatedNumber';

export interface SummaryStripProps {
  reviewedToday: number;
  remainingToday: number;
  streak: number;
  liveFocusSec: number;
  goalMinutes: number;
  onOpenFocus: () => void;
  language?: AppLanguage;
  prioritySummary?: PrioritySummary;
  /** When the Plan board is showing, the progress card tracks plan items instead of review cards. */
  planProgress?: { done: number; total: number; inProgress: number };
  retentionRate?: number | null;
  dueReviewCount?: number;
  onOpenQuickReview?: () => void;
  onOpenCommandPalette?: () => void;
  ecosystemPulse?: EcosystemPulse;
  onRunEcosystemAction?: (step: EcosystemNextStep) => void;
}

function SummaryStripImpl({
  reviewedToday,
  remainingToday,
  streak,
  liveFocusSec,
  goalMinutes,
  onOpenFocus,
  language = 'vi',
  prioritySummary,
  planProgress,
  retentionRate,
  dueReviewCount,
  onOpenQuickReview,
  onOpenCommandPalette,
  ecosystemPulse,
  onRunEcosystemAction,
}: SummaryStripProps) {
  const prefersReduced = useReducedMotion();
  const s = getStrings(language);
  const totalToday = reviewedToday + remainingToday;
  const reviewRatio = totalToday > 0 ? reviewedToday / totalToday : 1;
  const goalSec = Math.max(60, goalMinutes * 60);
  const focusRatio = Math.min(1, liveFocusSec / goalSec);

  const priority = prioritySummaryText(prioritySummary ?? { top: 0, high: 0, low: 0 }, language);

  const ringRadius = 17;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const en = language === 'en';
  const isPlan = Boolean(planProgress);
  const planLeft = planProgress ? planProgress.total - planProgress.done : 0;
  const allDone = isPlan
    ? Boolean(planProgress && planProgress.total > 0 && planLeft === 0)
    : totalToday > 0 && remainingToday === 0;
  const ringRatio = planProgress
    ? planProgress.total > 0
      ? planProgress.done / planProgress.total
      : 0
    : reviewRatio;

  let encouragement = s.summary.encourageEmpty;
  if (planProgress) {
    if (planProgress.total === 0) encouragement = en ? 'Add items to your plan to get started' : 'Thêm việc vào Plan để bắt đầu';
    else if (allDone) encouragement = en ? 'Everything in your plan is done!' : 'Đã xong hết việc trong Plan!';
    else if (planProgress.inProgress > 0)
      encouragement = en
        ? `${planProgress.inProgress} in progress · ${planLeft} left`
        : `Đang làm ${planProgress.inProgress} việc · còn ${planLeft} việc`;
    else encouragement = en ? `${planLeft} items left — pick one to start` : `Còn ${planLeft} việc — chọn một việc để bắt đầu`;
  } else if (allDone) {
    encouragement = s.summary.encourageDone;
  } else if (remainingToday > 0) {
    encouragement = s.summary.encourageLeft(remainingToday);
  }

  const showQuickReview = Boolean((dueReviewCount ?? 0) > 0 && onOpenQuickReview);
  const streakTier =
    streak <= 0
      ? 'off'
      : streak < 7
        ? 'ember'
        : streak < 14
          ? 'blaze'
          : streak < 30
            ? 'blue-fire'
            : 'rainbow';

  const pulseStep = ecosystemPulse?.nextStep ?? null;

  return (
    <>
    <section className="summary-strip" aria-label={s.summary.ariaLabel}>
      <div className={`summary-card${allDone ? ' is-complete' : ''}`}>
        <div className="summary-ring-wrap" aria-hidden="true">
          <svg width="44" height="44" viewBox="0 0 44 44">
            <circle
              cx="22"
              cy="22"
              r={ringRadius}
              fill="none"
              stroke={allDone ? 'oklch(90% 0.054 150)' : 'oklch(91% 0.028 33)'}
              strokeWidth="4"
            />
            <motion.circle
              cx="22"
              cy="22"
              r={ringRadius}
              fill="none"
              stroke={allDone ? 'oklch(53% 0.18 150)' : 'oklch(55% 0.192 33)'}
              strokeWidth="4"
              strokeLinecap="round"
              transform="rotate(-90 22 22)"
              strokeDasharray={ringCircumference}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: ringRatio }}
              transition={
                prefersReduced
                  ? { duration: 0.1 }
                  : { duration: 0.72, ease: MOTION_EASE }
              }
            />
          </svg>
        </div>
        <div className="summary-text">
          <span className="summary-label">
            {planProgress ? (en ? 'Plan progress' : 'Tiến độ Plan') : s.summary.todayProgress}
          </span>
          <div className="summary-value tabular-nums">
            {planProgress ? (
              <>
                <AnimatedNumber value={planProgress.done} /> / {planProgress.total} {en ? 'done' : 'việc xong'}
              </>
            ) : (
              <>
                <AnimatedNumber value={reviewedToday} /> / {totalToday} {s.summary.cardsUnit}
              </>
            )}
          </div>
        </div>
        <div className="summary-encouragement-wrap">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={encouragement}
              className={`summary-encouragement${allDone ? ' is-complete' : ''}`}
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -10 }}
              transition={{ duration: 0.22, ease: MOTION_EASE }}
            >
              {encouragement}
            </motion.p>
          </AnimatePresence>
        </div>

        {(retentionRate !== null && retentionRate !== undefined) || showQuickReview || onOpenCommandPalette ? (
          <div className="summary-inline-tools">
            {retentionRate !== null && retentionRate !== undefined && (
              <span
                className="summary-retention-chip tabular-nums"
                data-testid="summary-retention-chip"
                title={en ? '30-day recall retention rate' : 'Tỉ lệ nhớ trong 30 ngày qua'}
              >
                <Brain size={13} strokeWidth={2} aria-hidden="true" />
                <span>{en ? `Retention ${retentionRate}%` : `Ghi nhớ ${retentionRate}%`}</span>
              </span>
            )}
            {showQuickReview && (
              <button
                type="button"
                className="btn btn-primary btn-sm summary-quick-review-btn"
                data-testid="open-quick-review-btn"
                onClick={onOpenQuickReview}
              >
                <Sparkles size={13} strokeWidth={2.1} aria-hidden="true" />
                <span>{en ? 'Quick Review' : 'Ôn nhanh'}</span>
              </button>
            )}
            {onOpenCommandPalette && (
              <button
                type="button"
                className="btn btn-ghost btn-sm summary-cmd-btn"
                data-testid="summary-cmd-btn"
                onClick={onOpenCommandPalette}
                aria-label={en ? 'Open command palette (Ctrl+K)' : 'Mở bảng lệnh nhanh (Ctrl+K)'}
              >
                <Search size={13} strokeWidth={2} aria-hidden="true" />
                <kbd className="summary-cmd-kbd">Ctrl+K</kbd>
              </button>
            )}
          </div>
        ) : null}
      </div>

      <div className="summary-card is-compact">
        <span
          className="summary-icon-badge is-streak summary-streak-flame"
          data-streak-tier={streakTier}
          aria-hidden="true"
        >
          <Flame size={17} strokeWidth={1.85} />
        </span>
        <div className="summary-text">
          <span className="summary-label">{s.summary.streakLabel}</span>
          <div className="summary-value tabular-nums">
            <AnimatedNumber value={streak} /> {s.summary.daysUnit(streak)}
          </div>
        </div>
      </div>

      <div
        className={`summary-card is-compact${prioritySummary && prioritySummary.top > 0 ? ' has-top' : ''}`}
        data-testid="summary-priority-card"
      >
        <span className="summary-icon-badge is-priority" aria-hidden="true">
          <Flag size={16} strokeWidth={1.9} />
        </span>
        <div className="summary-text">
          <span className="summary-label">{priority.label}</span>
          <div className="summary-value tabular-nums">{priority.value}</div>
          {priority.sub && <span className="summary-sub-meta tabular-nums">{priority.sub}</span>}
        </div>
      </div>

      <button
        type="button"
        className="summary-card is-focus-card"
        onClick={onOpenFocus}
      >
        <span className="summary-icon-badge is-focus" aria-hidden="true">
          <Timer size={17} strokeWidth={1.85} />
        </span>
        <div className="summary-text is-grow">
          <div className="summary-focus-top">
            <span className="summary-label">{s.summary.focusToday}</span>
            <span className="summary-focus-nums tabular-nums">
              {formatDuration(liveFocusSec, language)} / {formatGoal(goalMinutes, language)}
            </span>
          </div>
          <div className="summary-bar-track" aria-hidden="true">
            <motion.div
              className={`summary-bar-fill${focusRatio >= 1 ? ' is-met' : ''}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: focusRatio }}
              transition={
                prefersReduced
                  ? { duration: 0.1 }
                  : { duration: 0.65, ease: MOTION_EASE }
              }
            />
          </div>
        </div>
      </button>
    </section>

    {pulseStep && ecosystemPulse && (
      <div className="ecosystem-pulse-bar" data-testid="ecosystem-pulse-bar">
        <div className="ecosystem-pulse-stats">
          <span className="ecosystem-pulse-stat tabular-nums">
            <GraduationCap size={13} strokeWidth={2} aria-hidden="true" />
            {en
              ? `${ecosystemPulse.stats.activeGoals} Goals`
              : `${ecosystemPulse.stats.activeGoals} Mục tiêu`}
          </span>
          <span className="ecosystem-pulse-stat tabular-nums">
            {en
              ? `${ecosystemPulse.stats.masteredTopics}/${ecosystemPulse.stats.totalTopics} Topics`
              : `${ecosystemPulse.stats.masteredTopics}/${ecosystemPulse.stats.totalTopics} Chủ đề`}
          </span>
          <span className="ecosystem-pulse-stat tabular-nums">
            {en
              ? `${ecosystemPulse.stats.openPlanItems} Plan`
              : `${ecosystemPulse.stats.openPlanItems} Plan`}
          </span>
          <span className="ecosystem-pulse-stat tabular-nums">
            {en
              ? `${ecosystemPulse.stats.dueMemoryCards} Due`
              : `${ecosystemPulse.stats.dueMemoryCards} Thẻ ôn`}
          </span>
        </div>

        <button
          type="button"
          className="ecosystem-pulse-cta"
          data-testid="ecosystem-pulse-cta"
          onClick={() => onRunEcosystemAction?.(pulseStep)}
        >
          <span>{pulseStep.label}</span>
          {pulseStep.detail && (
            <span className="ecosystem-pulse-detail">· {pulseStep.detail}</span>
          )}
          <ArrowRight size={13} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
    )}
    </>
  );
}

export const SummaryStrip = memo(SummaryStripImpl);
