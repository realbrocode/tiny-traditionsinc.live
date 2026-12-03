import { describe, expect, it } from 'vitest';
import { cleanMlt, cleanNames, sanitizeStudio, triviaReady } from './studio';

describe('studio', () => {
  it('stores Most Likely To prompts as the ending', () => {
    expect(cleanMlt('Who’s most likely to  lose Grandpa’s glasses?')).toBe('lose Grandpa’s glasses');
    expect(cleanMlt('who is most likely to cry at a card!!')).toBe('cry at a card');
    expect(cleanMlt('eat all the cookies')).toBe('eat all the cookies');
  });

  it('dedupes and trims names', () => {
    expect(cleanNames(['Sue', ' sue ', 'Bob', '', 'A really very long name indeed'])).toEqual(['Sue', 'Bob', 'A really very lo']);
  });

  it('needs four different answers for a trivia question', () => {
    expect(triviaReady({ q: 'Q', a: '2019', wrong: ['2017', '2020', '2021'] })).toBe(true);
    expect(triviaReady({ q: 'Q', a: '2019', wrong: ['2017', '2020', '2019'] })).toBe(false);
    expect(triviaReady({ q: 'Q', a: '2019', wrong: ['2017', '2020', ''] })).toBe(false);
  });

  it('turns anything into a valid studio', () => {
    const s = sanitizeStudio({ names: 'nope', mlt: ['  ', 'Who’s most likely to nap?'], tot: [['Ham'], ['Ham', 'Turkey']], trivia: [{ q: 'x' }], onlyMine: { tot: 1 } });
    expect(s).toEqual({ v: 1, family: '', names: [], mlt: ['nap'], tot: [['Ham', 'Turkey']], trivia: [], onlyMine: { mlt: false, tot: true, trivia: false } });
    expect(sanitizeStudio(null).names).toEqual([]);
  });
});
