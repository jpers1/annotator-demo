/**
 * Playwright configuration (WO-02 A2) — Chromium smoke test only.
 *
 * Discovery is kept separate from Vitest: Vitest picks up
 * the Vitest glob (see vite.config.ts `test.include`); Playwright picks up `e2e/`.
 * Tests run against the real Vite DEV server: the fixture entry point is
 * DEV-build only (Vite `import.meta.env` DEV flag plus the `?fixture=1`
 * query param, see src/editor/fixtureImage.ts), so this is browser
 * verification of the actual fixture route, not a build preview.
 */
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  timeout: 60_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: 'pipe',
  },
});
