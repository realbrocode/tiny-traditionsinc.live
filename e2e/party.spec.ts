import { test, expect, type BrowserContext, type Page } from '@playwright/test';

/** Open a game on the "TV", start it, and open a room for phones. Returns the room code. */
async function hostRoom(tv: Page, slug: string): Promise<string> {
  await tv.goto(`/play/${slug}`);
  await tv.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await tv.reload();
  await tv.getByRole('button', { name: 'Start the party' }).click();
  await tv.getByRole('button', { name: 'Add phones' }).click();
  const code = tv.locator('.room-code');
  await expect(code).toHaveText(/[A-Z0-9]{4,}/);
  return (await code.textContent())!.trim();
}

async function joinRoom(ctx: BrowserContext, code: string, name: string): Promise<Page> {
  const p = await ctx.newPage();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(`/join/${code}`);
  await p.locator('#pname').fill(name);
  await p.getByRole('button', { name: 'Join the party' }).click();
  return p;
}

async function startWithPlayers(tv: Page, names: string[]) {
  for (const n of names) await expect(tv.getByText(n, { exact: true }).first()).toBeVisible();
  await tv.getByRole('button', { name: 'Let’s play' }).click();
}

test('Roll & Swap: TV host + 2 phones take turns rolling', async ({ page: tv, context }) => {
  const code = await hostRoom(tv, 'roll-and-swap');
  const ava = await joinRoom(context, code, 'Ava');
  const ben = await joinRoom(context, code, 'Ben');
  await startWithPlayers(tv, ['Ava', 'Ben']);

  // Exactly one phone has the turn; the other is waiting.
  const turnOf = async () => (await ava.getByText('Your turn!').isVisible()) ? ava : (await ben.getByText('Your turn!').isVisible()) ? ben : null;
  await expect.poll(turnOf).not.toBeNull();

  // Three rolls from the phones. The TV passes the turn as soon as it takes a roll, and the
  // next phone shows "Rolling…" while the die spins. A six keeps the turn ("roll again").
  const rollingOn = async () => {
    for (const p of [ava, ben]) if (await p.locator('.roll-xl', { hasText: 'Rolling…' }).count()) return p;
    return null;
  };
  for (let i = 0; i < 3; i++) {
    const roller = (await turnOf())!;
    const waiter = roller === ava ? ben : ava;
    await expect(waiter.getByText(/is rolling/)).toBeVisible();
    await roller.locator('.roll-xl').click();
    await expect.poll(rollingOn, { timeout: 10_000 }).not.toBeNull();
    const next = (await rollingOn())!;
    await expect(next.locator('.roll-xl')).toHaveText('ROLL!', { timeout: 20_000 });
    const result = (await tv.locator('.rs-right h2').first().textContent()) ?? '';
    expect(next === roller, `rolled "${result}"`).toBe(result.startsWith('Six'));
  }
});

test('Bingo: TV calls words, 2 phones daub and a claim is checked', async ({ page: tv, context }) => {
  const code = await hostRoom(tv, 'bingo');
  const ava = await joinRoom(context, code, 'Ava');
  const ben = await joinRoom(context, code, 'Ben');
  await startWithPlayers(tv, ['Ava', 'Ben']);

  const draw = tv.getByRole('button', { name: 'DRAW' });
  await draw.click();
  // Both phones see the latest call and get a card.
  for (const p of [ava, ben]) {
    await expect(p.locator('.bgp-latest')).toContainText('Just called');
    await expect(p.getByRole('gridcell').first()).toBeVisible();
  }
  const called = (await ava.locator('.bgp-latest b').textContent())!.trim();
  await expect(ben.locator('.bgp-latest b')).toHaveText(called);

  // Daub the called word if Ava has it, otherwise any square: it toggles pressed.
  const squares = ava.locator('button[role="gridcell"]');
  const match = squares.filter({ hasText: called });
  const target = (await match.count()) ? match.first() : squares.first();
  await target.click();
  await expect(target).toHaveAttribute('aria-pressed', 'true');

  // An early claim is checked by the TV and rejected on both screens.
  await ben.locator('.bingo-btn').click();
  await expect(tv.getByRole('dialog', { name: 'Bingo claim' })).toContainText('Not yet!');
  await expect(ben.locator('.bgp-result')).toContainText('Not yet');
  await tv.getByRole('button', { name: 'Keep playing' }).click();

  // The game carries on: another draw reaches the phones.
  await expect(draw).toBeEnabled({ timeout: 10_000 });
  await draw.click();
  await expect(tv.locator('.bg-board')).toHaveAttribute('aria-label', /Called so far: 2 of/);
});
