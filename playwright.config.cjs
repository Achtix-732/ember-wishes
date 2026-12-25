const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.cjs',
  timeout: 90000,
  workers: 2, // each 3D page holds its own GPU buffers
  fullyParallel: true,
  use: { baseURL: 'http://127.0.0.1:4180', channel: process.env.CI ? undefined : 'chrome', viewport: { width: 1280, height: 720 } },
  webServer: { command: 'npm run build && npx vite preview --port 4180 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:4180', reuseExistingServer: false },
});
