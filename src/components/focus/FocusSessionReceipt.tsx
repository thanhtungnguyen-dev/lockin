import { BookOpen, Check, Play, Sparkles, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { memo, useState, type FormEvent } from 'react';
import { MOTION_EASE } from '../../motion';
import type { AppLanguage, FocusSession } from '../../types';

interface FocusSessionReceiptProps {
  session: FocusSession;
  language: AppLanguage;
  lastXP: number;
  lastLeisureMin: number;
  onSaveReflection: (sessionId: string, reflection: string) => void;
  onDismiss: () => void;
  /** Cards due today (drives the Quick Review button). */
  dueCount?: number;
  onQuickReview?: () => void;
  /** Provided only when no session is running, so the next round can start in one click. */
  onStartNextRound?: () => void;
}

export const FocusSessionReceipt = memo(function FocusSessionReceipt({
  session,
  language,
  lastXP,
  lastLeisureMin,
  onSaveReflection,
  onDismiss,
  dueCount = 0,
  onQuickReview,
  onStartNextRound,
}: FocusSessionReceiptProps) {
  const prefersReduced = useReducedMotion();
  const en = language === 'en';
  const [text, setText] = useState(session.reflection ?? '');
  const [saved, setSaved] = useState(false);

  const distractions = session.quality
    ? session.quality.phoneAlerts +
      session.quality.lookingAwayAlerts +
      session.quality.awayAlerts +
      session.quality.drowsyAlerts +
      session.quality.postureAlerts
    : null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    onSaveReflection(session.id, clean);
    setSaved(true);
    window.setTimeout(() => {
      onDismiss();
    }, 650);
  };

  return (
    <motion.div
      className="focus-session-receipt"
      data-testid="focus-session-receipt"
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
      transition={prefersReduced ? { duration: 0.01 } : { duration: 0.24, ease: MOTION_EASE }}
    >
      <div className="focus-receipt-head">
        <span className="focus-receipt-title">
          <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
          <span>
            {en
              ? `${session.focusMinutes}m session complete`
              : `Hoàn thành phiên ${session.focusMinutes} phút`}
          </span>
        </span>
        <button
          type="button"
          className="icon-btn-bordered focus-receipt-close"
          aria-label={en ? 'Close session summary' : 'Đóng tóm tắt phiên'}
          data-testid="focus-receipt-dismiss"
          onClick={onDismiss}
        >
          <X size={13} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <div className="focus-receipt-metrics tabular-nums">
        {session.quality && (
          <span className="focus-receipt-pill">
            {en ? `Quality ${Math.round(session.quality.score)}%` : `Chất lượng ${Math.round(session.quality.score)}%`}
          </span>
        )}
        {distractions !== null && (
          <span className="focus-receipt-pill">
            {en ? `${distractions} distractions` : `${distractions} lần xao nhãng`}
          </span>
        )}
        {lastXP > 0 && <span className="focus-receipt-pill is-accent">+{lastXP} XP</span>}
        {lastLeisureMin > 0 && (
          <span className="focus-receipt-pill is-accent">
            +{lastLeisureMin}m {en ? 'Leisure' : 'Giải trí'}
          </span>
        )}
      </div>

      {(onStartNextRound || (onQuickReview && dueCount > 0)) && (
        <div className="focus-receipt-next" data-testid="focus-receipt-next">
          {onStartNextRound && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              data-testid="focus-receipt-next-round"
              onClick={onStartNextRound}
            >
              <Play size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>{en ? 'Start Next Round' : 'Bắt đầu vòng tiếp theo'}</span>
            </button>
          )}
          {onQuickReview && dueCount > 0 && (
            <button
              type="button"
              className="btn btn-sm"
              data-testid="focus-receipt-quick-review"
              onClick={onQuickReview}
            >
              <BookOpen size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>{en ? `Quick Review (${dueCount})` : `Ôn nhanh (${dueCount})`}</span>
            </button>
          )}
        </div>
      )}

      <form className="focus-receipt-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="field-input focus-receipt-input"
          aria-label={en ? 'Session reflection' : 'Ghi chú sau phiên học'}
          maxLength={160}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (saved) setSaved(false);
          }}
          placeholder={
            en
              ? 'What did you finish? (optional, saved to Weekly Insights)'
              : 'Vừa hoàn thành gì? (tùy chọn, lưu vào Báo cáo tuần)'
          }
          data-testid="focus-receipt-input"
        />
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={!text.trim()}
          data-testid="focus-receipt-save"
        >
          <Check size={13} strokeWidth={2.2} aria-hidden="true" />
          <span>{saved ? (en ? 'Saved' : 'Đã lưu') : en ? 'Save' : 'Lưu'}</span>
        </button>
      </form>
    </motion.div>
  );
});
