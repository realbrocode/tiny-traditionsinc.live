'use client';
import { useEffect, useRef } from 'react';
import { onConfetti } from '@/lib/fx';

const COLS = ['#FF4F2E', '#FFD465', '#FFFFFF', '#1F5C46', '#7DBE9C'];

/** Listens for confetti() calls anywhere in the app. Only animates while bits are in the air. */
export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    type Bit = { x: number; y: number; vx: number; vy: number; r: number; vr: number; c: string; w: number; l: number };
    let bits: Bit[] = [];
    let raf = 0;
    const loop = () => {
      g.clearRect(0, 0, c.width, c.height);
      bits = bits.filter((b) => b.l-- > 0);
      for (const b of bits) {
        b.vy += 0.45; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.w / 4, b.w, b.w / 2); g.restore();
      }
      raf = bits.length ? requestAnimationFrame(loop) : 0;
    };
    const off = onConfetti(({ count, x, y }) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) count = Math.min(count, 20);
      c.width = innerWidth; c.height = innerHeight;
      const ox = x ?? innerWidth / 2, oy = y ?? innerHeight * 0.45;
      for (let k = 0; k < count; k++) bits.push({ x: ox + (Math.random() - 0.5) * 200, y: oy, vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 17 - 4, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3, c: COLS[k % 5], w: 7 + Math.random() * 9, l: 170 });
      if (!raf) raf = requestAnimationFrame(loop);
    });
    return () => { off(); cancelAnimationFrame(raf); };
  }, []);
  return <canvas ref={ref} className="confetti-canvas" aria-hidden="true" />;
}
