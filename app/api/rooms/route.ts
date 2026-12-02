import { NextResponse, type NextRequest } from 'next/server';
import { createRoom, roomsAvailable } from '@/lib/server/rooms';
import { isGameSlug } from '@/lib/games/registry';

export const dynamic = 'force-dynamic';

/** Create a room. Returns the 4-letter code and the host secret (kept only on the host device). */
export async function POST(req: NextRequest) {
  if (!roomsAvailable()) return NextResponse.json({ error: 'Phones need the realtime service, which isn’t set up on this site yet.' }, { status: 503 });
  let body: { game?: unknown } = {};
  try { body = await req.json(); } catch { /* empty */ }
  if (typeof body.game !== 'string' || !isGameSlug(body.game)) return NextResponse.json({ error: 'Unknown game' }, { status: 400 });
  try {
    return NextResponse.json(await createRoom(body.game));
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'We couldn’t open a room right now. Try again in a moment.' }, { status: 500 });
  }
}
