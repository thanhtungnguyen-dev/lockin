import { useEffect, useRef, useState } from 'react';
import { Minus, Play, Plus, Timer } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { GOAL_PRESET_MINUTES } from '../lib/focus';
import { computeDailyAverageQuality } from '../lib/focus-quality';
import {
  formatDuration,
  formatGoal,
  formatGoalHoursChip,
  formatShortDate,
  getStrings,
} from '../lib/i18n';
import { summarizeDistractions } from '../lib/stats';
import { addDays, parseDateKey } from '../lib/time';
import { MOTION_EASE, MOTION_SPRING } from '../motion';
import type { AppState } from '../types';

interface FocusHistoryProps {
  state: AppState;
  todayKey: string;
  liveFocusSec: number;
  alignRight?: boolean;
  dropDown?: boolean;
  onSetGoal: (minutes: number) => void;
  onOpenRoom: () => void;
  onQuickStart25: () => void;
  onClose: () => void;
}

export function FocusHistory({
  state,
  todayKey,
  liveFocusSec,
  alignRight = false,
  dropDown = false,
  onSetGoal,
  onOpenRoom,
  onQuickStart25,
  onClose,
}: FocusHistoryProps) {
  const prefersReduced = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const lang = state.settings.language ?? 'vi';
  const s = getStrings(lang);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        !target?.closest('.focus-mini-pill')
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [onClose]);

  const goalSec = Math.max(60, state.focus.goalMinutes * 60);
  const dailyQuality = state.focus.dailyQuality ?? {};
  const days: {
    key: string;
    label: string;
    dayNum: string;
    sec: number;
    quality: number | null;
  }[] = [];
  let qualityScoreSum = 0;
  let qualityCount = 0;

  for (let i = 13; i >= 0; i--) {
    const k = addDays(todayKey, -i);
    const sec = i === 0 ? liveFocusSec : state.focus.daily[k] ?? 0;
    const qEntry = dailyQuality[k];
    if (qEntry && qEntry.count > 0) {
      qualityScoreSum += qEntry.scoreSum;
      qualityCount += qEntry.count;
    }
    days.push({
      key: k,
      label: formatShortDate(k, lang),
      dayNum: String(parseDateKey(k).day).padStart(2, '0'),
      sec,
      quality: computeDailyAverageQuality(qEntry),
    });
  }

  const avgQuality14 =
    qualityCount > 0 ? Math.round(qualityScoreSum / qualityCount) : null;
  const distraction7d = summarizeDistractions(state.focus.sessions, todayKey, 7);
  const maxSec = Math.max(goalSec * 1.15, ...days.map((d) => d.sec), 3600);
  const goalLinePercent = Math.min(95, (goalSec / maxSec) * 100);
  const goalMetCount = days.filter((d) => d.sec >= goalSec).length;
  const isCustomGoal = !GOAL_PRESET_MINUTES.includes(state.focus.goalMinutes);

  return (
    <motion.div
      ref={panelRef}
      role="dialog"
      aria-label={s.focus.historyAria}
      className={`focus-history-popover${alignRight ? ' is-align-right' : ''}${dropDown ? ' is-drop-down' : ''}`}
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={
        prefersReduced
          ? { opacity: 0 }
          : { opacity: 0, scale: 0.95, y: 8, transition: { duration: 0.18, ease: MOTION_EASE } }
      }
      transition={prefersReduced ? { duration: 0.15 } : MOTION_SPRING}
    >
      <div className="focus-history-head">
        <div>
          <h3 className="focus-history-title">{s.focus.historyTitle}</h3>
          <p className="focus-history-sub tabular-nums">
            {s.focus.historySub(goalMetCount, formatDuration(liveFocusSec, lang))}
          </p>
        </div>
        {avgQuality14 !== null && (
          <span
            className="focus-quality-badge tabular-nums"
            data-testid="focus-history-quality"
            title={s.focus.qualityLabel}
          >
            {s.focus.qualityScore(avgQuality14)}
          </span>
        )}
      </div>

      <div className="focus-chart-box">
        <motion.div
          className="focus-goal-line"
          animate={{ bottom: `${goalLinePercent}%` }}
          transition={prefersReduced ? { duration: 0.1 } : { duration: 0.35, ease: MOTION_EASE }}
          aria-hidden="true"
        >
          <span className="focus-goal-line-label tabular-nums">
            {s.focus.historyGoalLine(formatGoal(state.focus.goalMinutes, lang))}
          </span>
        </motion.div>

        <div className="focus-bars-row">
          {days.map((d, idx) => {
            const ratio = Math.max(0.03, Math.min(1, d.sec / maxSec));
            const metGoal = d.sec >= goalSec;
            const isHovered = hoveredKey === d.key;
            return (
              <div
                key={d.key}
                className="focus-bar-col"
                onMouseEnter={() => setHoveredKey(d.key)}
                onMouseLeave={() => setHoveredKey(null)}
              >
                <AnimatePresence>
                  {isHovered && (
                    <motion.div
                      key="bar-tip"
                      className="focus-bar-tooltip tabular-nums"
                      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 2, scale: 0.96 }}
                      transition={{ duration: 0.14, ease: MOTION_EASE }}
                    >
                      {d.label}: {formatDuration(d.sec, lang)}
                      {d.quality !== null ? ` · ${d.quality}%` : ''}
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className="focus-bar-slot">
                  <motion.div
                    className={`focus-bar-rect${metGoal ? ' is-met' : ''}${idx === 13 ? ' is-today' : ''}`}
                    initial={prefersReduced ? false : { scaleY: 0 }}
                    animate={{ scaleY: ratio }}
                    transition={{
                      duration: 0.42,
                      ease: MOTION_EASE,
                      delay: prefersReduced ? 0 : idx * 0.018,
                    }}
                  />
                </div>
                <span className="focus-bar-day tabular-nums">
                  {idx === 13 ? s.focus.historyTodayShort : d.dayNum}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {distraction7d.sessionsMeasured > 0 && (
        <div className="focus-distraction-strip" data-testid="focus-distraction-strip">
          <div className="focus-distraction-head">
            <span className="focus-distraction-title">{s.focus.distraction7dTitle}</span>
            <span
              className={`focus-distraction-total tabular-nums${distraction7d.total === 0 ? ' is-clean' : ''}`}
            >
              {distraction7d.total === 0
                ? s.focus.distraction7dZero
                : s.focus.distraction7dTotal(distraction7d.total)}
            </span>
          </div>
          <div className="focus-distraction-chips">
            {distraction7d.total === 0 ? (
              <span className="focus-distraction-chip is-clean">
                {s.focus.qualityZeroDistractions}
              </span>
            ) : (
              <>
                {distraction7d.phone > 0 && (
                  <span className="focus-distraction-chip is-phone tabular-nums">
                    {s.focus.qualityPhoneCount(distraction7d.phone)}
                  </span>
                )}
                {distraction7d.lookingAway > 0 && (
                  <span className="focus-distraction-chip tabular-nums">
                    {s.focus.qualityLookingCount(distraction7d.lookingAway)}
                  </span>
                )}
                {distraction7d.away > 0 && (
                  <span className="focus-distraction-chip tabular-nums">
                    {s.focus.qualityAwayCount(distraction7d.away)}
                  </span>
                )}
                {distraction7d.drowsy > 0 && (
                  <span className="focus-distraction-chip tabular-nums">
                    {s.focus.qualityDrowsyCount(distraction7d.drowsy)}
                  </span>
                )}
                {distraction7d.posture > 0 && (
                  <span className="focus-distraction-chip tabular-nums">
                    {s.focus.qualityPostureCount(distraction7d.posture)}
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <div className="focus-goal-picker">
        <span className="focus-goal-label">{s.focus.historyDailyGoal}</span>
        <div className="segmented-track">
          {GOAL_PRESET_MINUTES.map((mins) => {
            const active = state.focus.goalMinutes === mins;
            return (
              <button
                key={mins}
                type="button"
                className={`segmented-btn${active ? ' is-active' : ''}`}
                onClick={() => onSetGoal(mins)}
              >
                {active && (
                  <motion.span
                    layoutId="goal-pill"
                    className="segmented-pill"
                    transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="segmented-label tabular-nums">
                  {formatGoalHoursChip(mins, lang)}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            className={`segmented-btn${isCustomGoal ? ' is-active' : ''}`}
            onClick={() => {
              if (!isCustomGoal) onSetGoal(150);
            }}
          >
            {isCustomGoal && (
              <motion.span
                layoutId="goal-pill"
                className="segmented-pill"
                transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                aria-hidden="true"
              />
            )}
            <span className="segmented-label">{s.focus.historyCustom}</span>
          </button>
        </div>

        <div className="goal-stepper-row">
          <button
            type="button"
            className="icon-btn-bordered"
            aria-label={s.focus.historyDecGoal}
            onClick={() => onSetGoal(state.focus.goalMinutes - 15)}
          >
            <Minus size={13} strokeWidth={2} aria-hidden="true" />
          </button>
          <span className="goal-stepper-val tabular-nums">
            {formatGoal(state.focus.goalMinutes, lang)}
          </span>
          <button
            type="button"
            className="icon-btn-bordered"
            aria-label={s.focus.historyIncGoal}
            onClick={() => onSetGoal(state.focus.goalMinutes + 15)}
          >
            <Plus size={13} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="focus-history-actions">
        <button type="button" className="btn btn-sm" onClick={onOpenRoom}>
          <Timer size={14} strokeWidth={2} aria-hidden="true" />
          <span>{s.focus.historyOpenRoom}</span>
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={onQuickStart25}>
          <Play size={13} strokeWidth={2.2} aria-hidden="true" />
          <span>{s.focus.historyQuickStart}</span>
        </button>
      </div>
    </motion.div>
  );
}
