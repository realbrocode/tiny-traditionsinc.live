'use client';
// Every sound is synthesized with WebAudio: no audio files to download.
import { getSettings } from './settings';

let ac: AudioContext | null = null;
let master: GainNode | null = null;

function ctx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ac) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.9;
    master.connect(ac.destination);
  }
  if (ac.state === 'suspended') void ac.resume();
  return ac;
}

/** Call from a user gesture to unlock audio on iOS. */
export function primeAudio() { ctx(); }

function on(): AudioContext | null {
  return getSettings().sound ? ctx() : null;
}

function noiseBurst(a: AudioContext, t: number, dur: number, freq: number, gain: number, type: BiquadFilterType = 'bandpass') {
  const b = a.createBuffer(1, Math.max(1, Math.floor(a.sampleRate * dur)), a.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const s = a.createBufferSource(); s.buffer = b;
  const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = a.createGain(); g.gain.value = gain;
  s.connect(f).connect(g).connect(master!);
  s.start(t);
}

function tone(a: AudioContext, t: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine', slideTo?: number) {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t); o.stop(t + dur + 0.05);
}

/** Dice clattering on a table. */
export function rattle() {
  const a = on(); if (!a) return;
  for (let k = 0; k < 9; k++) noiseBurst(a, a.currentTime + k * 0.09 + Math.random() * 0.04, 0.04, 1800 + Math.random() * 1800, 0.5);
}

/** Sleigh-bell chime: inharmonic partials give it that bell shimmer. */
export function bell(notes: number[] = [988, 1319]) {
  const a = on(); if (!a) return;
  notes.forEach((n, k) => {
    const t = a.currentTime + k * 0.12;
    [1, 2.76, 5.4].forEach((m, j) => tone(a, t, n * m, 1.2, 0.18 / (j + 1)));
  });
}

export const CHIME = { small: [988, 1319], big: [784, 1175, 1568], wild: [784, 988, 1175, 1568], start: [784, 988, 1175], end: [784, 988, 1175, 1568, 1976], timeUp: [1568, 1319, 1175, 988, 784] };

export function tick(high = false) {
  const a = on(); if (!a) return;
  tone(a, a.currentTime, high ? 1800 : 1400, 0.08, 0.12, 'sine');
}

/** Correct answer. */
export function ding() {
  const a = on(); if (!a) return;
  tone(a, a.currentTime, 1319, 0.5, 0.22, 'triangle');
  tone(a, a.currentTime + 0.09, 1760, 0.7, 0.2, 'triangle');
}

/** Wrong answer: a soft, friendly boop. */
export function boop() {
  const a = on(); if (!a) return;
  tone(a, a.currentTime, 320, 0.35, 0.22, 'sine', 180);
}

export function pop() {
  const a = on(); if (!a) return;
  tone(a, a.currentTime, 600, 0.12, 0.2, 'sine', 1200);
}

export function whoosh(dir: 1 | -1 = 1) {
  const a = on(); if (!a) return;
  const t = a.currentTime;
  const b = a.createBuffer(1, Math.floor(a.sampleRate * 0.6), a.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(); s.buffer = b;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
  f.frequency.setValueAtTime(dir > 0 ? 400 : 2400, t);
  f.frequency.exponentialRampToValueAtTime(dir > 0 ? 2400 : 400, t + 0.5);
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
  const p = a.createStereoPanner(); p.pan.setValueAtTime(-dir, t); p.pan.linearRampToValueAtTime(dir, t + 0.55);
  s.connect(f).connect(g).connect(p).connect(master!);
  s.start(t);
}

/** Short brass-ish fanfare for BINGO and winners. */
export function fanfare() {
  const a = on(); if (!a) return;
  const seq: [number, number][] = [[523, 0], [659, 0.14], [784, 0.28], [1047, 0.46], [784, 0.66], [1047, 0.8]];
  seq.forEach(([f, d]) => { tone(a, a.currentTime + d, f, 0.32, 0.16, 'square'); tone(a, a.currentTime + d, f / 2, 0.32, 0.1, 'sawtooth'); });
  bell(CHIME.end);
}

/** Rolling ball through the snow-globe drum. */
export function tumble(duration = 1.2) {
  const a = on(); if (!a) return;
  const n = Math.floor(duration / 0.07);
  for (let k = 0; k < n; k++) noiseBurst(a, a.currentTime + k * 0.07 + Math.random() * 0.03, 0.03, 900 + Math.random() * 900, 0.25, 'lowpass');
}

/** Dramatic heartbeat for the final 10 seconds. */
export function thump() {
  const a = on(); if (!a) return;
  tone(a, a.currentTime, 90, 0.18, 0.5, 'sine', 50);
  tone(a, a.currentTime + 0.2, 80, 0.16, 0.35, 'sine', 45);
}

export function buzz() {
  const a = on(); if (!a) return;
  tone(a, a.currentTime, 220, 0.4, 0.15, 'square', 200);
}

export function vibrate(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* unsupported */ }
}

/** Snare drumroll that swells, for big reveals. */
export function drumroll(duration = 1.6) {
  const a = on(); if (!a) return;
  const n = Math.floor(duration / 0.045);
  for (let k = 0; k < n; k++) noiseBurst(a, a.currentTime + k * 0.045, 0.05, 2200, 0.08 + 0.32 * (k / n), 'highpass');
}
