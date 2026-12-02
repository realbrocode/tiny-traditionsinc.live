'use client';
import { useEffect, useRef } from 'react';

/** Gentle falling snow on a canvas. Pauses when the tab is hidden; sparse and still for reduced motion. */
export function Snow({ density = 1 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let flakes: { x: number; y: number; r: number; s: number; w: number }[] = [];
    let raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      c.width = innerWidth * dpr; c.height = innerHeight * dpr;
      c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px';
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(160, innerWidth / 8) * density * (reduce ? 0.4 : 1));
      flakes = Array.from({ length: n }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 1 + Math.random() * 3, s: 0.3 + Math.random(), w: Math.random() * 6 }));
    };
    const draw = () => {
      g.clearRect(0, 0, innerWidth, innerHeight);
      g.fillStyle = 'rgba(255,255,255,.85)';
      for (const f of flakes) {
        if (!reduce) {
          f.y += f.s; f.w += 0.02; f.x += Math.sin(f.w) * 0.4;
          if (f.y > innerHeight) { f.y = -5; f.x = Math.random() * innerWidth; }
        }
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.283); g.fill();
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) draw(); };
    resize(); draw();
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); document.removeEventListener('visibilitychange', vis); };
  }, [density]);
  return <canvas ref={ref} className="snow-canvas" aria-hidden="true" />;
}
