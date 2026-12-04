import { test, expect, type Page } from '@playwright/test';

const NAMES = ['Ava', 'Ben', 'Cleo', 'Dev', 'Eli', 'Fay'];

async function fresh(tv: Page) {
  await tv.goto('/play/roll-and-swap');
  await tv.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await tv.context().clearCookies();
}

async function tab(p: Page, name: string) {
  await p.getByRole('tab', { name }).click();
  return (await p.getByRole('tabpanel').innerText()).trim();
}

test('Murder at the North Pole: TV + 6 phones, dossiers, rounds, vote, reveal, awards', async ({ page: tv, context }) => {
  test.setTimeout(180_000);
  await fresh(tv);
  await tv.goto('/r/NOIR-5X2K');
  await expect(tv).toHaveURL(/\/play\/murder-mystery/);
  await tv.getByRole('button', { name: 'Start the party' }).click();

  const codeEl = tv.locator('.mm-bigjoin .room-code');
  await expect(codeEl).toHaveText(/^[A-Z]{4}$/, { timeout: 20_000 });
  const code = (await codeEl.textContent())!.trim();
  await expect(tv.getByRole('button', { name: 'Need 6 more' })).toBeDisabled();

  // An eavesdropper on the room channel (anyone with the room code can listen in).
  // Local-rooms mode only: the same-browser transport is a BroadcastChannel.
  const spy = await context.newPage();
  await spy.goto('/');
  await spy.evaluate((c) => {
    const w = window as unknown as { heard: string[] };
    w.heard = [];
    new BroadcastChannel(`tt-room-${c}`).onmessage = (e) => w.heard.push(JSON.stringify(e.data));
  }, code);

  const phones: Page[] = [];
  for (const n of NAMES) {
    const p = await context.newPage();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(`/join/${code}`);
    await p.locator('#pname').fill(n);
    await p.getByRole('button', { name: 'Join the party' }).click();
    await expect(p.getByText('Waiting for the host to cast the suspects')).toBeVisible({ timeout: 20_000 });
    phones.push(p);
  }
  await tv.getByRole('button', { name: 'Cast the suspects' }).click();

  // Six different characters, exactly one killer.
  const chars: string[] = [];
  for (const p of phones) {
    await expect(p.locator('.mm-chip b')).not.toHaveText('', { timeout: 15_000 });
    chars.push((await p.locator('.mm-chip b').textContent())!.trim());
  }
  expect(new Set(chars).size).toBe(6);
  const isKiller = await Promise.all(phones.map(async (p) => (await p.locator('.mm-phone').innerText()).includes('You are the killer')));
  expect(isKiller.filter(Boolean)).toHaveLength(1);
  const killer = phones[isKiller.indexOf(true)];
  expect(chars[isKiller.indexOf(true)]).toBe('Ginger Snap');

  // Each phone's secret stays on that phone.
  const secrets: string[] = [];
  for (const p of phones) {
    const t = await tab(p, 'My secret');
    secrets.push(t.split('\n').find((l) => l.length > 40)!);
    await tab(p, 'Me');
  }
  const noLeaks = async () => {
    const tvText = await tv.locator('body').innerText();
    expect(tvText.toLowerCase()).not.toContain('killer');
    for (const s of secrets) expect(tvText).not.toContain(s);
    for (let i = 0; i < phones.length; i++) {
      const t = await phones[i].locator('body').innerText();
      if (phones[i] !== killer) expect(t.toLowerCase()).not.toContain('killer');
      secrets.forEach((s, j) => { if (j !== i) expect(t).not.toContain(s); });
    }
  };
  await noLeaks();

  // Intro, then round 1: clues arrive.
  await tv.getByRole('button', { name: 'Begin the evening' }).click();
  await tv.getByRole('button', { name: 'Start round 1' }).click();
  await tv.getByRole('button', { name: 'Open Exhibit A' }).click();
  await expect(tv.locator('.mm-exhibit.open')).toContainText('Exhibit A');
  const count = async (p: Page) => { await tab(p, 'Clues'); return p.locator('.mm-clues li').count(); };
  const r1: number[] = [];
  for (const p of phones) { await expect.poll(() => count(p)).toBeGreaterThan(0); r1.push(await count(p)); }
  await noLeaks();

  // The TV reloads mid-round (a laptop sleeps, someone hits refresh): same room, same phones.
  await tv.reload();
  await expect(tv.locator('.mm-join .room-code')).toHaveText(code, { timeout: 20_000 });
  await expect(tv.getByRole('button', { name: 'Start round 2' })).toBeVisible();
  await expect(tv.locator('.mm-warn')).toHaveCount(0);

  await tv.getByRole('button', { name: 'Start round 2' }).click();
  await tv.getByRole('button', { name: 'Start round 3' }).click();
  for (let i = 0; i < phones.length; i++) await expect.poll(() => count(phones[i])).toBeGreaterThan(r1[i]);
  await noLeaks();

  // Accusation: 4 for Ginger, 2 for Holly.
  await tv.getByRole('button', { name: 'Time to accuse' }).click();
  for (let i = 0; i < phones.length; i++) {
    await phones[i].getByRole('radio', { name: i < 4 ? /Ginger Snap/ : /Holly Lightfoot/ }).click();
  }
  await expect(tv.getByText('6 of 6 voted')).toBeVisible({ timeout: 10_000 });
  await noLeaks();
  await tv.getByRole('button', { name: 'Close the vote' }).click();

  await expect(killer.getByRole('heading', { name: 'Caught!' })).toBeVisible({ timeout: 10_000 });
  await tv.getByRole('button', { name: 'Read the verdict' }).click();
  await tv.getByRole('button', { name: 'Unmask' }).click();
  await expect(tv.locator('.mm-unmask')).toContainText('The killer was Ginger Snap');

  await tv.getByRole('button', { name: 'Award time' }).click();
  await phones[0].getByRole('radiogroup', { name: 'Best Performance' }).getByRole('radio').first().click();
  await phones[1].getByRole('radiogroup', { name: 'Best Dressed' }).getByRole('radio').first().click();
  await tv.getByRole('button', { name: 'Show the awards' }).click();
  const end = tv.locator('.overlay');
  for (const a of ['Sharpest Detective', 'Best Performance', 'Best Dressed']) await expect(end).toContainText(a);

  // Nothing private ever crossed the shared channel in the clear.
  // (The spy hears the same-browser transport, which the built-in test server uses; skip it against a Supabase server.)
  const heard = (await spy.evaluate(() => (window as unknown as { heard: string[] }).heard)).join('\n');
  if (!process.env.E2E_BASE_URL) expect(heard.length).toBeGreaterThan(1000);
  expect(heard).not.toContain('"killer":true');
  for (const sec of secrets) expect(heard).not.toContain(sec.slice(0, 40));
});

test('Murder at the North Pole: locked TV shows the spoiler-free demo', async ({ page: tv }) => {
  await fresh(tv);
  await tv.goto('/play/murder-mystery');
  await tv.getByRole('button', { name: 'Start the party' }).click();
  await expect(tv.getByText('Tinsel Malone is dead.')).toBeVisible();
  await tv.getByRole('button', { name: 'Next', exact: true }).click();
  await tv.getByRole('button', { name: 'Open Exhibit A' }).click();
  await expect(tv.locator('.mm-exhibit.open')).toContainText('The Silver Bell Mug');
  for (let i = 0; i < 3; i++) await tv.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(tv.getByRole('link', { name: 'Get it on Etsy' })).toHaveAttribute('href', /etsy\.com/);
  expect((await tv.locator('body').innerText()).toLowerCase()).not.toContain('killer');
  const api = await tv.request.get('/api/mystery/story');
  expect(api.status()).toBe(403);
});

test('Murder at the North Pole: the Party Box code does not unlock it', async ({ page: tv }) => {
  await fresh(tv);
  await tv.goto('/r/PBOX-2026');
  await expect(tv.locator('.notice.yes')).toContainText('sold separately');
  await tv.goto('/play/murder-mystery');
  await tv.getByRole('button', { name: 'Start the party' }).click();
  await expect(tv.getByText('Tinsel Malone is dead.')).toBeVisible();
  await expect(tv.locator('.mm-bigjoin')).toHaveCount(0);
  expect((await tv.request.get('/api/mystery/story')).status()).toBe(403);
  // …while the Party Box still opens the other games.
  await tv.goto('/play/secret-mission');
  await expect(tv.locator('.demo-chip')).toHaveCount(0);
});
