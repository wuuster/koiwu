import { defineConfig, devices } from '@playwright/test';

const port = 4200;

export default defineConfig({
  testDir: './e2e',
  testMatch: /\.spec\.ts$/,
  fullyParallel: true,
  timeout: 30_000,
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: '(cd ../react-hooklink && npm run build) && (cd ../react-hooklink-data && npm run build) && (cd ../react-hooklink-ui && npm run build) && npx vite build && npx vite preview',
    url: `http://localhost:${port}`,
    timeout: 180_000,
  },
});
