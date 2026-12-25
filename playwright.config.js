import {defineConfig, devices} from '@playwright/test';

// webkit は Safari と同じ系統のエンジン。ただし実機の Safari とは別物なので、実機の確認の代わりにはしない
export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  fullyParallel: true,
  use: {baseURL: 'http://localhost:4174'},
  webServer: {command: 'node tests/serve.mjs', port: 4174, reuseExistingServer: true},
  projects: [
    {name: 'chromium', use: {...devices['Desktop Chrome']}},
    {name: 'ipad', testIgnore: ['rules.spec.js', 'kanji-judge.spec.js'], use: {...devices['iPad (gen 7)']}},
    {name: 'iphone', testIgnore: ['rules.spec.js', 'kanji-judge.spec.js'], use: {...devices['iPhone SE']}},
  ],
});
