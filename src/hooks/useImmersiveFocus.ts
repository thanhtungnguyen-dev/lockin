import { useEffect, useState } from 'react';

/**
 * Immersive Focus: while a focus session runs in the Focus room, the window goes fullscreen
 * and the app chrome (title bar, nav rail) slides away. It stays a normal window, so Alt+Tab
 * and the taskbar still reach other apps. Esc (or leaving fullscreen any other way) turns it
 * off for the current session only; the next session goes immersive again.
 */
export function useImmersiveFocus(options: {
  enabled: boolean;
  focusRoomOpen: boolean;
  /** Id of the running focus-phase session (active or paused), else null. */
  sessionId: string | null;
}): { immersive: boolean; exitImmersive: () => void; reenterImmersive: () => void } {
  const { enabled, focusRoomOpen, sessionId } = options;
  const [exitedFor, setExitedFor] = useState<string | null>(null);
  const immersive = Boolean(enabled && focusRoomOpen && sessionId && exitedFor !== sessionId);

  // App chrome
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('is-focus-immersive', immersive);
    return () => root.classList.remove('is-focus-immersive');
  }, [immersive]);

  // Window fullscreen (Electron) or the browser Fullscreen API on the web
  useEffect(() => {
    const desktop = window.desktop;
    if (desktop?.setFocusFullscreen) {
      void desktop.setFocusFullscreen(immersive);
      return;
    }
    try {
      if (immersive && !document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (!immersive && document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // Fullscreen not allowed (no user gesture / iframe): the in-app immersive layout still applies.
    }
  }, [immersive]);

  // Leaving fullscreen from outside the app (OS shortcut, browser Esc) = user opted out this session
  useEffect(() => {
    if (!immersive || !sessionId) return;
    const optOut = () => setExitedFor(sessionId);
    const unsubDesktop = window.desktop?.onFullscreenChange?.((on) => {
      if (!on) optOut();
    });
    const onWebChange = () => {
      if (!window.desktop && !document.fullscreenElement) optOut();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      // Let Esc close an open dialog/menu first
      if (document.querySelector('[role=dialog][aria-modal=true]')) return;
      optOut();
    };
    document.addEventListener('fullscreenchange', onWebChange);
    window.addEventListener('keydown', onKey);
    return () => {
      unsubDesktop?.();
      document.removeEventListener('fullscreenchange', onWebChange);
      window.removeEventListener('keydown', onKey);
    };
  }, [immersive, sessionId]);

  return {
    immersive,
    exitImmersive: () => sessionId && setExitedFor(sessionId),
    // Undo an opt-out for the current session (e.g. coming back from the floating clock).
    reenterImmersive: () => setExitedFor(null),
  };
}
