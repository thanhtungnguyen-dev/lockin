import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getStrings, type AppLanguage } from '../lib/i18n';
import { FORM_TRANSITION, MOTION_EASE } from '../motion';

interface AddCardProps {
  onAdd: (title: string, tag?: string) => void;
  language?: AppLanguage;
}

export function AddCard({ onAdd, language = 'vi' }: AddCardProps) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState('');
  const prefersReduced = useReducedMotion();
  const s = getStrings(language);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAdd(title, tag);
    setTitle('');
    setTag('');
    setOpen(false);
  };

  return (
    <div className="add-card-wrap">
      <AnimatePresence mode="wait" initial={false}>
        {!open ? (
          <motion.button
            key="add-trigger"
            type="button"
            className="add-card-trigger"
            onClick={() => setOpen(true)}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 6 }}
            transition={{ duration: 0.22, ease: MOTION_EASE }}
          >
            <Plus size={15} strokeWidth={2.2} aria-hidden="true" />
            <span>{s.board.addCardTrigger}</span>
          </motion.button>
        ) : (
          <motion.form
            key="add-form"
            className="add-card-panel"
            onSubmit={handleSubmit}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 8 }}
            transition={prefersReduced ? { duration: 0.14 } : FORM_TRANSITION}
          >
            <label htmlFor="new-card-title" className="sr-only">
              {s.board.addCardTitlePlaceholder}
            </label>
            <input
              id="new-card-title"
              className="field-input"
              placeholder={s.board.addCardTitlePlaceholder}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setOpen(false);
                }
              }}
              autoFocus
            />
            <label htmlFor="new-card-tag" className="sr-only">
              {s.board.addCardTagPlaceholder}
            </label>
            <input
              id="new-card-tag"
              className="field-input"
              placeholder={s.board.addCardTagPlaceholder}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setOpen(false);
                }
              }}
            />
            <div className="form-actions-row">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setOpen(false)}
              >
                {s.board.addCardCancel}
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                {s.board.addCardSubmit}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
