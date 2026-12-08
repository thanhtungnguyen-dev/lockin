import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Coffee,
  Gamepad2,
  PiggyBank,
  Play,
  Plus,
  Target,
  Timer,
  Trophy,
  Undo2,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  GOAL_BONUS_TOTAL_SEC,
  LEISURE_MIN_DAY_FOCUS_SEC,
  leisureRemainingMs,
  nextGoalBonus,
  type LeisureEntry,
  type LeisureState,
} from '../lib/leisure';
import { formatDuration, formatGoal, formatShortDate } from '../lib/i18n';
import { formatCountdown, formatHm, getZonedParts, type TzSetting } from '../lib/time';
import { MOTION_EASE } from '../motion';
import type { AppLanguage } from '../types';

const WITHDRAW_MINUTES = [10, 15, 30, 60] as const;

function copy(lang: AppLanguage) {
  const en = lang === 'en';
  return {
    title: en ? 'Leisure bank' : 'Quỹ giải trí',
    need: (need: string, reward: string) => (en ? `${need} more focus for +${reward}` : `Focus thêm ${need} để nhận +${reward}`),
    allBonus: en ? 'All bonuses collected today' : 'Đã nhận đủ thưởng hôm nay',
    withdraw: en ? 'Take out' : 'Rút ra',
    all: en ? 'All' : 'Tất cả',
    start: (v: string) => (en ? `Start ${v} of fun` : `Giải trí ${v}`),
    blocked: en ? 'Available after the current session.' : 'Dùng được sau khi xong phiên hiện tại.',
    extend: (v: string) => (en ? `+${v}` : `+${v}`),
    stop: en ? 'Stop & bank the rest' : 'Dừng, cất lại phần còn',
    history: en ? 'History' : 'Lịch sử',
    historyEmpty: en ? 'Nothing yet.' : 'Chưa có gì.',
    todayLabel: en ? 'Today' : 'Hôm nay',
    yesterday: en ? 'Yesterday' : 'Hôm qua',
    showMore: en ? 'Show more' : 'Xem thêm',
    kind: {
      session: (m?: number) => (en ? `Focus session${m ? ` ${m}m` : ''}` : `Phiên Focus${m ? ` ${m} phút` : ''}`),
      goal: en ? 'Daily goal reached' : 'Đạt mục tiêu ngày',
      goal2: en ? 'Doubled the daily goal' : 'Đạt x2 mục tiêu ngày',
      break: en ? 'Break between sessions' : 'Nghỉ giữa phiên',
      spend: en ? 'Leisure time' : 'Giờ giải trí',
    },
    stoppedEarly: (planned: string) => (en ? `stopped early · planned ${planned}` : `dừng sớm · dự định ${planned}`),
  };
}

const KIND_ICON = {
  session: Timer,
  goal: Target,
  goal2: Trophy,
  break: Coffee,
  spend: Gamepad2,
} as const;

interface LeisureFundCardProps {
  leisure: LeisureState | undefined;
  now: number;
  todayKey: string;
  yesterdayKey: string;
  tz: TzSetting;
  daySec: number;
  goalMinutes: number;
  language: AppLanguage;
  /** True while a focus session or break is open: withdrawing waits until it ends. */
  blocked: boolean;
  onStart: (sec: number) => void;
  onExtend: (sec: number) => void;
  onStop: () => void;
}

function LeisureFundCardImpl({
  leisure,
  now,
  todayKey,
  yesterdayKey,
  tz,
  daySec,
  goalMinutes,
  language,
  blocked,
  onStart,
  onExtend,
  onStop,
}: LeisureFundCardProps) {
  const prefersReduced = useReducedMotion();
  const c = copy(language);
  // Under a minute (an early stop, a refund) show seconds instead of a misleading "0p".
  const fmt = (sec: number) =>
    sec > 0 && sec < 60 ? (language === 'en' ? `${Math.round(sec)}s` : `${Math.round(sec)} giây`) : formatDuration(sec, language);
  // Plain words for the big numbers ("0 min", "1 h 30 min"): "0m" read like "Om".
  const clock = (sec: number, short = false) => {
    const en = language === 'en';
    if (sec > 0 && sec < 60) return en ? `${Math.round(sec)} sec` : `${Math.round(sec)} giây`;
    const total = Math.floor(sec / 60);
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (short) {
      if (!h) return en ? `${m} min` : `${m} phút`;
      return en ? `${h}h${m ? ` ${m}` : ''}` : `${h}g${m ? String(m).padStart(2, '0') : ''}`;
    }
    if (!h) return en ? `${m} min` : `${m} phút`;
    return en ? `${h} h${m ? ` ${m} min` : ''}` : `${h} giờ${m ? ` ${m} phút` : ''}`;
  };
  const balance = leisure?.balanceSec ?? 0;
  const run = leisure?.run ?? null;
  const remainingMs = leisureRemainingMs(leisure, now);
  const isRunning = Boolean(run && remainingMs > 0);

  const [pickMin, setPickMin] = useState<number | 'all'>(15);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(8);

  // A chip larger than the balance falls back to "all" so the label always matches what is taken out.
  const pick = pickMin !== 'all' && pickMin * 60 > balance ? 'all' : pickMin;
  const pickSec = pick === 'all' ? balance : pick * 60;
  const next = leisure
    ? nextGoalBonus(leisure, todayKey, daySec, goalMinutes)
    : nextGoalBonus({ balanceSec: 0, history: [], goalTier: {}, run: null }, todayKey, daySec, goalMinutes);
  const tier = leisure?.goalTier[todayKey] ?? 0;

  // Track: 0 → max(2×goal, 2h). Markers at goal (or 2h if later) and 2×goal.
  const goalSec = Math.max(60, goalMinutes * 60);
  const x1At = Math.max(LEISURE_MIN_DAY_FOCUS_SEC, goalSec);
  const x2At = Math.max(LEISURE_MIN_DAY_FOCUS_SEC, goalSec * 2);
  const trackMax = x2At;
  const fillPct = Math.min(100, (daySec / trackMax) * 100);
  const x1Pct = Math.min(100, (x1At / trackMax) * 100);
  const x1Merged = x1At >= x2At; // goal ≤ 1h: both tiers land at 2h

  const runTotalMs = run ? Math.max(1, run.sec * 1000) : 1;
  const runPct = run ? Math.max(0, Math.min(100, (remainingMs / runTotalMs) * 100)) : 0;

  const history = leisure?.history ?? [];
  const shown = history.slice(0, historyLimit);
  const dayLabel = (d: string) =>
    d === todayKey ? c.todayLabel : d === yesterdayKey ? c.yesterday : formatShortDate(d, language);

  const fade = prefersReduced
    ? { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.01 } }
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -4 },
        transition: { duration: 0.22, ease: MOTION_EASE },
      };

  return (
    <section
      className={`focus-side-card leisure-card${isRunning ? ' is-spending' : ''}`}
      data-testid="leisure-card"
      aria-label={c.title}
    >
      <header className="leisure-head">
        <span className="leisure-icon" aria-hidden="true">
          {isRunning ? <Gamepad2 size={16} strokeWidth={2} /> : <PiggyBank size={16} strokeWidth={2} />}
        </span>
        <h3 className="focus-today-heading">{c.title}</h3>
        <strong className="leisure-balance-val tabular-nums" data-testid="leisure-balance">
          {clock(balance)}
        </strong>
      </header>

      <AnimatePresence mode="wait" initial={false}>
        {isRunning && run ? (
          <motion.div key="run" className="leisure-run" {...fade}>
            <time className="leisure-run-clock tabular-nums" data-testid="leisure-countdown">
              {formatCountdown(remainingMs)}
            </time>
            <div className="leisure-run-track" aria-hidden="true">
              <span className="leisure-run-fill" style={{ width: `${runPct}%` }} />
            </div>
            <div className="leisure-run-actions">
              {[5, 15].filter((m) => balance >= 60 && (m === 5 || balance > 5 * 60)).map((m) => (
                <button
                  key={m}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onExtend(m * 60)}
                >
                  <Plus size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>{clock(Math.max(60, Math.min(balance, m * 60)), true)}</span>
                </button>
              ))}
              <button type="button" className="btn btn-ghost btn-sm leisure-stop" onClick={onStop} data-testid="leisure-stop">
                <Undo2 size={13} strokeWidth={2.1} aria-hidden="true" />
                <span>{c.stop}</span>
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="idle" className="leisure-idle" {...fade}>
            {balance > 0 && (
              <div className="leisure-withdraw">
                <div className="leisure-chips" role="radiogroup" aria-label={c.withdraw}>
                  {WITHDRAW_MINUTES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={pick === m}
                      className="leisure-chip tabular-nums"
                      disabled={blocked || balance < m * 60}
                      onClick={() => setPickMin(m)}
                    >
                      {formatGoal(m, language)}
                    </button>
                  ))}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={pick === 'all'}
                    className="leisure-chip"
                    disabled={blocked}
                    onClick={() => setPickMin('all')}
                  >
                    {c.all}
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm leisure-start"
                  data-testid="leisure-start"
                  disabled={blocked || pickSec <= 0}
                  title={blocked ? c.blocked : undefined}
                  onClick={() => onStart(pickSec)}
                >
                  <Play size={13} strokeWidth={2.3} aria-hidden="true" />
                  <span>{c.start(clock(pickSec))}</span>
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div
        className="leisure-goal"
        data-testid="leisure-goal"
        data-tier={tier}
        role="img"
        aria-label={next ? c.need(clock(next.needSec), clock(next.rewardSec)) : c.allBonus}
      >
        <div className="leisure-goal-track">
          <motion.span
            className="leisure-goal-fill"
            initial={false}
            animate={{ scaleX: fillPct / 100 }}
            transition={prefersReduced ? { duration: 0.01 } : { duration: 0.6, ease: MOTION_EASE }}
          />
        </div>
        {!x1Merged && (
          <span className={`leisure-goal-mark${tier >= 1 ? ' is-got' : ''}`} style={{ left: `${x1Pct}%` }}>
            +{clock(GOAL_BONUS_TOTAL_SEC[1], true)}
          </span>
        )}
        <span className={`leisure-goal-mark is-end${tier >= 2 ? ' is-got' : ''}`} style={{ left: '100%' }}>
          +{clock(x1Merged ? GOAL_BONUS_TOTAL_SEC[2] : GOAL_BONUS_TOTAL_SEC[2] - GOAL_BONUS_TOTAL_SEC[1], true)}
        </span>
      </div>

      <div className="leisure-history">
        <button
          type="button"
          className="leisure-history-toggle"
          aria-expanded={historyOpen}
          onClick={() => setHistoryOpen((v) => !v)}
          data-testid="leisure-history-toggle"
        >
          <span>{c.history}</span>
          {history.length > 0 && <span className="leisure-history-count tabular-nums">{history.length}</span>}
          <ChevronDown size={14} strokeWidth={2} aria-hidden="true" className="leisure-chevron" />
        </button>
        <AnimatePresence initial={false}>
          {historyOpen && (
            <motion.div
              key="history"
              className="leisure-history-body"
              initial={prefersReduced ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={prefersReduced ? { duration: 0.01 } : { duration: 0.24, ease: MOTION_EASE }}
            >
              {shown.length === 0 ? (
                <p className="leisure-hint">{c.historyEmpty}</p>
              ) : (
                <ul className="leisure-history-list">
                  {shown.map((e, i) => (
                    <HistoryRow
                      key={e.id}
                      entry={e}
                      showDay={i === 0 || shown[i - 1].day !== e.day}
                      dayText={dayLabel(e.day)}
                      timeText={formatHm(getZonedParts(e.at, tz))}
                      c={c}
                      fmt={fmt}
                    />
                  ))}
                </ul>
              )}
              {history.length > historyLimit && (
                <button type="button" className="leisure-more" onClick={() => setHistoryLimit((n) => n + 20)}>
                  {c.showMore}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

function HistoryRow({
  entry,
  showDay,
  dayText,
  timeText,
  c,
  fmt,
}: {
  entry: LeisureEntry;
  showDay: boolean;
  dayText: string;
  timeText: string;
  c: ReturnType<typeof copy>;
  fmt: (sec: number) => string;
}) {
  const Icon = KIND_ICON[entry.kind];
  const earn = entry.sec > 0;
  const label =
    entry.kind === 'session' ? c.kind.session(entry.focusMinutes) : c.kind[entry.kind];
  const early = !earn && entry.plannedSec !== undefined && entry.plannedSec > -entry.sec + 30;
  return (
    <>
      {showDay && <li className="leisure-history-day">{dayText}</li>}
      <li className={`leisure-history-row is-${entry.kind}`}>
        <span className="leisure-history-icon" aria-hidden="true">
          <Icon size={13} strokeWidth={2} />
        </span>
        <span className="leisure-history-text">
          <span>{label}</span>
          <span className="leisure-history-meta tabular-nums">
            {timeText}
            {early && entry.plannedSec ? ` · ${c.stoppedEarly(fmt(entry.plannedSec))}` : ''}
          </span>
        </span>
        <span className={`leisure-history-amt tabular-nums${earn ? ' is-earn' : ''}`}>
          {earn ? '+' : '−'}
          {fmt(Math.abs(entry.sec))}
        </span>
      </li>
    </>
  );
}

export const LeisureFundCard = memo(LeisureFundCardImpl);

function LeisurePopoverPillImpl(props: LeisureFundCardProps) {
  const { leisure, now, language } = props;
  const prefersReduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number }>({ top: 96, right: 24 });
  const wrapRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const balance = leisure?.balanceSec ?? 0;
  const run = leisure?.run ?? null;
  const remainingMs = leisureRemainingMs(leisure, now);
  const isRunning = Boolean(run && remainingMs > 0);
  const en = language === 'en';
  const clock = (sec: number) => formatDuration(sec, language);

  useEffect(() => {
    if (!open) return;
    const syncPos = () => {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (!rect) return;
      setPos({
        top: Math.round(rect.bottom + 8),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };
    syncPos();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (wrapRef.current?.contains(t) || popoverRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', syncPos);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', syncPos);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="leisure-pill-wrap">
      <button
        type="button"
        className={`leisure-pill-trigger${isRunning ? ' is-spending' : ''}${open ? ' is-open' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="leisure-pill-trigger"
        title={en ? 'Leisure bank & break rewards' : 'Quỹ giải trí & giờ nghỉ thưởng'}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="leisure-pill-icon" aria-hidden="true">
          {isRunning ? <Gamepad2 size={14} strokeWidth={2.1} /> : <PiggyBank size={14} strokeWidth={2.1} />}
        </span>
        <span className="leisure-pill-label tabular-nums" data-testid="leisure-balance">
          {isRunning ? formatCountdown(remainingMs) : clock(balance)}
        </span>
        <ChevronDown size={13} strokeWidth={2} className="leisure-pill-chevron" aria-hidden="true" />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popoverRef}
                key="leisure-popover"
                className="leisure-popover-panel"
                style={{ top: pos.top, right: pos.right }}
                role="dialog"
                aria-label={en ? 'Leisure bank' : 'Quỹ giải trí'}
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.975 }}
                transition={prefersReduced ? { duration: 0.01 } : { duration: 0.24, ease: MOTION_EASE }}
              >
                <LeisureFundCardImpl {...props} />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

export const LeisurePopoverPill = memo(LeisurePopoverPillImpl);
