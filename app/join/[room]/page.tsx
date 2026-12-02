import type { Metadata } from 'next';
import { Backdrop } from '@/components/scene/Backdrop';
import { PlayerApp } from '@/components/phone/PlayerApp';
import '../../games.css';

export const metadata: Metadata = { title: 'Join the party' };

export default async function JoinRoomPage({ params }: { params: Promise<{ room: string }> }) {
  const { room } = await params;
  return (
    <>
      <Backdrop sleigh={false} hills={false} />
      <PlayerApp code={room.toUpperCase()} />
    </>
  );
}
