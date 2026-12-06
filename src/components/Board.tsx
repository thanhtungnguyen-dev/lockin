import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { ChevronRight } from 'lucide-react';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { memo, Fragment, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { COLUMN_MAP, COLUMNS } from '../columns';
import { buildDndAccessibility } from '../lib/dnd';
import { getColumnLabels, getStrings, type AppLanguage } from '../lib/i18n';
import { DND_DROP_ANIMATION, MOTION_EASE } from '../motion';
import type { Card, ColumnId } from '../types';
import { CardView } from './CardView';
import { Column } from './Column';

interface BoardProps {
  cards: Card[];
  filteredCards: Card[];
  /** Due review cards held back by the daily review cap (shown as a hint on Today). */
  deferredDueCount?: number;
  currentDate: string;
  language?: AppLanguage;
  onMoveLive: (cardId: string, targetColumn: ColumnId, overCardId?: string) => void;
  onCommitDrop: (
    cardId: string,
    targetColumn: ColumnId,
    overCardId?: string,
    movedColumn?: boolean
  ) => void;
  onAddCard: (title: string, tag?: string) => void;
  onRemember: (cardId: string) => void;
  onEasy: (cardId: string) => void;
  onForget: (cardId: string) => void;
  onDelete: (cardId: string) => void;
  onUpdate: (cardId: string, title: string, tag?: string, note?: string, priority?: 'top' | 'high' | 'low' | null) => void;
}

function BoardImpl({
  cards,
  filteredCards,
  deferredDueCount = 0,
  currentDate,
  language = 'vi',
  onMoveLive,
  onCommitDrop,
  onAddCard,
  onRemember,
  onEasy,
  onForget,
  onDelete,
  onUpdate,
}: BoardProps) {
  const prefersReduced = useReducedMotion();
  const [activeId, setActiveId] = useState<string | null>(null);
  const dragStartColRef = useRef<ColumnId | null>(null);
  const lastDragOverMoveRef = useRef<{ cardId: string; col: ColumnId; time: number } | null>(null);
  const s = getStrings(language);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const activeCard = activeId ? cards.find((c) => c.id === activeId) ?? null : null;

  const resolveOverTarget = (
    overId: string
  ): { targetColumn: ColumnId; overCardId?: string } | null => {
    if (overId in COLUMN_MAP) {
      return { targetColumn: overId as ColumnId };
    }
    const overCard = cards.find((c) => c.id === overId);
    if (overCard) {
      return { targetColumn: overCard.column, overCardId: overCard.id };
    }
    return null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    const card = cards.find((c) => c.id === id);
    dragStartColRef.current = card?.column ?? null;
    lastDragOverMoveRef.current = null;
    setActiveId(id);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeCardId = String(active.id);
    const overId = String(over.id);
    if (activeCardId === overId) return;

    const draggedCard = cards.find((c) => c.id === activeCardId);
    const resolved = resolveOverTarget(overId);
    if (!draggedCard || !resolved) return;

    if (draggedCard.column !== resolved.targetColumn) {
      const nowMs = Date.now();
      const last = lastDragOverMoveRef.current;
      if (last && last.cardId === activeCardId && nowMs - last.time < 90) {
        return;
      }
      lastDragOverMoveRef.current = {
        cardId: activeCardId,
        col: resolved.targetColumn,
        time: nowMs,
      };
      onMoveLive(activeCardId, resolved.targetColumn, resolved.overCardId);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const activeCardId = String(active.id);
    const startCol = dragStartColRef.current;
    dragStartColRef.current = null;
    lastDragOverMoveRef.current = null;
    setActiveId(null);

    if (!over) {
      if (startCol) {
        const currentCard = cards.find((c) => c.id === activeCardId);
        if (currentCard) {
          onCommitDrop(
            activeCardId,
            currentCard.column,
            undefined,
            currentCard.column !== startCol
          );
        }
      }
      return;
    }

    const overId = String(over.id);
    const resolved = resolveOverTarget(overId);
    const currentCard = cards.find((c) => c.id === activeCardId);
    const targetColumn = resolved?.targetColumn ?? currentCard?.column;

    if (!targetColumn) return;

    const movedColumn = startCol !== null && startCol !== targetColumn;
    onCommitDrop(activeCardId, targetColumn, resolved?.overCardId, movedColumn);
  };

  const handleDragCancel = () => {
    dragStartColRef.current = null;
    lastDragOverMoveRef.current = null;
    setActiveId(null);
  };

  const todayGroupCols = COLUMNS.filter((c) => c.group === 'today-work');
  const spacedGroupCols = COLUMNS.filter((c) => c.group === 'spaced-schedule');

  return (
    <div className="board-viewport">
      <LayoutGroup>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
          accessibility={buildDndAccessibility(
            language,
            (id) => cards.find((c) => c.id === id)?.title,
            (id) => {
              if (id in COLUMN_MAP) return getColumnLabels(id as ColumnId, language).title;
              const card = cards.find((c) => c.id === id);
              return card ? getColumnLabels(card.column, language).title : undefined;
            }
          )}
        >
          <div className="board-groups-track">
            <div className="board-group">
              <motion.div
                className="board-group-header"
                initial={prefersReduced ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: MOTION_EASE }}
              >
                <span className="board-group-label">{s.board.todayWorkGroup}</span>
                <span className="board-group-hairline" aria-hidden="true" />
              </motion.div>
              <div className="board-group-columns">
                {todayGroupCols.map((column, colIndex) => {
                  const colCards = filteredCards.filter((c) => c.column === column.id);
                  return (
                    <Column
                      key={column.id}
                      column={column}
                      colIndex={colIndex}
                      cards={colCards}
                      deferredDueCount={column.id === 'today' ? deferredDueCount : 0}
                      currentDate={currentDate}
                      language={language}
                      isAnyDragging={activeId !== null}
                      onAddCard={onAddCard}
                      onRemember={onRemember}
                      onEasy={onEasy}
                      onForget={onForget}
                      onDelete={onDelete}
                      onUpdate={onUpdate}
                    />
                  );
                })}
              </div>
            </div>

            <div className="board-group">
              <motion.div
                className="board-group-header"
                initial={prefersReduced ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: MOTION_EASE, delay: 0.08 }}
              >
                <span className="board-group-label">{s.board.spacedScheduleGroup}</span>
                <span className="board-group-hairline" aria-hidden="true" />
              </motion.div>
              <div className="board-group-columns is-spaced">
                {spacedGroupCols.map((column, idx) => {
                  const colCards = filteredCards.filter((c) => c.column === column.id);
                  const colIndex = todayGroupCols.length + idx;
                  return (
                    <Fragment key={column.id}>
                      {idx > 0 && (
                        <div className="column-flow-connector" aria-hidden="true">
                          <span className="flow-line" />
                          <ChevronRight size={14} strokeWidth={2} className="flow-chevron" />
                          <span className="flow-line" />
                        </div>
                      )}
                      <Column
                        column={column}
                        colIndex={colIndex}
                        cards={colCards}
                        currentDate={currentDate}
                        language={language}
                        isAnyDragging={activeId !== null}
                        onAddCard={onAddCard}
                        onRemember={onRemember}
                        onEasy={onEasy}
                        onForget={onForget}
                        onDelete={onDelete}
                        onUpdate={onUpdate}
                      />
                    </Fragment>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Portal to <body>: the board's flip stage uses CSS perspective, which makes it the
            containing block for position:fixed children and offset the dragged card from the cursor. */}
          {createPortal(
          <DragOverlay dropAnimation={DND_DROP_ANIMATION}>
            {activeCard ? (
              <motion.div
                initial={prefersReduced ? undefined : { scale: 1, rotate: 0 }}
                animate={prefersReduced ? undefined : { scale: 1.035, rotate: 1.5 }}
                transition={{ duration: 0.2, ease: MOTION_EASE }}
              >
                <CardView
                  card={activeCard}
                  currentDate={currentDate}
                  language={language}
                  isOverlay
                />
              </motion.div>
            ) : null}
          </DragOverlay>,
          document.body
          )}
        </DndContext>
      </LayoutGroup>
    </div>
  );
}

export const Board = memo(BoardImpl);
