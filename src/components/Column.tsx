import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useMemo, type CSSProperties } from 'react';
import { COLUMN_MAP } from '../columns';
import {
  formatDateLabel,
  getColumnLabels,
  getStrings,
  type AppLanguage,
} from '../lib/i18n';
import { addDays } from '../lib/time';
import { BADGE_SPRING, COLUMN_STAGGER, MOTION_EASE } from '../motion';
import type { Card, ColumnMeta } from '../types';
import { AddCard } from './AddCard';
import { SortableCard } from './SortableCard';

interface ColumnViewProps extends ColumnProps {
  isOver: boolean;
  setNodeRef: (el: HTMLElement | null) => void;
}

interface ColumnProps {
  column: ColumnMeta;
  colIndex: number;
  cards: Card[];
  /** Only passed to the Today column: due cards deferred by the daily review cap. */
  deferredDueCount?: number;
  currentDate: string;
  language?: AppLanguage;
  isAnyDragging: boolean;
  onAddCard: (title: string, tag?: string) => void;
  onRemember: (cardId: string) => void;
  onEasy: (cardId: string) => void;
  onForget: (cardId: string) => void;
  onDelete: (cardId: string) => void;
  onUpdate: (cardId: string, title: string, tag?: string, note?: string, priority?: 'top' | 'high' | 'low' | null) => void;
}

function ColumnViewImpl({
  column,
  colIndex,
  cards,
  deferredDueCount = 0,
  currentDate,
  language = 'vi',
  isAnyDragging,
  onAddCard,
  onRemember,
  onEasy,
  onForget,
  onDelete,
  onUpdate,
  isOver,
  setNodeRef,
}: ColumnViewProps) {
  const prefersReduced = useReducedMotion();
  const s = getStrings(language);
  const colLabels = getColumnLabels(column.id, language);

  const style = {
    '--col-hue': column.hue,
  } as CSSProperties;

  const isToday = column.id === 'today';

  // For "Hôm nay" / "Today", split into review & new inside one SortableContext
  const { reviewCards, newCards, orderedCards, itemIds } = useMemo(() => {
    if (!isToday) {
      return {
        reviewCards: [] as Card[],
        newCards: [] as Card[],
        orderedCards: cards,
        itemIds: cards.map((c) => c.id),
      };
    }
    const review = cards
      .filter((c) => c.isReview)
      .sort((x, y) => {
        const rx = x.cameFrom ? COLUMN_MAP[x.cameFrom].round ?? 99 : 99;
        const ry = y.cameFrom ? COLUMN_MAP[y.cameFrom].round ?? 99 : 99;
        return rx - ry;
      });
    const fresh = cards.filter((c) => !c.isReview);
    const ordered = [...review, ...fresh];
    // Stable ids identity: a fresh array makes dnd-kit re-render every sortable in the column.
    return { reviewCards: review, newCards: fresh, orderedCards: ordered, itemIds: ordered.map((c) => c.id) };
  }, [cards, isToday]);

  const descriptionText =
    column.isRepetition && column.days !== undefined
      ? language === 'en'
        ? `Cards dropped here will be reviewed on ${formatDateLabel(addDays(currentDate, column.days), language)}`
        : `Thẻ thả vào đây sẽ ôn vào ${formatDateLabel(addDays(currentDate, column.days), language)}`
      : colLabels.description;

  const renderCard = (card: Card, index: number) => (
    <SortableCard
      key={card.id}
      card={card}
      index={index}
      currentDate={currentDate}
      language={language}
      isAnyDragging={isAnyDragging}
      onRemember={onRemember}
      onEasy={onEasy}
      onForget={onForget}
      onDelete={onDelete}
      onUpdate={onUpdate}
    />
  );

  return (
    <motion.section
      aria-label={colLabels.title}
      className={`column${isToday ? ' is-today' : ''}${isOver ? ' is-over' : ''}`}
      style={style}
      initial={
        prefersReduced
          ? { opacity: 0 }
          : { opacity: 0, y: 18 }
      }
      animate={
        prefersReduced
          ? { opacity: 1 }
          : {
              opacity: 1,
              y: 0,
            }
      }
      transition={
        prefersReduced
          ? { duration: 0.14 }
          : {
              opacity: { duration: 0.44, ease: MOTION_EASE, delay: colIndex * COLUMN_STAGGER },
              y: { duration: 0.48, ease: MOTION_EASE, delay: colIndex * COLUMN_STAGGER },
            }
      }
    >
      <header className="column-header">
        <div className="column-title-row">
          <div className="column-title-left">
            <span className="column-dot" aria-hidden="true" />
            {column.round !== undefined && (
              <span className="column-round-badge" aria-hidden="true">
                {column.round}
              </span>
            )}
            <h2 className="column-title">{colLabels.title}</h2>
          </div>

          <span
            className="column-count-badge"
            aria-label={`${orderedCards.length} ${s.summary.cardsUnit}`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={orderedCards.length}
                initial={prefersReduced ? { opacity: 0 } : { scale: 0.72, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { scale: 0.72, opacity: 0 }}
                transition={prefersReduced ? { duration: 0.1 } : BADGE_SPRING}
              >
                {orderedCards.length}
              </motion.span>
            </AnimatePresence>
          </span>
        </div>
        <p className="column-desc">{descriptionText}</p>
        {deferredDueCount > 0 && (
          <p className="column-cap-hint" data-testid="review-cap-hint">
            {s.board.deferredDue(deferredDueCount)}
          </p>
        )}
      </header>

      <div ref={setNodeRef} className="column-cards-scroll">
        <SortableContext
          items={itemIds}
          strategy={verticalListSortingStrategy}
        >
          <div className="column-cards-list">
            {isToday ? (
              <>
                {reviewCards.length > 0 && (
                  <div className="today-section">
                    <motion.div
                      className="today-section-header"
                      initial={prefersReduced ? false : { opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.24, ease: MOTION_EASE }}
                    >
                      <span>{s.board.todayReviewSection}</span>
                      <span className="today-section-count">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span
                            key={reviewCards.length}
                            initial={prefersReduced ? { opacity: 0 } : { scale: 0.75, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={prefersReduced ? { opacity: 0 } : { scale: 0.75, opacity: 0 }}
                            transition={prefersReduced ? { duration: 0.1 } : BADGE_SPRING}
                          >
                            {reviewCards.length}
                          </motion.span>
                        </AnimatePresence>
                      </span>
                    </motion.div>
                    <div className="column-cards-list">
                      {reviewCards.map((c, idx) => renderCard(c, idx))}
                    </div>
                  </div>
                )}

                {newCards.length > 0 && (
                  <div className="today-section">
                    <motion.div
                      className="today-section-header"
                      initial={prefersReduced ? false : { opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.24, ease: MOTION_EASE }}
                    >
                      <span>{s.board.todayNewSection}</span>
                      <span className="today-section-count">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span
                            key={newCards.length}
                            initial={prefersReduced ? { opacity: 0 } : { scale: 0.75, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={prefersReduced ? { opacity: 0 } : { scale: 0.75, opacity: 0 }}
                            transition={prefersReduced ? { duration: 0.1 } : BADGE_SPRING}
                          >
                            {newCards.length}
                          </motion.span>
                        </AnimatePresence>
                      </span>
                    </motion.div>
                    <div className="column-cards-list">
                      {newCards.map((c, idx) => renderCard(c, reviewCards.length + idx))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              orderedCards.map((card, index) => renderCard(card, index))
            )}

            {orderedCards.length === 0 && (
              <motion.div
                className="column-empty"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.28, ease: MOTION_EASE }}
              >
                {isToday ? s.board.emptyToday : s.board.emptyColumn}
              </motion.div>
            )}
          </div>
        </SortableContext>
      </div>

      {column.id === 'backlog' && <AddCard onAdd={onAddCard} language={language} />}
    </motion.section>
  );
}

/** Re-render a column body only when its own cards (by identity, in order) or scalar props change. */
function columnPropsEqual<T extends ColumnProps>(a: T, b: T): boolean {
  if (a.cards.length !== b.cards.length) return false;
  for (let i = 0; i < a.cards.length; i += 1) if (a.cards[i] !== b.cards[i]) return false;
  const { cards: _ac, ...ra } = a;
  const { cards: _bc, ...rb } = b;
  for (const k of Object.keys(ra) as (keyof typeof ra)[]) if (ra[k] !== rb[k]) return false;
  return true;
}

const ColumnView = memo(ColumnViewImpl, columnPropsEqual);

/**
 * useDroppable re-renders its host on every pointer move. Keeping the hook in this thin wrapper
 * (and the visual tree in the memoised ColumnView) means only an `isOver` flip repaints the column.
 */
function ColumnImpl(props: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: props.column.id,
    data: {
      type: 'column',
      columnId: props.column.id,
    },
  });
  return <ColumnView {...props} isOver={isOver} setNodeRef={setNodeRef} />;
}

export const Column = memo(ColumnImpl, columnPropsEqual);
