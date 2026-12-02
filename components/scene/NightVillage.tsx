import { mulberry32 } from '@/lib/rng';
import { SVG } from '@/lib/svg.generated';

// Deterministic star field (same on server and client, so no hydration mismatch).
const STARS = (() => {
  const r = mulberry32(2026);
  const out: { x: number; y: number; s: number; d: number; gold: boolean }[] = [];
  for (let i = 0; i < 150; i++) {
    out.push({ x: Math.round(r() * 1600), y: Math.round(r() * 560), s: [1, 1.4, 1.8, 2.2][Math.floor(r() * 4)], d: Math.round(r() * 40) / 10, gold: r() < 0.12 });
  }
  return out;
})();

function House({ x, y, s, roof, wall }: { x: number; y: number; s: number; roof: string; wall: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="58" y="6" width="12" height="24" fill={wall} />
      <rect x="0" y="40" width="80" height="60" fill={wall} />
      <path d="M-8 44 L40 0 L88 44 Z" fill={roof} />
      <path d="M-8 44 L40 0 L88 44 L88 52 L40 10 L-8 52 Z" fill="#fff" />
      <rect className="win" x="12" y="56" width="18" height="18" rx="3" fill="#FFD465" />
      <rect className="win" x="50" y="56" width="18" height="18" rx="3" fill="#FFD465" style={{ animationDelay: '1.7s' }} />
      <rect x="31" y="74" width="18" height="26" rx="8" fill={roof} />
    </g>
  );
}

function Tree({ x, y, s }: { x: number; y: number; s: number }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`} dangerouslySetInnerHTML={{ __html: SVG.tree }} />;
}

/** The default backdrop: night sky, moon, snowy hills, glowing houses. Pure SVG, no JS. */
export function NightVillage({ hills = true }: { hills?: boolean }) {
  return (
    <div className="scene" aria-hidden="true">
      <svg className="sky" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="tt-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#151C45" />
            <stop offset=".7" stopColor="#2D3A7A" />
            <stop offset="1" stopColor="#3E4F98" />
          </linearGradient>
          <radialGradient id="tt-moonglow">
            <stop offset="0" stopColor="#FFF1C9" stopOpacity=".55" />
            <stop offset="1" stopColor="#FFF1C9" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1600" height="900" fill="url(#tt-sky)" />
        {STARS.map((s, i) =>
          s.gold ? (
            <path key={i} className="tw" style={{ animationDelay: `${s.d}s` }} fill="#FFD465"
              d={`M${s.x} ${s.y - 9} L${s.x + 1.8} ${s.y - 1.8} L${s.x + 9} ${s.y} L${s.x + 1.8} ${s.y + 1.8} L${s.x} ${s.y + 9} L${s.x - 1.8} ${s.y + 1.8} L${s.x - 9} ${s.y} L${s.x - 1.8} ${s.y - 1.8}Z`} />
          ) : (
            <circle key={i} className="tw" style={{ animationDelay: `${s.d}s` }} cx={s.x} cy={s.y} r={s.s} fill="#fff" />
          ),
        )}
        <circle cx="1330" cy="150" r="170" fill="url(#tt-moonglow)" />
        <circle cx="1330" cy="150" r="78" fill="#FFF1C9" />
        <circle cx="1305" cy="132" r="14" fill="#F3DFA6" />
        <circle cx="1360" cy="178" r="10" fill="#F3DFA6" />
        {hills && (
          <>
            <path d="M0 640 Q400 540 860 630 T1600 590 L1600 900 L0 900 Z" fill="#C9D8EC" />
            <House x={980} y={520} s={1.1} roof="#FF4F2E" wall="#F7E3CF" />
            <House x={1110} y={548} s={0.8} roof="#1F5C46" wall="#F3D6C2" />
            <House x={880} y={560} s={0.7} roof="#2D3A7A" wall="#F7E3CF" />
            <House x={260} y={560} s={0.75} roof="#1F5C46" wall="#F7E3CF" />
            <Tree x={150} y={520} s={1.3} />
            <Tree x={1260} y={520} s={1.1} />
            <Tree x={1380} y={560} s={0.8} />
            <path d="M0 740 Q500 650 1000 730 T1600 700 L1600 900 L0 900 Z" fill="#EEF4F6" />
          </>
        )}
      </svg>
    </div>
  );
}
