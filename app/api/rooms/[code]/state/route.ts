import { NextResponse, type NextRequest } from 'next/server';
import { getState, putState } from '@/lib/server/rooms';
import { normalizeRoomCode } from '@/lib/room/codes';

export const dynamic = 'force-dynamic';
const MAX_BYTES = 200_000;

// Only the host (who holds host_secret) can read or write the authoritative room state.
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = normalizeRoomCode((await params).code);
  const secret = req.headers.get('x-host-secret') ?? '';
  const state = code && secret ? await getState(code, secret) : null;
  if (state === null) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ state });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = normalizeRoomCode((await params).code);
  const secret = req.headers.get('x-host-secret') ?? '';
  const text = await req.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ error: 'State too large' }, { status: 413 });
  let state: { sync?: unknown } & Record<string, unknown>;
  try { state = JSON.parse(text); } catch { return NextResponse.json({ error: 'Bad JSON' }, { status: 400 }); }
  if (!state || typeof state !== 'object') return NextResponse.json({ error: 'Bad JSON' }, { status: 400 });
  const { sync = null, ...rest } = state;
  const ok = code && secret ? await putState(code, secret, rest, sync) : false;
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Not allowed' }, { status: 403 });
}
