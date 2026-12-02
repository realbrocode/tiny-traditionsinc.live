import { currentPlayer, RS_ROUNDS, type RSState } from './rollAndSwap';

/** What phones see during Roll & Swap. Plain JSON, broadcast by the host. */
export interface RSPhoneView {
  game: 'roll-and-swap';
  phase: RSState['phase'];
  round: number;
  roundName: string;
  turnId: string | null;
  rolling: boolean;
  face: number | null;
  card: { title: string; text: string; wild: boolean } | null;
  players: { id: string; name: string; avatar: string }[];
  gifts: { id: number; holder: string | null }[] | null;
  locked: boolean;
}

const WORDS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];

export function RS_PHONE_VIEW(st: RSState, rolling: boolean): RSPhoneView {
  const c = st.card;
  let card: RSPhoneView['card'] = null;
  if (!rolling && c) {
    if (c.kind === 'rule') card = { title: `${WORDS[c.face - 1]}!`, text: c.text, wild: false };
    else if (c.kind === 'wild') card = { title: c.card.title, text: c.card.text, wild: true };
    else if (c.kind === 'round') card = { title: RS_ROUNDS[c.round].name, text: RS_ROUNDS[c.round].how, wild: false };
    else if (c.kind === 'timeup') card = { title: 'Time is up!', text: 'Stop swapping! Final Roll next.', wild: false };
    else if (c.kind === 'demo') card = { title: 'That’s the free demo!', text: 'Ask the host to unlock the full game.', wild: false };
  }
  return {
    game: 'roll-and-swap',
    phase: st.phase,
    round: st.round,
    roundName: RS_ROUNDS[st.round].name,
    turnId: currentPlayer(st)?.id ?? null,
    rolling,
    face: rolling ? null : st.face,
    card,
    players: st.players,
    gifts: st.settings.giftTracker ? st.gifts : null,
    locked: st.demoLimit !== null && st.rolls >= st.demoLimit,
  };
}
