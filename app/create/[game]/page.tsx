import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { GAME_BY_SLUG, GAMES, isGameSlug } from '@/lib/games/registry';
import { Backdrop } from '@/components/scene/Backdrop';
import { StudioGame } from '@/components/studio/StudioGame';
import '../../games.css';
import '../../studio.css';

export function generateStaticParams() {
  return GAMES.map((g) => ({ game: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ game: string }> }): Promise<Metadata> {
  const { game } = await params;
  const g = GAME_BY_SLUG[game];
  return g ? { title: `Make ${g.title} yours`, description: `Personalize ${g.title} and make certificates for the winners.` } : {};
}

export default async function CreateGamePage({ params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  if (!isGameSlug(game)) notFound();
  return (
    <>
      <Backdrop sleigh={false} hills={false} />
      <StudioGame slug={game} />
    </>
  );
}
