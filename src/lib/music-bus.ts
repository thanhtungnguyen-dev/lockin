import { createMusicFrame, type MusicFrame } from './music-analysis';

/**
 * Shared, mutable view of the latest analysed music frame. The background layer writes it
 * once per frame; the pet rig and other listeners read it inside their own vfx-engine
 * subscription — no React re-render, no allocation.
 */
export interface MusicBus {
  active: boolean;
  frame: MusicFrame;
  /** Per-feature intensity multiplier from the effects tier (0 = off). */
  intensity: number;
}

export const musicBus: MusicBus = {
  active: false,
  frame: createMusicFrame(),
  intensity: 1,
};

export function publishMusicFrame(frame: MusicFrame, intensity: number) {
  musicBus.active = true;
  musicBus.frame = frame;
  musicBus.intensity = intensity;
}

export function clearMusicBus() {
  musicBus.active = false;
  musicBus.intensity = 0;
}
