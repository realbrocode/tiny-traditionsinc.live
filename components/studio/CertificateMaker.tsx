'use client';
import { useEffect, useRef, useState } from 'react';
import { AWARDS, LIMITS, getAwardHints, useStudio, type AwardHint } from '@/lib/studio';
import { certFileName, downloadCanvas, drawCertificate, shareCanvas } from '@/lib/certificate';
import type { GameMeta } from '@/lib/games/registry';
import type { SvgName } from '@/lib/svg.generated';

const OWN = '__own';

/** Pick a winner and an award, preview it, save the PNG. */
export function CertificateMaker({ game }: { game: GameMeta }) {
  const s = useStudio();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hints, setHints] = useState<AwardHint[]>([]);
  const [name, setName] = useState('');
  const [award, setAward] = useState(AWARDS[game.slug][0]);
  const [own, setOwn] = useState('');
  const [year, setYear] = useState(2026);
  const [canShare, setCanShare] = useState(false);
  const [busy, setBusy] = useState(false);

  // Winners handed over from the game's end screen.
  useEffect(() => {
    setYear(new Date().getFullYear());
    const h = getAwardHints(game.slug);
    setHints(h);
    if (h[0]) { setName(h[0].name); pickAward(h[0].award); }
    setCanShare(typeof navigator !== 'undefined' && 'canShare' in navigator && /Mobi|Android|iPhone|iPad/.test(navigator.userAgent));
  }, [game.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  function pickAward(a: string) {
    if (AWARDS[game.slug].includes(a)) { setAward(a); setOwn(''); } else { setAward(OWN); setOwn(a); }
  }

  const title = (award === OWN ? own : award).trim() || 'Party Legend';
  const who = name.trim() || 'Your Name Here';
  const cast: SvgName[] = [...game.cover, 'star', 'gift'].slice(0, 2) as SvgName[];
  const input = { name: who, award: title, year, family: s.family || undefined, game: game.title, cast };

  // Redraw the preview as they type (lightly debounced).
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const t = setTimeout(() => { void drawCertificate(c, input); }, 120);
    return () => clearTimeout(t);
  }, [who, title, year, s.family, game.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(share: boolean) {
    const c = canvas.current;
    if (!c) return;
    setBusy(true);
    await drawCertificate(c, input);
    const file = certFileName(input);
    if (share) await shareCanvas(c, file, `${who}: ${title} ${year}!`);
    else downloadCanvas(c, file);
    setBusy(false);
  }

  return (
    <div className="cert-maker">
      <div className="cert-form">
        {hints.length > 0 && (
          <div className="field">
            <span className="label">From tonight’s game</span>
            <div className="hint-chips">
              {hints.map((h) => (
                <button key={`${h.award}-${h.name}`} className={`hint-chip ${h.name === name && h.award === title ? 'on' : ''}`} onClick={() => { setName(h.name); pickAward(h.award); }}>
                  <b>{h.name}</b> {h.award}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <label htmlFor="cert-name">Winner</label>
          <input id="cert-name" list="cert-names" value={name} maxLength={LIMITS.name + 8} placeholder="First name" autoComplete="off" onChange={(e) => setName(e.target.value)} />
          <datalist id="cert-names">{s.names.map((n) => <option key={n} value={n} />)}</datalist>
        </div>
        <div className="field">
          <label htmlFor="cert-award">Award</label>
          <select id="cert-award" value={award} onChange={(e) => setAward(e.target.value)}>
            {AWARDS[game.slug].map((a) => <option key={a} value={a}>{a}</option>)}
            <option value={OWN}>Write your own…</option>
          </select>
        </div>
        {award === OWN && (
          <div className="field">
            <label htmlFor="cert-own">Your award</label>
            <input id="cert-own" value={own} maxLength={36} placeholder="Best Christmas Sweater" autoComplete="off" onChange={(e) => setOwn(e.target.value)} autoFocus />
          </div>
        )}
        <div className="cert-actions">
          <button className="big-btn sm" onClick={() => save(false)} disabled={busy}>Download PNG</button>
          {canShare && <button className="big-btn sm cream" onClick={() => save(true)} disabled={busy}>Share</button>}
        </div>
        {!s.family && <p className="studio-hint">Tip: add your family name above and it appears on every certificate.</p>}
      </div>
      <figure className="cert-preview">
        <canvas ref={canvas} width={2200} height={1700} role="img" aria-label={`Certificate preview: ${who}, ${title} ${year}`} />
      </figure>
    </div>
  );
}
