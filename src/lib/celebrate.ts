import confetti from 'canvas-confetti';

const BOARD_COLORS = [
  '#5b7cfa', // Việc
  '#ea6c4a', // Hôm nay
  '#e0a23b', // 1 ngày
  '#4caf6e', // 3 ngày
  '#2da4a8', // 7 ngày
  '#3c8ce7', // 14 ngày
];

function isReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

export function fireMiniConfetti(origin: { x?: number; y?: number } = {}): void {
  if (isReducedMotion()) return;
  confetti({
    particleCount: 24,
    angle: 90,
    spread: 56,
    startVelocity: 28,
    scalar: 0.82,
    origin: { x: origin.x ?? 0.5, y: origin.y ?? 0.22 },
    colors: BOARD_COLORS,
    ticks: 150,
  });
}
