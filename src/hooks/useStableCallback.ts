import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * Returns a callback with a permanently stable identity that always runs the latest `fn`.
 * Lets memoised children keep skipping renders while the handler reads fresh state.
 */
export function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  useLayoutEffect(() => {
    ref.current = fn;
  });
  return useCallback((...args: A) => ref.current(...args), []);
}
