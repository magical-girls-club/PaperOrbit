import { defineConfig, devices } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function findBrowserConfig() {
  const cacheDir = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(cacheDir)) {
    const entries = readdirSync(cacheDir);
    const hasFullChromium = entries.some(name => name.startsWith('chromium-') && existsSync(join(cacheDir, name, 'chrome-linux64', 'chrome')));
    if (hasFullChromium) return { channel: 'chromium' };
    const shellDir = entries.find(name => name.startsWith('chromium_headless_shell-') && existsSync(join(cacheDir, name, 'chrome-headless-shell-linux64', 'chrome-headless-shell')));
    if (shellDir) {
      return { launchOptions: { executablePath: join(cacheDir, shellDir, 'chrome-headless-shell-linux64', 'chrome-headless-shell') } };
    }
  }
  return { channel: 'chromium' };
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    ...findBrowserConfig(),
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1080 } } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'npm run dev -- --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
  },
});
