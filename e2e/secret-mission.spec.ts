import { test, expect, type Page } from '@playwright/test';

const NAMES = ['Ava', 'Ben', 'Cleo', 'Dev', 'Eli', 'Fay'];

/** How long the TV leaderboard takes to show `pts` for an agent after `act` runs on a phone. */
async function timeToBoard(tv: Page, codename: string, pts: number, act: () => Promise<void>): Promise<number> {
  const row = tv.locator('.sm-board li', { hasText: codename }).locator('.pts');
  const t0 = Date.now();
  await act();
  await expect(row).toHaveText(String(pts), { timeout: 5_000 });
  return Date.now() - t0;
}

test('Secret Mission: TV + 6 phones, missions, skips, catches, debrief', async ({ page: tv, context }) => {
  test.setTimeout(180_000);
  await tv.goto('/play/secret-mission');
  await tv.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  // The printed code unlocks the full game (the free demo stops after 6 missions).
  await tv.goto('/r/MISS-4R8N');
  await expect(tv).toHaveURL(/\/play\/secret-mission/);
  await tv.getByRole('button', { name: 'Start the party' }).click();

  // The lobby shows a big join QR and the room code right away.
  const codeEl = tv.locator('.sm-brief .room-code');
  await expect(codeEl).toHaveText(/^[A-Z]{4}$/, { timeout: 20_000 });
  await expect(tv.locator('.sm-brief .qr svg')).toBeVisible();
  const code = (await codeEl.textContent())!.trim();

  const phones: Page[] = [];
  for (const n of NAMES) {
    const p = await context.newPage();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(`/join/${code}`);
    await p.locator('#pname').fill(n);
    await p.getByRole('button', { name: 'Join the party' }).click();
    phones.push(p);
  }
  await expect(tv.getByRole('heading', { name: '6 agents on file' })).toBeVisible({ timeout: 20_000 });

  // Every phone gets its own codename.
  const codenames: string[] = [];
  for (const p of phones) {
    await expect(p.locator('.sm-agent-chip b')).toHaveText(/^Agent /, { timeout: 20_000 });
    codenames.push((await p.locator('.sm-agent-chip b').textContent())!.trim());
  }
  expect(new Set(codenames).size).toBe(6);

  // Kids mode: Say it + Do it only.
  await tv.getByRole('button', { name: /Kids mode/ }).click();
  await expect(tv.getByRole('button', { name: /Sneaky/ })).toHaveAttribute('aria-pressed', 'false');
  await tv.getByRole('button', { name: 'Start the missions' }).click();

  // Private missions on every phone, never on the TV.
  const missions: string[] = [];
  for (const p of phones) {
    await expect(p.locator('.sm-mission')).not.toHaveText(/Waiting/, { timeout: 15_000 });
    await expect(p.locator('.sm-mission-card .sm-label')).toHaveText(/Say it|Do it/);
    missions.push((await p.locator('.sm-mission').textContent())!.trim());
  }
  expect(new Set(missions).size).toBe(6);
  const tvText = await tv.locator('body').innerText();
  for (const m of missions) expect(tvText).not.toContain(m);

  // Done (+2): the TV leaderboard updates within a second, with a stamp toast.
  const ms = await timeToBoard(tv, codenames[0], 2, () => phones[0].getByRole('button', { name: 'Done! +2' }).click());
  console.log(`leaderboard updated ${ms} ms after Done`);
  expect(ms).toBeLessThan(1000);
  await expect(tv.locator('.sm-toast')).toContainText('Mission complete!');
  await expect(phones[0].locator('.sm-mission')).not.toHaveText(missions[0]);

  // Skip: two per player.
  const skip = phones[1].getByRole('button', { name: /Skip/ });
  await skip.click();
  await expect(skip).toContainText('1 left');
  await skip.click();
  await expect(skip).toContainText('0 left');
  await expect(skip).toBeDisabled();

  // Catch an agent, right guess: catcher +1, the accused gets a new mission.
  const accuse = async (by: Page, targetName: string, guess: string) => {
    await by.getByRole('button', { name: 'Catch an agent' }).click();
    await by.getByRole('button', { name: new RegExp(`^${targetName}`) }).click();
    await by.locator('#sm-guess').fill(guess);
    await by.getByRole('button', { name: 'Send accusation' }).click();
  };
  const before = (await phones[3].locator('.sm-mission').textContent())!.trim();
  await accuse(phones[2], NAMES[3], before.slice(0, 30));
  await expect(phones[2].locator('.sm-pending')).toBeVisible();
  const alert = phones[3].getByRole('alertdialog');
  await expect(alert).toContainText(`${codenames[2]} thinks your mission is`);
  const catchMs = await timeToBoard(tv, codenames[2], 1, () => alert.getByRole('button', { name: 'Yes, busted' }).click());
  console.log(`leaderboard updated ${catchMs} ms after a catch`);
  await expect(tv.locator('.sm-toast')).toContainText('Busted!');
  await expect(phones[3].locator('.sm-banner')).toContainText('Busted');
  await expect(phones[3].locator('.sm-mission')).not.toHaveText(before);

  // Wrong guess: catcher −1.
  await accuse(phones[4], NAMES[5], 'definitely humming carols');
  await phones[5].getByRole('alertdialog').getByRole('button', { name: 'No, wrong!' }).click();
  await expect(tv.locator('.sm-board li', { hasText: codenames[4] }).locator('.pts')).toHaveText('-1');
  await expect(phones[4].locator('.sm-banner')).toContainText('Wrong guess');

  // All six phones tap Done at once: every score lands on the TV.
  const t0 = Date.now();
  await Promise.all(phones.map((p) => p.getByRole('button', { name: 'Done! +2' }).click()));
  const expected = [4, 2, 3, 2, 1, 2];
  for (let i = 0; i < 6; i++) await expect(tv.locator('.sm-board li', { hasText: codenames[i] }).locator('.pts')).toHaveText(String(expected[i]));
  console.log(`6 simultaneous Done taps on the TV after ${Date.now() - t0} ms`);
  await expect(tv.locator('.sm-stats')).toContainText('7');

  // Debrief: one file per completed mission, then awards.
  await tv.getByRole('button', { name: 'End & debrief' }).click();
  await expect(tv.getByText('7 missions pulled off tonight')).toBeVisible();
  await expect(phones[0].getByText('Missions over!')).toBeVisible();
  await tv.getByRole('button', { name: 'Next file' }).click();
  await expect(tv.locator('.sm-case')).toContainText(codenames[0]);
  await expect(tv.locator('.sm-case .sm-mission')).toHaveText(`“${missions[0]}”`);
  for (let i = 0; i < 6; i++) await tv.getByRole('button', { name: /Next file|Show the awards/ }).click();
  await tv.getByRole('button', { name: 'Show the awards' }).click();
  const end = tv.locator('.overlay', { hasText: 'Case closed' });
  await expect(end).toContainText('Top Agent');
  await expect(end.locator('.sm-award', { hasText: 'Top Agent' })).toContainText(codenames[0]);
  await expect(end.locator('.sm-award', { hasText: 'Eagle Eye' })).toContainText(codenames[2]);
  await expect(end.locator('.sm-award', { hasText: 'Busted!' })).toContainText(codenames[3]);
});
