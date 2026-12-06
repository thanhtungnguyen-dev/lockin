import { memo } from 'react';
import {
  Maximize2,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  Timer,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, useLayoutEffect } from 'react';
import { focusRemainingMs, getActiveFocusSession } from '../lib/focus';
import { formatDuration, formatGoal, getStrings } from '../lib/i18n';
import { formatCountdown } from '../lib/time';
import { MOTION_EASE, MOTION_SPRING } from '../motion';
import type { AppState } from '../types';
import { FocusHistory } from './FocusHistory';

const MINI_POS_STORAGE_KEY = 'ontap:focus-mini-pos:v1';
const DRAG_THRESHOLD_PX = 5;

interface MiniPos {
  left: number;
  top: number;
}

function clampMiniPos(left: number, top: number, width: number, height: number): MiniPos {
  if (typeof window === 'undefined') return { left, top };
  const maxLeft = Math.max(12, window.innerWidth - width - 12);
  const maxTop = Math.max(52, window.innerHeight - height - 12);
  return {
    left: Math.round(Math.max(12, Math.min(maxLeft, left))),
    top: Math.round(Math.max(52, Math.min(maxTop, top))),
  };
}

function loadSavedMiniPos(): MiniPos | null {
  try {
    const raw = window.localStorage.getItem(MINI_POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MiniPos>;
    if (typeof parsed.left === 'number' && typeof parsed.top === 'number') {
      return clampMiniPos(parsed.left, parsed.top, 160, 52);
    }
  } catch {
    // Ignore storage issues
  }
  return null;
}

function saveMiniPos(pos: MiniPos | null): void {
  if (!pos) return;
  try {
    window.localStorage.setItem(MINI_POS_STORAGE_KEY, JSON.stringify(pos));
  } catch {
    // Ignore storage issues
  }
}

interface FocusMiniProps {
  visible: boolean;
  state: AppState;
  now: number;
  todayKey: string;
  liveFocusSec: number;
  youtubePlaying: boolean;
  guardStatus?: 'off' | 'watching' | 'distracted';
  isDesktop?: boolean;
  onSetGoal: (minutes: number) => void;
  onOpenRoom: () => void;
  onQuickStart25: () => void;
  onTogglePause?: () => void;
  onPopOutDesktop?: () => void;
}

function FocusMiniImpl({
  visible,
  state,
  now,
  todayKey,
  liveFocusSec,
  youtubePlaying,
  guardStatus = 'off',
  isDesktop = false,
  onSetGoal,
  onOpenRoom,
  onQuickStart25,
  onTogglePause,
  onPopOutDesktop,
}: FocusMiniProps) {
  const prefersReduced = useReducedMotion();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [pos, setPos] = useState<MiniPos | null>(() => loadSavedMiniPos());
  const [isDragging, setIsDragging] = useState(false);

  const anchorRef = useRef<HTMLDivElement>(null);
  const didDragRef = useRef(false);
  const posRef = useRef<MiniPos | null>(pos);
  const dragSessionRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startLeft: number;
    startTop: number;
    width: number;
    height: number;
  } | null>(null);

  useLayoutEffect(() => {
    posRef.current = pos;
  });

  const lang = state.settings.language ?? 'vi';
  const s = getStrings(lang);

  const active = getActiveFocusSession(state.focus.sessions);
  const remMs = active ? focusRemainingMs(active, now) : 0;
  const isCounting = Boolean(active && (active.status === 'active' || active.status === 'paused'));
  const isPaused = active?.status === 'paused';
  const isBreak = active?.phase === 'break';

  // Keep moved mini-pill inside viewport if the window resizes
  useEffect(() => {
    const onResize = () => {
      if (!posRef.current || !anchorRef.current) return;
      const rect = anchorRef.current.getBoundingClientRect();
      const clamped = clampMiniPos(
        posRef.current.left,
        posRef.current.top,
        rect.width || 160,
        rect.height || 52
      );
      setPos(clamped);
      saveMiniPos(clamped);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('.focus-mini-clock-actions') || target?.closest('.focus-history-popover')) {
      return;
    }
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    didDragRef.current = false;
    dragSessionRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startLeft: rect.left,
      startTop: rect.top,
      width: rect.width || 160,
      height: rect.height || 52,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragSessionRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!didDragRef.current && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
      return;
    }
    if (!didDragRef.current) {
      didDragRef.current = true;
      setIsDragging(true);
      try {
        anchorRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic events without active pointerId can safely skip capture
      }
    }
    const next = clampMiniPos(
      drag.startLeft + dx,
      drag.startTop + dy,
      drag.width,
      drag.height
    );
    setPos(next);
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragSessionRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragSessionRef.current = null;
    setIsDragging(false);
    try {
      anchorRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if not captured
    }
    if (didDragRef.current) {
      saveMiniPos(posRef.current);
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 60);
    }
  };

  const totalPhaseMs = active
    ? (isBreak ? active.breakMinutes : active.focusMinutes) * 60_000
    : 1;
  const countRatio = active
    ? Math.max(0, Math.min(1, (totalPhaseMs - remMs) / Math.max(1, totalPhaseMs)))
    : 0;

  const goalSec = Math.max(60, state.focus.goalMinutes * 60);
  const summaryRatio = Math.min(1, liveFocusSec / goalSec);
  const ringRatio = isCounting ? countRatio : summaryRatio;
  const radius = 12;
  const circ = 2 * Math.PI * radius;
  const ringStroke = isCounting
    ? isPaused
      ? 'oklch(61% 0.179 75)'
      : isBreak
        ? 'oklch(55% 0.168 155)'
        : 'oklch(55% 0.205 33)'
    : summaryRatio >= 1
      ? 'oklch(53% 0.18 150)'
      : 'oklch(55% 0.192 33)';

  const alignRight =
    typeof window !== 'undefined' && pos !== null && pos.left > window.innerWidth - 430;
  const dropDown = typeof window !== 'undefined' && pos !== null && pos.top < 360;

  return (
    <div
      ref={anchorRef}
      className={`focus-mini-anchor${isDragging ? ' is-dragging' : ''}`}
      data-moved={pos ? 'true' : 'false'}
      style={
        pos
          ? {
              left: `${pos.left}px`,
              top: `${pos.top}px`,
              bottom: 'auto',
            }
          : undefined
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
    >
      <AnimatePresence>
        {visible && !isCounting && popoverOpen && (
          <FocusHistory
            state={state}
            todayKey={todayKey}
            liveFocusSec={liveFocusSec}
            alignRight={alignRight}
            dropDown={dropDown}
            onSetGoal={onSetGoal}
            onOpenRoom={() => {
              setPopoverOpen(false);
              onOpenRoom();
            }}
            onQuickStart25={() => {
              setPopoverOpen(false);
              onQuickStart25();
            }}
            onClose={() => setPopoverOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {visible && isCounting && (
          <motion.div
            key="mini-pure-clock"
            data-testid="focus-mini-clock"
            className={`focus-mini-pill is-counting is-pure-clock${isPaused ? ' is-paused' : ''}${isBreak ? ' is-break' : ''}${isDragging ? ' is-dragging' : ''}`}
            title={s.focus.miniDragTitle}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, y: 10, scale: 0.94, transition: { duration: 0.18, ease: MOTION_EASE } }
            }
            transition={prefersReduced ? { duration: 0.14 } : MOTION_SPRING}
          >
            <button
              type="button"
              className="focus-mini-clock-trigger"
              aria-label={s.focus.miniClockAria}
              onClick={() => {
                if (didDragRef.current) return;
                onOpenRoom();
              }}
            >
              <span className="focus-mini-ring-wrap">
                <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
                  <circle
                    cx="15"
                    cy="15"
                    r={radius}
                    fill="none"
                    stroke="oklch(90% 0.028 33)"
                    strokeWidth="3"
                  />
                  <motion.circle
                    cx="15"
                    cy="15"
                    r={radius}
                    fill="none"
                    stroke={ringStroke}
                    strokeWidth="3"
                    strokeLinecap="round"
                    transform="rotate(-90 15 15)"
                    strokeDasharray={circ}
                    animate={{ strokeDashoffset: circ * (1 - ringRatio) }}
                    transition={prefersReduced ? { duration: 0.1 } : { duration: 0.45, ease: MOTION_EASE }}
                  />
                </svg>
                {guardStatus !== 'off' && (
                  <span
                    className={`focus-mini-guard-dot is-${guardStatus}`}
                    aria-hidden="true"
                  />
                )}
              </span>

              <time className="focus-mini-clock-time tabular-nums">
                {formatCountdown(remMs)}
              </time>
            </button>

            <div
              className="focus-mini-clock-actions"
              onPointerDown={(e) => e.stopPropagation()}
            >
              {onTogglePause && (
                <button
                  type="button"
                  className="focus-mini-icon-btn"
                  onClick={onTogglePause}
                  aria-label={isPaused ? s.focus.miniResumeTitle : s.focus.miniPauseTitle}
                  title={isPaused ? s.focus.miniResumeTitle : s.focus.miniPauseTitle}
                >
                  {isPaused ? (
                    <Play size={12} strokeWidth={2.3} aria-hidden="true" />
                  ) : (
                    <Pause size={12} strokeWidth={2.3} aria-hidden="true" />
                  )}
                </button>
              )}
              {isDesktop && onPopOutDesktop && (
                <button
                  type="button"
                  className="focus-mini-icon-btn"
                  onClick={onPopOutDesktop}
                  aria-label={s.focus.floatClock}
                  title={s.focus.floatClockTitle}
                >
                  <PictureInPicture2 size={12} strokeWidth={2.1} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="focus-mini-icon-btn"
                onClick={onOpenRoom}
                aria-label={s.focus.miniExpandTitle}
                title={s.focus.miniExpandTitle}
              >
                <Maximize2 size={12} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}

        {visible && !isCounting && (
          <motion.button
            key="mini-summary-pill"
            type="button"
            data-testid="focus-mini-summary"
            className={`focus-mini-pill${isDragging ? ' is-dragging' : ''}`}
            onClick={() => {
              if (didDragRef.current) return;
              setPopoverOpen((v) => !v);
            }}
            aria-expanded={popoverOpen}
            aria-label={s.focus.miniAria}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, y: 12, scale: 0.94, transition: { duration: 0.2, ease: MOTION_EASE } }
            }
            transition={prefersReduced ? { duration: 0.15 } : MOTION_SPRING}
          >
            <span className="focus-mini-idle-ring" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
              <circle
                cx="15"
                cy="15"
                r={radius}
                fill="none"
                stroke="oklch(90% 0.028 33)"
                strokeWidth="3"
              />
              <motion.circle
                cx="15"
                cy="15"
                r={radius}
                fill="none"
                stroke={ringStroke}
                strokeWidth="3"
                strokeLinecap="round"
                transform="rotate(-90 15 15)"
                strokeDasharray={circ}
                animate={{ strokeDashoffset: circ * (1 - summaryRatio) }}
                transition={prefersReduced ? { duration: 0.1 } : { duration: 0.55, ease: MOTION_EASE }}
              />
            </svg>
            <Timer className="focus-mini-idle-icon" size={13} strokeWidth={2.2} />
            </span>

            <div className="focus-mini-text">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={`summary-${lang}`}
                  className="focus-mini-primary tabular-nums"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
                  transition={{ duration: 0.16, ease: MOTION_EASE }}
                >
                  {`${formatDuration(liveFocusSec, lang)} / ${formatGoal(state.focus.goalMinutes, lang)}`}
                </motion.span>
              </AnimatePresence>
              <span className="focus-mini-secondary tabular-nums">
                {s.focus.miniGoalLabel}
              </span>
            </div>

            <AnimatePresence initial={false}>
              {youtubePlaying && (
                <motion.span
                  key="mini-music"
                  className="focus-mini-music"
                  title={s.focus.miniMusicTitle}
                  aria-hidden="true"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
                  transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                >
                  <Music size={13} strokeWidth={1.9} />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

export const FocusMini = memo(FocusMiniImpl);
