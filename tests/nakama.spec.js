// 仲間（キャラクター）：全教科のスタンプと正解の合計で増える。漢字と合わせたときの確認は kanji.spec.js
import {test, expect} from '@playwright/test';
import {ready, switchTo, showSample, playQuiz, addCorrect, fits, startAt} from './helpers.js';
import {CH, inSeason} from '../kanji/js/characters.js';

const mas = page => page.locator('#nakamaBtn');

test('ホームに仲間がいて、押すと一覧が出る。2日目のスタンプで仲間がふえ、結果とホームで知らせる。きょうだいには関係しない', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-29T10:00:00')); const log = await ready(page);
  await page.locator('#homeBtn').click(); await expect(mas(page)).toContainText('ふでまる'); await expect(mas(page)).toContainText(`なかま 1 / ${CH.length}`); await expect(page.locator('.bubble')).toContainText('きょうの スタンプを もらおう！');
  await expect.poll(() => mas(page).locator('img').evaluate(i => i.complete && i.naturalWidth > 100)).toBe(true); await fits(page);
  await mas(page).click(); await expect(page.locator('.chr')).toHaveCount(CH.length); await expect(page.locator('.chr .lock')).toHaveCount(CH.length - 1); await fits(page);
  await expect(page.locator('[data-c=usa]')).toContainText('？？？'); await expect(page.locator('[data-c=usa]')).toContainText('0 / 2'); await expect(page.locator('[data-c=kira]')).toContainText('ぜんぶ書く');
  await page.locator('#back').click(); await showSample(page); await playQuiz(page); await expect(page.locator('.joined')).toHaveCount(0);
  await page.locator('#homeBtn').click(); await expect(page.locator('.bubble')).toContainText('きょうも よく がんばってるね！');
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00')); await playQuiz(page);
  await expect(page.locator('.joined')).toHaveCount(1); await expect(page.locator('.joined')).toContainText('すずぴょん'); await fits(page);
  expect((await page.locator('.joined span').boundingBox()).height).toBeLessThan(45); // 名前が途中で折り返さない
  await page.reload(); await expect(page.locator('.joined')).toContainText('すずぴょん'); // 結果を読み込み直しても、同じ知らせが出る
  await page.locator('#homeBtn').click(); await expect(mas(page)).toContainText('すずぴょん'); await expect(page.locator('.bubble')).toContainText('なかまが ふえたよ！');
  await mas(page).click(); await expect(page.locator('h2')).toHaveText(`なかま 2 / ${CH.length}`); await expect(page.locator('[data-c=tori]')).toContainText('2 / 5'); await expect(page.locator('[data-c=neko]')).toContainText('10 / 30');
  await page.locator('#homeBtn').click(); await switchTo(page, 'テストB'); await expect(mas(page)).toContainText(`なかま 1 / ${CH.length}`);
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00')); await switchTo(page, 'テストA'); await expect(mas(page)).toContainText('すずぴょん'); await expect(page.locator('.bubble')).not.toContainText('ふえた'); // 知らせるのは、その日だけ
  expect(log).toEqual({errors: [], outside: []});
});

test('正解がふえると仲間がふえる。いちばん新しい仲間がホームに出て、まとめてふえたら名前を全部出す', async ({page}) => {
  await startAt(page); await ready(page); await addCorrect(page, 29); await page.locator('#homeBtn').click(); await expect(mas(page)).toContainText(`なかま 1 / ${CH.length}`);
  await addCorrect(page, 1); await page.reload(); await expect(mas(page)).toContainText('もじにゃん'); await expect(page.locator('.bubble')).toContainText('正解30こ、すごいにゃ');
  await addCorrect(page, 270); await page.reload(); await expect(mas(page)).toContainText('くもじい'); await expect(mas(page)).toContainText(`なかま 4 / ${CH.length}`); await expect(page.locator('.bubble')).toContainText('もじにゃん・はなっぴ・くもじい'); await fits(page);
});

test('ホーム以外の画面を読み込み直しても、「きりかえ」が消えない', async ({page}) => {
  await ready(page); await page.locator('#homeBtn').click(); await page.locator('[data-go=english]').click(); await expect(page.locator('#range')).toBeVisible();
  await page.reload(); await expect(page.locator('#whoBtn')).toContainText('テストA'); await switchTo(page, 'テストB');
});

test('スタンプ30こで「こつかめ」、正解500問で「ほーはかせ」が仲間になる', async ({page}) => {
  await startAt(page); await ready(page); await addCorrect(page, 499); await page.locator('#homeBtn').click(); await mas(page).click();
  await expect(page.locator('[data-c=fuku]')).toContainText('？？？'); await expect(page.locator('[data-c=fuku]')).toContainText('499 / 500'); await expect(page.locator('[data-c=kame]')).toContainText('1 / 30');
  await expect.poll(() => page.locator('.chr img').evaluateAll(a => a.every(i => i.complete && i.naturalWidth === 512))).toBe(true); // 絵が全員分ある
  await page.locator('#back').click(); await addCorrect(page, 1); await page.reload(); await expect(mas(page)).toContainText('ほーはかせ'); await expect(page.locator('.bubble')).toContainText('ほーはかせ');
  await page.evaluate(async () => { // 前の日までに、30日分のスタンプ
    const {tx, wait} = await import('/js/core/db.js'), {current} = await import('/js/core/profiles.js'), profileId = current().profileId;
    await tx(['sessions'], 'readwrite', async t => { for (let d = 1; d <= 30; d++) { const at = new Date(Date.now() - d * 864e5).toISOString(); await wait(t.objectStore('sessions').add({sessionId: crypto.randomUUID(), profileId, subjectId: 'english', unitId: 'all', modeId: 'spelling', contentVersion: 'mix', startedAt: at, endedAt: at, status: 'done'})); } });
  });
  await page.reload(); await expect(mas(page)).toContainText('こつかめ'); await fits(page);
  await mas(page).click(); for (const [id, name] of [['kame', 'こつかめ'], ['fuku', 'ほーはかせ']]) { await expect(page.locator(`[data-c=${id}]`)).toContainText(name); await expect(page.locator(`[data-c=${id}] .lock`)).toHaveCount(0); } await fits(page);
});

test('お正月の仲間「もこもち」：1月1日〜15日にスタンプをもらうと仲間になり、そのあともずっといる。会えなかった子は、次の年にまた会える', async ({page}) => {
  const c = CH.find(x => x.id === 'mochi'), at = d => page.clock.setFixedTime(new Date(`${d}T10:00:00`)), mochi = page.locator('[data-c=mochi]'), list = async () => { await page.locator('#homeBtn').click(); await mas(page).click(); await expect(mochi).toBeVisible(); };
  expect(['2026-12-31', '2027-01-01', '2027-01-15', '2027-01-16', '2028-01-08', '2027-10-01'].filter(d => inSeason(c, d))).toEqual(['2027-01-01', '2027-01-15', '2028-01-08']);
  await at('2026-12-31'); await ready(page); await playQuiz(page); await expect(page.locator('.joined')).toHaveCount(0); // 期間の前のスタンプでは、仲間にならない
  await list(); await expect(mochi).toHaveText('？？？1月に 会えるよ'); await expect(mochi.locator('.lock')).toHaveCount(1); await fits(page);
  await at('2027-01-01'); await list(); await expect(mochi).toHaveText('？？？1月15日までにスタンプ 1こ'); await fits(page);
  await playQuiz(page); await expect(page.locator('.joined', {hasText: 'もこもち'})).toContainText('あけまして おめでとうメェ'); await fits(page);
  await page.locator('#homeBtn').click(); await expect(mas(page)).toContainText('もこもち'); await expect(page.locator('.bubble')).toContainText('もこもち');
  await at('2027-02-10'); await list(); await expect(mochi).toHaveText('もこもち1月の なかま'); await expect(mochi.locator('.lock')).toHaveCount(0);
  await switchTo(page, 'テストB'); await playQuiz(page); await list(); await expect(mochi).toHaveText('？？？1月に 会えるよ');
  await at('2028-01-15'); await playQuiz(page); await expect(page.locator('.joined', {hasText: 'もこもち'})).toHaveCount(1);
});
