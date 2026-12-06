import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { motion, useReducedMotion } from 'motion/react';
import { memo, useMemo, type CSSProperties } from 'react';
import { COLUMN_MAP } from '../columns';
import { animateLayoutChangesForList, onlySelfKeyDown } from '../lib/dnd';
import type { AppLanguage } from '../lib/i18n';
import {
  CARD_STAGGER,
  LAYOUT_SPRING,
  MOTION_EASE,
  MOTION_SPRING,
} from '../motion';
import type { Card } from '../types';
import { CardView } from './CardView';

/** Entrance stagger is capped at 0.22s, so deeper indexes share one value and stay memo-stable. */
const MAX_STAGGER_INDEX = Math.ceil(0.22 / CARD_STAGGER);
const HOVER_SHADOW =
  '0 6px 14px oklch(20% 0.03 265 / 0.08), 0 14px 28px oklch(20% 0.03 265 / 0.07)';

interface SortableCardProps {
  card: Card;
  index: number;
  currentDate: string;
  language?: AppLanguage;
  isAnyDragging: boolean;
  onRemember: (cardId: string) => void;
  onEasy: (cardId: string) => void;
  onForget: (cardId: string) => void;
  onDelete: (cardId: string) => void;
  onUpdate: (cardId: string, title: string, tag?: string, note?: string, priority?: 'top' | 'high' | 'low' | null) => void;
}

function SortableCardImpl({
  card,
  index,
  currentDate,
  language = 'vi',
  isAnyDragging,
  onRemember,
  onEasy,
  onForget,
  onDelete,
  onUpdate,
}: SortableCardProps) {
  const sortableData = useMemo(() => ({ type: 'card', card }), [card]);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: card.id,
    data: sortableData,
    animateLayoutChanges: animateLayoutChangesForList,
  });

  const keyListeners = onlySelfKeyDown(listeners);
  const colMeta = COLUMN_MAP[card.column];

  const outerStyle: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    '--col-hue': colMeta.hue,
  } as CSSProperties;

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={outerStyle}
        className="card-outer"
        {...attributes}
        {...keyListeners}
      >
        <div className="card-placeholder" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={outerStyle}
      className="card-outer"
      {...attributes}
      {...keyListeners}
    >
      <SortableCardBody
        card={card}
        index={Math.min(index, MAX_STAGGER_INDEX)}
        currentDate={currentDate}
        language={language}
        isAnyDragging={isAnyDragging}
        onRemember={onRemember}
        onEasy={onEasy}
        onForget={onForget}
        onDelete={onDelete}
        onUpdate={onUpdate}
      />
    </div>
  );
}

/**
 * useSortable re-renders every card on each dnd-kit context update (pointer move). The visual
 * subtree lives in a memoised child so those updates only touch the thin positioning wrapper.
 */
const SortableCardBody = memo(function SortableCardBody({
  card,
  index,
  currentDate,
  language = 'vi',
  isAnyDragging,
  onRemember,
  onEasy,
  onForget,
  onDelete,
  onUpdate,
}: SortableCardProps) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
        layout={!isAnyDragging && !prefersReduced}
        layoutId={isAnyDragging || prefersReduced ? undefined : card.id}
        initial={
          prefersReduced
            ? { opacity: 0 }
            : { opacity: 0, scale: 0.95, y: 10 }
        }
        animate={
          prefersReduced
            ? { opacity: 1 }
            : { opacity: 1, scale: 1, y: 0 }
        }
        whileHover={
          prefersReduced || isAnyDragging
            ? undefined
            : {
                y: -2,
                boxShadow: HOVER_SHADOW,
                transition: { duration: 0.24, ease: MOTION_EASE },
              }
        }
        transition={
          prefersReduced
            ? { duration: 0.14 }
            : {
                layout: LAYOUT_SPRING,
                opacity: {
                  duration: 0.36,
                  ease: MOTION_EASE,
                  delay: Math.min(index * CARD_STAGGER, 0.22),
                },
                scale: MOTION_SPRING,
                y: {
                  duration: 0.38,
                  ease: MOTION_EASE,
                  delay: Math.min(index * CARD_STAGGER, 0.22),
                },
              }
        }
        style={{ borderRadius: '14px' }}
      >
        <CardView
          card={card}
          currentDate={currentDate}
          language={language}
          onRemember={onRemember}
          onEasy={onEasy}
          onForget={onForget}
          onDelete={onDelete}
          onUpdate={onUpdate}
        />
      </motion.div>
  );
});

export const SortableCard = memo(SortableCardImpl);
