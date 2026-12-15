import { defineConfig, devices } from '@playwright/test';

const port = 4179;

export default defineConfig({
  testDir: './e2e',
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
    // The package as published, used by an app built with React in production mode.
    command:
      'npm run build && npx vite build --config e2e/app/vite.config.ts && npx vite preview --config e2e/app/vite.config.ts',
    url: `http://localhost:${port}`,
  },
});
