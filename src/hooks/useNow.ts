import { useEffect, useState } from 'react';

const DEBUG_EVENT = 'ontap-debug-tick';

function readNow(): number {
  const base = Date.now();
  if (import.meta.env.DEV && typeof window !== 'undefined' && window.__ontapDebug) {
    return base + window.__ontapDebug.offsetMs;
  }
  return base;
}

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState<number>(readNow);

  useEffect(() => {
    if (import.meta.env.DEV && typeof window !== 'undefined' && !window.__ontapDebug) {
      window.__ontapDebug = {
        offsetMs: 0,
        advanceDays(days: number) {
          this.offsetMs += days * 86_400_000;
          window.dispatchEvent(new Event(DEBUG_EVENT));
        },
        advanceMinutes(minutes: number) {
          this.offsetMs += minutes * 60_000;
          window.dispatchEvent(new Event(DEBUG_EVENT));
        },
        reset() {
          this.offsetMs = 0;
          window.dispatchEvent(new Event(DEBUG_EVENT));
        },
      };
    }

    const update = () => setNow(readNow());
    const id = window.setInterval(update, intervalMs);
    window.addEventListener(DEBUG_EVENT, update);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(DEBUG_EVENT, update);
    };
  }, [intervalMs]);

  return now;
}
