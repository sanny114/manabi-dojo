// 仲間（キャラクター）：全教科のスタンプと正解の合計で増える。漢字と合わせたときの確認は kanji.spec.js
import {test, expect} from '@playwright/test';
import {ready, switchTo, showSample, playQuiz, addCorrect, fits, startAt} from './helpers.js';
import {CH, inSeason, metInMonth, monthCount} from '../kanji/js/characters.js';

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

// 前の日までのスタンプを、日付で足す
const addStamps = (page, dates) => page.evaluate(async dates => {
  const {tx, wait} = await import('/js/core/db.js'), {current} = await import('/js/core/profiles.js'), profileId = current().profileId;
  await tx(['sessions'], 'readwrite', async t => { for (const d of dates) { const at = new Date(`${d}T10:00:00`).toISOString(); await wait(t.objectStore('sessions').add({sessionId: crypto.randomUUID(), profileId, subjectId: 'english', unitId: 'all', modeId: 'spelling', contentVersion: 'mix', startedAt: at, endedAt: at, status: 'done'})); } });
}, dates);
// 正解を n 問ふやす。いちばん新しい正解を写して、まとめて入れる（addCorrect で1問ずつ保存すると、数百問では時間切れになるため）
const copyCorrect = (page, n) => page.evaluate(async n => {
  const {tx, wait} = await import('/js/core/db.js');
  await tx(['attempts'], 'readwrite', async t => { const st = t.objectStore('attempts'), one = (await wait(st.getAll())).at(-1); for (let i = 0; i < n; i++) st.add({...one, attemptId: crypto.randomUUID()}); });
}, n);
const days = (ym, list) => list.map(d => `${ym}-${String(d).padStart(2, '0')}`);

test('毎月の仲間：同じ年の、その月のスタンプだけを数える', () => {
  const c = CH.find(x => x.id === 'yuki'), nine = days('2027-01', [1, 2, 4, 8, 9, 15, 20, 28, 31]);
  expect(metInMonth(c, nine)).toBe(false); expect(metInMonth(c, [...nine, '2027-01-30'])).toBe(true); // 続けた日でなくてよい
  expect(metInMonth(c, [...nine, '2026-01-30', '2027-02-01', '2026-12-31'])).toBe(false); expect(metInMonth(c, [...nine, ...days('2028-01', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])])).toBe(true);
  expect(monthCount(c, [...nine, '2026-01-30', '2027-02-01'], '2027-01-31')).toBe(9); expect(monthCount(c, nine, '2027-02-01')).toBeNull(); expect(monthCount(CH.find(x => x.id === 'usa'), nine, '2027-01-31')).toBeNull();
  const months = CH.filter(x => x.need?.[0] === 'month').map(x => x.need[1]); expect(new Set(months.map(x => x[0])).size).toBe(months.length); expect(months.every(([m, n]) => /^(0[1-9]|1[0-2])$/.test(m) && n === 10)).toBe(true);
});

test('1月の仲間「ゆきまる」：1月のスタンプ10こで仲間になり、ずっといる。とどかなかった子は、次の年にまた会える', async ({page}) => {
  const at = d => page.clock.setFixedTime(new Date(`${d}T10:00:00`)), yuki = page.locator('[data-c=yuki]'), list = async () => { await page.locator('#homeBtn').click(); await mas(page).click(); await expect(yuki).toBeVisible(); };
  await at('2027-01-20'); await ready(page); await addStamps(page, [...days('2026-12', [20, 21, 22, 23]), ...days('2027-01', [2, 3, 5, 6, 9, 10, 12, 16, 17])]);
  await list(); await expect(yuki).toHaveText('？？？1月のスタンプ 10こ9 / 10'); await expect(page.locator('[data-c=oni]')).toHaveText('？？？2月に 会えるよ'); await fits(page);
  await page.locator('#back').click();
  await playQuiz(page); await expect(page.locator('.joined', {hasText: 'ゆきまる'})).toContainText('1月に 10日も！'); await fits(page);
  await at('2027-02-01'); await list(); await expect(yuki).toHaveText('ゆきまる1月の なかま'); await expect(page.locator('[data-c=oni]')).toHaveText('？？？2月のスタンプ 10こ0 / 10');
  await switchTo(page, 'テストB'); await addStamps(page, days('2027-01', [2, 3, 5])); await list(); await expect(yuki).toHaveText('？？？1月に 会えるよ');
  await at('2028-01-03'); await list(); await expect(yuki).toHaveText('？？？1月のスタンプ 10こ0 / 10'); // 前の年の分は足さない
});

test('スタンプ50こで「ぺんたろう」、正解800問で「こんすけ」、1000問で「くじまる」が仲間になる', async ({page}) => {
  await startAt(page); await ready(page); await addCorrect(page, 1); await copyCorrect(page, 798); await addStamps(page, [...days('2025-07', [...Array(31)].map((_, i) => i + 1)), ...days('2025-08', [...Array(18)].map((_, i) => i + 1))]); await page.reload(); await page.locator('#homeBtn').click(); await mas(page).click();
  await expect(page.locator('[data-c=kitsune]')).toContainText('799 / 800'); await expect(page.locator('[data-c=kujira]')).toContainText('799 / 1000'); await expect(page.locator('[data-c=pen] .lock')).toHaveCount(0); await fits(page);
  await copyCorrect(page, 1); await page.reload(); await expect(page.locator('[data-c=kitsune]')).toContainText('こんすけ'); await expect(page.locator('[data-c=kujira] .lock')).toHaveCount(1);
  await copyCorrect(page, 200); await page.reload(); await expect(page.locator('[data-c=kujira]')).toContainText('くじまる'); await fits(page);
});
