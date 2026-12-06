import { defaultAnimateLayoutChanges, type AnimateLayoutChanges } from '@dnd-kit/sortable';
import type { Announcements, ScreenReaderInstructions } from '@dnd-kit/core';
import type { KeyboardEvent } from 'react';
import type { AppLanguage } from '../types';

// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
type ListenerMap = Record<string, Function>;

/**
 * dnd-kit's keyboard sensor starts a drag on Space/Enter from ANY element inside the sortable
 * (buttons, checkboxes, inputs). Only let the card itself start a keyboard drag, so Space on
 * "Nhớ", a checklist box or the edit button does what it says.
 */
export function onlySelfKeyDown<T extends ListenerMap | undefined>(listeners: T): T {
  const original = listeners?.onKeyDown as ((e: KeyboardEvent<HTMLElement>) => void) | undefined;
  if (!listeners || !original) return listeners;
  return {
    ...listeners,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.target === e.currentTarget) original(e);
    },
  } as T;
}

/** Screen-reader announcements in the app language, naming items and columns by their titles. */
export function buildDndAccessibility(
  lang: AppLanguage,
  titleOf: (id: string) => string | undefined,
  placeOf: (id: string) => string | undefined
): { announcements: Announcements; screenReaderInstructions: ScreenReaderInstructions } {
  const en = lang === 'en';
  const name = (id: string | number) => titleOf(String(id)) ?? (en ? 'item' : 'thẻ');
  const place = (id: string | number | undefined) =>
    id === undefined ? undefined : placeOf(String(id));
  return {
    screenReaderInstructions: {
      draggable: en
        ? 'To pick up a card, press Space or Enter. Use the arrow keys to move it, Space or Enter to drop, Escape to cancel.'
        : 'Để nhấc thẻ, nhấn Space hoặc Enter. Dùng phím mũi tên để di chuyển, Space hoặc Enter để thả, Escape để huỷ.',
    },
    announcements: {
      onDragStart: ({ active }) => (en ? `Picked up ${name(active.id)}.` : `Đã nhấc ${name(active.id)}.`),
      onDragOver: ({ active, over }) => {
        const p = place(over?.id);
        if (!p) return en ? `${name(active.id)} is no longer over a column.` : `${name(active.id)} đang ở ngoài các cột.`;
        return en ? `${name(active.id)} is over ${p}.` : `${name(active.id)} đang ở trên cột ${p}.`;
      },
      onDragEnd: ({ active, over }) => {
        const p = place(over?.id);
        if (!p) return en ? `${name(active.id)} was dropped.` : `Đã thả ${name(active.id)}.`;
        return en ? `${name(active.id)} was dropped in ${p}.` : `Đã thả ${name(active.id)} vào cột ${p}.`;
      },
      onDragCancel: ({ active }) =>
        en ? `Moving ${name(active.id)} was cancelled.` : `Đã huỷ di chuyển ${name(active.id)}.`,
    },
  };
}

/** Above this many cards in one list, the per-card "slide into place" measurement is skipped. */
const LARGE_LIST = 24;

/**
 * dnd-kit measures every shifted card (forced layout each) after each live reorder to animate it.
 * That is smooth for normal lists but makes big columns stutter, so large lists just snap.
 */
export const animateLayoutChangesForList: AnimateLayoutChanges = (args) =>
  args.items.length > LARGE_LIST ? false : defaultAnimateLayoutChanges(args);
