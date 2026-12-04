import { describe, expect, test, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { isUnlocked, lookupCode } from './unlock';
import { inBox } from '../games/registry';

describe('premium unlock', () => {
  test('Party Box opens Secret Mission but not Murder Mystery', () => {
    const box = new Set(['*'] as const);
    expect(isUnlocked(box, 'secret-mission')).toBe(true);
    expect(isUnlocked(box, 'murder-mystery')).toBe(false);
  });
  test('inBox is false only for premium games', () => {
    expect(inBox('bingo')).toBe(true);
    expect(inBox('murder-mystery')).toBe(false);
  });
  test('NOIR code opens Murder Mystery', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', ''); vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
    expect(await lookupCode('noir5x2k')).toBe('murder-mystery');
  });
});
