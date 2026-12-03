import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests: a TV host plus two phones in one browser context.
 * Rooms use the same-browser BroadcastChannel transport (TT_LOCAL_ROOMS=1, no Supabase needed).
 * Set E2E_BASE_URL to test a server that is already running (e.g. `next dev`).
 */
const PORT = Number(process.env.E2E_PORT ?? 3210);
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: external ?? `http://localhost:${PORT}`,
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    trace: 'off',
  },
  webServer: external ? undefined : {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: { TT_LOCAL_ROOMS: '1', NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_ANON_KEY: '' },
  },
});
