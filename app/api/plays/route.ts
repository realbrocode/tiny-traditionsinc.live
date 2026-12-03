import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/server/supabase';
import { isGameSlug } from '@/lib/games/registry';

export const dynamic = 'force-dynamic';

/**
 * Privacy-light analytics: which game, solo or phones, how many players, unlocked or demo, and
 * roughly how long. No names, no IPs, no cookies, no identifiers. Silently ignored without Supabase.
 */
export async function POST(req: NextRequest) {
  let b: Record<string, unknown> = {};
  try { b = JSON.parse(await req.text()); } catch { return new NextResponse(null, { status: 204 }); }
  const game = String(b.game ?? '');
  if (!isGameSlug(game)) return new NextResponse(null, { status: 204 });
  const players = Math.max(0, Math.min(50, Math.floor(Number(b.players) || 0)));
  await supabaseServer()?.rpc('tt_record_play', {
    p_game: game,
    p_players: players,
    p_unlocked: Boolean(b.unlocked),
    p_duration: Math.max(0, Math.min(6 * 3600, Math.round(Number(b.duration_s) || 0))),
  });
  return new NextResponse(null, { status: 204 });
}
