import { Character } from '../cast/Character';
import type { SvgName } from '@/lib/svg.generated';

export interface PodiumEntry { id: string; name: string; avatar: string; score: number | string }

/** Top three on steps (2nd, 1st, 3rd), the rest in a small list. */
export function Podium({ entries, unit = 'pts' }: { entries: PodiumEntry[]; unit?: string }) {
  if (!entries.length) return null;
  const top = entries.slice(0, 3);
  const steps = [top[1], top[0], top[2]];
  return (
    <div className="podium-wrap">
      <ol className="podium" aria-label="Winners">
        {steps.map((e, i) => e && (
          <li key={e.id} className={`step s${[2, 1, 3][i]}`}>
            <span className="av"><Character name={e.avatar as SvgName} mood={i === 1 ? 'cheer' : 'hop'} /></span>
            <b>{e.name}</b>
            <span className="pts">{e.score} {unit}</span>
            <span className="block">{[2, 1, 3][i]}</span>
          </li>
        ))}
      </ol>
      {entries.length > 3 && (
        <ol className="podium-rest" start={4}>
          {entries.slice(3, 10).map((e) => <li key={e.id}><b>{e.name}</b> {e.score}</li>)}
        </ol>
      )}
    </div>
  );
}
