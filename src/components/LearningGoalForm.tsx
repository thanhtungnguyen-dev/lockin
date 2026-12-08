import { memo, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Sparkles, X } from 'lucide-react';
import { getStrings, type AppLanguage } from '../lib/i18n';
import { parseTopicsLines, type ManualGoalInput } from '../lib/learning-host';
import type { LearningLevel } from '../domain/learning/types';
import type { PlanItem } from '../types';
import { GlassSelect, type GlassSelectItem } from './GlassSelect';

export interface LearningGoalFormProps {
  open: boolean;
  todayKey: string;
  language: AppLanguage;
  unlinkedPlanItems: readonly PlanItem[];
  initialPrefillPlanId?: string;
  onClose: () => void;
  onCreate: (input: ManualGoalInput) => void;
}

const LEVELS: readonly LearningLevel[] = ['beginner', 'intermediate', 'advanced'];

function LearningGoalFormImpl({
  open,
  todayKey,
  language,
  unlinkedPlanItems,
  initialPrefillPlanId = '',
  onClose,
  onCreate,
}: LearningGoalFormProps) {
  const s = getStrings(language);
  const L = s.learning;

  const [prefillId, setPrefillId] = useState(initialPrefillPlanId);
  const [title, setTitle] = useState('');
  const [outcome, setOutcome] = useState('');
  const [level, setLevel] = useState<LearningLevel>('intermediate');
  const [dailyMinutes, setDailyMinutes] = useState(45);
  const [deadline, setDeadline] = useState('');
  const [topicsText, setTopicsText] = useState('');
  const [studyNotes, setStudyNotes] = useState('');

  const prefillItems = useMemo<GlassSelectItem[]>(
    () => [
      { value: '', label: L.prefillNone },
      ...unlinkedPlanItems.map((item) => ({
        value: item.id,
        label: `#${item.number} · ${item.title}`,
      })),
    ],
    [L.prefillNone, unlinkedPlanItems]
  );

  const applyPlanPrefill = (planId: string) => {
    setPrefillId(planId);
    if (!planId) return;
    const item = unlinkedPlanItems.find((p) => p.id === planId);
    if (!item) return;
    setTitle(item.title);
    if (item.note) {
      setStudyNotes(item.note);
    }
    const checklistLines = (item.checklist ?? []).map((c) => c.text.trim()).filter(Boolean);
    setTopicsText(checklistLines.length > 0 ? checklistLines.join('\n') : item.title);
    if (item.estimate && Number.isFinite(item.estimate) && item.estimate > 0) {
      setDailyMinutes(Math.max(15, Math.min(240, Math.round(item.estimate * 60))));
    }
  };

  useEffect(() => {
    if (!open) return;
    setPrefillId(initialPrefillPlanId);
    if (initialPrefillPlanId) {
      const item = unlinkedPlanItems.find((p) => p.id === initialPrefillPlanId);
      if (item) {
        setTitle(item.title);
        setOutcome('');
        setLevel('intermediate');
        setDailyMinutes(
          item.estimate && Number.isFinite(item.estimate) && item.estimate > 0
            ? Math.max(15, Math.min(240, Math.round(item.estimate * 60)))
            : 45
        );
        setDeadline('');
        const checklistLines = (item.checklist ?? []).map((c) => c.text.trim()).filter(Boolean);
        setTopicsText(checklistLines.length > 0 ? checklistLines.join('\n') : item.title);
        setStudyNotes(item.note ?? '');
        return;
      }
    }
    setTitle('');
    setOutcome('');
    setLevel('intermediate');
    setDailyMinutes(45);
    setDeadline('');
    setTopicsText('');
    setStudyNotes('');
  }, [open, initialPrefillPlanId, unlinkedPlanItems]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const parsedTopicCount = parseTopicsLines(topicsText).length;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    onCreate({
      title: cleanTitle,
      outcome: outcome.trim() || cleanTitle,
      level,
      dailyMinutes,
      deadline: deadline.trim() || undefined,
      topicsText,
      studyNotes: studyNotes.trim() || undefined,
      prefillPlanItemId: prefillId || undefined,
      today: todayKey,
    });
    onClose();
  };

  return (
    <div className="learning-modal-backdrop" role="presentation">
      <button
        type="button"
        className="learning-modal-scrim"
        aria-label={L.cancel}
        onClick={onClose}
        tabIndex={-1}
      />
      <div
        className="learning-modal glass-surface"
        role="dialog"
        aria-modal="true"
        aria-labelledby="learning-goal-modal-title"
      >
        <div className="learning-modal-head">
          <div className="learning-modal-title-wrap">
            <span className="learning-badge">
              <Sparkles size={13} strokeWidth={2} aria-hidden="true" />
              {L.badge}
            </span>
            <h2 id="learning-goal-modal-title" className="learning-modal-title">
              {L.formTitle}
            </h2>
          </div>
          <button
            type="button"
            className="btn-ghost learning-icon-btn"
            onClick={onClose}
            aria-label={L.cancel}
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form className="learning-form" onSubmit={handleSubmit}>
          {unlinkedPlanItems.length > 0 && (
            <div className="learning-field">
              <label htmlFor="learning-prefill-select" className="learning-label">
                {L.prefillLabel}
              </label>
              <GlassSelect
                id="learning-prefill-select"
                className="learning-input"
                value={prefillId}
                onChange={applyPlanPrefill}
                ariaLabel={L.prefillLabel}
                items={prefillItems}
              />
            </div>
          )}

          <label className="learning-field">
            <span className="learning-label">{L.subjectLabel}</span>
            <input
              type="text"
              className="learning-input"
              aria-label={L.subjectLabel}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={L.subjectPlaceholder}
              required
              autoFocus
            />
          </label>

          <label className="learning-field">
            <span className="learning-label">{L.outcomeLabel}</span>
            <input
              type="text"
              className="learning-input"
              aria-label={L.outcomeLabel}
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder={L.outcomePlaceholder}
            />
          </label>

          <div className="learning-form-row">
            <div className="learning-field">
              <span className="learning-label">{L.levelLabel}</span>
              <div className="learning-segmented" role="group" aria-label={L.levelLabel}>
                {LEVELS.map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    className={`learning-seg-btn${level === lv ? ' is-active' : ''}`}
                    onClick={() => setLevel(lv)}
                  >
                    {L.levels[lv]}
                  </button>
                ))}
              </div>
            </div>

            <label className="learning-field learning-field-compact">
              <span className="learning-label">{L.dailyMinutesLabel}</span>
              <input
                type="number"
                className="learning-input tabular-nums"
                aria-label={L.dailyMinutesLabel}
                min={15}
                max={360}
                step={5}
                value={dailyMinutes}
                onChange={(e) => setDailyMinutes(Number(e.target.value) || 45)}
              />
            </label>

            <label className="learning-field learning-field-compact">
              <span className="learning-label">{L.deadlineLabel}</span>
              <input
                type="date"
                className="learning-input"
                aria-label={L.deadlineLabel}
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </label>
          </div>

          <label className="learning-field">
            <span className="learning-label-row">
              <span className="learning-label">{L.topicsLabel}</span>
              <span className="learning-muted-hint tabular-nums">
                {L.topicsHelp} ({parsedTopicCount})
              </span>
            </span>
            <textarea
              className="learning-textarea"
              rows={4}
              value={topicsText}
              onChange={(e) => setTopicsText(e.target.value)}
              placeholder={L.topicsPlaceholder}
            />
          </label>

          <label className="learning-field">
            <span className="learning-label">{L.notesLabel}</span>
            <textarea
              className="learning-textarea"
              rows={3}
              value={studyNotes}
              onChange={(e) => setStudyNotes(e.target.value)}
              placeholder={L.notesPlaceholder}
            />
          </label>

          <div className="learning-modal-foot">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              {L.cancel}
            </button>
            <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
              {L.createGoalSubmit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export const LearningGoalForm = memo(LearningGoalFormImpl);
