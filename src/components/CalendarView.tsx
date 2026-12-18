import { ArrowRight, Calendar, CheckCircle2, ChevronLeft, ChevronRight, Clock, GraduationCap, Timer } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useMemo, useState, type CSSProperties } from 'react';
import { COLUMN_MAP, isRepetitionColumn } from '../columns';
import { buildStrictMonthGrid, shiftYearMonth } from '../lib/calendar';
import { buildLearningCalendarMap } from '../lib/ecosystem';
import {
  formatDateLabel,
  formatDuration,
  formatMonthYear,
  getColumnLabels,
  getStrings,
  getWeekdayHeaders,
} from '../lib/i18n';
import { getUpcomingReviews, totalReviewsForDay } from '../lib/stats';
import { parseDateKey } from '../lib/time';
import { MOTION_EASE, MOTION_SPRING } from '../motion';
import '../styles/ui-harmony.css';
import type { AppState, Card, ExamCountdown } from '../types';
import { ExamCountdownStrip } from './ExamCountdownStrip';

interface CalendarViewProps {
  state: AppState;
  todayKey: string;
  onOpenWeeklyReport?: () => void;
  onOpenLearning?: () => void;
  onAddExam?: (exam: Omit<ExamCountdown, 'id' | 'createdAt'>) => void;
  onDeleteExam?: (id: string) => void;
}

function CalendarViewImpl({
  state,
  todayKey,
  onOpenWeeklyReport,
  onOpenLearning,
  onAddExam,
  onDeleteExam,
}: CalendarViewProps) {
  const prefersReduced = useReducedMotion();
  const lang = state.settings.language ?? 'vi';
  const s = getStrings(lang);
  const weekdayHeaders = getWeekdayHeaders(lang);
  const todayParsed = parseDateKey(todayKey);
  const [viewYear, setViewYear] = useState(todayParsed.year);
  const [viewMonth, setViewMonth] = useState(todayParsed.month);
  const [direction, setDirection] = useState(1);
  const [selectedKey, setSelectedKey] = useState(todayKey);

  const monthKey = `${viewYear}-${String(viewMonth).padStart(2, '0')}`;

  const shiftMonth = (delta: number) => {
    setDirection(delta);
    const next = shiftYearMonth(viewYear, viewMonth, delta);
    setViewYear(next.year);
    setViewMonth(next.month);
  };

  const goToday = () => {
    const target = viewYear * 12 + viewMonth;
    const current = todayParsed.year * 12 + todayParsed.month;
    setDirection(current >= target ? 1 : -1);
    setViewYear(todayParsed.year);
    setViewMonth(todayParsed.month);
    setSelectedKey(todayKey);
  };

  const grid = useMemo(() => buildStrictMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const cardsForDay = useMemo(() => {
    const map = new Map<string, Card[]>();
    for (const c of state.cards) {
      if (c.column === 'today') {
        const arr = map.get(todayKey) ?? [];
        arr.push(c);
        map.set(todayKey, arr);
      } else if (isRepetitionColumn(c.column) && c.dueAt) {
        const key = c.dueAt <= todayKey ? todayKey : c.dueAt;
        const arr = map.get(key) ?? [];
        arr.push(c);
        map.set(key, arr);
      }
    }
    return map;
  }, [state.cards, todayKey]);

  const learningMap = useMemo(() => buildLearningCalendarMap(state), [state]);

  const selectedCards = cardsForDay.get(selectedKey) ?? [];
  const selectedFocusSec = state.focus.daily[selectedKey] ?? 0;
  const selectedLog = state.stats.reviewLog[selectedKey];
  const selectedReviews = totalReviewsForDay(selectedLog);
  const selectedCompletedMissions = learningMap.completedByDay[selectedKey] ?? [];
  const selectedDueTopics = learningMap.dueTopicsByDay[selectedKey] ?? [];
  const isFutureSelected = selectedKey > todayKey;

  const upcoming7 = useMemo(() => getUpcomingReviews(state.cards, todayKey, 7), [state.cards, todayKey]);

  const goalSec = Math.max(60, state.focus.goalMinutes * 60);

  return (
    <div className="calendar-layout">
      <section className="calendar-main" aria-label={s.calendar.title}>
        <header className="calendar-header">
          <div className="calendar-title-group">
            <AnimatePresence mode="wait" initial={false}>
              <motion.h2
                key={`${monthKey}-${lang}`}
                className="calendar-month-title tabular-nums"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: direction * 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: direction * -12 }}
                transition={{ duration: 0.22, ease: MOTION_EASE }}
              >
                {formatMonthYear(viewYear, viewMonth, lang)}
              </motion.h2>
            </AnimatePresence>
          </div>

          <div className="calendar-nav-controls">
            {onOpenWeeklyReport && (
              <button
                type="button"
                className="btn btn-sm calendar-report-btn"
                onClick={onOpenWeeklyReport}
                data-testid="open-weekly-report"
              >
                {lang === 'en' ? 'Weekly report' : 'Báo cáo tuần'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={goToday}
            >
              {s.calendar.todayBtn}
            </button>
            <button
              type="button"
              className="icon-btn-bordered"
              onClick={() => shiftMonth(-1)}
              aria-label={s.calendar.prevMonth}
            >
              <ChevronLeft size={16} strokeWidth={1.9} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn-bordered"
              onClick={() => shiftMonth(1)}
              aria-label={s.calendar.nextMonth}
            >
              <ChevronRight size={16} strokeWidth={1.9} aria-hidden="true" />
            </button>
          </div>
        </header>

        <ExamCountdownStrip
          exams={state.exams ?? []}
          todayKey={todayKey}
          language={lang}
          state={state}
          onAddExam={onAddExam}
          onDeleteExam={onDeleteExam}
        />

        <div className="calendar-weekdays" aria-hidden="true">
          {weekdayHeaders.map((wd) => (
            <div key={wd} className="calendar-weekday-cell">
              {wd}
            </div>
          ))}
        </div>

        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div
            key={monthKey}
            custom={direction}
            className="calendar-grid"
            data-testid="calendar-grid"
            data-row-count={grid.rowCount}
            data-days-in-month={grid.daysInMonth}
            style={{ gridTemplateRows: `repeat(${grid.rowCount}, minmax(0, 1fr))` }}
            initial={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, x: direction * 24 }
            }
            animate={{ opacity: 1, x: 0 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, x: direction * -24 }
            }
            transition={{ duration: 0.26, ease: MOTION_EASE }}
          >
            {grid.cells.map((cell, idx) => {
              if (!cell) {
                return <div key={`blank-${idx}`} className="calendar-cell-empty" aria-hidden="true" />;
              }

              const dayCards = cardsForDay.get(cell.key) ?? [];
              const focusSec = state.focus.daily[cell.key] ?? 0;
              const focusRatio = Math.min(1, focusSec / goalSec);
              const revCount = totalReviewsForDay(state.stats.reviewLog[cell.key]);
              const dayCompletedMissions = learningMap.completedByDay[cell.key] ?? [];
              const dayDueTopics = learningMap.dueTopicsByDay[cell.key] ?? [];
              const hasLearningActivity =
                dayCompletedMissions.length > 0 || dayDueTopics.length > 0;
              const isToday = cell.key === todayKey;
              const isPast = cell.key < todayKey;
              const isSelected = cell.key === selectedKey;
              const heatScore =
                (focusSec >= goalSec ? 2 : focusSec > 0 ? 1 : 0) +
                (revCount >= 5 ? 2 : revCount > 0 ? 1 : 0) +
                (dayCompletedMissions.length > 0 ? 1 : 0);
              const heatLevel = Math.min(4, heatScore);
              const tooltipParts = [
                focusSec > 0 ? formatDuration(focusSec, lang) : null,
                revCount > 0 ? s.calendar.reviewedCount(revCount) : null,
                dayCards.length > 0
                  ? lang === 'en'
                    ? `${dayCards.length} ${dayCards.length === 1 ? 'card' : 'cards'}`
                    : `${dayCards.length} ${s.summary.cardsUnit}`
                  : null,
              ].filter(Boolean);

              return (
                <button
                  key={cell.key}
                  type="button"
                  data-heat={heatLevel > 0 ? heatLevel : undefined}
                  className={`calendar-cell${isToday ? ' is-today' : ''}${isPast ? ' is-past' : ''}${isSelected ? ' is-selected' : ''}`}
                  onClick={() => setSelectedKey(cell.key)}
                >
                  {tooltipParts.length > 0 && (
                    <span className="calendar-cell-tooltip" aria-hidden="true">
                      {tooltipParts.join(' · ')}
                    </span>
                  )}
                  {isSelected && (
                    <motion.span
                      layoutId="calendar-selected-ring"
                      className="calendar-selected-ring"
                      transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                      aria-hidden="true"
                    />
                  )}
                  <div className="calendar-cell-top">
                    <span className="calendar-day-num tabular-nums">{cell.day}</span>
                    {hasLearningActivity && (
                      <span
                        className="calendar-learning-dot"
                        title={
                          lang === 'en'
                            ? `Learning: ${dayCompletedMissions.length} done, ${dayDueTopics.length} due`
                            : `Học tập: ${dayCompletedMissions.length} xong, ${dayDueTopics.length} đến hạn`
                        }
                        aria-hidden="true"
                      />
                    )}
                    {revCount > 0 && (
                      <span
                        className="calendar-reviewed-dot"
                        title={s.calendar.reviewedCount(revCount)}
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  <div className="calendar-cell-mid">
                    {dayCards.length > 0 && (
                      <span className="calendar-due-chip tabular-nums">
                        {lang === 'en'
                          ? `${dayCards.length} ${dayCards.length === 1 ? 'card' : 'cards'}`
                          : `${dayCards.length} ${s.summary.cardsUnit}`}
                      </span>
                    )}
                  </div>

                  <div className="calendar-focus-track" aria-hidden="true">
                    {focusRatio > 0 && (
                      <motion.div
                        className="calendar-focus-bar"
                        initial={prefersReduced ? false : { scaleX: 0 }}
                        animate={{ scaleX: focusRatio }}
                        transition={{ duration: 0.45, ease: MOTION_EASE }}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </section>

      <aside className="calendar-detail-panel" aria-label={s.calendar.dueHeading}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${selectedKey}-${lang}`}
            className="calendar-detail-body"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -10 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
          >
            <div className="calendar-panel-header">
              <div className="calendar-panel-title-row">
                <Calendar size={16} strokeWidth={1.85} aria-hidden="true" />
                <h3>{formatDateLabel(selectedKey, lang)}</h3>
              </div>
              {isFutureSelected && (
                <span className="calendar-future-badge">
                  {lang === 'en' ? 'Scheduled' : 'Dự kiến ôn'}
                </span>
              )}
            </div>

            <div className="calendar-day-metrics">
              <div className="calendar-metric-box">
                <Timer size={14} strokeWidth={1.85} aria-hidden="true" />
                <span className="tabular-nums">
                  {s.calendar.focusLabel}: {formatDuration(selectedFocusSec, lang)}
                </span>
              </div>
              <div className="calendar-metric-box">
                <CheckCircle2 size={14} strokeWidth={1.85} aria-hidden="true" />
                <span className="tabular-nums">
                  {s.calendar.legendReviewed}: {s.calendar.reviewedCount(selectedReviews)}
                </span>
              </div>
            </div>

            {selectedLog && selectedReviews > 0 && (
              <p className="calendar-log-breakdown tabular-nums">
                {s.calendar.resultRemember}: {selectedLog.remember} / {s.calendar.resultEasy}:{' '}
                {selectedLog.easy} / {s.calendar.resultForget}: {selectedLog.forget}
              </p>
            )}

            <div className="calendar-panel-section">
              <h4 className="calendar-section-heading">
                {isFutureSelected
                  ? lang === 'en'
                    ? 'Scheduled reviews'
                    : 'Thẻ dự kiến ôn'
                  : s.calendar.dueHeading}{' '}
                ({selectedCards.length})
              </h4>
              {selectedCards.length === 0 ? (
                <div className="calendar-empty-day-card">
                  <svg
                    className="calendar-empty-day-mochi"
                    viewBox="0 0 96 96"
                    width={52}
                    height={52}
                    fill="none"
                    aria-hidden="true"
                  >
                    <defs>
                      <radialGradient id="uhMochiMintGrad" cx="42%" cy="32%" r="68%">
                        <stop offset="0%" stopColor="#f6fff9" />
                        <stop offset="68%" stopColor="#d9f5e6" />
                        <stop offset="100%" stopColor="#b2e2c8" />
                      </radialGradient>
                    </defs>
                    <ellipse cx="48" cy="83" rx="25" ry="5" fill="rgba(15, 23, 42, 0.12)" />
                    <path d="M48 22 C48 15 54 11 59 13 C56 19 52 21 48 22 Z" fill="#52bd78" />
                    <path
                      d="M18 54 C18 33 30 22 48 22 C66 22 78 33 78 54 C78 72 67 80 48 80 C29 80 18 72 18 54 Z"
                      fill="url(#uhMochiMintGrad)"
                      stroke="rgba(70, 150, 108, 0.28)"
                      strokeWidth="1.5"
                    />
                    <ellipse cx="33" cy="56" rx="5.2" ry="3" fill="#ff9682" opacity="0.55" />
                    <ellipse cx="63" cy="56" rx="5.2" ry="3" fill="#ff9682" opacity="0.55" />
                    <circle cx="38" cy="48" r="3.6" fill="#2c3530" />
                    <circle cx="58" cy="48" r="3.6" fill="#2c3530" />
                    <circle cx="39.2" cy="46.7" r="1.2" fill="#ffffff" />
                    <circle cx="59.2" cy="46.7" r="1.2" fill="#ffffff" />
                    <path
                      d="M43 56 Q48 60.5 53 56"
                      stroke="#2c3530"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                  <div className="calendar-empty-day-copy">
                    <p className="calendar-empty-copy">{s.calendar.emptyDay}</p>
                    {onOpenLearning ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={onOpenLearning}
                      >
                        <span>{lang === 'en' ? 'Plan study session' : 'Lên kế hoạch học'}</span>
                        <ArrowRight size={12} strokeWidth={2} aria-hidden="true" />
                      </button>
                    ) : (
                      selectedKey !== todayKey && (
                        <button type="button" className="btn btn-sm" onClick={goToday}>
                          {s.calendar.todayBtn}
                        </button>
                      )
                    )}
                  </div>
                </div>
              ) : (
                <ul className="calendar-card-list">
                  {selectedCards.map((c) => {
                    const col = COLUMN_MAP[c.column];
                    const colLabels = getColumnLabels(c.column, lang);
                    return (
                      <li
                        key={c.id}
                        className="calendar-card-item"
                        style={{ '--col-hue': col.hue } as CSSProperties}
                      >
                        <span className="calendar-item-dot" aria-hidden="true" />
                        <div className="calendar-item-body">
                          <span className="calendar-item-title">{c.title}</span>
                          <span className="calendar-item-meta">{colLabels.title}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {(selectedCompletedMissions.length > 0 ||
              selectedDueTopics.length > 0 ||
              state.learning.goals.length > 0) && (
              <div
                className="calendar-panel-section calendar-learning-section"
                data-testid="calendar-learning-section"
              >
                <h4 className="calendar-section-heading">
                  <GraduationCap size={13} strokeWidth={1.9} aria-hidden="true" />
                  <span>{lang === 'en' ? 'Learning' : 'Học tập'}</span>
                </h4>
                {selectedCompletedMissions.length === 0 && selectedDueTopics.length === 0 ? (
                  <p className="calendar-empty-copy">
                    {lang === 'en'
                      ? 'No missions or due topics on this day.'
                      : 'Chưa có nhiệm vụ hoặc chủ đề đến hạn ngày này.'}
                  </p>
                ) : (
                  <ul className="calendar-learning-list">
                    {selectedCompletedMissions.map((m) => (
                      <li key={m.id} className="calendar-card-item">
                        <span className="calendar-learning-dot" aria-hidden="true" />
                        <div className="calendar-item-body">
                          <span className="calendar-item-title">{m.title}</span>
                          <span className="calendar-item-meta">
                            {lang === 'en'
                              ? `Completed · ${m.subject}`
                              : `Hoàn thành · ${m.subject}`}
                          </span>
                        </div>
                      </li>
                    ))}
                    {selectedDueTopics.map((t, i) => (
                      <li key={`${t.goalId}-${t.topicTitle}-${i}`} className="calendar-card-item">
                        <span className="calendar-learning-dot" aria-hidden="true" />
                        <div className="calendar-item-body">
                          <span className="calendar-item-title">{t.topicTitle}</span>
                          <span className="calendar-item-meta">
                            {lang === 'en'
                              ? `Due review · ${t.goalSubject}`
                              : `Ôn tập · ${t.goalSubject}`}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {onOpenLearning && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    data-testid="calendar-open-learning-btn"
                    onClick={onOpenLearning}
                  >
                    <span>{lang === 'en' ? 'Open Learning' : 'Mở Học tập'}</span>
                    <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="calendar-panel-section calendar-upcoming-section">
          <h4 className="calendar-section-heading">
            <Clock size={13} strokeWidth={1.85} aria-hidden="true" />
            <span>{lang === 'en' ? 'Next 7 days' : 'Nhắc ôn 7 ngày tới'}</span>
          </h4>
          {upcoming7.every((d) => d.total === 0) ? (
            <p className="upcoming-empty" data-testid="upcoming-empty">
              {lang === 'en' ? 'Nothing due in the next 7 days.' : 'Không có thẻ nào cần ôn trong 7 ngày tới.'}
            </p>
          ) : (
          <ul className="upcoming-list">
            {upcoming7.map((day) => (
              <li key={day.dateKey} className={`upcoming-row${day.total === 0 ? ' is-empty' : ''}`}>
                <div className="upcoming-date-col">
                  <span>
                    {day.isToday ? s.calendar.todayBtn : formatDateLabel(day.dateKey, lang)}
                  </span>
                  <span className="upcoming-total tabular-nums">
                    {lang === 'en'
                      ? `${day.total} ${day.total === 1 ? 'card' : 'cards'}`
                      : `${day.total} ${s.summary.cardsUnit}`}
                  </span>
                </div>
                {day.groups.length > 0 && (
                  <div className="upcoming-rounds">
                    {day.groups.map((g) => (
                      <span
                        key={g.colId}
                        className="upcoming-round-chip tabular-nums"
                        style={{ '--col-hue': g.hue } as CSSProperties}
                      >
                        {lang === 'en'
                          ? `R${g.round} (${g.days}d): ${g.count}`
                          : `Lần ${g.round} (${g.days}d): ${g.count}`}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

export const CalendarView = memo(CalendarViewImpl);
