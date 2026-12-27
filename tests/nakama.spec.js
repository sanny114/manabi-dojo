// 仲間（キャラクター）：全教科のスタンプと正解の合計で増える。漢字と合わせたときの確認は kanji.spec.js
import {test, expect} from '@playwright/test';
import {ready, switchTo, showSample, playQuiz, addCorrect, fits} from './helpers.js';

const mas = page => page.locator('#nakamaBtn');

test('ホームに仲間がいて、押すと一覧が出る。2日目のスタンプで仲間がふえ、結果とホームで知らせる。きょうだいには関係しない', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-29T10:00:00')); const log = await ready(page);
  await page.locator('#homeBtn').click(); await expect(mas(page)).toContainText('ふでまる'); await expect(mas(page)).toContainText('なかま 1 / 10'); await expect(page.locator('.bubble')).toContainText('きょうの スタンプを もらおう！');
  await expect.poll(() => mas(page).locator('img').evaluate(i => i.complete && i.naturalWidth > 100)).toBe(true); await fits(page);
  await mas(page).click(); await expect(page.locator('.chr')).toHaveCount(10); await expect(page.locator('.chr .lock')).toHaveCount(9); await fits(page);
  await expect(page.locator('[data-c=usa]')).toContainText('？？？'); await expect(page.locator('[data-c=usa]')).toContainText('0 / 2'); await expect(page.locator('[data-c=kira]')).toContainText('ぜんぶ書く');
  await page.locator('#back').click(); await showSample(page); await playQuiz(page); await expect(page.locator('.joined')).toHaveCount(0);
  await page.locator('#homeBtn').click(); await expect(page.locator('.bubble')).toContainText('きょうも よく がんばってるね！');
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00')); await playQuiz(page);
  await expect(page.locator('.joined')).toHaveCount(1); await expect(page.locator('.joined')).toContainText('すずぴょん'); await fits(page);
  expect((await page.locator('.joined span').boundingBox()).height).toBeLessThan(45); // 名前が途中で折り返さない
  await page.reload(); await expect(page.locator('.joined')).toContainText('すずぴょん'); // 結果を読み込み直しても、同じ知らせが出る
  await page.locator('#homeBtn').click(); await expect(mas(page)).toContainText('すずぴょん'); await expect(page.locator('.bubble')).toContainText('なかまが ふえたよ！');
  await mas(page).click(); await expect(page.locator('h2')).toHaveText('なかま 2 / 10'); await expect(page.locator('[data-c=tori]')).toContainText('2 / 5'); await expect(page.locator('[data-c=neko]')).toContainText('10 / 30');
  await page.locator('#homeBtn').click(); await switchTo(page, 'テストB'); await expect(mas(page)).toContainText('なかま 1 / 10');
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00')); await switchTo(page, 'テストA'); await expect(mas(page)).toContainText('すずぴょん'); await expect(page.locator('.bubble')).not.toContainText('ふえた'); // 知らせるのは、その日だけ
  expect(log).toEqual({errors: [], outside: []});
});

test('正解がふえると仲間がふえる。いちばん新しい仲間がホームに出て、まとめてふえたら名前を全部出す', async ({page}) => {
  await ready(page); await addCorrect(page, 29); await page.locator('#homeBtn').click(); await expect(mas(page)).toContainText('なかま 1 / 10');
  await addCorrect(page, 1); await page.reload(); await expect(mas(page)).toContainText('もじにゃん'); await expect(page.locator('.bubble')).toContainText('正解30こ、すごいにゃ');
  await addCorrect(page, 270); await page.reload(); await expect(mas(page)).toContainText('くもじい'); await expect(mas(page)).toContainText('なかま 4 / 10'); await expect(page.locator('.bubble')).toContainText('もじにゃん・はなっぴ・くもじい'); await fits(page);
});

test('ホーム以外の画面を読み込み直しても、「きりかえ」が消えない', async ({page}) => {
  await ready(page); await page.locator('#homeBtn').click(); await page.locator('[data-go=english]').click(); await expect(page.locator('#range')).toBeVisible();
  await page.reload(); await expect(page.locator('#whoBtn')).toContainText('テストA'); await switchTo(page, 'テストB');
});
