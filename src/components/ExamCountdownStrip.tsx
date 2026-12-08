import { CalendarClock, CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useMemo, useState, type FormEvent } from 'react';
import { computeExamPace, type ExamPaceSummary } from '../lib/exam-countdown';
import { MOTION_EASE } from '../motion';
import type { AppLanguage, AppState, ExamCountdown } from '../types';

interface ExamCountdownStripProps {
  exams: ExamCountdown[];
  todayKey: string;
  language: AppLanguage;
  state: Pick<AppState, 'cards' | 'focus' | 'plan'>;
  compact?: boolean;
  onAddExam?: (exam: Omit<ExamCountdown, 'id' | 'createdAt'>) => void;
  onDeleteExam?: (id: string) => void;
}

export const ExamCountdownStrip = memo(function ExamCountdownStrip({
  exams,
  todayKey,
  language,
  state,
  compact = false,
  onAddExam,
  onDeleteExam,
}: ExamCountdownStripProps) {
  const prefersReduced = useReducedMotion();
  const en = language === 'en';
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState(todayKey);
  const [subject, setSubject] = useState('');
  const [targetBlocks, setTargetBlocks] = useState('10');
  const [targetCards, setTargetCards] = useState('');

  const paces = useMemo<ExamPaceSummary[]>(() => {
    return exams
      .map((ex) => computeExamPace(ex, todayKey, state))
      .slice(0, compact ? 3 : 6);
  }, [exams, todayKey, state, compact]);

  if (compact && paces.length === 0 && !onAddExam) {
    return null;
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || !examDate || !onAddExam) return;
    const blocks = Math.max(1, Math.min(200, Number.parseInt(targetBlocks, 10) || 10));
    const cards = Math.max(0, Math.min(2000, Number.parseInt(targetCards, 10) || 0));
    onAddExam({
      title: cleanTitle,
      examDate,
      ...(subject.trim() ? { subject: subject.trim() } : {}),
      targetBlocks: blocks,
      ...(cards > 0 ? { targetCards: cards } : {}),
    });
    setTitle('');
    setSubject('');
    setTargetBlocks('10');
    setTargetCards('');
    setFormOpen(false);
  };

  const formatDaysLeft = (daysLeft: number) => {
    if (daysLeft === 0) return en ? 'Today!' : 'Hôm nay!';
    if (daysLeft < 0) return en ? `${Math.abs(daysLeft)}d ago` : `Qua ${Math.abs(daysLeft)} ngày`;
    return en ? `${daysLeft}d left` : `Còn ${daysLeft} ngày`;
  };

  return (
    <section
      className={`exam-strip${compact ? ' is-compact' : ''}`}
      aria-label={en ? 'Exam countdowns' : 'Đếm ngược kỳ thi'}
      data-testid={compact ? 'plan-exam-strip' : 'calendar-exam-strip'}
    >
      <div className="exam-strip-head">
        <span className="exam-strip-title">
          <CalendarClock size={14} strokeWidth={2} aria-hidden="true" />
          <span>{en ? 'Exam Countdown & Pacing' : 'Đếm ngược kỳ thi & Tiến độ ôn'}</span>
        </span>
        {onAddExam && (
          <button
            type="button"
            className="btn btn-sm exam-add-btn"
            data-testid="exam-add-open"
            onClick={() => setFormOpen((v) => !v)}
          >
            {formOpen ? <X size={13} strokeWidth={2} aria-hidden="true" /> : <Plus size={13} strokeWidth={2} aria-hidden="true" />}
            <span>{formOpen ? (en ? 'Close' : 'Đóng') : en ? 'Add exam' : 'Thêm kỳ thi'}</span>
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {formOpen && onAddExam && (
          <motion.form
            key="exam-form"
            className="exam-form"
            data-testid="exam-add-form"
            onSubmit={handleSubmit}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={prefersReduced ? { duration: 0.01 } : { duration: 0.18, ease: MOTION_EASE }}
          >
            <input
              type="text"
              className="field-input exam-form-title"
              placeholder={en ? 'Exam name (e.g. Calculus Midterm)' : 'Tên kỳ thi (vd: Thi giữa kỳ Giải tích)'}
              aria-label={en ? 'Exam name' : 'Tên kỳ thi'}
              maxLength={80}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              data-testid="exam-input-title"
            />
            <input
              type="date"
              className="field-input exam-form-date"
              aria-label={en ? 'Exam date' : 'Ngày thi'}
              required
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              data-testid="exam-input-date"
            />
            <input
              type="text"
              className="field-input exam-form-subject"
              placeholder={en ? 'Tag (optional)' : 'Nhãn môn (tùy chọn)'}
              aria-label={en ? 'Subject tag' : 'Nhãn môn'}
              maxLength={40}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              data-testid="exam-input-subject"
            />
            <input
              type="number"
              min={1}
              max={200}
              className="field-input exam-form-num tabular-nums"
              placeholder={en ? 'Blocks' : 'Số phiên'}
              title={en ? 'Target focus blocks' : 'Mục tiêu số phiên Focus'}
              aria-label={en ? 'Target focus blocks' : 'Mục tiêu số phiên Focus'}
              value={targetBlocks}
              onChange={(e) => setTargetBlocks(e.target.value)}
              data-testid="exam-input-blocks"
            />
            <input
              type="number"
              min={0}
              max={2000}
              className="field-input exam-form-num tabular-nums"
              placeholder={en ? 'Cards' : 'Số thẻ'}
              title={en ? 'Target memory cards (optional)' : 'Mục tiêu thẻ Ghi nhớ (tùy chọn)'}
              aria-label={en ? 'Target memory cards' : 'Mục tiêu thẻ Ghi nhớ'}
              value={targetCards}
              onChange={(e) => setTargetCards(e.target.value)}
              data-testid="exam-input-cards"
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={!title.trim() || !examDate}
              data-testid="exam-submit-btn"
            >
              {en ? 'Save' : 'Lưu'}
            </button>
          </motion.form>
        )}
      </AnimatePresence>

      {paces.length === 0 ? (
        !compact && !formOpen && (
          <p className="exam-strip-empty">
            {en
              ? 'Add an exam date to automatically pace daily Focus blocks and Memory cards.'
              : 'Thêm ngày thi để tự động chia định mức phiên Focus và thẻ ôn mỗi ngày.'}
          </p>
        )
      ) : (
        <div className="exam-strip-cards">
          {paces.map((pace) => {
            const { exam } = pace;
            return (
              <article
                key={exam.id}
                className={`exam-card is-${pace.status}`}
                data-testid={`exam-card-${exam.id}`}
              >
                <div className="exam-card-top">
                  <div className="exam-card-name-wrap">
                    <span className={`exam-status-dot is-${pace.status}`} aria-hidden="true" />
                    <strong className="exam-card-title">{exam.title}</strong>
                    {exam.subject && <span className="exam-card-tag">{exam.subject}</span>}
                  </div>
                  <div className="exam-card-right">
                    <span className={`exam-days-badge is-${pace.status} tabular-nums`}>
                      {pace.status === 'done' ? (
                        <>
                          <CheckCircle2 size={11} strokeWidth={2.2} aria-hidden="true" />
                          <span>{en ? 'Ready' : 'Đủ chỉ tiêu'}</span>
                        </>
                      ) : (
                        formatDaysLeft(pace.daysLeft)
                      )}
                    </span>
                    {onDeleteExam && (
                      <button
                        type="button"
                        className="exam-delete-btn"
                        aria-label={en ? `Delete ${exam.title}` : `Xoá ${exam.title}`}
                        data-testid={`exam-delete-${exam.id}`}
                        onClick={() => onDeleteExam(exam.id)}
                      >
                        <Trash2 size={12} strokeWidth={2} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="exam-card-pace tabular-nums">
                  <span>
                    {pace.blocksDone}/{pace.blocksTarget} {en ? 'blocks' : 'phiên'}
                    {pace.blocksRemaining > 0 && pace.daysLeft >= 0
                      ? ` · ${pace.blocksPerDay} ${en ? 'blk/day' : 'phiên/ngày'}`
                      : ''}
                  </span>
                  {pace.cardsTarget > 0 && (
                    <span>
                      {pace.cardsDone}/{pace.cardsTarget} {en ? 'cards' : 'thẻ'}
                      {pace.cardsRemaining > 0 && pace.daysLeft >= 0
                        ? ` · ${pace.cardsPerDay} ${en ? '/day' : '/ngày'}`
                        : ''}
                    </span>
                  )}
                </div>

                <div className="exam-progress-track" aria-hidden="true">
                  <span
                    className={`exam-progress-fill is-${pace.status}`}
                    style={{ width: `${pace.progressPct}%` }}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
});
