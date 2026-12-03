import type { Metadata } from 'next';
import { Backdrop } from '@/components/scene/Backdrop';
import { JoinCodeForm } from '@/components/phone/JoinCodeForm';
import '../games.css';

export const metadata: Metadata = { title: 'Join a game' };

export default function JoinPage() {
  return (
    <>
      <Backdrop sleigh={false} />
      <JoinCodeForm />
    </>
  );
}
