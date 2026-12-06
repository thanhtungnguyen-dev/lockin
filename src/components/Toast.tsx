import { X } from 'lucide-react';
import { AppLogo } from './AppLogo';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, type CSSProperties } from 'react';
import type { AppLanguage } from '../lib/i18n';
import { LAYOUT_SPRING, MOTION_EASE, MOTION_SPRING } from '../motion';
import type { ToastMessage } from '../types';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
  durationMs?: number;
  language?: AppLanguage;
}

function ToastStackImpl({
  toasts,
  onDismiss,
  durationMs = 3400,
  language = 'vi',
}: ToastStackProps) {
  const prefersReduced = useReducedMotion();
  const dismissLabel = language === 'en' ? 'Dismiss notification' : 'Đóng thông báo';

  return (
    <div className="toast-region" aria-live="polite" aria-atomic="false">
      <AnimatePresence initial={false} mode="popLayout">
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout={!prefersReduced}
            className={toast.mood ? 'toast-item is-mochi' : 'toast-item'}
            style={{ '--toast-hue': toast.hue } as CSSProperties}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    y: 8,
                    scale: 0.95,
                    transition: { duration: 0.2, ease: MOTION_EASE },
                  }
            }
            transition={
              prefersReduced
                ? { duration: 0.14 }
                : { ...MOTION_SPRING, layout: LAYOUT_SPRING }
            }
          >
            {toast.mood ? (
              <span className="toast-mochi" aria-hidden="true">
                <AppLogo size={30} mood={toast.mood} />
              </span>
            ) : (
              <span className="toast-dot" aria-hidden="true" />
            )}
            {toast.title ? (
              <span className="toast-copy">
                <strong>{toast.title}</strong>
                <span>{toast.text}</span>
              </span>
            ) : (
              <span>{toast.text}</span>
            )}
            {toast.action && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  toast.action?.run();
                  onDismiss(toast.id);
                }}
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              className="toast-close"
              onClick={() => onDismiss(toast.id)}
              aria-label={dismissLabel}
            >
              <X size={14} strokeWidth={2} aria-hidden="true" />
            </button>
            {!prefersReduced && (
              <motion.span
                className="toast-progress"
                aria-hidden="true"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: (toast.action ? (toast.title ? 12000 : 9000) : durationMs) / 1000, ease: 'linear' }}
              />
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export const ToastStack = memo(ToastStackImpl);
