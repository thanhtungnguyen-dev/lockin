import { memo } from 'react';
import type { ReactNode } from 'react';
import { Brain, KanbanSquare, Repeat2, Upload } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MOTION_EASE, SNAPPY_SPRING } from '../motion';
import type { AppLanguage } from '../types';

export type BoardKind = 'plan' | 'memory';

interface BoardSwitcherProps {
  kind: BoardKind;
  onChange: (kind: BoardKind) => void;
  language: AppLanguage;
  planCount: number;
  memoryCount: number;
  onOpenBulkImport?: () => void;
  children: ReactNode;
}

/**
 * Two boards on one card: "Plan" (kanban) and "Ghi nhớ" (spaced repetition levels).
 * Switching uses a clean 2D directional slide/fade so Chromium preserves backdrop-filter blur.
 */
function BoardSwitcherImpl({ kind, onChange, language, planCount, memoryCount, onOpenBulkImport, children }: BoardSwitcherProps) {
  const prefersReduced = useReducedMotion();
  const en = language === 'en';
  const other: BoardKind = kind === 'plan' ? 'memory' : 'plan';
  const labels: Record<BoardKind, string> = {
    plan: 'Plan',
    memory: en ? 'Memory' : 'Ghi nhớ',
  };
  const swapLabel = en
    ? `Flip to ${labels[other]} board`
    : `Lật sang bảng ${labels[other]}`;

  return (
    <div className="board-switcher">
      <div className="board-switcher-bar">
        <div className="board-switcher-tabs" role="tablist" aria-label={en ? 'Boards' : 'Bảng'}>
          {(['plan', 'memory'] as BoardKind[]).map((k) => {
            const active = k === kind;
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={active}
                className={`board-switcher-tab${active ? ' is-active' : ''}`}
                onClick={() => onChange(k)}
                data-testid={`board-tab-${k}`}
              >
                {active && (
                  <motion.span
                    layoutId="board-switcher-pill"
                    className="board-switcher-pill"
                    transition={prefersReduced ? { duration: 0.01 } : SNAPPY_SPRING}
                  />
                )}
                <span className="board-switcher-tab-inner">
                  {k === 'plan' ? (
                    <KanbanSquare size={14} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Brain size={14} strokeWidth={2} aria-hidden="true" />
                  )}
                  {labels[k]}
                  <span className="board-switcher-count tabular-nums">{k === 'plan' ? planCount : memoryCount}</span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="board-switcher-actions">
          {kind === 'memory' && onOpenBulkImport && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onOpenBulkImport}
              data-testid="bulk-import-open"
            >
              <Upload size={13} strokeWidth={2} aria-hidden="true" />
              <span>{en ? 'Bulk import' : 'Nhập hàng loạt'}</span>
            </button>
          )}
          <motion.button
            type="button"
            className="btn btn-sm board-switcher-flip"
            onClick={() => onChange(other)}
            aria-label={swapLabel}
            title={swapLabel}
            data-testid="board-flip"
            whileTap={prefersReduced ? undefined : { scale: 0.95 }}
          >
            <motion.span
              className="board-switcher-flip-icon"
              animate={{ rotateX: kind === 'plan' ? 0 : 180 }}
              transition={{ duration: prefersReduced ? 0.01 : 0.34, ease: MOTION_EASE }}
              aria-hidden="true"
            >
              <Repeat2 size={14} strokeWidth={2} />
            </motion.span>
            <span>{en ? `Flip to ${labels[other]}` : `Lật sang ${labels[other]}`}</span>
          </motion.button>
        </div>
      </div>

      <div className="board-flip-stage">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={kind}
            className="board-flip-face"
            data-board={kind}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: kind === 'plan' ? -14 : 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: kind === 'plan' ? 14 : -14 }}
            transition={{ duration: prefersReduced ? 0.08 : 0.22, ease: MOTION_EASE }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export const BoardSwitcher = memo(BoardSwitcherImpl);
