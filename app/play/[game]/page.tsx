import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import type { Metadata } from 'next';
import { GAME_BY_SLUG, GAMES, isGameSlug } from '@/lib/games/registry';
import { UNLOCK_COOKIE, isUnlocked, readToken } from '@/lib/server/unlock';
import { Backdrop } from '@/components/scene/Backdrop';
import { GameHost } from '@/components/games/GameHost';
import '../../games.css';

export function generateStaticParams() {
  return GAMES.map((g) => ({ game: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ game: string }> }): Promise<Metadata> {
  const { game } = await params;
  const g = GAME_BY_SLUG[game];
  return g ? { title: `${g.title} LIVE`, description: g.tagline } : {};
}

export default async function PlayPage({ params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  if (!isGameSlug(game)) notFound();
  const unlocked = isUnlocked(readToken((await cookies()).get(UNLOCK_COOKIE)?.value), game);
  return (
    <>
      <Backdrop />
      <GameHost slug={game} unlocked={unlocked} />
    </>
  );
}
