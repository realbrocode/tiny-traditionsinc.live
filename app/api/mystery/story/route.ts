import { NextResponse, type NextRequest } from 'next/server';
import { UNLOCK_COOKIE, isUnlocked, readToken } from '@/lib/server/unlock';
import { loadStory } from '@/lib/server/mystery';

export const dynamic = 'force-dynamic';

const HEADERS = { 'Cache-Control': 'private, no-store' };

/** The full story (every secret and the solution) goes only to a browser holding a Murder Mystery unlock. */
export async function GET(req: NextRequest) {
  const set = readToken(req.cookies.get(UNLOCK_COOKIE)?.value);
  if (!isUnlocked(set, 'murder-mystery')) return NextResponse.json({ error: 'locked' }, { status: 403, headers: HEADERS });
  return NextResponse.json({ story: loadStory() }, { headers: HEADERS });
}
