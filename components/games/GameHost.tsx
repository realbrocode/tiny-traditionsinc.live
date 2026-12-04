'use client';
import dynamic from 'next/dynamic';
import type { GameSlug } from '@/lib/games/registry';

// Each game is its own chunk, so the host page only downloads the game being played.
const HOSTS: Partial<Record<GameSlug, React.ComponentType<{ serverUnlocked: boolean }>>> = {
  'roll-and-swap': dynamic(() => import('./RollAndSwapHost')),
  bingo: dynamic(() => import('./BingoHost')),
  trivia: dynamic(() => import('./TriviaHost')),
  charades: dynamic(() => import('./CharadesHost')),
  'most-likely-to': dynamic(() => import('./MostLikelyHost')),
  'this-or-that': dynamic(() => import('./ThisOrThatHost')),
  'three-in-five': dynamic(() => import('./ThreeInFiveHost')),
  'minute-challenges': dynamic(() => import('./MinuteHost')),
  'left-right': dynamic(() => import('./LeftRightHost')),
  'treasure-hunt': dynamic(() => import('./TreasureHuntHost')),
  'secret-mission': dynamic(() => import('./SecretMissionHost')),
};

export function GameHost({ slug, unlocked }: { slug: GameSlug; unlocked: boolean }) {
  const Host = HOSTS[slug];
  if (!Host) return null;
  return <Host serverUnlocked={unlocked} />;
}
