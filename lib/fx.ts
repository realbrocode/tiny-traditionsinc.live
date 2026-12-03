'use client';
// Tiny event bus so any component can throw confetti without prop-drilling.
type Burst = { count: number; x?: number; y?: number };
const subs = new Set<(b: Burst) => void>();
export function confetti(count = 80, at?: { x: number; y: number }) {
  subs.forEach((f) => f({ count, x: at?.x, y: at?.y }));
}
export function onConfetti(f: (b: Burst) => void) { subs.add(f); return () => { subs.delete(f); }; }
