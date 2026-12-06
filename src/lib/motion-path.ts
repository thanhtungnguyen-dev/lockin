/** Small pure helpers for path-based motion (reward orbs, flying labels). */

export interface Point2 {
  x: number;
  y: number;
}

/** Point on a quadratic Bezier curve at t in [0, 1]. */
export function quadBezier(p0: Point2, c: Point2, p1: Point2, t: number): Point2 {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x,
    y: u * u * p0.y + 2 * u * t * c.y + t * t * p1.y,
  };
}

/** easeOutCubic — fast launch, soft landing. */
export function easeOutCubic(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return 1 - (1 - k) ** 3;
}

/**
 * Control point that bows an orb path sideways: `spread` (-1..1) fans orbs out, `lift`
 * raises the arc so orbs travel over the content instead of through it.
 */
export function orbControlPoint(p0: Point2, p1: Point2, spread: number, lift: number): Point2 {
  const mx = (p0.x + p1.x) / 2;
  const my = (p0.y + p1.y) / 2;
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  // Perpendicular unit vector
  const nx = -dy / len;
  const ny = dx / len;
  const bow = len * 0.35 * spread;
  return { x: mx + nx * bow, y: my + ny * bow - lift };
}
