import { defineConfig } from '@playwright/test';

/** E2E_BROWSER=webkit runs everything in the engine of the iPhone (needs `npx playwright install webkit`). */
const browserName = process.env.E2E_BROWSER === 'webkit' ? 'webkit' : 'chromium';
const port = Number(process.env.E2E_PORT ?? 4327);

export default defineConfig({
  testDir: 'e2e',
  outputDir: process.env.E2E_OUT ?? 'test-results',
  // Without a graphics card the game runs in slow motion, and some machines of the CI are three times as slow as others: what takes two minutes on most can take more than three.
  timeout: process.env.CI ? 300_000 : 90_000,
  expect: { timeout: process.env.CI ? 50_000 : 8_000 },
  fullyParallel: true,
  // There the processor draws the pictures as well: a third page would only slow down the other two.
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    browserName,
    baseURL: `http://localhost:${port}`,
    // A phone held upright is the main way to play.
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    actionTimeout: process.env.CI ? 50_000 : 8_000,
    screenshot: 'only-on-failure',
    launchOptions: browserName === 'webkit' ? {} : {
      args: process.env.CI
        ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command: `npx vite preview --port ${port} --strictPort`,
    port,
    reuseExistingServer: false,
  },
});
