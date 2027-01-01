import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  workers: 3,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4174/StitchCraft/' },
  webServer: { command: 'node tools/serve.mjs', env: { PORT: '4174' }, url: 'http://localhost:4174/StitchCraft/' },
});
