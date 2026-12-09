import { useReducedMotion } from 'motion/react';
import type { AmbientLayerId } from '../types';

export interface AmbientLayerVisualProps {
  layerId: AmbientLayerId;
  active: boolean;
  playing: boolean;
  compact?: boolean;
}

/**
 * Renders the Blender 5.2 Kawaii animated 3D WebP symbol for a soundscape layer
 * (or static frame when `prefers-reduced-motion` is enabled).
 */
export function AmbientLayerVisual({
  layerId,
  active,
  playing,
  compact = false,
}: AmbientLayerVisualProps) {
  const prefersReduced = useReducedMotion();
  const isLive = active && playing;
  const imgSrc = prefersReduced
    ? `./ambient-3d/${layerId}-static.webp`
    : `./ambient-3d/${layerId}.webp`;
  const size = compact ? 36 : 44;

  return (
    <span
      className={`ambient-symbol-stage${active ? ' is-active' : ''}${isLive ? ' is-playing' : ''}`}
      data-layer={layerId}
      aria-hidden="true"
    >
      <img
        src={imgSrc}
        width={size}
        height={size}
        alt=""
        className="ambient-symbol-img"
        decoding="async"
      />
    </span>
  );
}
