import { NextResponse, type NextRequest } from 'next/server';
import { joinPlayer } from '@/lib/server/rooms';
import { cleanName, normalizeRoomCode } from '@/lib/room/codes';
import { AVATARS } from '@/lib/cast';

export const dynamic = 'force-dynamic';

/** Join a room with a first name and an avatar. Same name = same player (rejoin after a drop). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = normalizeRoomCode((await params).code);
  let body: { name?: unknown; avatar?: unknown } = {};
  try { body = await req.json(); } catch { /* empty */ }
  const name = typeof body.name === 'string' ? cleanName(body.name) : '';
  const avatar = typeof body.avatar === 'string' && (AVATARS as string[]).includes(body.avatar) ? body.avatar : AVATARS[0];
  if (!code) return NextResponse.json({ error: 'That room code doesn’t look right.' }, { status: 400 });
  if (!name) return NextResponse.json({ error: 'Type your first name so everyone knows it’s you.' }, { status: 400 });
  try {
    const player = await joinPlayer(code, name, avatar);
    if (!player) return NextResponse.json({ error: 'That room is closed or full. Check the code on the TV.' }, { status: 404 });
    return NextResponse.json({ player });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'We couldn’t join right now. Try again in a moment.' }, { status: 500 });
  }
}
