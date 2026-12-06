import { CheckCircle2, ClipboardCheck, Hourglass } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useEffect, useRef } from 'react';
import type { AppLanguage } from '../lib/i18n';
import { MOTION_EASE } from '../motion';

export interface PlanDoneAskData {
  id: string;
  title: string;
  /** Focused minutes just spent on it (this session). */
  minutes: number;
}

interface PlanDoneAskProps {
  ask: PlanDoneAskData | null;
  language: AppLanguage;
  onDone: (id: string) => void;
  onReview: (id: string) => void;
  onKeep: () => void;
}

const T = {
  vi: {
    title: 'Việc này xong chưa?',
    spent: (m: number) => `Bạn vừa tập trung ${m} phút cho việc này.`,
    done: 'Xong rồi',
    keep: 'Chưa, làm tiếp',
    review: 'Chuyển sang Review',
  },
  en: {
    title: 'Is this one finished?',
    spent: (m: number) => `You just focused ${m} min on it.`,
    done: 'Done',
    keep: 'Not yet, keep going',
    review: 'Move to Review',
  },
} as const;

/** Small prompt shown after a linked Focus phase ends: close the Plan item or keep working. */
function PlanDoneAskImpl({ ask, language, onDone, onReview, onKeep }: PlanDoneAskProps) {
  const reduce = useReducedMotion();
  const t = T[language] ?? T.vi;
  const keepRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!ask) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onKeep();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [ask, onKeep]);

  return (
    <AnimatePresence>
      {ask && (
        <motion.div
          key="plan-done-ask"
          className="plan-ask-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0.01 : 0.2 }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) onKeep();
          }}
        >
          <motion.div
            className="plan-ask-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="plan-ask-title"
            initial={reduce ? false : { opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: reduce ? 0.01 : 0.28, ease: MOTION_EASE }}
            data-testid="plan-done-ask"
          >
            <span className="plan-ask-icon" aria-hidden="true">
              <Hourglass size={20} />
            </span>
            <h2 id="plan-ask-title" className="plan-ask-title">
              {t.title}
            </h2>
            <p className="plan-ask-item">{ask.title}</p>
            <p className="plan-ask-sub">{t.spent(ask.minutes)}</p>
            <div className="plan-ask-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onDone(ask.id)}
                aria-label={t.done}
                data-testid="plan-ask-done"
                autoFocus
              >
                <CheckCircle2 size={15} strokeWidth={2.2} aria-hidden="true" />
                <span>{t.done}</span>
              </button>
              <button
                type="button"
                className="btn"
                onClick={onKeep}
                ref={keepRef}
                aria-label={t.keep}
                data-testid="plan-ask-keep"
              >
                <span>{t.keep}</span>
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onReview(ask.id)}
                aria-label={t.review}
                data-testid="plan-ask-review"
              >
                <ClipboardCheck size={15} strokeWidth={2} aria-hidden="true" />
                <span>{t.review}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const PlanDoneAsk = memo(PlanDoneAskImpl);
