import type { Transition } from 'motion/react';

export const MOTION_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Motion duration tokens (ms) — mirrored as --dur-* in styles/vfx.css. */
export const DURATION = {
  instant: 90,
  quick: 160,
  base: 240,
  slow: 420,
  ambient: 1200,
} as const;

/** Easing tokens — mirrored as --ease-* in styles/vfx.css. */
export const EASING = {
  standard: [0.2, 0, 0, 1] as [number, number, number, number],
  emphasized: MOTION_EASE,
  exit: [0.3, 0, 0.8, 0.15] as [number, number, number, number],
} as const;

export const SPRING_GENTLE: Transition = { type: 'spring', stiffness: 180, damping: 24, mass: 0.9 };

/** Slow, silky Apple Dynamic Island morph spring (fluid glide, zero snap). */
export const MOTION_ISLAND_SPRING: Transition = {
  type: 'spring',
  stiffness: 160,
  damping: 23,
  mass: 1.05,
};

/** Graceful return spring when Dynamic Island collapses back to its resting pill. */
export const MOTION_ISLAND_COLLAPSE_SPRING: Transition = {
  type: 'spring',
  stiffness: 185,
  damping: 25,
  mass: 1.0,
};

/** Rank-up sequence: build-up -> burst -> settle (ms from open). */
export const RANK_UP_TIMELINE = { buildUp: 600, settle: 1100 } as const;

export const MOTION_SPRING: Transition = {
  type: 'spring',
  stiffness: 260,
  damping: 28,
  mass: 0.85,
};

export const SNAPPY_SPRING: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 28,
  mass: 0.9,
};

export const REWARD_SPRING: Transition = {
  type: 'spring',
  stiffness: 280,
  damping: 22,
  mass: 0.95,
};

export const BADGE_SPRING: Transition = {
  type: 'spring',
  stiffness: 320,
  damping: 20,
};

export const LAYOUT_SPRING: Transition = {
  type: 'spring',
  stiffness: 280,
  damping: 30,
  mass: 0.85,
};

export const CARD_EXIT_TRANSITION: Transition = {
  duration: 0.22,
  ease: MOTION_EASE,
};

export const VIEW_TRANSITION: Transition = {
  duration: 0.30,
  ease: MOTION_EASE,
};

export const VIEW_EXIT_TRANSITION: Transition = {
  duration: 0.20,
  ease: [0.4, 0, 0.2, 1],
};

export const SUBVIEW_TRANSITION: Transition = {
  duration: 0.22,
  ease: MOTION_EASE,
};

export const POPOVER_SPRING: Transition = {
  type: 'spring',
  stiffness: 340,
  damping: 28,
  mass: 0.8,
};

export const FORM_TRANSITION: Transition = {
  duration: 0.24,
  ease: MOTION_EASE,
};

export const HEADER_TRANSITION: Transition = {
  duration: 0.3,
  ease: MOTION_EASE,
};

export const COLUMN_STAGGER = 0.06;
export const CARD_STAGGER = 0.02;
export const DUE_RETURN_STAGGER_MS = 120;

export const DND_DROP_ANIMATION = {
  duration: 260,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
};
