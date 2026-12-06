import { Award, Check, Eye, RotateCcw, Sparkles, Timer, UserCheck, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, type CSSProperties } from 'react';
import type { AppLanguage } from '../lib/i18n';
import { MOTION_EASE, REWARD_SPRING, SNAPPY_SPRING } from '../motion';

export type RewardKind =
  | 'remember'
  | 'easy'
  | 'forget'
  | 'mastered'
  | 'focus-complete'
  | 'focus-nudge'
  | 'posture';

export interface RewardEvent {
  id: string;
  kind: RewardKind;
  title: string;
  badge?: string;
  combo?: number;
  subtitle: string;
  hue: number;
  durationMs: number;
}

interface RewardFeedbackProps {
  reward: RewardEvent | null;
  onDismiss: () => void;
  language?: AppLanguage;
}

function RewardIcon({ kind }: { kind: RewardKind }) {
  switch (kind) {
    case 'mastered':
      return <Award size={17} strokeWidth={2.1} aria-hidden="true" />;
    case 'easy':
      return <Sparkles size={16} strokeWidth={2.1} aria-hidden="true" />;
    case 'forget':
      return <RotateCcw size={15} strokeWidth={2.2} aria-hidden="true" />;
    case 'focus-complete':
      return <Timer size={16} strokeWidth={2.1} aria-hidden="true" />;
    case 'focus-nudge':
      return <Eye size={16} strokeWidth={2.1} aria-hidden="true" />;
    case 'posture':
      return <UserCheck size={16} strokeWidth={2.1} aria-hidden="true" />;
    case 'remember':
    default:
      return <Check size={17} strokeWidth={2.4} aria-hidden="true" />;
  }
}

function RewardFeedbackImpl({ reward, onDismiss, language = 'vi' }: RewardFeedbackProps) {
  const prefersReduced = useReducedMotion();
  const closeLabel = language === 'en' ? 'Dismiss feedback' : 'Đóng phản hồi';

  return (
    <div className="reward-region" aria-live="polite" aria-atomic="true">
      <AnimatePresence mode="wait">
        {reward && (
          <motion.div
            key={reward.id}
            role="status"
            data-testid="reward-feedback"
            data-reward-kind={reward.kind}
            className={`reward-pill${reward.kind === 'mastered' ? ' is-mastered' : ''}${
              reward.kind === 'focus-complete' ? ' is-focus' : ''
            }${reward.kind === 'focus-nudge' ? ' is-nudge' : ''}${
              reward.kind === 'posture' ? ' is-posture' : ''
            }`}
            style={{ '--reward-hue': reward.hue } as CSSProperties}
            initial={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, y: -16, scale: 0.94 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    y: -10,
                    scale: 0.96,
                    transition: { duration: 0.2, ease: MOTION_EASE },
                  }
            }
            transition={prefersReduced ? { duration: 0.14 } : REWARD_SPRING}
          >
            <motion.span
              className="reward-icon"
              initial={prefersReduced ? false : { scale: 0.55, rotate: -14 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={prefersReduced ? { duration: 0.12 } : SNAPPY_SPRING}
            >
              <RewardIcon kind={reward.kind} />
            </motion.span>

            <div className="reward-body">
              <div className="reward-title-row">
                <span className="reward-title">{reward.title}</span>
                {reward.combo && reward.combo >= 2 && (
                  <span className="reward-combo-badge tabular-nums" data-testid="reward-combo-badge">
                    ×{reward.combo}
                  </span>
                )}
                {reward.badge && (
                  <span className="reward-chip tabular-nums">{reward.badge}</span>
                )}
              </div>
              <span className="reward-sub">{reward.subtitle}</span>
            </div>

            <button
              type="button"
              className="reward-close"
              onClick={onDismiss}
              aria-label={closeLabel}
            >
              <X size={14} strokeWidth={2} aria-hidden="true" />
            </button>

            {!prefersReduced && (
              <motion.span
                className="reward-progress"
                aria-hidden="true"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: reward.durationMs / 1000, ease: 'linear' }}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export const RewardFeedback = memo(RewardFeedbackImpl);
