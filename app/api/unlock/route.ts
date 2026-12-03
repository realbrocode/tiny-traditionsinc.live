import { NextResponse, type NextRequest } from 'next/server';
import { UNLOCK_COOKIE, cookieOptions, lookupCode, makeToken, readToken } from '@/lib/server/unlock';

export const dynamic = 'force-dynamic';

/** Current unlocks, plus the signed token the client mirrors into localStorage. */
export async function GET(req: NextRequest) {
  const set = readToken(req.cookies.get(UNLOCK_COOKIE)?.value);
  return NextResponse.json({ unlocks: [...set], token: set.size ? makeToken(set) : null });
}

/**
 * Body: { code } to redeem a typed code, or { token } to restore an unlock saved in localStorage
 * (cookies get cleared; localStorage often survives). Responds with the merged unlocks.
 */
export async function POST(req: NextRequest) {
  let body: { code?: unknown; token?: unknown } = {};
  try { body = await req.json(); } catch { /* empty body */ }
  const set = readToken(req.cookies.get(UNLOCK_COOKIE)?.value);
  let added: string | null = null;
  if (typeof body.code === 'string') {
    const hit = await lookupCode(body.code);
    if (!hit) return NextResponse.json({ ok: false, error: 'That code didn’t work. Check the code printed on your PDF.' }, { status: 400 });
    set.add(hit);
    added = hit;
  }
  if (typeof body.token === 'string') for (const s of readToken(body.token)) set.add(s);
  const token = set.size ? makeToken(set) : null;
  const res = NextResponse.json({ ok: true, added, unlocks: [...set], token });
  if (token) res.cookies.set(UNLOCK_COOKIE, token, cookieOptions);
  return res;
}
