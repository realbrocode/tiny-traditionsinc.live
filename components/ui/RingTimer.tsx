/** Circular countdown. `left` and `total` in seconds. */
export function RingTimer({ left, total, label = 'seconds left' }: { left: number; total: number; label?: string }) {
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const C = 2 * Math.PI * 44;
  const low = left <= 5;
  return (
    <div className={`ring-timer ${low ? 'low' : ''}`} role="timer" aria-label={`${Math.ceil(left)} ${label}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" className="track" />
        <circle cx="50" cy="50" r="44" className="bar" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
      </svg>
      <span>{Math.ceil(left)}</span>
    </div>
  );
}
