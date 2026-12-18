import { defineConfig, devices } from '@playwright/test';

const port = 4180;
// `npm run test:perf` runs the speed checks on 100 MB files, one at a time; `npm run test:browser` runs the quick ones.
const perf = Boolean(process.env.HOOKLINK_PERF);

export default defineConfig({
  testDir: './e2e',
  testMatch: perf ? /\.perf\.ts$/ : /\.spec\.ts$/,
  fullyParallel: !perf,
  workers: perf ? 1 : undefined,
  timeout: perf ? 240_000 : 30_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  // A trace takes screenshots as it goes, which makes WebKit drop frames: not while timing them.
  use: { baseURL: `http://localhost:${port}`, trace: perf ? 'off' : 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    // The packages as published: the core and this one are built, and an app is built against them.
    command:
      '(cd ../react-hooklink && npm run build) && (cd ../react-hooklink-data && npm run build) && npm run build && npx vite build --config e2e/app/vite.config.ts && npx vite preview --config e2e/app/vite.config.ts',
    url: `http://localhost:${port}`,
    timeout: 120_000,
  },
});
