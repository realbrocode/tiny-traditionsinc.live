'use client';
import { useState, type FormEvent } from 'react';
import { Icon } from '../ui/Icon';
import { LIMITS, cleanMlt, saveStudio, triviaReady, useStudio, type StudioData } from '@/lib/studio';
import type { TriviaQuestion } from '@/lib/content';
import type { EditableGame } from '@/lib/games/registry';

type Key = 'mlt' | 'tot' | 'trivia';
const KEY: Record<EditableGame, Key> = { 'most-likely-to': 'mlt', 'this-or-that': 'tot', trivia: 'trivia' };

const ONLY_LABEL: Record<EditableGame, [string, string]> = {
  'most-likely-to': ['Only play our family’s prompts', 'Off: yours are mixed in with ours, and come up early.'],
  'this-or-that': ['Only play our family’s pairs', 'Off: yours are mixed in with ours, and come up early.'],
  trivia: ['Only play our family round', 'Off: your questions are a Family round before ours.'],
};

/** Add, edit and remove the family's own prompts for one game. */
export function PromptEditor({ game }: { game: EditableGame }) {
  const s = useStudio();
  const key = KEY[game];
  const items = s[key] as unknown[];
  const full = items.length >= LIMITS.items;
  const [mlt, setMlt] = useState('');
  const [pair, setPair] = useState<[string, string]>(['', '']);
  const [tq, setTq] = useState<TriviaQuestion>({ q: '', a: '', wrong: ['', '', ''] });
  const [tried, setTried] = useState(false);

  const set = (fn: (x: StudioData) => StudioData) => saveStudio(fn);
  const remove = (i: number) => set((x) => ({ ...x, [key]: (x[key] as unknown[]).filter((_, j) => j !== i) }));

  function edit(i: number) {
    if (game === 'most-likely-to') setMlt(s.mlt[i]);
    else if (game === 'this-or-that') setPair([...s.tot[i]] as [string, string]);
    else setTq({ ...s.trivia[i], wrong: [...s.trivia[i].wrong] as [string, string, string] });
    remove(i);
    document.getElementById(`${key}-first`)?.focus();
  }

  // What's wrong with the trivia draft, if anything (shown after the first try).
  const tqProblem = !tq.q.trim() ? 'Write the question.'
    : !tq.a.trim() ? 'Add the right answer.'
    : tq.wrong.some((w) => !w.trim()) ? 'Add three wrong answers, so it’s multiple choice.'
    : !triviaReady({ q: tq.q.trim(), a: tq.a.trim(), wrong: tq.wrong.map((w) => w.trim()) as [string, string, string] }) ? 'Make all four answers different.'
    : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (full) return;
    if (game === 'most-likely-to') {
      const p = cleanMlt(mlt);
      if (!p) return;
      set((x) => ({ ...x, mlt: [...x.mlt, p] }));
      setMlt('');
    } else if (game === 'this-or-that') {
      const p = pair.map((x) => x.replace(/\s+/g, ' ').trim()) as [string, string];
      if (!p[0] || !p[1]) return;
      set((x) => ({ ...x, tot: [...x.tot, p] }));
      setPair(['', '']);
    } else {
      setTried(true);
      if (tqProblem) return;
      const t = { q: tq.q.trim(), a: tq.a.trim(), wrong: tq.wrong.map((w) => w.trim()) as [string, string, string] };
      set((x) => ({ ...x, trivia: [...x.trivia, t] }));
      setTq({ q: '', a: '', wrong: ['', '', ''] });
      setTried(false);
    }
    document.getElementById(`${key}-first`)?.focus();
  }

  return (
    <div className="prompts">
      <form className="prompt-form" onSubmit={submit} noValidate>
        {game === 'most-likely-to' && (
          <div className="field">
            <label htmlFor="mlt-first">Who’s most likely to…</label>
            <div className="field-row">
              <input id="mlt-first" value={mlt} maxLength={LIMITS.prompt} placeholder="lose Grandpa’s glasses" autoComplete="off" onChange={(e) => setMlt(e.target.value)} disabled={full} />
              <button className="big-btn sm pine" type="submit" disabled={!cleanMlt(mlt) || full}>Add prompt</button>
            </div>
          </div>
        )}

        {game === 'this-or-that' && (
          <div className="field-row pair">
            <div className="field"><label htmlFor="tot-first">This</label>
              <input id="tot-first" value={pair[0]} maxLength={LIMITS.answer} placeholder="Grandma’s stuffing" autoComplete="off" onChange={(e) => setPair([e.target.value, pair[1]])} disabled={full} /></div>
            <span className="or" aria-hidden="true">or</span>
            <div className="field"><label htmlFor="tot-that">That</label>
              <input id="tot-that" value={pair[1]} maxLength={LIMITS.answer} placeholder="Aunt Jo’s stuffing" autoComplete="off" onChange={(e) => setPair([pair[0], e.target.value])} disabled={full} /></div>
            <button className="big-btn sm pine" type="submit" disabled={!pair[0].trim() || !pair[1].trim() || full}>Add pair</button>
          </div>
        )}

        {game === 'trivia' && (
          <>
            <div className="field">
              <label htmlFor="trivia-first">Question</label>
              <input id="trivia-first" value={tq.q} maxLength={LIMITS.prompt} placeholder="What year did Uncle Ray set the turkey on fire?" autoComplete="off"
                onChange={(e) => setTq({ ...tq, q: e.target.value })} disabled={full} />
            </div>
            <div className="trivia-answers">
              <div className="field right"><label htmlFor="trivia-a">Right answer</label>
                <input id="trivia-a" value={tq.a} maxLength={LIMITS.answer} placeholder="2019" autoComplete="off" onChange={(e) => setTq({ ...tq, a: e.target.value })} disabled={full} /></div>
              {tq.wrong.map((w, i) => (
                <div className="field" key={i}><label htmlFor={`trivia-w${i}`}>Wrong answer {i + 1}</label>
                  <input id={`trivia-w${i}`} value={w} maxLength={LIMITS.answer} placeholder={['2017', '2020', '2021'][i]} autoComplete="off" disabled={full}
                    onChange={(e) => { const wrong = [...tq.wrong] as [string, string, string]; wrong[i] = e.target.value; setTq({ ...tq, wrong }); }} /></div>
              ))}
            </div>
            <div className="field-row end">
              {tried && tqProblem && <p className="field-error" role="alert">{tqProblem}</p>}
              <button className="big-btn sm pine" type="submit" disabled={full}>Add question</button>
            </div>
          </>
        )}
      </form>
      {full && <p className="studio-hint">That’s {LIMITS.items}, the most we keep for one game.</p>}

      {items.length > 0 ? (
        <ol className="prompt-list">
          {items.map((it, i) => (
            <li key={i}>
              <span className="n">{i + 1}</span>
              <span className="txt">
                {game === 'most-likely-to' && <>…{it as string}?</>}
                {game === 'this-or-that' && <><b>{(it as [string, string])[0]}</b> or <b>{(it as [string, string])[1]}</b>?</>}
                {game === 'trivia' && <>{(it as TriviaQuestion).q} <small>Answer: <b>{(it as TriviaQuestion).a}</b></small></>}
              </span>
              <button className="icon-mini" aria-label={`Edit item ${i + 1}`} title="Edit" onClick={() => edit(i)}><Icon name="settings" size={16} /></button>
              <button className="icon-mini" aria-label={`Remove item ${i + 1}`} title="Remove" onClick={() => remove(i)}><Icon name="close" size={16} /></button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="studio-empty">Nothing here yet. Your first one is the hardest. Think of a family legend!</p>
      )}

      <div className="toggle-row">
        <label htmlFor={`${key}-only`}>{ONLY_LABEL[game][0]}<small>{ONLY_LABEL[game][1]}</small></label>
        <input id={`${key}-only`} type="checkbox" className="switch" checked={s.onlyMine[key]} disabled={!items.length}
          onChange={(e) => set((x) => ({ ...x, onlyMine: { ...x.onlyMine, [key]: e.target.checked } }))} />
      </div>
    </div>
  );
}
