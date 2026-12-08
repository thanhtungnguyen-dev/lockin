import { FileUp, Upload, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  parseBulkCards,
  type ImportDelimiter,
  type ParsedImportCard,
} from '../lib/card-import';
import { MOTION_EASE } from '../motion';
import type { AppLanguage } from '../types';
import { GlassSelect, type GlassSelectItem } from './GlassSelect';
import { ToggleSwitch } from './ToggleSwitch';

interface BulkImportModalProps {
  open: boolean;
  language: AppLanguage;
  existingTitles: Set<string>;
  onClose: () => void;
  onImport: (cards: ParsedImportCard[]) => void;
}

export const BulkImportModal = memo(function BulkImportModal({
  open,
  language,
  existingTitles,
  onClose,
  onImport,
}: BulkImportModalProps) {
  const prefersReduced = useReducedMotion();
  const en = language === 'en';
  const fileRef = useRef<HTMLInputElement>(null);

  const [rawText, setRawText] = useState('');
  const [delimiter, setDelimiter] = useState<ImportDelimiter>('auto');
  const [defaultTag, setDefaultTag] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const parsed = useMemo(
    () =>
      parseBulkCards(rawText, {
        delimiter,
        defaultTag: defaultTag.trim() || undefined,
        existingTitles,
        skipDuplicates,
      }),
    [rawText, delimiter, defaultTag, existingTitles, skipDuplicates]
  );

  const delimiterItems = useMemo<GlassSelectItem[]>(
    () => [
      { value: 'auto', label: en ? 'Auto-detect (Quizlet / CSV / MD)' : 'Tự nhận diện (Quizlet / CSV / MD)' },
      { value: 'tab', label: en ? 'Tab (Quizlet export)' : 'Tab (copy từ Quizlet)' },
      { value: 'dash', label: en ? 'Dash (Term - Definition)' : 'Gạch ngang (Từ - Nghĩa)' },
      { value: 'colon', label: en ? 'Colon (Term : Definition)' : 'Hai chấm (Từ : Nghĩa)' },
      { value: 'comma', label: en ? 'CSV (comma-separated)' : 'CSV (phân cách dấu phẩy)' },
    ],
    [en]
  );

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      setRawText(content);
    } catch {
      // Ignore unreadable file
    }
  };

  const handleConfirmImport = () => {
    if (parsed.cards.length === 0) return;
    onImport(parsed.cards);
    setRawText('');
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="bulk-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0.01 : 0.18 }}
          onClick={onClose}
        >
          <motion.div
            className="bulk-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-modal-title"
            data-testid="bulk-import-modal"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            transition={prefersReduced ? { duration: 0.01 } : { duration: 0.22, ease: MOTION_EASE }}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="bulk-modal-head">
              <div>
                <h2 id="bulk-modal-title">
                  {en ? 'Bulk Import Flashcards' : 'Nhập nhanh bộ thẻ Ghi nhớ'}
                </h2>
                <p>
                  {en
                    ? 'Paste from Quizlet, CSV, TSV, or Markdown lists/tables — cards land in Today.'
                    : 'Dán từ Quizlet, CSV, TSV hoặc danh sách/bảng Markdown — thẻ sẽ vào cột Hôm nay.'}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn-bordered"
                aria-label={en ? 'Close modal' : 'Đóng'}
                data-testid="bulk-modal-close"
                onClick={onClose}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </header>

            <div className="bulk-modal-controls">
              <div className="bulk-modal-field">
                <label className="bulk-modal-label">{en ? 'Format' : 'Định dạng'}</label>
                <GlassSelect
                  value={delimiter}
                  items={delimiterItems}
                  ariaLabel={en ? 'Import format' : 'Định dạng nhập'}
                  onChange={(v) => setDelimiter(v as ImportDelimiter)}
                />
              </div>
              <div className="bulk-modal-field">
                <label htmlFor="bulk-default-tag" className="bulk-modal-label">
                  {en ? 'Default tag' : 'Nhãn chung'}
                </label>
                <input
                  id="bulk-default-tag"
                  type="text"
                  className="field-input"
                  maxLength={32}
                  placeholder={en ? 'e.g. IELTS, Bio 101' : 'vd: IELTS, Giải phẫu'}
                  value={defaultTag}
                  onChange={(e) => setDefaultTag(e.target.value)}
                  data-testid="bulk-modal-tag"
                />
              </div>
              <div className="bulk-modal-file-col">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,.tsv,.md,.txt,text/csv,text/plain,text/markdown"
                  className="sr-only"
                  aria-label={en ? 'Choose file' : 'Chọn tệp'}
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => fileRef.current?.click()}
                >
                  <FileUp size={14} strokeWidth={2} aria-hidden="true" />
                  <span>{en ? 'Load file' : 'Chọn tệp'}</span>
                </button>
              </div>
            </div>

            <textarea
              className="field-input bulk-modal-textarea"
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              aria-label={en ? 'Flashcards text' : 'Nội dung thẻ'}
              data-testid="bulk-modal-textarea"
              placeholder={
                en
                  ? 'Spaced repetition\tReviewing at increasing intervals\nActive recall - Retrieving memory without cues\n| Pomodoro | 25m focus + 5m break |'
                  : 'Spaced repetition\tÔn tập giãn cách theo đường cong quên\nActive recall - Tự nhớ lại không nhìn đáp án\n| Pomodoro | 25 phút học + 5 phút nghỉ |'
              }
            />

            <div className="bulk-modal-options-row">
              <div className="bulk-modal-toggle">
                <ToggleSwitch
                  id="bulk-skip-dups"
                  checked={skipDuplicates}
                  label={en ? 'Skip duplicate titles' : 'Bỏ qua thẻ trùng tên'}
                  onChange={setSkipDuplicates}
                />
                <label htmlFor="bulk-skip-dups">
                  {en ? 'Skip duplicate titles' : 'Bỏ qua thẻ trùng tên'}
                </label>
              </div>
              <span className="bulk-modal-stats tabular-nums" data-testid="bulk-modal-stats">
                {en
                  ? `${parsed.cards.length} ready · ${parsed.skippedDuplicates} duplicates skipped`
                  : `${parsed.cards.length} thẻ hợp lệ · bỏ qua ${parsed.skippedDuplicates} trùng`}
              </span>
            </div>

            {parsed.cards.length > 0 && (
              <div className="bulk-modal-preview" data-testid="bulk-modal-preview">
                <table>
                  <thead>
                    <tr>
                      <th>{en ? 'Front / Term' : 'Mặt trước / Thuật ngữ'}</th>
                      <th>{en ? 'Back / Note' : 'Mặt sau / Ghi chú'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.cards.slice(0, 8).map((c, idx) => (
                      <tr key={`${c.title}-${idx}`}>
                        <td>{c.title}</td>
                        <td>{c.note ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parsed.cards.length > 8 && (
                  <p className="bulk-modal-more tabular-nums">
                    {en
                      ? `+ ${parsed.cards.length - 8} more cards`
                      : `+ ${parsed.cards.length - 8} thẻ nữa`}
                  </p>
                )}
              </div>
            )}

            <footer className="bulk-modal-foot">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                {en ? 'Cancel' : 'Huỷ'}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={parsed.cards.length === 0}
                data-testid="bulk-modal-confirm"
                onClick={handleConfirmImport}
              >
                <Upload size={14} strokeWidth={2} aria-hidden="true" />
                <span>
                  {en
                    ? `Import ${parsed.cards.length} cards`
                    : `Nhập ${parsed.cards.length} thẻ vào Ghi nhớ`}
                </span>
              </button>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
});
