import type { Metadata } from 'next';
import { Backdrop } from '@/components/scene/Backdrop';
import { StudioHome } from '@/components/studio/StudioHome';
import '../games.css';
import '../studio.css';

export const metadata: Metadata = {
  title: 'Make it yours',
  description: 'Add your family’s names and inside jokes to our party games, print them, and hand out certificates.',
};

export default function CreatePage() {
  return (
    <>
      <Backdrop sleigh={false} />
      <StudioHome />
    </>
  );
}
