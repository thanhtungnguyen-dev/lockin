import { tagHue } from '../lib/tag-hue';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  Flag,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { COLUMN_MAP, getEasyTarget, getNextRepetitionTarget } from '../columns';
import { buildRetentionSparkline, estimateCardRetention } from '../lib/forgetting-curve';
import { getColumnLabels, getRoundChipLabelLang } from '../lib/i18n';
import { getPriorityLabel } from '../lib/priority';
import { getCardForgetCount, isLeechCard } from '../lib/stats';
import { dateKeyFrom } from '../lib/time';
import { MOTION_EASE, MOTION_SPRING } from '../motion';
import '../styles/ui-harmony.css';
import type { AppLanguage, Card } from '../types';

type ExitGrade = 'forget' | 'remember' | 'easy' | null;

export interface QuickReviewModalProps {
  open: boolean;
  cards: Card[];
  language: AppLanguage;
  onRemember: (id: string) => void;
  onEasy: (id: string) => void;
  onForget: (id: string) => void;
  onClose: () => void;
}

export function QuickReviewModal({
  open,
  cards,
  language,
  onRemember,
  onEasy,
  onForget,
  onClose,
}: QuickReviewModalProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const en = language === 'en';

  const orderedCards = useMemo(() => {
    const reviews = cards
      .filter((c) => c.isReview)
      .sort((a, b) => {
        const ra = a.cameFrom ? COLUMN_MAP[a.cameFrom].round ?? 99 : 99;
        const rb = b.cameFrom ? COLUMN_MAP[b.cameFrom].round ?? 99 : 99;
        return ra - rb;
      });
    const news = cards.filter((c) => !c.isReview);
    return [...reviews, ...news];
  }, [cards]);

  const [revealed, setRevealed] = useState(false);
  const [exitDir, setExitDir] = useState<ExitGrade>(null);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setSessionTotal(orderedCards.length);
      setSessionReviewed(0);
      setRevealed(false);
    }
    prevOpenRef.current = open;
  }, [open, orderedCards.length]);

  const currentCard = orderedCards[0] ?? null;
  const hasNote = Boolean(currentCard?.note && currentCard.note.trim().length > 0);
  const canGrade = Boolean(currentCard && (!hasNote || revealed));

  // New card -> hidden answer again (adjusting state during render instead of in an effect).
  const [revealedFor, setRevealedFor] = useState<string | undefined>(currentCard?.id);
  if (revealedFor !== currentCard?.id) {
    setRevealedFor(currentCard?.id);
    setRevealed(false);
  }

  const gradeForget = () => {
    if (!currentCard) return;
    setExitDir('forget');
    setSessionReviewed((n) => n + 1);
    onForget(currentCard.id);
  };

  const gradeRemember = () => {
    if (!currentCard) return;
    setExitDir('remember');
    setSessionReviewed((n) => n + 1);
    onRemember(currentCard.id);
  };

  const gradeEasy = () => {
    if (!currentCard) return;
    setExitDir('easy');
    setSessionReviewed((n) => n + 1);
    onEasy(currentCard.id);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (!currentCard) return;
      if (e.code === 'Space' || e.key === ' ') {
        if (hasNote) {
          e.preventDefault();
          setRevealed((r) => !r);
        }
        return;
      }
      if (!canGrade) return;
      if (e.key === '1') {
        e.preventDefault();
        setExitDir('forget');
        setSessionReviewed((n) => n + 1);
        onForget(currentCard.id);
      } else if (e.key === '2') {
        e.preventDefault();
        setExitDir('remember');
        setSessionReviewed((n) => n + 1);
        onRemember(currentCard.id);
      } else if (e.key === '3') {
        e.preventDefault();
        setExitDir('easy');
        setSessionReviewed((n) => n + 1);
        onEasy(currentCard.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, currentCard, hasNote, revealed, canGrade, onClose, onForget, onRemember, onEasy]);

  const totalCount = Math.max(sessionTotal, sessionReviewed + orderedCards.length);
  const progressRatio = totalCount > 0 ? Math.min(1, sessionReviewed / totalCount) : 1;
  const currentIndex = Math.min(totalCount, sessionReviewed + 1);

  const rememberShort = currentCard
    ? getColumnLabels(getNextRepetitionTarget(currentCard), language).shortTitle
    : '';
  const easyShort = currentCard
    ? getColumnLabels(getEasyTarget(currentCard), language).shortTitle
    : '';
  const forgetShort = getColumnLabels('r1', language).shortTitle;
  const roundChip = currentCard
    ? getRoundChipLabelLang(currentCard.cameFrom, language)
    : null;
  const priorityInfo = currentCard?.priority
    ? getPriorityLabel(currentCard.priority, language)
    : null;
  const leech = currentCard ? isLeechCard(currentCard) : false;
  const forgetCount = currentCard && leech ? getCardForgetCount(currentCard) : 0;
  const retentionEst = useMemo(
    () => (currentCard ? estimateCardRetention(currentCard, dateKeyFrom(Date.now(), { mode: 'auto' })) : null),
    [currentCard]
  );
  const sparkPath = useMemo(() => {
    if (!retentionEst) return '';
    const pts = buildRetentionSparkline(retentionEst.stabilityDays, retentionEst.daysSince);
    return pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${(idx * 12).toFixed(1)},${(20 - (p.pct / 100) * 16).toFixed(1)}`)
      .join(' ');
  }, [retentionEst]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="quick-review-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: MOTION_EASE }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-review-title"
            data-testid="quick-review-modal"
            className="quick-review-card"
            onClick={(e) => e.stopPropagation()}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8, transition: { duration: 0.18, ease: MOTION_EASE } }
            }
            transition={prefersReduced ? { duration: 0.12 } : MOTION_SPRING}
          >
            <div className="quick-review-header">
              <div className="quick-review-title-group">
                <h2 id="quick-review-title" className="quick-review-heading">
                  {en ? 'Quick Review' : 'Ôn nhanh'}
                </h2>
                {currentCard && (
                  <span className="quick-review-progress-pill tabular-nums">
                    {currentIndex} / {totalCount}
                  </span>
                )}
              </div>

              <button
                type="button"
                className="icon-btn-bordered"
                onClick={onClose}
                aria-label={en ? 'Close' : 'Đóng'}
              >
                <X size={15} strokeWidth={2} aria-hidden="true" />
                <span className="sr-only">{en ? 'Close' : 'Đóng'}</span>
              </button>
            </div>

            <div className="quick-review-bar-track" aria-hidden="true">
              <motion.div
                className="quick-review-bar-fill"
                initial={false}
                animate={{ scaleX: progressRatio }}
                transition={{ duration: prefersReduced ? 0.05 : 0.32, ease: MOTION_EASE }}
              />
            </div>

            <AnimatePresence mode="wait" initial={false} custom={exitDir}>
              {currentCard ? (
                <motion.div
                  key={currentCard.id}
                  custom={exitDir}
                  className="quick-review-stage"
                  style={{ '--col-hue': COLUMN_MAP[currentCard.column].hue } as CSSProperties}
                  variants={{
                    initial: prefersReduced ? { opacity: 0 } : { opacity: 0, x: 24, scale: 0.98 },
                    animate: { opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 },
                    exit: (dir: ExitGrade) => {
                      if (prefersReduced) return { opacity: 0, transition: { duration: 0.1 } };
                      if (dir === 'forget') {
                        return { opacity: 0, x: -60, y: 8, rotate: -4, scale: 0.95, transition: MOTION_SPRING };
                      }
                      if (dir === 'easy') {
                        return { opacity: 0, x: 64, y: -28, rotate: 4, scale: 0.95, transition: MOTION_SPRING };
                      }
                      if (dir === 'remember') {
                        return { opacity: 0, x: 34, y: -20, rotate: 2, scale: 0.96, transition: MOTION_SPRING };
                      }
                      return { opacity: 0, x: -20, transition: { duration: 0.2, ease: MOTION_EASE } };
                    },
                  }}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                >
                  <div className="quick-review-meta-row">
                    {currentCard.tag && (
                      <span className="card-tag" style={{ '--tag-hue': tagHue(currentCard.tag) } as CSSProperties}>
                        {currentCard.tag}
                      </span>
                    )}
                    {roundChip && <span className="card-origin-chip">{roundChip}</span>}
                    {priorityInfo && currentCard.priority && (
                      <span
                        className={`priority-badge is-${currentCard.priority}`}
                        title={priorityInfo.hint}
                      >
                        <Flag size={10} strokeWidth={2.3} aria-hidden="true" />
                        <span>{priorityInfo.short}</span>
                      </span>
                    )}
                    {leech && (
                      <span
                        className="leech-badge"
                        title={
                          en
                            ? `Forgotten ${forgetCount} times — try breaking it into a smaller note`
                            : `Đã quên ${forgetCount} lần — thử chia nhỏ hoặc thêm ví dụ dễ nhớ`
                        }
                      >
                        <AlertTriangle size={11} strokeWidth={2.2} aria-hidden="true" />
                        <span>{en ? 'Leech' : 'Hay quên'}</span>
                      </span>
                    )}
                    {retentionEst && (
                      <span
                        className={`qr-retention-pill is-${retentionEst.status}`}
                        title={
                          en
                            ? `Estimated memory strength (${retentionEst.stabilityDays}d stability)`
                            : `Độ bền trí nhớ ước tính (ổn định ${retentionEst.stabilityDays} ngày)`
                        }
                      >
                        <svg viewBox="0 0 72 22" className="qr-retention-spark" aria-hidden="true">
                          <path d={sparkPath} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                        <span className="tabular-nums">{retentionEst.pct}%</span>
                      </span>
                    )}
                    <span className="stage-label tabular-nums">{currentCard.stage}/5</span>
                  </div>

                  {hasNote ? (
                    <div className={`qr-flip-scene${revealed ? ' is-flipped' : ''}`}>
                      <div className="qr-flip-card">
                        <div className="qr-flip-face is-front">
                          <span className="qr-face-kicker">{en ? 'ACTIVE RECALL' : 'GỢI NHỚ CHỦ ĐỘNG'}</span>
                          <h3 className="quick-review-card-title">{currentCard.title}</h3>
                          <button
                            type="button"
                            className="btn quick-review-reveal-btn"
                            data-testid="quick-review-reveal"
                            onClick={() => setRevealed(true)}
                            autoFocus
                          >
                            <Eye size={15} strokeWidth={2} aria-hidden="true" />
                            <span>{en ? 'Flip card to reveal (Space)' : 'Lật thẻ xem đáp án (Space)'}</span>
                          </button>
                        </div>

                        <div className="qr-flip-face is-back">
                          <div className="qr-back-head">
                            <span className="qr-face-kicker">{currentCard.title}</span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setRevealed(false)}
                            >
                              <RotateCcw size={12} strokeWidth={2} aria-hidden="true" />
                              <span>{en ? 'Front' : 'Mặt trước'}</span>
                            </button>
                          </div>
                          <div className="quick-review-note-box" data-testid="quick-review-note">
                            {currentCard.note}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <h3 className="quick-review-card-title">{currentCard.title}</h3>
                      <div className="quick-review-note-area">
                        <p className="quick-review-no-note">
                          {en ? 'No answer note — grade your recall directly.' : 'Thẻ chưa có ghi chú — tự đánh giá mức nhớ ngay.'}
                        </p>
                      </div>
                    </>
                  )}

                  {canGrade && (
                    <>
                      <div className="card-review-actions is-three quick-review-actions">
                        <button
                          type="button"
                          className="review-btn is-forget"
                          aria-label={en ? `Again (${forgetShort})` : `Quên (${forgetShort})`}
                          onClick={gradeForget}
                        >
                          <span className="review-btn-main">
                            <RotateCcw size={13} strokeWidth={2.1} aria-hidden="true" />
                            <span>1 · {en ? 'Again' : 'Quên'}</span>
                          </span>
                          <span className="review-btn-sub tabular-nums">{forgetShort}</span>
                        </button>

                        <button
                          type="button"
                          className="review-btn is-remember"
                          aria-label={en ? `Good (${rememberShort})` : `Nhớ (${rememberShort})`}
                          onClick={gradeRemember}
                        >
                          <span className="review-btn-main">
                            <Check size={13} strokeWidth={2.3} aria-hidden="true" />
                            <span>2 · {en ? 'Good' : 'Nhớ'}</span>
                          </span>
                          <span className="review-btn-sub tabular-nums">{rememberShort}</span>
                        </button>

                        <button
                          type="button"
                          className="review-btn is-easy"
                          aria-label={en ? `Easy (${easyShort})` : `Dễ (${easyShort})`}
                          onClick={gradeEasy}
                        >
                          <span className="review-btn-main">
                            <Sparkles size={13} strokeWidth={2.1} aria-hidden="true" />
                            <span>3 · {en ? 'Easy' : 'Dễ'}</span>
                          </span>
                          <span className="review-btn-sub tabular-nums">{easyShort}</span>
                        </button>
                      </div>

                      <p className="quick-review-shortcuts">
                        {en ? '1 Again · 2 Good · 3 Easy · Esc Close' : '1 Quên · 2 Nhớ · 3 Dễ · Esc Đóng'}
                      </p>
                    </>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="quick-review-done"
                  className="quick-review-done"
                  data-testid="quick-review-done"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: prefersReduced ? 0.1 : 0.24, ease: MOTION_EASE }}
                >
                  <div className="quick-review-done-icon" aria-hidden="true">
                    <CheckCircle2 size={32} strokeWidth={2} />
                  </div>
                  <h3 className="quick-review-done-title">
                    {sessionReviewed > 0
                      ? en
                        ? 'Quick review complete!'
                        : 'Hoàn thành ôn nhanh!'
                      : en
                        ? 'No cards to review'
                        : 'Không còn thẻ cần ôn'}
                  </h3>
                  <p className="quick-review-done-sub">
                    {sessionReviewed > 0
                      ? en
                        ? `Reviewed ${sessionReviewed} ${sessionReviewed === 1 ? 'card' : 'cards'} in this session.`
                        : `Bạn đã ôn gọn ${sessionReviewed} thẻ trong lượt này.`
                      : en
                        ? 'All cards in Today have been cleared.'
                        : 'Tất cả thẻ trong mục Hôm nay đã được xử lý.'}
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={onClose}
                    autoFocus
                  >
                    {en ? 'Close' : 'Đóng'}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
