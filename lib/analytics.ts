'use client';
// One anonymous "play" record per game session (see app/api/plays). Never blocks or throws.
import type { GameSlug } from './games/registry';

export function sendPlay(p: { game: GameSlug; players: number; unlocked: boolean; startedAt: number }) {
  const body = JSON.stringify({ game: p.game, players: p.players, unlocked: p.unlocked, duration_s: (Date.now() - p.startedAt) / 1000 });
  try {
    if (navigator.sendBeacon?.('/api/plays', new Blob([body], { type: 'application/json' }))) return;
    void fetch('/api/plays', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {});
  } catch { /* ignore */ }
}
