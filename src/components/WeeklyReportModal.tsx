import { ChevronLeft, ChevronRight, Lightbulb, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { bucketLabel, buildWeeklyReport, weekStartKey, type DistractionCounts, type WeeklyReport } from '../lib/weekly-report';
import { buildStudyHeatmap, computeGoldenFocusHours } from '../lib/study-insights';
import { addDays, parseDateKey } from '../lib/time';
import type { AppLanguage, AppState } from '../types';
import { MOTION_EASE } from '../motion';

interface WeeklyReportModalProps {
  open: boolean;
  state: AppState;
  todayKey: string;
  language: AppLanguage;
  /** Week (any date key inside it) to show when the modal opens; defaults to the current week. */
  initialWeek?: string;
  onClose: () => void;
}

const T = {
  vi: {
    title: 'Báo cáo tuần',
    prev: 'Tuần trước',
    next: 'Tuần sau',
    thisWeek: 'Tuần này',
    close: 'Đóng',
    focusTime: 'Thời gian focus',
    ofGoal: (goal: string) => `/ ${goal} mục tiêu`,
    sessions: 'Phiên hoàn thành',
    quality: 'Chất lượng TB',
    vsPrev: 'so với tuần trước',
    noBaseline: 'Chưa có tuần trước để so sánh',
    chartTitle: 'Phút focus mỗi ngày',
    goalLine: 'Mục tiêu ngày',
    best: 'Ngày tốt nhất',
    bestTime: 'Khung giờ tập trung',
    noSessions: 'Chưa có phiên nào',
    sessionsUnit: 'phiên',
    distractions: 'Mất tập trung',
    thisWk: 'Tuần này',
    lastWk: 'Tuần trước',
    phone: 'Cầm điện thoại',
    looking: 'Nhìn đi chỗ khác',
    away: 'Rời bàn',
    drowsy: 'Buồn ngủ',
    posture: 'Sai tư thế',
    noMeasure: 'Bật Giám sát tập trung để đo phần này.',
    plan: 'Plan',
    planDone: 'Việc hoàn thành',
    planNone: 'Chưa có việc nào hoàn thành tuần này.',
    topFocused: 'Focus nhiều nhất',
    estimate: 'Ước tính',
    memory: 'Ghi nhớ',
    reviews: 'Lượt ôn',
    retention: 'Nhớ đúng',
    mastered: 'Thẻ đã thuộc',
    insights: 'Nhận xét',
    tableView: 'Bảng số liệu',
    day: 'Ngày',
    minutes: 'Phút',
    weekdays: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    hUnit: 'g',
    mUnit: 'p',
    range: (a: string, b: string) => `${a} – ${b}`,
  },
  en: {
    title: 'Weekly report',
    prev: 'Previous week',
    next: 'Next week',
    thisWeek: 'This week',
    close: 'Close',
    focusTime: 'Focus time',
    ofGoal: (goal: string) => `/ ${goal} goal`,
    sessions: 'Sessions completed',
    quality: 'Avg quality',
    vsPrev: 'vs last week',
    noBaseline: 'No previous week to compare',
    chartTitle: 'Focus minutes per day',
    goalLine: 'Daily goal',
    best: 'Best day',
    bestTime: 'Best time of day',
    noSessions: 'No sessions yet',
    sessionsUnit: 'sessions',
    distractions: 'Distractions',
    thisWk: 'This week',
    lastWk: 'Last week',
    phone: 'Phone',
    looking: 'Looking away',
    away: 'Away from desk',
    drowsy: 'Drowsy',
    posture: 'Posture',
    noMeasure: 'Turn on Focus Guard to measure this.',
    plan: 'Plan',
    planDone: 'Items finished',
    planNone: 'No items finished this week.',
    topFocused: 'Most focused',
    estimate: 'Estimate',
    memory: 'Memory',
    reviews: 'Reviews',
    retention: 'Remembered',
    mastered: 'Cards mastered',
    insights: 'Insights',
    tableView: 'Data table',
    day: 'Day',
    minutes: 'Min',
    weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    hUnit: 'h',
    mUnit: 'm',
    range: (a: string, b: string) => `${a} – ${b}`,
  },
} as const;

function dur(sec: number, lang: 'vi' | 'en'): string {
  const mins = Math.round(sec / 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const t = T[lang];
  if (h === 0) return `${m}${t.mUnit}`;
  return m === 0 ? `${h}${t.hUnit}` : `${h}${t.hUnit}${String(m).padStart(2, '0')}`;
}

function shortDate(key: string): string {
  const { month, day } = parseDateKey(key);
  return `${day}/${month}`;
}

/** ↑ / ↓ delta chip. `goodWhenUp` flips the colour meaning (fewer distractions is good). */
function Delta({ pct, goodWhenUp = true, note }: { pct: number | null; goodWhenUp?: boolean; note: string }) {
  if (pct === null) return <span className="wr-delta is-flat">{note}</span>;
  if (pct === 0) return <span className="wr-delta is-flat">= {note}</span>;
  const up = pct > 0;
  const good = up === goodWhenUp;
  return (
    <span className={`wr-delta ${good ? 'is-good' : 'is-bad'}`}>
      <span aria-hidden="true">{up ? '↑' : '↓'}</span> {Math.abs(pct)}% {note}
    </span>
  );
}

const CHART_W = 560;
const CHART_H = 190;
const PAD = { l: 34, r: 8, t: 22, b: 26 };

function FocusBars({ report, lang }: { report: WeeklyReport; lang: 'vi' | 'en' }) {
  const t = T[lang];
  const goalMin = report.goalSecWeek / 7 / 60;
  const maxMin = Math.max(goalMin, ...report.daily.map((d) => d.sec / 60), 30);
  const niceMax = Math.ceil(maxMin / 30) * 30;
  const innerW = CHART_W - PAD.l - PAD.r;
  const innerH = CHART_H - PAD.t - PAD.b;
  const slot = innerW / 7;
  const barW = Math.min(34, slot * 0.56);
  const y = (min: number) => PAD.t + innerH - (min / niceMax) * innerH;
  const goalY = y(goalMin);
  const ticks = [0, niceMax / 2, niceMax];

  return (
    <svg
      className="wr-chart"
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      role="img"
      aria-label={`${t.chartTitle}: ${report.daily.map((d, i) => `${t.weekdays[i]} ${Math.round(d.sec / 60)}`).join(', ')}`}
    >
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={PAD.l} x2={CHART_W - PAD.r} y1={y(tick)} y2={y(tick)} className="wr-grid" />
          <text x={PAD.l - 6} y={y(tick) + 4} textAnchor="end" className="wr-axis">
            {Math.round(tick)}
          </text>
        </g>
      ))}
      {report.daily.map((d, i) => {
        const min = d.sec / 60;
        const h = Math.max(0, innerH - (y(min) - PAD.t));
        const x = PAD.l + slot * i + (slot - barW) / 2;
        return (
          <g key={d.key} className={`wr-bar${d.isBest ? ' is-best' : ''}${d.isToday ? ' is-today' : ''}`}>
            <title>{`${t.weekdays[i]} ${shortDate(d.key)}: ${dur(d.sec, lang)}`}</title>
            {/* wide invisible hit area so thin bars are easy to hover */}
            <rect x={PAD.l + slot * i} y={PAD.t} width={slot} height={innerH} fill="transparent" />
            {h > 0 && <rect x={x} y={y(min)} width={barW} height={h} rx={4} className="wr-bar-fill" />}
            {d.isBest && h > 0 && (
              <text x={x + barW / 2} y={y(min) - 6} textAnchor="middle" className="wr-bar-label">
                {dur(d.sec, lang)}
              </text>
            )}
            <text x={x + barW / 2} y={CHART_H - 8} textAnchor="middle" className="wr-axis wr-axis-x">
              {t.weekdays[i]}
            </text>
          </g>
        );
      })}
      <line x1={PAD.l} x2={CHART_W - PAD.r} y1={goalY} y2={goalY} className="wr-goal" />
      <text x={CHART_W - PAD.r} y={goalY - 5} textAnchor="end" className="wr-goal-label">
        {t.goalLine} {dur(goalMin * 60, lang)}
      </text>
    </svg>
  );
}

function DistractionRows({
  cur,
  prev,
  lang,
}: {
  cur: DistractionCounts;
  prev: DistractionCounts;
  lang: 'vi' | 'en';
}) {
  const t = T[lang];
  const rows: [string, number, number][] = [
    [t.phone, cur.phone, prev.phone],
    [t.looking, cur.lookingAway, prev.lookingAway],
    [t.away, cur.away, prev.away],
    [t.drowsy, cur.drowsy, prev.drowsy],
    [t.posture, cur.posture, prev.posture],
  ];
  const max = Math.max(1, ...rows.flatMap(([, a, b]) => [a, b]));
  return (
    <div className="wr-dist" role="table" aria-label={t.distractions}>
      {rows.map(([label, a, b]) => (
        <div className="wr-dist-row" role="row" key={label}>
          <span className="wr-dist-label" role="cell">{label}</span>
          <span className="wr-dist-bars" role="cell">
            <span className="wr-dist-bar is-cur" style={{ transform: `scaleX(${a / max})` }} />
            <span className="wr-dist-bar is-prev" style={{ transform: `scaleX(${b / max})` }} />
          </span>
          <span className="wr-dist-num tabular-nums" role="cell">
            <b>{a}</b> <span className="wr-dist-prevnum">({b})</span>
          </span>
        </div>
      ))}
      <div className="wr-legend" aria-hidden="true">
        <span><i className="is-cur" /> {t.thisWk}</span>
        <span><i className="is-prev" /> {t.lastWk}</span>
      </div>
    </div>
  );
}

function WeeklyReportModalImpl({ open, state, todayKey, language, initialWeek, onClose }: WeeklyReportModalProps) {
  const reduce = useReducedMotion();
  const lang: 'vi' | 'en' = language === 'en' ? 'en' : 'vi';
  const t = T[lang];
  const currentWeek = weekStartKey(todayKey);
  const baseWeek = weekStartKey(initialWeek ?? todayKey);
  const [picked, setPicked] = useState<string | null>(null);
  const weekStart = picked ?? baseWeek;
  const setWeekStart = setPicked;
  const close = useCallback(() => {
    setPicked(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, close]);

  const report = useMemo(
    () => (open ? buildWeeklyReport(state, weekStart, todayKey, state.settings.tz, lang) : null),
    [open, state, weekStart, todayKey, lang]
  );
  const heatmap = useMemo(
    () => (open ? buildStudyHeatmap(state.focus.daily, state.stats.reviewLog, todayKey, 26) : null),
    [open, state.focus.daily, state.stats.reviewLog, todayKey]
  );
  const goldenWindow = useMemo(
    () => (open ? computeGoldenFocusHours(state.focus.sessions, lang) : null),
    [open, state.focus.sessions, lang]
  );

  const isCurrent = weekStart === currentWeek;
  const goalWeekSec = report?.goalSecWeek ?? 0;

  return (
    <AnimatePresence>
      {open && report && (
        <motion.div
          key="weekly-report"
          className="wr-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0.01 : 0.2 }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <motion.div
            className="wr-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wr-title"
            data-testid="weekly-report"
            initial={reduce ? false : { opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: reduce ? 0.01 : 0.3, ease: MOTION_EASE }}
          >
            <header className="wr-head">
              <div>
                <h2 id="wr-title" className="wr-title">{t.title}</h2>
                <p className="wr-range tabular-nums">
                  {t.range(shortDate(report.range.startKey), shortDate(report.range.endKey))}
                  {isCurrent ? ` · ${t.thisWeek}` : ''}
                </p>
              </div>
              <div className="wr-nav">
                <button type="button" className="icon-btn-bordered" onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label={t.prev}>
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn-bordered"
                  onClick={() => setWeekStart(addDays(weekStart, 7))}
                  disabled={isCurrent}
                  aria-label={t.next}
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
                <button type="button" className="icon-btn-bordered" onClick={close} aria-label={t.close} autoFocus>
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="wr-body">
              {goldenWindow && (
                <div className="wr-golden-banner" role="status">
                  <Lightbulb size={16} aria-hidden="true" />
                  <span>{goldenWindow.insightText}</span>
                </div>
              )}

              {report.insights.length > 0 && (
                <ul className="wr-insights" aria-label={t.insights}>
                  {report.insights.map((i) => (
                    <li key={i.kind}>
                      <Lightbulb size={15} aria-hidden="true" />
                      <span>{i.text}</span>
                    </li>
                  ))}
                </ul>
              )}

              <section className="wr-kpis" aria-label={t.focusTime}>
                <div className="wr-kpi">
                  <span className="wr-kpi-label">{t.focusTime}</span>
                  <span className="wr-kpi-value tabular-nums">{dur(report.focus.totalSec, lang)}</span>
                  <span className="wr-kpi-sub tabular-nums">{t.ofGoal(dur(goalWeekSec, lang))}</span>
                  <Delta pct={report.focusDeltaPct} note={report.focusDeltaPct === null ? t.noBaseline : t.vsPrev} />
                </div>
                <div className="wr-kpi">
                  <span className="wr-kpi-label">{t.sessions}</span>
                  <span className="wr-kpi-value tabular-nums">{report.focus.sessions}</span>
                  <Delta
                    pct={
                      report.prevFocus.sessions > 0
                        ? Math.round(((report.focus.sessions - report.prevFocus.sessions) / report.prevFocus.sessions) * 100)
                        : null
                    }
                    note={t.vsPrev}
                  />
                </div>
                <div className="wr-kpi">
                  <span className="wr-kpi-label">{t.quality}</span>
                  <span className="wr-kpi-value tabular-nums">
                    {report.focus.avgQuality === null ? '—' : `${report.focus.avgQuality}%`}
                  </span>
                  <span className="wr-kpi-sub tabular-nums">
                    {report.focus.avgQuality !== null && report.prevFocus.avgQuality !== null
                      ? `${report.focus.avgQuality - report.prevFocus.avgQuality >= 0 ? '+' : ''}${report.focus.avgQuality - report.prevFocus.avgQuality} ${lang === 'en' ? 'pts' : 'điểm'} ${t.vsPrev}`
                      : report.focus.avgQuality === null
                        ? t.noMeasure
                        : t.noBaseline}
                  </span>
                </div>
              </section>

              <section className="wr-section" aria-labelledby="wr-chart-h">
                <h3 id="wr-chart-h" className="wr-h">{t.chartTitle}</h3>
                <FocusBars report={report} lang={lang} />
                <details className="wr-table">
                  <summary>{t.tableView}</summary>
                  <table>
                    <thead><tr><th>{t.day}</th><th>{t.minutes}</th></tr></thead>
                    <tbody>
                      {report.daily.map((d, i) => (
                        <tr key={d.key}><td>{t.weekdays[i]} {shortDate(d.key)}</td><td className="tabular-nums">{Math.round(d.sec / 60)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </section>

              <div className="wr-grid2">
                <section className="wr-section" aria-labelledby="wr-time-h">
                  <h3 id="wr-time-h" className="wr-h">{t.bestTime}</h3>
                  <ul className="wr-buckets">
                    {report.buckets.map((b) => (
                      <li key={b.bucket} className={report.bestBucket?.bucket === b.bucket ? 'is-best' : ''}>
                        <span>{bucketLabel(b.bucket, lang)}</span>
                        <span className="tabular-nums">
                          {b.sessions === 0
                            ? '—'
                            : `${b.sessions} ${t.sessionsUnit}${b.avgQuality !== null ? ` · ${b.avgQuality}%` : ''}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="wr-section" aria-labelledby="wr-dist-h">
                  <h3 id="wr-dist-h" className="wr-h">{t.distractions}</h3>
                  {report.distractions.sessionsMeasured === 0 && report.prevDistractions.sessionsMeasured === 0 ? (
                    <p className="wr-muted">{t.noMeasure}</p>
                  ) : (
                    <DistractionRows cur={report.distractions} prev={report.prevDistractions} lang={lang} />
                  )}
                </section>
              </div>

              <div className="wr-grid2">
                <section className="wr-section" aria-labelledby="wr-plan-h">
                  <h3 id="wr-plan-h" className="wr-h">{t.plan}</h3>
                  <p className="wr-stat"><b className="tabular-nums">{report.plan.completed.length}</b> {t.planDone.toLowerCase()}</p>
                  {report.plan.completed.length === 0 && <p className="wr-muted">{t.planNone}</p>}
                  {report.plan.topFocused.length > 0 && (
                    <ul className="wr-top">
                      {report.plan.topFocused.map((i) => (
                        <li key={i.id}>
                          <span className="wr-top-title">{i.title}</span>
                          <span className="tabular-nums wr-top-num">
                            {dur(i.focusedSec, lang)}
                            {i.estimateSec ? ` / ${dur(i.estimateSec, lang)}` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="wr-section" aria-labelledby="wr-mem-h">
                  <h3 id="wr-mem-h" className="wr-h">{t.memory}</h3>
                  <dl className="wr-mem">
                    <div><dt>{t.reviews}</dt><dd className="tabular-nums">{report.memory.reviews}</dd></div>
                    <div><dt>{t.retention}</dt><dd className="tabular-nums">{report.memory.retentionPct === null ? '—' : `${report.memory.retentionPct}%`}</dd></div>
                    <div><dt>{t.mastered}</dt><dd className="tabular-nums">{report.memory.masteredCards}</dd></div>
                  </dl>
                </section>
              </div>

              {report.reflections.length > 0 && (
                <section className="wr-section" aria-labelledby="wr-reflections-h" data-testid="wr-reflections">
                  <h3 id="wr-reflections-h" className="wr-h">
                    {lang === 'en' ? 'Session Reflections' : 'Nhật ký phiên học'}
                  </h3>
                  <ul className="wr-reflections-list">
                    {report.reflections.map((refItem) => (
                      <li key={refItem.id} className="wr-reflection-row">
                        <span className="wr-reflection-text">{refItem.text}</span>
                        <span className="wr-reflection-meta tabular-nums">
                          {shortDate(refItem.day)} · {refItem.focusMinutes}{t.mUnit}
                          {refItem.quality !== null ? ` · ${refItem.quality}%` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {heatmap && (
                <section className="wr-section" aria-labelledby="wr-heatmap-h">
                  <div className="wr-heatmap-head">
                    <h3 id="wr-heatmap-h" className="wr-h">
                      {lang === 'en' ? 'Study activity (26 weeks)' : 'Biểu đồ nhiệt học tập (26 tuần)'}
                    </h3>
                    <span className="wr-muted tabular-nums">
                      {lang === 'en'
                        ? `${heatmap.activeDays} active days · ${heatmap.longestStreak}d best streak`
                        : `${heatmap.activeDays} ngày học · chuỗi dài nhất ${heatmap.longestStreak} ngày`}
                    </span>
                  </div>
                  <div
                    className="wr-heatmap-grid"
                    role="img"
                    aria-label={lang === 'en' ? '26-week study activity heatmap' : 'Biểu đồ nhiệt học tập 26 tuần'}
                  >
                    {heatmap.cells.map((cell) => (
                      <span
                        key={cell.dateKey}
                        className={`wr-heatmap-cell is-lv-${cell.level}`}
                        title={`${cell.dateKey}: ${Math.round(cell.focusSec / 60)}m focus · ${cell.reviews} ${lang === 'en' ? 'reviews' : 'lượt ôn'}`}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const WeeklyReportModal = memo(WeeklyReportModalImpl);
