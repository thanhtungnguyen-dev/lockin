import { tagHue } from '../lib/tag-hue';
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { BookOpen, Check, Flag, GraduationCap, ListChecks, Pencil, Plus, Trash2, X, Play } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { PlanLearningLinkInfo } from '../lib/ecosystem';
import { checklistProgress, columnEstimate, getPlanColumnText, newPlanId, PLAN_COLUMNS, type PlanColumnMeta, formatFocusedShort, planFocusRatio } from '../lib/plan';
import { animateLayoutChangesForList, buildDndAccessibility, onlySelfKeyDown } from '../lib/dnd';
import { getPriorityLabel, priorityNoneLabel, PRIORITY_ORDER } from '../lib/priority';
import { DND_DROP_ANIMATION, MOTION_EASE } from '../motion';
import type {
  AppLanguage,
  AppState,
  CardPriority,
  ExamCountdown,
  PlanChecklistItem,
  PlanItem,
  PlanStatus,
} from '../types';
import { ExamCountdownStrip } from './ExamCountdownStrip';

export interface PlanItemPatch {
  title?: string;
  note?: string;
  tag?: string;
  estimate?: number;
  checklist?: PlanChecklistItem[];
  priority?: CardPriority | null;
}

interface PlanBoardProps {
  items: PlanItem[];
  /** Search-filtered subset shown on the board. */
  visibleItems: PlanItem[];
  language: AppLanguage;
  onAdd: (status: PlanStatus, title: string) => void;
  onUpdate: (id: string, patch: PlanItemPatch) => void;
  onMove: (id: string, status: PlanStatus, overId?: string) => void;
  onDelete: (id: string) => void;
  onToggleCheck: (id: string, checkId: string) => void;
  onPromoteToReview?: (item: PlanItem) => void;
  onFocusItem?: (item: PlanItem) => void;
  learningLinks?: Record<string, PlanLearningLinkInfo>;
  onOpenLearningGoal?: (goalId: string) => void;
  onCreateLearningGoal?: (planItemId: string) => void;
  exams?: ExamCountdown[];
  todayKey?: string;
  examState?: Pick<AppState, 'cards' | 'focus' | 'plan'>;
}

const T = {
  vi: {
    estimate: 'Ước tính',
    focused: 'Đã focus',
    focusNow: 'Focus việc này',
    overEstimate: 'Đã vượt ước tính',
    hours: 'g',
    add: 'Thêm việc',
    addPlaceholder: 'Tên việc cần làm…',
    empty: 'Kéo thẻ vào đây',
    edit: 'Sửa',
    del: 'Xoá',
    confirmDel: 'Xoá việc này?',
    save: 'Lưu',
    cancel: 'Huỷ',
    title: 'Tên việc',
    tag: 'Nhãn (vd: Đồ án)',
    note: 'Ghi chú…',
    estimateLabel: 'Ước tính (giờ)',
    checklist: 'Checklist',
    addStep: 'Thêm bước…',
    overLimit: 'Vượt giới hạn — làm xong bớt việc trước đã',
    steps: 'bước',
    promote: 'Tạo thẻ ôn',
    promoteTitle: 'Tạo thẻ ôn tập lặp lại từ việc này',
  },
  en: {
    estimate: 'Estimate',
    focused: 'Focused',
    focusNow: 'Focus on this',
    overEstimate: 'Over the estimate',
    hours: 'h',
    add: 'Add item',
    addPlaceholder: 'What needs doing…',
    empty: 'Drop items here',
    edit: 'Edit',
    del: 'Delete',
    confirmDel: 'Delete this item?',
    save: 'Save',
    cancel: 'Cancel',
    title: 'Title',
    tag: 'Label (e.g. Project)',
    note: 'Note…',
    estimateLabel: 'Estimate (hours)',
    checklist: 'Checklist',
    addStep: 'Add a step…',
    overLimit: 'Over the limit — finish something first',
    steps: 'steps',
    promote: 'To Review',
    promoteTitle: 'Create a spaced-repetition review card from this item',
  },
} as const;

/* ------------------------------------------------------------------ card */

function PlanCardBody({
  item,
  language,
  overlay = false,
  onEdit,
  onDelete,
  onToggleCheck,
  onPromoteToReview,
  onFocus,
  learningLink,
  onOpenLearningGoal,
  onCreateLearningGoal,
}: {
  item: PlanItem;
  language: AppLanguage;
  overlay?: boolean;
  onFocus?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onToggleCheck?: (checkId: string) => void;
  onPromoteToReview?: () => void;
  learningLink?: PlanLearningLinkInfo;
  onOpenLearningGoal?: (goalId: string) => void;
  onCreateLearningGoal?: (planItemId: string) => void;
  exams?: ExamCountdown[];
  todayKey?: string;
  examState?: Pick<AppState, 'cards' | 'focus' | 'plan'>;
}) {
  const t = T[language] ?? T.vi;
  const [showSteps, setShowSteps] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [sparkCheckId, setSparkCheckId] = useState<string | null>(null);
  const sparkTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (sparkTimerRef.current !== null) {
        window.clearTimeout(sparkTimerRef.current);
      }
    };
  }, []);

  const handleToggleCheckItem = (checkId: string, wasDone: boolean) => {
    if (!wasDone) {
      if (sparkTimerRef.current !== null) {
        window.clearTimeout(sparkTimerRef.current);
      }
      setSparkCheckId(checkId);
      sparkTimerRef.current = window.setTimeout(() => {
        setSparkCheckId(null);
        sparkTimerRef.current = null;
      }, 450);
    }
    onToggleCheck?.(checkId);
  };

  const progress = checklistProgress(item);
  const pri = item.priority ? getPriorityLabel(item.priority, language) : null;
  const isDone = item.status === 'done';
  const focusRatio = planFocusRatio(item);

  return (
    <div className={`plan-card is-${item.status}${overlay ? ' is-overlay' : ''}${isDone ? ' is-done' : ''}`}>
      <div className="plan-card-top">
        <span className={`plan-card-ring is-${item.status}`} aria-hidden="true" />
        <span className="plan-card-meta">
          {item.tag && (
            <span className="card-tag" style={{ '--tag-hue': tagHue(item.tag) } as CSSProperties}>
              {item.tag}
            </span>
          )}
          <span>#{item.number}</span>
        </span>
        {!overlay && (
          <span className="plan-card-actions" onPointerDown={(e) => e.stopPropagation()}>
            {confirmDel ? (
              <>
                <button type="button" className="icon-btn" onClick={() => setConfirmDel(false)} aria-label={t.cancel}>
                  <X size={13} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  className="icon-btn is-danger"
                  onClick={onDelete}
                  aria-label={`${t.del}: ${item.title}`}
                  title={t.confirmDel}
                >
                  <Check size={13} strokeWidth={2.2} />
                </button>
              </>
            ) : (
              <>
                {onFocus && !isDone && (
                  <button
                    type="button"
                    className="icon-btn plan-focus-btn"
                    onClick={onFocus}
                    aria-label={`${t.focusNow}: ${item.title}`}
                    title={t.focusNow}
                    data-testid="plan-focus-btn"
                  >
                    <Play size={13} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
                <button type="button" className="icon-btn" onClick={onEdit} aria-label={`${t.edit}: ${item.title}`}>
                  <Pencil size={13} strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  className="icon-btn is-danger"
                  onClick={() => setConfirmDel(true)}
                  aria-label={`${t.del}: ${item.title}`}
                >
                  <Trash2 size={13} strokeWidth={1.9} />
                </button>
              </>
            )}
          </span>
        )}
      </div>

      <h3 className="plan-card-title">{item.title}</h3>
      {item.note && <p className="plan-card-note">{item.note}</p>}

      {(pri ||
        item.estimate ||
        item.focusedSec ||
        (!overlay && onPromoteToReview) ||
        (!overlay && learningLink && onOpenLearningGoal) ||
        (!overlay && !learningLink && !isDone && onCreateLearningGoal)) && (
        <div className="plan-card-chips">
          {pri && item.priority && (
            <span className={`priority-badge is-${item.priority}`} title={pri.hint} data-testid="priority-badge">
              <Flag size={10} strokeWidth={2.3} aria-hidden="true" />
              <span>{pri.short}</span>
            </span>
          )}
          {item.estimate || item.focusedSec ? (
            <span
              className={`plan-estimate-chip tabular-nums${focusRatio !== undefined && focusRatio > 1 ? ' is-over' : ''}${item.focusedSec ? ' has-focus' : ''}`}
              title={
                item.focusedSec
                  ? `${t.focused}: ${formatFocusedShort(item.focusedSec, language)}${item.estimate ? ` · ${t.estimate}: ${item.estimate}${t.hours}` : ''}${focusRatio !== undefined && focusRatio > 1 ? ` · ${t.overEstimate}` : ''}`
                  : undefined
              }
              data-testid="plan-focus-chip"
            >
              {item.focusedSec ? formatFocusedShort(item.focusedSec, language) : null}
              {item.focusedSec && item.estimate ? ' / ' : null}
              {item.estimate ? `${item.estimate}${t.hours}` : null}
            </span>
          ) : null}
          {!overlay && learningLink && onOpenLearningGoal && (
            <button
              type="button"
              className="plan-learning-badge"
              data-testid="plan-learning-badge"
              title={
                language === 'en'
                  ? `Open learning goal: ${learningLink.goalSubject}`
                  : `Mở lộ trình học: ${learningLink.goalSubject}`
              }
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onOpenLearningGoal(learningLink.goalId)}
            >
              <GraduationCap size={11} strokeWidth={2.1} aria-hidden="true" />
              <span>{learningLink.goalSubject}</span>
            </button>
          )}
          {!overlay && !learningLink && !isDone && onCreateLearningGoal && (
            <button
              type="button"
              className="plan-learning-create-btn"
              data-testid="plan-learning-create-btn"
              title={
                language === 'en'
                  ? 'Create a study goal from this plan item'
                  : 'Tạo lộ trình học tập từ việc này'
              }
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onCreateLearningGoal(item.id)}
            >
              <GraduationCap size={11} strokeWidth={2.1} aria-hidden="true" />
              <span>{language === 'en' ? '+ Study' : '+ Lộ trình'}</span>
            </button>
          )}
          {!overlay && onPromoteToReview && (
            <button
              type="button"
              className="plan-promote-btn"
              data-testid="plan-promote-btn"
              title={t.promoteTitle}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onPromoteToReview}
            >
              <BookOpen size={11} strokeWidth={2.1} aria-hidden="true" />
              <span>{t.promote}</span>
            </button>
          )}
        </div>
      )}
      {focusRatio !== undefined && (item.focusedSec ?? 0) > 0 && (
        <div
          className={`plan-focus-bar${focusRatio > 1 ? ' is-over' : ''}`}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, Math.round(focusRatio * 100))}
          aria-label={t.focused}
        >
          <span style={{ transform: `scaleX(${Math.min(1, focusRatio)})` }} />
        </div>
      )}

      {progress.total > 0 && (
        <>
          <button
            type="button"
            className="plan-progress-row"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setShowSteps((v) => !v)}
            aria-expanded={showSteps}
            disabled={overlay}
          >
            <span className="plan-progress-count tabular-nums">
              {progress.done} / {progress.total}
            </span>
            <span className="plan-progress-segs" aria-hidden="true">
              {item.checklist!.map((c) => (
                <span key={c.id} className={`plan-progress-seg${c.done ? ' is-done' : ''}`} />
              ))}
            </span>
            <span className="plan-progress-pct tabular-nums">{progress.pct}%</span>
          </button>
          <AnimatePresence initial={false}>
            {showSteps && !overlay && (
              <motion.ul
                className="plan-steps"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: MOTION_EASE }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                {item.checklist!.map((c) => (
                  <li key={c.id}>
                    <label
                      className={`plan-step${c.done ? ' is-done' : ''}${sparkCheckId === c.id ? ' plan-check-spark' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={c.done}
                        aria-label={c.text}
                        onChange={() => handleToggleCheckItem(c.id, c.done)}
                      />
                      <span>{c.text}</span>
                    </label>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
}

function PlanEditForm({
  item,
  language,
  onSave,
  onCancel,
}: {
  item: PlanItem;
  language: AppLanguage;
  onSave: (patch: PlanItemPatch) => void;
  onCancel: () => void;
}) {
  const t = T[language] ?? T.vi;
  const [title, setTitle] = useState(item.title);
  const [tag, setTag] = useState(item.tag ?? '');
  const [note, setNote] = useState(item.note ?? '');
  const [estimate, setEstimate] = useState(item.estimate ? String(item.estimate) : '');
  const [priority, setPriority] = useState<CardPriority | null>(item.priority ?? null);
  const [steps, setSteps] = useState<PlanChecklistItem[]>(item.checklist ?? []);
  const [newStep, setNewStep] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const est = Number(estimate.replace(',', '.'));
    onSave({
      title,
      tag,
      note,
      estimate: Number.isFinite(est) && est > 0 ? est : 0,
      priority,
      checklist: steps.filter((s) => s.text.trim()),
    });
  };

  const addStep = () => {
    const text = newStep.trim();
    if (!text) return;
    setSteps((prev) => [...prev, { id: newPlanId('chk'), text, done: false }]);
    setNewStep('');
  };

  return (
    <form
      className="plan-card plan-edit-form"
      onSubmit={submit}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
        e.stopPropagation();
      }}
    >
      <textarea
        className="field-textarea plan-edit-title"
        aria-label={t.title}
        rows={2}
        value={title}
        onChange={(e) => setTitle(e.target.value.replace(/[\r\n]+/g, ' '))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        autoFocus
      />
      <div className="plan-edit-row">
        <label htmlFor="plan-edit-tag" className="sr-only">{t.tag}</label>
        <input id="plan-edit-tag" className="field-input" aria-label={t.tag} placeholder={t.tag} value={tag} onChange={(e) => setTag(e.target.value)} />
        <label htmlFor="plan-edit-estimate" className="sr-only">{t.estimateLabel}</label>
        <input
          id="plan-edit-estimate"
          className="field-input plan-edit-estimate"
          aria-label={t.estimateLabel}
          placeholder={t.estimateLabel}
          inputMode="decimal"
          value={estimate}
          onChange={(e) => setEstimate(e.target.value)}
        />
      </div>
      {item.focusedSec ? (
        <p className="plan-edit-focused tabular-nums">
          {t.focused}: {formatFocusedShort(item.focusedSec, language)}
          {item.estimate ? ` / ${item.estimate}${t.hours}` : ''}
        </p>
      ) : null}
      <textarea className="field-textarea" aria-label={t.note} placeholder={t.note} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="priority-picker" role="radiogroup" aria-label={language === 'en' ? 'Priority' : 'Mức ưu tiên'}>
        {([null, ...PRIORITY_ORDER] as (CardPriority | null)[]).map((p) => (
          <button
            key={p ?? 'none'}
            type="button"
            role="radio"
            aria-checked={priority === p}
            className={`priority-option${p ? ` is-${p}` : ''}${priority === p ? ' is-active' : ''}`}
            onClick={() => setPriority(p)}
          >
            {p ? getPriorityLabel(p, language).label : priorityNoneLabel(language)}
          </button>
        ))}
      </div>
      <div className="plan-edit-steps">
        <span className="plan-edit-label">
          <ListChecks size={13} strokeWidth={2} aria-hidden="true" /> {t.checklist}
        </span>
        {steps.map((st) => (
          <div key={st.id} className="plan-edit-step">
            <input
              type="checkbox"
              checked={st.done}
              aria-label={st.text}
              onChange={() => setSteps((prev) => prev.map((x) => (x.id === st.id ? { ...x, done: !x.done } : x)))}
            />
            <input
              className="field-input"
              value={st.text}
              aria-label={t.checklist}
              onChange={(e) => setSteps((prev) => prev.map((x) => (x.id === st.id ? { ...x, text: e.target.value } : x)))}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label={`${t.del}: ${st.text}`}
              onClick={() => setSteps((prev) => prev.filter((x) => x.id !== st.id))}
            >
              <X size={12} strokeWidth={2} />
            </button>
          </div>
        ))}
        <label htmlFor={`plan-step-${item.id}`} className="sr-only">{t.addStep}</label>
        <input
          id={`plan-step-${item.id}`}
          className="field-input"
          placeholder={t.addStep}
          aria-label={t.addStep}
          value={newStep}
          onChange={(e) => setNewStep(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addStep();
            }
          }}
          onBlur={addStep}
        />
      </div>
      <div className="form-actions-row">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
          {t.cancel}
        </button>
        <button type="submit" className="btn btn-primary btn-sm">
          {t.save}
        </button>
      </div>
    </form>
  );
}

interface SortablePlanCardProps {
  item: PlanItem;
  language: AppLanguage;
  editing: boolean;
  setEditingId: (id: string | null) => void;
  onUpdate: (id: string, patch: PlanItemPatch) => void;
  onDelete: (id: string) => void;
  onToggleCheck: (id: string, checkId: string) => void;
  onPromoteToReview?: (item: PlanItem) => void;
  onFocusItem?: (item: PlanItem) => void;
  learningLink?: PlanLearningLinkInfo;
  onOpenLearningGoal?: (goalId: string) => void;
  onCreateLearningGoal?: (planItemId: string) => void;
  exams?: ExamCountdown[];
  todayKey?: string;
  examState?: Pick<AppState, 'cards' | 'focus' | 'plan'>;
}

/** Visual subtree of a plan card; memoised so dnd-kit pointer-move re-renders skip it. */
const PlanCardContent = memo(function PlanCardContent({
  item,
  language,
  editing,
  setEditingId,
  onUpdate,
  onDelete,
  onToggleCheck,
  onPromoteToReview,
  onFocusItem,
  learningLink,
  onOpenLearningGoal,
  onCreateLearningGoal,
}: SortablePlanCardProps) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReduced ? 0.12 : 0.28, ease: MOTION_EASE }}
    >
      {editing ? (
        <PlanEditForm
          item={item}
          language={language}
          onCancel={() => setEditingId(null)}
          onSave={(patch) => {
            onUpdate(item.id, patch);
            setEditingId(null);
          }}
        />
      ) : (
        <PlanCardBody
          item={item}
          language={language}
          onEdit={() => setEditingId(item.id)}
          onDelete={() => onDelete(item.id)}
          onToggleCheck={(checkId) => onToggleCheck(item.id, checkId)}
          onPromoteToReview={onPromoteToReview ? () => onPromoteToReview(item) : undefined}
          onFocus={onFocusItem ? () => onFocusItem(item) : undefined}
          learningLink={learningLink}
          onOpenLearningGoal={onOpenLearningGoal}
          onCreateLearningGoal={onCreateLearningGoal}
        />
      )}
    </motion.div>
  );
});

const SortablePlanCard = memo(function SortablePlanCard(props: SortablePlanCardProps) {
  const { item, editing } = props;
  const sortableData = useMemo(() => ({ type: 'plan', status: item.status }), [item.status]);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    data: sortableData,
    animateLayoutChanges: animateLayoutChangesForList,
    disabled: editing,
  });
  const style: CSSProperties = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div ref={setNodeRef} style={style} className="card-outer" {...attributes} {...onlySelfKeyDown(listeners)}>
      {isDragging ? (
        <div className="card-placeholder plan-placeholder" aria-hidden="true" />
      ) : (
        <PlanCardContent {...props} />
      )}
    </div>
  );
});

/* ---------------------------------------------------------------- column */

function PlanColumnViewImpl({
  column,
  colIndex,
  items,
  allItems,
  language,
  editingId,
  setEditingId,
  onAdd,
  onUpdate,
  onDelete,
  onToggleCheck,
  onPromoteToReview,
  onFocusItem,
  learningLinks,
  onOpenLearningGoal,
  onCreateLearningGoal,
  isOver,
  setNodeRef,
}: {
  isOver: boolean;
  setNodeRef: (el: HTMLElement | null) => void;
  column: PlanColumnMeta;
  colIndex: number;
  items: PlanItem[];
  allItems: PlanItem[];
  language: AppLanguage;
  editingId: string | null;
  setEditingId: (id: string | null) => void;
  onAdd: (status: PlanStatus, title: string) => void;
  onUpdate: (id: string, patch: PlanItemPatch) => void;
  onDelete: (id: string) => void;
  onToggleCheck: (id: string, checkId: string) => void;
  onPromoteToReview?: (item: PlanItem) => void;
  onFocusItem?: (item: PlanItem) => void;
  learningLinks?: Record<string, PlanLearningLinkInfo>;
  onOpenLearningGoal?: (goalId: string) => void;
  onCreateLearningGoal?: (planItemId: string) => void;
  exams?: ExamCountdown[];
  todayKey?: string;
  examState?: Pick<AppState, 'cards' | 'focus' | 'plan'>;
}) {
  const prefersReduced = useReducedMotion();
  const t = T[language] ?? T.vi;
  const text = getPlanColumnText(column.id, language);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const count = allItems.filter((i) => i.status === column.id).length;
  const overLimit = column.limit !== undefined && count > column.limit;
  const estimate = columnEstimate(allItems, column.id);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.trim()) onAdd(column.id, draft);
    setDraft('');
  };

  return (
    <motion.section
      className={`plan-column${isOver ? ' is-over' : ''}`}
      style={{ '--plan-hue': column.hue } as CSSProperties}
      aria-label={text.title}
      data-testid={`plan-column-${column.id}`}
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReduced ? 0.12 : 0.4, ease: MOTION_EASE, delay: colIndex * 0.04 }}
    >
      <header className="plan-column-header">
        <div className="plan-column-title-row">
          <span className={`plan-status-ring is-${column.id}`} aria-hidden="true" />
          <h2 className="plan-column-title">{text.title}</h2>
          <span
            className={`plan-count-pill tabular-nums${overLimit ? ' is-over-limit' : ''}`}
            title={overLimit ? t.overLimit : undefined}
          >
            {column.limit !== undefined ? `${count} / ${column.limit}` : count}
          </span>
          {estimate > 0 && (
            <span
              className="plan-estimate-pill tabular-nums"
              title={`${t.estimate}: ${estimate} ${language === 'en' ? 'hours' : 'giờ'}`}
            >
              {t.estimate} {estimate}
              {t.hours}
            </span>
          )}
          <button
            type="button"
            className="icon-btn plan-add-btn"
            onClick={() => setAdding((v) => !v)}
            aria-label={`${t.add}: ${text.title}`}
            aria-expanded={adding}
          >
            <Plus size={15} strokeWidth={2} />
          </button>
        </div>
        <p className="plan-column-desc">{text.desc}</p>
      </header>

      <AnimatePresence initial={false}>
        {adding && (
          <motion.form
            className="plan-add-form"
            onSubmit={submit}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: MOTION_EASE }}
          >
            <label htmlFor={`plan-add-${column.id}`} className="sr-only">{t.addPlaceholder}</label>
            <input
              id={`plan-add-${column.id}`}
              className="field-input"
              placeholder={t.addPlaceholder}
              aria-label={t.addPlaceholder}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setAdding(false);
                  setDraft('');
                }
              }}
              autoFocus
            />
          </motion.form>
        )}
      </AnimatePresence>

      <div ref={setNodeRef} className="plan-column-scroll">
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <div className="plan-column-list">
            {items.map((item) => (
              <SortablePlanCard
                key={item.id}
                item={item}
                language={language}
                editing={editingId === item.id}
                setEditingId={setEditingId}
                onUpdate={onUpdate}
                onDelete={onDelete}
                onToggleCheck={onToggleCheck}
                onPromoteToReview={onPromoteToReview}
                onFocusItem={onFocusItem}
                learningLink={learningLinks?.[item.id]}
                onOpenLearningGoal={onOpenLearningGoal}
                onCreateLearningGoal={onCreateLearningGoal}
              />
            ))}
            {items.length === 0 && <div className="plan-column-empty">{t.empty}</div>}
          </div>
        </SortableContext>
      </div>
    </motion.section>
  );
}

/* ----------------------------------------------------------------- board */

function sameItems(a: PlanItem[], b: PlanItem[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/** A plan column re-renders only when its own items/count inputs or scalar props change. */
function planColumnPropsEqual<T extends Omit<Parameters<typeof PlanColumnViewImpl>[0], 'isOver' | 'setNodeRef'>>(a: T, b: T): boolean {
  if (!sameItems(a.items, b.items)) return false;
  if (a.allItems !== b.allItems) {
    // Header count / estimate depend on every item of this status only.
    const ca = a.allItems.filter((i) => i.status === a.column.id);
    const cb = b.allItems.filter((i) => i.status === b.column.id);
    if (!sameItems(ca, cb)) return false;
  }
  const { items: _ai, allItems: _aa, ...ra } = a;
  const { items: _bi, allItems: _ba, ...rb } = b;
  for (const k of Object.keys(ra) as (keyof typeof ra)[]) if (ra[k] !== rb[k]) return false;
  return true;
}

const PlanColumnView = memo(PlanColumnViewImpl, planColumnPropsEqual);

type PlanColumnProps = Omit<Parameters<typeof PlanColumnViewImpl>[0], 'isOver' | 'setNodeRef'>;

/** The droppable hook re-renders its host on pointer moves; keep it in a thin wrapper. */
function PlanColumnImpl(props: PlanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `plan-col:${props.column.id}`,
    data: { status: props.column.id },
  });
  return <PlanColumnView {...props} isOver={isOver} setNodeRef={setNodeRef} />;
}

const PlanColumn = memo(PlanColumnImpl, planColumnPropsEqual);

function PlanBoardImpl({
  items,
  visibleItems,
  language,
  onAdd,
  onUpdate,
  onMove,
  onDelete,
  onToggleCheck,
  onPromoteToReview,
  onFocusItem,
  learningLinks,
  onOpenLearningGoal,
  onCreateLearningGoal,
  exams,
  todayKey,
  examState,
}: PlanBoardProps) {
  const prefersReduced = useReducedMotion();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const activeItem = activeId ? items.find((i) => i.id === activeId) ?? null : null;

  const handleDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));

  const handleDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = e;
    if (!over) return;
    const id = String(active.id);
    const overId = String(over.id);
    if (overId.startsWith('plan-col:')) {
      onMove(id, overId.slice('plan-col:'.length) as PlanStatus);
      return;
    }
    const target = items.find((i) => i.id === overId);
    if (target && overId !== id) onMove(id, target.status, overId);
  };

  return (
    <div className="board-viewport plan-viewport">
      {exams && exams.length > 0 && todayKey && examState && (
        <ExamCountdownStrip
          exams={exams}
          todayKey={todayKey}
          language={language}
          state={examState}
          compact
        />
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveId(null)}
        accessibility={buildDndAccessibility(
          language,
          (id) => items.find((i) => i.id === id)?.title,
          (id) => {
            if (id.startsWith('plan-col:')) return getPlanColumnText(id.slice(9) as PlanStatus, language).title;
            const it = items.find((i) => i.id === id);
            return it ? getPlanColumnText(it.status, language).title : undefined;
          }
        )}
      >
        <div className="plan-columns-track">
          {PLAN_COLUMNS.map((col, i) => (
            <PlanColumn
              key={col.id}
              column={col}
              colIndex={i}
              items={visibleItems.filter((it) => it.status === col.id)}
              allItems={items}
              language={language}
              editingId={editingId}
              setEditingId={setEditingId}
              onAdd={onAdd}
              onUpdate={onUpdate}
              onDelete={onDelete}
              onToggleCheck={onToggleCheck}
              onPromoteToReview={onPromoteToReview}
              onFocusItem={onFocusItem}
              learningLinks={learningLinks}
              onOpenLearningGoal={onOpenLearningGoal}
              onCreateLearningGoal={onCreateLearningGoal}
            />
          ))}
        </div>
        {/* Portal to <body>: the board's flip stage uses CSS perspective, which makes it the
            containing block for position:fixed children and offset the dragged card from the cursor. */}
        {createPortal(
        <DragOverlay dropAnimation={DND_DROP_ANIMATION}>
          {activeItem ? (
            <motion.div
              initial={prefersReduced ? undefined : { scale: 1, rotate: 0 }}
              animate={prefersReduced ? undefined : { scale: 1.03, rotate: 1.2 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
            >
              <PlanCardBody item={activeItem} language={language} overlay />
            </motion.div>
          ) : null}
        </DragOverlay>,
        document.body
        )}
      </DndContext>
    </div>
  );
}

export const PlanBoard = memo(PlanBoardImpl);
