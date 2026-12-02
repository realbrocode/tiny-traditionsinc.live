import { SVG } from '@/lib/svg.generated';

/** Santa's sleigh drifting across the sky. Our reindeer has a brown nose. */
export function Sleigh() {
  return (
    <div className="sleigh" aria-hidden="true">
      <svg viewBox="0 0 420 140" width="100%">
        <path d="M128 74 Q230 86 336 80" stroke="#FF4F2E" strokeWidth="3" fill="none" />
        <g className="bob">
          <g transform="translate(0 30) scale(1.05)" dangerouslySetInnerHTML={{ __html: SLEIGH_BODY }} />
          <g transform="translate(36 4) scale(.5)" dangerouslySetInnerHTML={{ __html: SVG.santa }} />
        </g>
        <g transform="translate(270 22)">
          <ellipse cx="60" cy="56" rx="30" ry="14" fill="#B06A3B" />
          <path d="M40 62 L28 82 M50 66 L44 88 M78 64 L92 82 M84 60 L102 72" stroke="#8A4F28" strokeWidth="7" strokeLinecap="round" />
          <path d="M84 50 Q90 34 98 26" stroke="#B06A3B" strokeWidth="13" strokeLinecap="round" />
          <ellipse cx="104" cy="22" rx="12" ry="9" fill="#B06A3B" />
          <path d="M96 14 L90 2 M93 8 L85 6 M104 12 L108 0" stroke="#8A4F28" strokeWidth="3" strokeLinecap="round" />
          <circle cx="105" cy="19" r="2.4" fill="#17120F" />
          <ellipse cx="115" cy="24" rx="4.5" ry="3.5" fill="#4A2A17" />
          <path d="M70 46 Q84 52 92 46" stroke="#FF4F2E" strokeWidth="4" fill="none" />
          <circle cx="82" cy="51" r="3.2" fill="#FFD465" />
        </g>
      </svg>
    </div>
  );
}

const SLEIGH_BODY = `<path d="M10 78 L82 78 Q94 78 94 66" stroke="#FFD465" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M22 78 L24 70 M70 78 L68 70" stroke="#FFD465" stroke-width="4"/>
<path d="M14 36 Q12 70 30 70 L72 70 Q88 70 86 50 L82 46 Q76 56 66 52 L60 36 Z" fill="#FF4F2E"/>
<path d="M14 36 Q8 32 12 26 Q18 22 22 30 L24 40" fill="#FF4F2E"/>
<rect x="44" y="18" width="18" height="20" rx="3" fill="#1F5C46"/><rect x="30" y="24" width="16" height="14" rx="3" fill="#FFD465"/><rect x="50" y="18" width="4" height="20" fill="#FFFFFF"/>
<path d="M22 56 Q46 62 70 56" stroke="#FFD465" stroke-width="3" fill="none" stroke-linecap="round"/>`;
