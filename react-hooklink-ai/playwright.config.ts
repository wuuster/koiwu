import { defineConfig, devices } from '@playwright/test';

const port = 4220;

export default defineConfig({
  testDir: './e2e',
  testMatch: /\.spec\.ts$/,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    // The core and this package are built, and an app is built against them.
    command: '(cd ../react-hooklink && npm run build) && (cd ../react-hooklink-data && npm run build) && npm run build && npx vite build --config e2e/app/vite.config.ts && npx vite preview --config e2e/app/vite.config.ts',
    url: `http://localhost:${port}`,
    timeout: 120_000,
  },
});
