import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { GAME_BY_SLUG, EDITABLE } from '@/lib/games/registry';
import { PrintSheet } from '@/components/studio/PrintSheet';
import '../../../studio.css';

export function generateStaticParams() {
  return EDITABLE.map((game) => ({ game }));
}

export async function generateMetadata({ params }: { params: Promise<{ game: string }> }): Promise<Metadata> {
  const { game } = await params;
  return { title: `Print your ${GAME_BY_SLUG[game]?.title ?? ''} cards`, robots: { index: false } };
}

export default async function PrintPage({ params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  const g = EDITABLE.find((e) => e === game);
  if (!g) notFound();
  return <PrintSheet game={g} />;
}
