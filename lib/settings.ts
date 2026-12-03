'use client';
import { useSyncExternalStore } from 'react';

/** Host preferences that persist across games: sound on/off and read-aloud. */
export interface Settings { sound: boolean; voice: boolean }

const KEY = 'tt:settings';
const DEFAULTS: Settings = { sound: true, voice: false };
let state: Settings = DEFAULTS;
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = { ...DEFAULTS, ...JSON.parse(raw) };
  } catch { /* private mode */ }
}

export function getSettings(): Settings { load(); return state; }

export function setSettings(patch: Partial<Settings>) {
  load();
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  subs.forEach((f) => f());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f); },
    getSettings,
    () => DEFAULTS,
  );
}
