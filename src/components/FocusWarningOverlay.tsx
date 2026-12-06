import { Check, EyeOff, MoonStar, PauseCircle, Smartphone, TriangleAlert, UserX } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  displayedDistractedSec,
  isEmergencyExitAvailable,
  formatWarningDuration,
  getWarningLevel,
  holdProgress,
  isCameraConfirmed,
  shouldRepeatAlert,
  WARNING_REPEAT_MS,
  type ActiveFocusWarning,
  type FocusWarningKind,
} from '../lib/focus-warning';
import { getStrings, type AppLanguage } from '../lib/i18n';
import { FocusPet } from './FocusPet';

interface FocusWarningOverlayProps {
  warning: ActiveFocusWarning | null;
  guardStatus: string;
  guardReason: string | null;
  guardDrowsy: boolean;
  language: AppLanguage;
  petEnabled?: boolean;
  /** Fires every WARNING_REPEAT_MS while a level 2+ warning stays open (1, 2, 3...). */
  onRepeat: (repeatIndex: number, warning: ActiveFocusWarning) => void;
  /** The user held the button after the camera confirmed they are back. */
  onRecommit: () => void;
  /** Urgent escape hatch (offered only after a delay): pauses the session and closes the warning. */
  onEmergencyExit?: () => void;
}

const RING_RADIUS = 78;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

function renderKindIcon(kind: FocusWarningKind) {
  switch (kind) {
    case 'phone':
      return <Smartphone size={34} />;
    case 'away':
      return <UserX size={34} />;
    case 'looking_away':
      return <EyeOff size={34} />;
    default:
      return <MoonStar size={34} />;
  }
}

function FocusWarningOverlayImpl({
  warning,
  guardStatus,
  guardReason,
  guardDrowsy,
  language,
  petEnabled = false,
  onRepeat,
  onRecommit,
  onEmergencyExit,
}: FocusWarningOverlayProps) {
  const reduceMotion = useReducedMotion();
  const s = getStrings(language).focusWarning;
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const emergencyRef = useRef<HTMLButtonElement | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const onRecommitRef = useRef(onRecommit);
  const onRepeatRef = useRef(onRepeat);
  const warningRef = useRef<ActiveFocusWarning | null>(warning);
  const [progress, setProgress] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    onRecommitRef.current = onRecommit;
    onRepeatRef.current = onRepeat;
    warningRef.current = warning;
  });

  const open = warning !== null;
  const warningId = warning?.id ?? null;
  const level = warning ? getWarningLevel(warning.alertCount) : 1;
  const repeating = open && shouldRepeatAlert(level);
  const confirmed = warning
    ? isCameraConfirmed({ kind: warning.kind, guardStatus, guardReason, guardDrowsy })
    : false;
  const confirmedRef = useRef(confirmed);
  useEffect(() => {
    confirmedRef.current = confirmed;
  }, [confirmed]);

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    holdStartRef.current = null;
    setProgress(0);
  }, []);

  const startHold = useCallback(() => {
    if (!confirmedRef.current || holdStartRef.current !== null) return;
    holdStartRef.current = performance.now();
    const tick = () => {
      const start = holdStartRef.current;
      if (start === null) return;
      if (!confirmedRef.current) {
        cancelHold();
        return;
      }
      const p = holdProgress(performance.now() - start);
      setProgress(p);
      if (p >= 1) {
        rafRef.current = null;
        holdStartRef.current = null;
        onRecommitRef.current();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [cancelHold]);

  useEffect(() => cancelHold, [cancelHold]);

  // Live "distracted for" clock.
  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open, warningId]);

  // Repeating chime / voice while a level 2+ warning stays open.
  useEffect(() => {
    if (!repeating || !warningId) return;
    let n = 0;
    const id = window.setInterval(() => {
      n += 1;
      const current = warningRef.current;
      if (current) onRepeatRef.current(n, current);
    }, WARNING_REPEAT_MS);
    return () => window.clearInterval(id);
  }, [repeating, warningId]);

  // Modal behaviour: Esc is swallowed, Tab is trapped on the button, focus never escapes.
  useEffect(() => {
    if (!open) return;
    const focusButton = () => buttonRef.current?.focus({ preventScroll: true });
    focusButton();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        // Two stops once the emergency exit is visible: hold button <-> emergency button.
        const alt = emergencyRef.current;
        if (alt && document.activeElement === buttonRef.current) alt.focus({ preventScroll: true });
        else focusButton();
        return;
      }
      // Block app-wide shortcuts (command palette, quick add...) behind the modal.
      if (e.ctrlKey || e.metaKey || e.altKey) e.stopPropagation();
    };
    const onFocusIn = (e: FocusEvent) => {
      if (e.target !== buttonRef.current && e.target !== emergencyRef.current) focusButton();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('focusin', onFocusIn, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('focusin', onFocusIn, true);
    };
  }, [open, warningId]);

  const onButtonKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) startHold();
    }
  };
  const onButtonKeyUp = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      cancelHold();
    }
  };
  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture is optional.
    }
    startHold();
  };

  const kind = warning?.kind ?? 'away';
  const lang = language === 'en' ? 'en' : 'vi';
  const duration = warning ? formatWarningDuration(displayedDistractedSec(warning, nowMs), lang) : '';
  const title =
    kind === 'phone'
      ? s.titlePhone
      : kind === 'away'
        ? s.titleAway
        : kind === 'looking_away'
          ? s.titleLooking
          : s.titleDrowsy;
  const body =
    kind === 'phone'
      ? s.bodyPhone(duration)
      : kind === 'away'
        ? s.bodyAway(duration)
        : kind === 'looking_away'
          ? s.bodyLooking(duration)
          : s.bodyDrowsy(duration);
  // Losing camera confirmation mid-hold aborts it (the rAF loop cancels itself on the next frame).
  const shownProgress = confirmed ? progress : 0;
  const holding = shownProgress > 0;
  const caption = !confirmed ? s.waitingCamera : holding ? s.holdingButton : s.holdButton;
  const hint = !confirmed ? s.hintCamera : s.hintHold;
  const paused = Boolean(warning?.timerPaused);
  const ringOffset = RING_LENGTH * (1 - shownProgress);

  return (
    <AnimatePresence>
      {warning && (
        <motion.div
          key="focus-warning-backdrop"
          className={`focus-warning-backdrop is-level-${level}`}
          data-testid="focus-warning-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.22 }}
        >
          <motion.div
            className="focus-warning-card"
            role="alertdialog"
            aria-modal="true"
            aria-label={s.dialogLabel}
            aria-labelledby="focus-warning-title"
            aria-describedby="focus-warning-body"
            initial={reduceMotion ? false : { opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          >
            <div className="focus-warning-badge">
              <TriangleAlert size={14} aria-hidden="true" />
              <span>{s.badge(level)}</span>
            </div>

            <motion.div
              className="focus-warning-icon"
              aria-hidden="true"
              animate={reduceMotion ? undefined : { scale: [1, 1.08, 1] }}
              transition={reduceMotion ? undefined : { duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
            >
              {renderKindIcon(kind)}
              {petEnabled && <FocusPet mood="alert" language={language} showBubble={false} still />}
            </motion.div>

            <h2 id="focus-warning-title" className="focus-warning-title">
              {title}
            </h2>
            <p id="focus-warning-body" className="focus-warning-body">
              {body}
            </p>

            <div className="focus-warning-meta">
              <span className="focus-warning-chip">{s.distractedFor(duration)}</span>
              <span className={`focus-warning-chip${paused ? ' is-paused' : ''}`}>
                {paused && <PauseCircle size={13} aria-hidden="true" />}
                {paused ? s.timerPaused : s.timerRunning}
              </span>
            </div>

            <div className="focus-warning-hold">
              <button
                ref={buttonRef}
                type="button"
                className={`focus-warning-hold-btn${confirmed ? ' is-ready' : ''}${holding ? ' is-holding' : ''}`}
                aria-label={caption}
                aria-disabled={!confirmed}
                data-testid="focus-warning-hold"
                onPointerDown={onPointerDown}
                onPointerUp={cancelHold}
                onPointerCancel={cancelHold}
                onLostPointerCapture={cancelHold}
                onKeyDown={onButtonKeyDown}
                onKeyUp={onButtonKeyUp}
                onBlur={cancelHold}
                onContextMenu={(e) => e.preventDefault()}
              >
                <svg className="focus-warning-ring" viewBox="0 0 176 176" aria-hidden="true">
                  <circle className="focus-warning-ring-track" cx="88" cy="88" r={RING_RADIUS} />
                  <circle
                    className="focus-warning-ring-fill"
                    cx="88"
                    cy="88"
                    r={RING_RADIUS}
                    strokeDasharray={RING_LENGTH}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <Check size={52} strokeWidth={2.6} aria-hidden="true" />
              </button>
              <p className="focus-warning-caption" aria-live="polite" role="status">
                {caption}
              </p>
              <p className="focus-warning-hint">{hint}</p>
            </div>

            <p className="focus-warning-lock">{s.cannotDismiss}</p>
            {onEmergencyExit && warning && isEmergencyExitAvailable(warning.openedAtMs, nowMs) && (
              <button
                type="button"
                ref={emergencyRef}
                className="focus-warning-emergency"
                onClick={onEmergencyExit}
                data-testid="focus-warning-emergency"
              >
                {s.emergencyExit}
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const FocusWarningOverlay = memo(FocusWarningOverlayImpl);
