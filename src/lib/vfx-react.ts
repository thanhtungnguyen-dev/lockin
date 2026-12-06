import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getVfxEngine, type QualityLevel, type VfxCallback, type VfxPriority } from './vfx-engine';

/**
 * Subscribe a component to the shared VFX loop. The latest callback is always used, so the
 * component never needs to resubscribe when its closure changes.
 */
export function useVfxFrame(priority: VfxPriority, callback: VfxCallback, enabled = true) {
  const latest = useRef(callback);
  latest.current = callback;
  useEffect(() => {
    if (!enabled) return;
    return getVfxEngine().subscribe(priority, (frame) => latest.current(frame));
  }, [priority, enabled]);
}

function subscribeQuality(onChange: () => void) {
  return getVfxEngine().onQualityChange(onChange);
}

function readQuality(): QualityLevel {
  return getVfxEngine().quality;
}

/** Current adaptive quality level; re-renders only when the governor changes level. */
export function useVfxQuality(): QualityLevel {
  return useSyncExternalStore(subscribeQuality, readQuality, readQuality);
}
