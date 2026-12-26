import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:8798';
export default defineConfig({
  webServer: {
    command: 'wrangler dev --local --persist-to .wrangler/package-tests --config ../wrangler.toml --ip 127.0.0.1 --port 8798',
    url: baseURL,
    env: { WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
  },
  use: { baseURL, channel: process.env.BROWSER_CHANNEL },
  timeout: 270_000,
  fullyParallel: true,
  workers: 2,
});
