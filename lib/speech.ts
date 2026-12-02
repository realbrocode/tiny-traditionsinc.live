'use client';
import { getSettings } from './settings';

/** Read text aloud when the host has turned read-aloud on (or when forced, e.g. Bingo calls). */
export function say(text: string, opts: { force?: boolean; rate?: number; pitch?: number; interrupt?: boolean } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (!opts.force && !getSettings().voice) return;
  if (!getSettings().sound) return;
  if (opts.interrupt !== false) window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[“”]/g, '"'));
  u.rate = opts.rate ?? 1.02;
  u.pitch = opts.pitch ?? 1.08;
  const v = preferredVoice();
  if (v) u.voice = v;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

let cached: SpeechSynthesisVoice | null | undefined;
function preferredVoice(): SpeechSynthesisVoice | null {
  if (cached !== undefined) return cached;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const en = voices.filter((v) => v.lang.startsWith('en'));
  cached = en.find((v) => /natural|neural|samantha|google uk english female|serena|karen/i.test(v.name)) ?? en[0] ?? null;
  return cached;
}
