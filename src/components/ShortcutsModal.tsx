import { Keyboard, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useEffect } from 'react';
import { MOTION_EASE } from '../motion';
import type { AppLanguage } from '../types';

export interface ShortcutsModalProps {
  open: boolean;
  language: AppLanguage;
  onClose: () => void;
}

const SHORTCUT_ITEMS = [
  { keys: ['Z'], vi: 'Bật / tắt Pure Zen (Focus toàn màn hình)', en: 'Toggle Pure Zen Cinema Focus' },
  { keys: ['Ctrl', 'K'], vi: 'Mở Command Palette & nhập lệnh nhanh', en: 'Open Command Palette & natural commands' },
  { keys: ['Ctrl', 'Alt', 'N'], vi: 'Ghi chú nhanh trên Dynamic Island', en: 'Quick Note from Dynamic Island' },
  { keys: ['Ctrl', 'Shift', 'F'], vi: 'Bật / ẩn Focus Room hoặc Mini Clock', en: 'Toggle Focus Room or Mini Clock' },
  { keys: ['Space'], vi: 'Tạm dừng / Tiếp tục phiên Focus', en: 'Pause / Resume active Focus' },
  { keys: ['?'], vi: 'Mở bảng phím tắt nhanh này', en: 'Open this keyboard shortcuts sheet' },
  { keys: ['Esc'], vi: 'Đóng hộp thoại hoặc thoát Pure Zen', en: 'Close modal or exit Pure Zen' },
] as const;

export const ShortcutsModal = memo(function ShortcutsModal({
  open,
  language,
  onClose,
}: ShortcutsModalProps) {
  const prefersReduced = useReducedMotion();
  const en = language === 'en';

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="shortcuts-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-modal-title"
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0.01 : 0.16, ease: MOTION_EASE }}
          onClick={onClose}
        >
          <motion.div
            className="shortcuts-modal-card"
            initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: prefersReduced ? 0.01 : 0.2, ease: MOTION_EASE }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shortcuts-modal-head">
              <div className="shortcuts-modal-title-wrap">
                <Keyboard size={17} strokeWidth={2.1} aria-hidden="true" />
                <h2 id="shortcuts-modal-title">
                  {en ? 'Keyboard Shortcuts' : 'Phím tắt nhanh'}
                </h2>
              </div>
              <button
                type="button"
                className="icon-btn-bordered"
                onClick={onClose}
                aria-label={en ? 'Close shortcuts' : 'Đóng bảng phím tắt'}
              >
                <X size={14} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
            <ul className="shortcuts-modal-list">
              {SHORTCUT_ITEMS.map((item) => (
                <li key={item.keys.join('+')} className="shortcuts-modal-row">
                  <span className="shortcuts-modal-desc">{en ? item.en : item.vi}</span>
                  <span className="shortcuts-modal-keys">
                    {item.keys.map((k) => (
                      <kbd key={k} className="shortcuts-kbd">
                        {k}
                      </kbd>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});
