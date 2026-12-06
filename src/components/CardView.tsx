import { tagHue } from '../lib/tag-hue';
import { memo, useState, type CSSProperties, type FormEvent } from 'react';
import {
  AlertTriangle,
  Flag,
  CalendarClock,
  Check,
  Clock,
  Pencil,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  COLUMN_MAP,
  getEasyTarget,
  getNextRepetitionTarget,
  isRepetitionColumn,
} from '../columns';
import {
  formatDateLabel,
  formatDueRelative,
  getColumnLabels,
  getRoundChipLabelLang,
  getStrings,
  type AppLanguage,
} from '../lib/i18n';
import { getPriorityLabel, nextPriority, priorityNoneLabel, PRIORITY_ORDER } from '../lib/priority';
import { getCardForgetCount, isLeechCard } from '../lib/stats';
import { diffDays } from '../lib/time';
import { FORM_TRANSITION, MOTION_EASE } from '../motion';
import type { Card, CardPriority, ColumnId } from '../types';

interface CardViewProps {
  card: Card;
  currentDate: string;
  language?: AppLanguage;
  isOverlay?: boolean;
  onRemember?: (cardId: string) => void;
  onEasy?: (cardId: string) => void;
  onForget?: (cardId: string) => void;
  onDelete?: (cardId: string) => void;
  onUpdate?: (cardId: string, title: string, tag?: string, note?: string, priority?: CardPriority | null) => void;
}

function getDueLabel(
  card: Card,
  currentDate: string,
  language: AppLanguage
): { text: string; isDue: boolean } | null {
  if (!isRepetitionColumn(card.column) || !card.dueAt) return null;
  const remaining = diffDays(currentDate, card.dueAt);
  return {
    text: formatDueRelative(card.dueAt, currentDate, language),
    isDue: remaining <= 0,
  };
}

function formatTargetShort(targetCol: ColumnId, language: AppLanguage): string {
  return getColumnLabels(targetCol, language).shortTitle;
}

function CardViewImpl({
  card,
  currentDate,
  language = 'vi',
  isOverlay = false,
  onRemember,
  onEasy,
  onForget,
  onDelete,
  onUpdate,
}: CardViewProps) {
  const prefersReduced = useReducedMotion();
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(card.title);
  const [draftTag, setDraftTag] = useState(card.tag ?? '');
  const [draftNote, setDraftNote] = useState(card.note ?? '');
  const [draftPriority, setDraftPriority] = useState<CardPriority | null>(card.priority ?? null);

  const s = getStrings(language);
  const colMeta = COLUMN_MAP[card.column];
  const dueChip = getDueLabel(card, currentDate, language);
  const roundOriginLabel =
    card.column === 'today' && card.isReview
      ? getRoundChipLabelLang(card.cameFrom, language)
      : null;
  const style = { '--col-hue': colMeta.hue } as CSSProperties;

  const rememberTarget = getNextRepetitionTarget(card);
  const easyTarget = getEasyTarget(card);
  const forgetShort = getColumnLabels('r1', language).shortTitle;

  const startEdit = () => {
    setDraftTitle(card.title);
    setDraftTag(card.tag ?? '');
    setDraftNote(card.note ?? '');
    setDraftPriority(card.priority ?? null);
    setEditing(true);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    onUpdate?.(card.id, draftTitle, draftTag, draftNote, draftPriority);
    setEditing(false);
  };

  const reviewRoundDisplay = Math.min(5, card.stage + 1);
  const isEditingMode = editing && !isOverlay;
  const reviewBadgeText = language === 'en' ? 'Review' : 'Ôn lại';
  const priorityLabel = language === 'en' ? 'Priority' : 'Mức ưu tiên';
  const leech = isLeechCard(card);
  const forgetCount = leech ? getCardForgetCount(card) : 0;
  const priorityInfo = card.priority ? getPriorityLabel(card.priority, language) : null;
  const cyclePriority = () =>
    onUpdate?.(card.id, card.title, card.tag, card.note, nextPriority(card.priority));
  const stageText =
    card.column === 'today' && card.isReview
      ? language === 'en'
        ? `Review ${reviewRoundDisplay}/5`
        : `Lần ôn thứ ${reviewRoundDisplay}/5`
      : `${card.stage}/5`;

  return (
    <div
      className={`card-shell${isOverlay ? ' is-overlay' : ''}`}
      style={style}
      onPointerDown={isEditingMode ? (e) => e.stopPropagation() : undefined}
    >
      <span className="card-accent-strip" aria-hidden="true" />

      <AnimatePresence mode="wait" initial={false}>
        {isEditingMode ? (
          <motion.form
            key="card-edit"
            className="card-edit-form"
            onSubmit={handleSave}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 8 }}
            transition={prefersReduced ? { duration: 0.12 } : FORM_TRANSITION}
          >
            <label htmlFor={`edit-title-${card.id}`} className="sr-only">
              {s.card.titlePlaceholder}
            </label>
            <input
              id={`edit-title-${card.id}`}
              aria-label={s.card.titlePlaceholder}
              className="field-input"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(false);
              }}
              placeholder={s.card.titlePlaceholder}
              autoFocus
            />
            <label htmlFor={`edit-tag-${card.id}`} className="sr-only">
              {s.card.tagPlaceholder}
            </label>
            <input
              id={`edit-tag-${card.id}`}
              aria-label={s.card.tagPlaceholder}
              className="field-input"
              value={draftTag}
              onChange={(e) => setDraftTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(false);
              }}
              placeholder={s.card.tagPlaceholder}
            />
            <label htmlFor={`edit-note-${card.id}`} className="sr-only">
              {s.card.notePlaceholder}
            </label>
            <textarea
              id={`edit-note-${card.id}`}
              className="field-textarea"
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(false);
              }}
              placeholder={s.card.notePlaceholder}
            />
            <div
              className="priority-picker"
              role="radiogroup"
              aria-label={priorityLabel}
            >
              {([null, ...PRIORITY_ORDER] as (CardPriority | null)[]).map((p) => {
                const active = draftPriority === p;
                return (
                  <button
                    key={p ?? 'none'}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`priority-option${p ? ` is-${p}` : ''}${active ? ' is-active' : ''}`}
                    onClick={() => setDraftPriority(p)}
                  >
                    {p ? getPriorityLabel(p, language).label : priorityNoneLabel(language)}
                  </button>
                );
              })}
            </div>
            <div className="form-actions-row">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditing(false)}
              >
                {s.card.cancel}
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                {s.card.save}
              </button>
            </div>
          </motion.form>
        ) : (
          <motion.div
            key="card-view"
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: 0.16, ease: MOTION_EASE }}
          >
            <div className="card-top-row">
              <div className="card-badges">
                {card.tag && (
                  <span className="card-tag" style={{ '--tag-hue': tagHue(card.tag) } as CSSProperties}>
                    {card.tag}
                  </span>
                )}
                {card.column === 'today' && card.isReview && (
                  <span className="card-review-badge">
                    <RotateCcw size={11} strokeWidth={2.2} aria-hidden="true" />
                    <span>{reviewBadgeText}</span>
                  </span>
                )}
                {roundOriginLabel && (
                  <span className="card-origin-chip">{roundOriginLabel}</span>
                )}
                {dueChip && (
                  <span className={`card-due-chip${dueChip.isDue ? ' is-due' : ''}`}>
                    <Clock size={11} strokeWidth={2} aria-hidden="true" />
                    <span>{dueChip.text}</span>
                  </span>
                )}
                {priorityInfo && card.priority && (
                  <span
                    className={`priority-badge is-${card.priority}`}
                    title={priorityInfo.hint}
                    data-testid="priority-badge"
                    data-priority={card.priority}
                  >
                    <Flag size={10} strokeWidth={2.3} aria-hidden="true" />
                    <span>{priorityInfo.short}</span>
                  </span>
                )}
                {leech && (
                  <span
                    className="leech-badge"
                    title={
                      language === 'en'
                        ? `Forgotten ${forgetCount} times — try breaking this card down or adding a vivid example`
                        : `Đã quên ${forgetCount} lần — thử chia nhỏ thẻ hoặc thêm ví dụ dễ nhớ`
                    }
                    data-testid="leech-badge"
                  >
                    <AlertTriangle size={11} strokeWidth={2.2} aria-hidden="true" />
                    <span>{language === 'en' ? 'Leech' : 'Hay quên'}</span>
                  </span>
                )}
              </div>

              {!isOverlay && (
                <div
                  className="card-hover-actions"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className={`icon-btn priority-flag-btn${card.priority ? ` is-${card.priority}` : ''}`}
                    onClick={cyclePriority}
                    data-testid="priority-cycle"
                    aria-label={`${priorityLabel}: ${
                      priorityInfo ? priorityInfo.label : priorityNoneLabel(language)
                    }`}
                    title={language === 'en' ? 'Change priority' : 'Đổi mức ưu tiên'}
                  >
                    <Flag size={13} strokeWidth={1.9} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={startEdit}
                    aria-label={`${s.card.editAria}: ${card.title}`}
                  >
                    <Pencil size={13} strokeWidth={1.9} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn is-danger"
                    onClick={() => onDelete?.(card.id)}
                    aria-label={`${s.card.deleteAria}: ${card.title}`}
                  >
                    <Trash2 size={13} strokeWidth={1.9} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            <h3 className="card-title">{card.title}</h3>
            {card.note && <p className="card-note">{card.note}</p>}

            {isRepetitionColumn(card.column) && card.dueAt && (
              <p className="card-due-date-line">
                <CalendarClock size={12} strokeWidth={1.9} aria-hidden="true" />
                <span>
                  {s.card.duePrefix}: {formatDateLabel(card.dueAt, language)}
                </span>
              </p>
            )}

            <div className="card-stage-row" aria-label={s.card.stageLabel(card.stage)}>
              <div className="stage-bars">
                {[1, 2, 3, 4, 5].map((lvl) => {
                  const filled = card.stage >= lvl;
                  return (
                    <span
                      key={lvl}
                      className={`stage-seg${filled ? ' is-filled' : ''}`}
                    >
                      <motion.span
                        className="stage-seg-fill"
                        aria-hidden="true"
                        initial={false}
                        animate={{
                          scaleX: filled ? 1 : 0,
                          opacity: filled ? 1 : 0,
                        }}
                        transition={
                          prefersReduced
                            ? { duration: 0.08 }
                            : {
                                duration: 0.36,
                                ease: MOTION_EASE,
                                delay: filled ? (lvl - 1) * 0.045 : 0,
                              }
                        }
                      />
                    </span>
                  );
                })}
              </div>
              <span className="stage-label">{stageText}</span>
            </div>

            {card.column === 'today' && !isOverlay && (
              <div
                className="card-review-actions is-three"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="review-btn is-forget"
                  onClick={() => onForget?.(card.id)}
                >
                  <span className="review-btn-main">
                    <RotateCcw size={12} strokeWidth={2.1} aria-hidden="true" />
                    <span>{s.card.forget}</span>
                  </span>
                  <span className="review-btn-sub tabular-nums">{forgetShort}</span>
                </button>
                <button
                  type="button"
                  className="review-btn is-remember"
                  onClick={() => onRemember?.(card.id)}
                >
                  <span className="review-btn-main">
                    <Check size={12} strokeWidth={2.3} aria-hidden="true" />
                    <span>{s.card.remember}</span>
                  </span>
                  <span className="review-btn-sub tabular-nums">
                    {formatTargetShort(rememberTarget, language)}
                  </span>
                </button>
                <button
                  type="button"
                  className="review-btn is-easy"
                  onClick={() => onEasy?.(card.id)}
                >
                  <span className="review-btn-main">
                    <Sparkles size={12} strokeWidth={2.1} aria-hidden="true" />
                    <span>{s.card.easy}</span>
                  </span>
                  <span className="review-btn-sub tabular-nums">
                    {formatTargetShort(easyTarget, language)}
                  </span>
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export const CardView = memo(CardViewImpl);
