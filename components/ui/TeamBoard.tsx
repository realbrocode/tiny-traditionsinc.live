'use client';
import { bell, boop, CHIME } from '@/lib/audio';

/** Solo-play scoreboard: editable team names with −1 / +1. */
export function TeamBoard({ teams, active, onName, onScore, title = 'Scoreboard' }: {
  teams: { name: string; score: number }[];
  active?: number;
  onName: (team: number, name: string) => void;
  onScore: (team: number, delta: number) => void;
  title?: string;
}) {
  return (
    <aside className="teams" aria-label="Team scores">
      <h3>{title}</h3>
      {teams.map((t, i) => (
        <div className={`team ${active === i ? 'active' : ''}`} key={i}>
          <input aria-label={`Team ${i + 1} name`} value={t.name} onChange={(e) => onName(i, e.target.value)} />
          <div className="team-score">
            <button aria-label={`${t.name} minus one`} onClick={() => { boop(); onScore(i, -1); }}>−1</button>
            <output>{t.score}</output>
            <button aria-label={`${t.name} plus one`} onClick={() => { bell(CHIME.small); onScore(i, 1); }}>+1</button>
          </div>
        </div>
      ))}
    </aside>
  );
}
