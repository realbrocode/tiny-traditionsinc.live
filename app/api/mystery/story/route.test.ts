import { describe, expect, test, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import storyJson from '@/content/murder-mystery.json';
import { makeToken, UNLOCK_COOKIE } from '@/lib/server/unlock';
import { GET } from './route';

const req = (token?: string) =>
  new NextRequest('http://localhost/api/mystery/story', { headers: token ? { cookie: `${UNLOCK_COOKIE}=${token}` } : {} });

describe('GET /api/mystery/story', () => {
  test('locked cookie → 403 and no story', async () => {
    const r = await GET(req());
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: 'locked' });
    expect(r.headers.get('cache-control')).toBe('private, no-store');
  });
  test('PBOX token → 403', async () => expect((await GET(req(makeToken(['*'])))).status).toBe(403));
  test('forged token → 403', async () => expect((await GET(req('murder-mystery.forged'))).status).toBe(403));
  test('NOIR token → 200 with 12 characters', async () => {
    const r = await GET(req(makeToken(['murder-mystery'])));
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect((await r.json()).story.characters).toHaveLength(12);
  });
  test('seed.sql has the teaser, not the confession', () => {
    const sql = readFileSync('supabase/seed.sql', 'utf8');
    expect(sql).toContain('murder-mystery');
    expect(sql).not.toContain(storyJson.solution.confession.slice(0, 40).replace(/'/g, "''"));
  });
});
