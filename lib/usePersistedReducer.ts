'use client';
import { useEffect, useReducer, useRef } from 'react';

/**
 * useReducer that saves to localStorage, so a refreshed host screen picks up where it left off.
 * `version` lets us discard saves from older builds whose shape changed.
 */
export function usePersistedReducer<S, A>(key: string, reducer: (s: S, a: A) => S, init: () => S, opts: { version?: number; hydrate?: (saved: S) => S } = {}) {
  const v = opts.version ?? 1;
  const [state, dispatch] = useReducer(reducer, undefined, init);
  const hydrated = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const saved = JSON.parse(raw) as { v: number; s: S };
        if (saved.v === v) dispatch({ type: '__hydrate', state: opts.hydrate ? opts.hydrate(saved.s) : saved.s } as unknown as A);
      }
    } catch { /* ignore */ }
    hydrated.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!hydrated.current) return;
    try { localStorage.setItem(key, JSON.stringify({ v, s: state })); } catch { /* ignore */ }
  }, [key, v, state]);

  return [state, dispatch] as const;
}

/** Wrap a reducer so it understands the internal hydrate action. */
export function withHydrate<S, A>(r: (s: S, a: A) => S) {
  return (s: S, a: A | { type: '__hydrate'; state: S }): S =>
    (a as { type: string }).type === '__hydrate' ? (a as { state: S }).state : r(s, a as A);
}
