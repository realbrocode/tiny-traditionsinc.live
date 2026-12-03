'use client';
import { useEffect } from 'react';

/** Registers the service worker in production, then warms the offline cache when the page is idle. */
export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const go = async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        await navigator.serviceWorker.ready;
        const warm = () => (reg.active ?? navigator.serviceWorker.controller)?.postMessage('warm');
        if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 8000 });
        else setTimeout(warm, 4000);
      } catch { /* not fatal */ }
    };
    if (document.readyState === 'complete') void go();
    else window.addEventListener('load', () => void go(), { once: true });
  }, []);
  return null;
}
