import { SVG, type SvgName } from '@/lib/svg.generated';

export type Mood = 'idle' | 'hop' | 'cheer' | 'gasp' | 'bounce' | 'still';

/** Renders one of our inline SVGs. Change `moodKey` to replay a one-shot mood animation. */
export function Character({ name, mood = 'idle', moodKey, label, className = '' }: {
  name: SvgName; mood?: Mood; moodKey?: string | number; label?: string; className?: string;
}) {
  return (
    <span key={moodKey} className={`char ${mood} ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <svg viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: SVG[name] }} />
    </span>
  );
}
