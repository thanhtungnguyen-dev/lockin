import { Lock, Plus, ShieldAlert, Timer } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { memo } from 'react';
import { MOTION_EASE } from '../motion';
import '../styles/distraction-shield.css';
import type { AppLanguage } from '../lib/i18n';

export interface FocusShieldEvent {
  id: string;
  label: string;
  reason: string;
  blockedCount: number;
  allowSuggestion?: { kind: 'app' | 'site'; value: string };
}

interface FocusShieldOverlayProps {
  event: FocusShieldEvent | null;
  language: AppLanguage;
  rulesLocked: boolean;
  onReturnToFocus: () => void;
  onAllowSuggestion?: (suggestion: { kind: 'app' | 'site'; value: string }) => void;
}

export const FocusShieldOverlay = memo(function FocusShieldOverlay({
  event,
  language,
  rulesLocked,
  onReturnToFocus,
  onAllowSuggestion,
}: FocusShieldOverlayProps) {
  const prefersReduced = useReducedMotion();
  if (!event) return null;
  const en = language === 'en';

  return (
    <motion.div
      className="shield-overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shield-overlay-title"
      initial={prefersReduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReduced ? 0.01 : 0.18, ease: MOTION_EASE }}
    >
      <motion.div
        className="shield-overlay-card"
        initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: prefersReduced ? 0.01 : 0.22, ease: MOTION_EASE }}
      >
        <div className="shield-overlay-head">
          <div className="shield-overlay-icon" aria-hidden="true">
            <ShieldAlert size={20} strokeWidth={2.2} />
          </div>
          <div>
            <h2 id="shield-overlay-title" className="shield-overlay-title">
              {en ? `Shield blocked ${event.label}` : `Lá chắn đã khóa ${event.label}`}
            </h2>
          </div>
        </div>

        <p className="shield-overlay-reason">{event.reason}</p>

        <div className="shield-overlay-meta">
          <span>
            {en
              ? `Blocked ${event.blockedCount} time${event.blockedCount === 1 ? '' : 's'} this session`
              : `Đã chặn ${event.blockedCount} lần trong phiên Focus này`}
          </span>
          {rulesLocked && (
            <span>
              <Lock size={12} strokeWidth={2.2} style={{ verticalAlign: '-2px', marginRight: 4 }} aria-hidden="true" />
              {en ? 'Locked during Focus' : 'Đang khóa cứng'}
            </span>
          )}
        </div>

        <div className="shield-overlay-actions">
          {!rulesLocked && event.allowSuggestion && onAllowSuggestion && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => onAllowSuggestion(event.allowSuggestion!)}
            >
              <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
              <span>
                {en
                  ? `Allow "${event.allowSuggestion.value}"`
                  : `Cho phép "${event.allowSuggestion.value}"`}
              </span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={onReturnToFocus}
            data-testid="shield-return-focus-btn"
          >
            <Timer size={15} strokeWidth={2.2} aria-hidden="true" />
            <span>{en ? 'Back to Focus' : 'Quay lại tập trung'}</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
});
