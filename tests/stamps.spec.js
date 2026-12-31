// スタンプのカレンダー：いつもらったか、何の教科をやったか。子どもも記録も、すべて架空
import {test, expect} from '@playwright/test';
import {ready, switchTo, startQuiz, right, dump, startAt} from './helpers.js';

// 記録を直接足す。days：[[日付, 教科, モード, とちゅうでやめたか]]
const add = (page, days) => page.evaluate(async days => {
  const {tx, wait} = await import('/js/core/db.js'), {current} = await import('/js/core/profiles.js'), profileId = current().profileId;
  await tx(['sessions', 'attempts'], 'readwrite', async t => {
    for (const [date, subjectId, modeId, quit] of days) {
      const sessionId = crypto.randomUUID(), at = new Date(`${date}T10:00:00`).toISOString(), base = {sessionId, profileId, subjectId, unitId: 'u', modeId, contentVersion: '1'};
      await wait(t.objectStore('sessions').add({...base, startedAt: at, endedAt: at, status: quit ? 'quit' : 'done'}));
      await wait(t.objectStore('attempts').add({...base, attemptId: `${sessionId}:0:0`, questionId: 'q', conceptId: 'c', skill: 's', result: 'correct', first: true, hintUsed: false, occurredAt: at, localDate: date}));
    }
  });
}, days);
const openCal = async page => { await page.locator('#homeBtn').click(); await page.locator('#stampBtn').click(); await expect(page.locator('.cal')).toBeVisible(); };
const day = (page, d) => page.locator(`[data-date="${d}"]`);
// 横にはみ出さない。印とマスも、はみ出さない
const fits = async page => expect(await page.evaluate(() => ({over: document.documentElement.scrollWidth - innerWidth, out: [...document.querySelectorAll('.cal .d')].filter(d => [...d.querySelectorAll('.mark,u b')].some(m => m.getBoundingClientRect().right > d.getBoundingClientRect().right + .5 || m.getBoundingClientRect().left < d.getBoundingClientRect().left - .5)).length}))).toEqual({over: 0, out: 0});

test('カレンダー：ホームのスタンプから開き、もらった日・教科・やったことが出る。前の月も見られる', async ({page}) => {
  await page.clock.setFixedTime(new Date('2027-01-05T10:00:00')); const log = await ready(page);
  await openCal(page); await expect(page.locator('h2')).toHaveText('1月'); await expect(page.locator('[data-date]')).toHaveCount(0); await expect(page.locator('.day')).toContainText('1問 こたえると'); await expect(page.locator('[data-move]:enabled')).toHaveCount(0);
  await add(page, [['2026-11-30', 'english', 'spelling'], ['2027-01-02', 'english', 'listening', true], ['2027-01-03', 'english', 'review'], ['2027-01-03', 'english', 'listening'], ['2027-01-03', 'sample', 'choice']]);
  await openCal(page); await expect(page.locator('#monthCount')).toHaveText('2こ'); await expect(page.locator('.calbox')).toContainText('ぜんぶで 3こ');
  await expect(page.locator('.cal .d')).toHaveCount(31); await expect(page.locator('.cal s')).toHaveCount(5); // 2027年1月1日は金曜日
  await expect(day(page, '2027-01-02')).toHaveText('2★英'); await expect(day(page, '2027-01-03')).toHaveText('3★英試'); await expect(page.locator('.cal .td')).toHaveText('5'); await fits(page);
  await day(page, '2027-01-03').click(); await expect(page.locator('.day h3')).toHaveText('1月3日（日）'); await expect(page.locator('.day li').first()).toContainText('英語を やったよ'); await expect(page.locator('.day li').first()).toContainText('リスニング・復習'); await expect(page.locator('.day li').last()).toContainText('4択クイズ');
  await expect(day(page, '2027-01-03')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-move="-1"]').click(); await expect(page.locator('h2')).toHaveText('2026年 12月'); await expect(page.locator('#monthCount')).toHaveText('0こ'); await expect(page.locator('.day')).toContainText('★の日を おすと');
  await page.locator('[data-move="-1"]').click(); await expect(page.locator('h2')).toHaveText('2026年 11月'); await expect(page.locator('.cal .d')).toHaveCount(30); await expect(page.locator('[data-move="-1"]')).toBeDisabled(); // 初めてのスタンプの月まで
  await day(page, '2026-11-30').click(); await expect(page.locator('.day h3')).toHaveText('11月30日（月）'); await expect(page.locator('.day')).toContainText('スペルパズル');
  for (let i = 0; i < 2; i++) await page.locator('[data-move="1"]').click();
  await expect(page.locator('h2')).toHaveText('1月'); await expect(page.locator('[data-move="1"]')).toBeDisabled();
  await switchTo(page, 'テストB'); await openCal(page); await expect(page.locator('[data-date]')).toHaveCount(0); // きょうだいの分は出ない
  expect(log).toEqual({errors: [], outside: []});
});

test('1問でやめた日も、カレンダーに出る。見るだけでは、記録は変わらない', async ({page}) => {
  await startAt(page); await ready(page); await startQuiz(page); await right(page).click(); await expect(page.locator('#fb')).toContainText('正解');
  await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); await expect(page.locator('dialog')).toHaveCount(0);
  await expect.poll(async () => (await dump(page)).sessions[0].status).toBe('quit');
  const before = await dump(page); await openCal(page);
  await expect(page.locator('[data-date].td')).toContainText('★'); await expect(page.locator('.day')).toContainText('おためしを やったよ'); // きょうの分は、最初から出ている
  expect(await dump(page)).toEqual(before);
});

test('漢字の日も出る。3教科以上の日は、1つと残りの数にちぢめ、押すと全部出る', async ({page}) => {
  await page.clock.setFixedTime(new Date('2027-01-05T10:00:00')); await ready(page);
  await page.evaluate(async () => {
    const {setKanjiKids} = await import('/js/core/profiles.js'), {current} = await import('/js/core/profiles.js');
    await setKanjiKids({[current().profileId]: 'k1'}); localStorage.setItem('manabi-kanji-v1', JSON.stringify({kids: [], state: {k1: {days: {'2027-01-02': {c: 1, w: 0}, '2027-01-04': {c: 3, w: 1}}, correct: 4}}}));
  });
  await add(page, [['2027-01-04', 'english', 'dialogue'], ['2027-01-04', 'math', 'x']]);
  await openCal(page); await expect(day(page, '2027-01-02')).toHaveText('2★漢'); await expect(day(page, '2027-01-04')).toHaveText('4★漢+2'); await expect(page.locator('#monthCount')).toHaveText('2こ'); await fits(page);
  await day(page, '2027-01-04').click(); await expect(page.locator('.day li')).toHaveCount(3); await expect(page.locator('.day li').first()).toHaveText('漢漢字を やったよ'); await expect(page.locator('.day li').last()).toHaveText('算算数を やったよ');
});
