// 本物の録音の仕組みで、録音して聞き返せるか（パソコンのブラウザに、仮のマイクをつないで確かめる）
import {test, expect} from '@playwright/test';
import {ready, start} from './helpers.js';

test.use({launchOptions: {args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']}});
test('発音：本物の録音の仕組みで、録音して聞き返せる', async ({page}, info) => {
  test.skip(info.project.name !== 'chromium', '仮のマイクが使えるのはパソコンのブラウザだけ');
  const log = await ready(page); await start(page, 'pronunciation');
  await page.locator('[data-rec]').click(); await expect(page.locator('[data-state]')).toContainText('録音中 2秒'); await page.locator('[data-rec]').click();
  await expect(page.locator('[data-state]')).toContainText('とれたよ'); await page.locator('[data-play]').click(); await expect(page.locator('[data-state]')).toContainText('じぶんの声');
  await expect(page.locator('[data-state]')).toContainText('とれたよ', {timeout: 8000}); // 最後まで鳴ると戻る
  expect(log).toEqual({errors: [], outside: []});
});
