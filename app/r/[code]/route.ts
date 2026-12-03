import { NextResponse, type NextRequest } from 'next/server';
import { UNLOCK_COOKIE, cookieOptions, lookupCode, makeToken, readToken } from '@/lib/server/unlock';

// QR codes in the PDFs open /r/<CODE>. Validate on the server, remember the unlock, send them to the game.
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const unlocks = await lookupCode(decodeURIComponent(code));
  const base = req.nextUrl.clone();
  base.search = '';
  if (!unlocks) {
    base.pathname = '/';
    base.searchParams.set('code', 'invalid');
    return NextResponse.redirect(base, 303);
  }
  const current = readToken(req.cookies.get(UNLOCK_COOKIE)?.value);
  current.add(unlocks);
  const token = makeToken(current);
  base.pathname = unlocks === '*' ? '/' : `/play/${unlocks}`;
  base.searchParams.set('unlocked', unlocks === '*' ? 'all' : '1');
  const res = NextResponse.redirect(base, 303);
  res.cookies.set(UNLOCK_COOKIE, token, cookieOptions);
  return res;
}
