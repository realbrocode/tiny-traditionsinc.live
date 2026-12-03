'use client';
import { useEffect, useState } from 'react';

/** Seconds left on a countdown that started at `startedAt` (ms). Re-renders 5x a second while active. */
export function useCountdown(startedAt: number, seconds: number, active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const i = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(i);
  }, [active, startedAt]);
  return active ? Math.max(0, seconds - (now - startedAt) / 1000) : seconds;
}

/** 185 → "3:05" */
export function fmtClock(s: number): string { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
