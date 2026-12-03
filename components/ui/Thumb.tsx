/** A chunky thumbs up / down, drawn to match the cast (no emoji in the core UI). */
export function Thumb({ up = false, size = '1em' }: { up?: boolean; size?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ display: 'inline-block', verticalAlign: '-0.12em', transform: up ? undefined : 'rotate(180deg)' }}>
      <path d="M7 10.5v9H4.2A1.2 1.2 0 0 1 3 18.3v-6.6c0-.66.54-1.2 1.2-1.2H7zm2 9h7.6a2.4 2.4 0 0 0 2.36-1.96l1.1-6A2.4 2.4 0 0 0 17.7 8.7H14l.6-3.4A1.9 1.9 0 0 0 12.7 3L9 10.1v9.4z" fill="currentColor" />
    </svg>
  );
}
