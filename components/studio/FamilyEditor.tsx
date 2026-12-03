'use client';
import { useState } from 'react';
import { Icon } from '../ui/Icon';
import { LIMITS, cleanNames, saveStudio, useStudio } from '@/lib/studio';

/** Family name and guest first names, shared by every game. */
export function FamilyEditor() {
  const s = useStudio();
  const [draft, setDraft] = useState('');
  const full = s.names.length >= LIMITS.names;

  function add() {
    // Paste a whole list: "Sue, Bob, Ann" works.
    const names = cleanNames([...s.names, ...draft.split(/[,\n]/)]);
    saveStudio((x) => ({ ...x, names }));
    setDraft('');
  }

  return (
    <div className="family">
      <div className="field">
        <label htmlFor="family-name">Family name <small>On certificates and printed cards</small></label>
        <input id="family-name" value={s.family} maxLength={LIMITS.family} placeholder="The Parkers" autoComplete="off"
          onChange={(e) => saveStudio((x) => ({ ...x, family: e.target.value.slice(0, LIMITS.family) }))} />
      </div>

      <form className="field" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) add(); }}>
        <label htmlFor="guest-name">Who’s coming? <small>First names only. Add a few at once with commas.</small></label>
        <div className="field-row">
          <input id="guest-name" value={draft} placeholder="Sue, Bob, Grandpa Joe" autoComplete="off" disabled={full}
            onChange={(e) => setDraft(e.target.value)} />
          <button className="big-btn sm pine" type="submit" disabled={!draft.trim() || full}>Add names</button>
        </div>
      </form>

      {s.names.length > 0 ? (
        <ul className="name-chips" aria-label="Guests">
          {s.names.map((n) => (
            <li key={n}>{n}
              <button aria-label={`Remove ${n}`} onClick={() => saveStudio((x) => ({ ...x, names: x.names.filter((m) => m !== n) }))}><Icon name="close" size={14} /></button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="studio-empty">No names yet. They’ll show up in Most Likely To and on certificates.</p>
      )}
      {full && <p className="studio-hint">That’s {LIMITS.names} names, the most we keep.</p>}
    </div>
  );
}
