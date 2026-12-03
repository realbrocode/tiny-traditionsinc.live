import { NextResponse } from 'next/server';
import { getRoom } from '@/lib/server/rooms';
import { normalizeRoomCode } from '@/lib/room/codes';

export const dynamic = 'force-dynamic';

/** Public room lookup for the join screen. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = normalizeRoomCode((await params).code);
  const room = code ? await getRoom(code) : null;
  if (!room) return NextResponse.json({ error: 'No room with that code. Check the code on the TV.' }, { status: 404 });
  return NextResponse.json({ code: room.code, game: room.game });
}
