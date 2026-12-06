import { NotebookPen } from 'lucide-react';
import type { AppLanguage } from '../types';

/** "Chế độ thi" switch: a labelled pill with a real on/off track instead of a ○/● glyph. */
export function ExamToggle({
  on,
  onToggle,
  language,
  compact = false,
}: {
  on: boolean;
  onToggle: () => void;
  language: AppLanguage;
  compact?: boolean;
}) {
  const en = language === 'en';
  const label = en ? 'Exam mode' : 'Chế độ thi';
  const hint = en
    ? 'Exam mode: pauses visual effects and playful extras so nothing distracts you'
    : 'Chế độ thi: tạm tắt hiệu ứng động và phần vui nhộn để không gì làm bạn xao nhãng';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={`exam-toggle${on ? ' is-on' : ''}${compact ? ' is-compact' : ''}`}
      onClick={onToggle}
      title={hint}
      data-testid="exam-toggle"
    >
      <NotebookPen size={14} strokeWidth={1.9} aria-hidden="true" />
      <span className="exam-toggle-label">{label}</span>
      <span className="exam-toggle-track" aria-hidden="true">
        <span className="exam-toggle-knob" />
      </span>
    </button>
  );
}
