// 1・2年生の、ことばだけの単元（ひらがなで出す）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {expand} from '../js/subjects/english/content.js';
import {ready, fb, next, fits, openUnit, YOUNG, UNITS} from './helpers.js';

const read = id => JSON.parse(fs.readFileSync(`content/english/${id}.json`, 'utf8')).words;
const hear = async page => { await page.locator('#q').getByRole('button', {name: '聞く', exact: true}).click(); return page.evaluate(() => window.spoken.at(-1)); };
const choice = (page, label) => page.locator('.choices button').getByText(label, {exact: true});
const loaded = (page, sel) => expect.poll(() => page.locator(sel).evaluateAll(xs => xs.length > 0 && xs.every(i => i.complete && i.naturalWidth > 0))).toBe(true);
const KANJI = /\p{Script=Han}/u;

test('教材：日本語に漢字がなく、絵・なかま・英語の例文は上の学年と同じ。3年生からの文は変わらない', () => {
  const upper = UNITS.flatMap(([, id]) => read(id));
  for (const [id, , count] of YOUNG) {
    const words = read(id); expect(words).toHaveLength(count);
    for (const w of words) {
      expect(w.ja + w.exJa, w.en).not.toMatch(KANJI);
      const same = upper.filter(x => x.conceptId === w.conceptId); expect(same.length, w.en).toBeGreaterThan(0);
      for (const k of ['en', 'image', 'theme', 'ex']) expect(w[k], w.en).toBe(same[0][k]);
    }
  }
  const text = grade => { const q = expand({unitId: 'u', grade, modeIds: ['listening']}, {words: [{conceptId: 'a', en: 'red', ja: 'x'}, {conceptId: 'b', en: 'blue', ja: 'y'}]})[0]; return [q.prompt, q.explanationJa]; };
  for (const g of [1, 2]) expect(text(g)).toEqual(['きこえた ことばは どれかな', 'red は「x」だよ。']);
  for (const g of [3, 6]) expect(text(g)).toEqual(['聞こえた ことばは どれかな', 'red は「x」という意味だよ。']);
});

YOUNG.forEach(([id, title, count]) => test(`「${title}」：カード・リスニング・図鑑がひらがなで、最後までできる`, async ({page}) => {
  const log = await ready(page), words = read(id), begin = async mode => { await openUnit(page, id); await page.locator(`button[data-mode=${mode}]`).click(); };
  await begin('flashcards'); await expect(page.locator('#unit')).toHaveText(title);
  for (let i = 1; i <= count; i++) {
    await expect(page.locator('#pos')).toHaveText(`${i} / ${count}`); const en = await page.locator('.word').textContent(); await page.locator('[data-flip]').click();
    await expect(page.locator('#q .big')).toHaveText(words.find(w => w.en === en).ja); await loaded(page, '#q .pic'); await fits(page); await page.getByRole('button', {name: '覚えた'}).click();
  }
  await begin('listening'); const seen = new Set();
  for (const n of [5, count - 5]) { // 5問ずつで、残りは次の回に出る
    for (let i = 1; i <= n; i++) {
      await expect(page.locator('#pos')).toHaveText(`${i} / ${n}`); await expect(page.locator('.ask')).toHaveText('きこえた ことばは どれかな'); await expect(page.locator('.choices .pic')).toHaveCount(4); await loaded(page, '.choices .pic');
      const en = await hear(page), ok = words.find(x => x.en === en); seen.add(en); await fits(page);
      await choice(page, ok.ja).click(); await expect(fb(page)).toContainText(`${en} は「${ok.ja}」だよ。`); await fits(page); await next(page);
    }
    await expect(page.locator('.score')).toHaveText(`${n} / ${n}`);
    if (n === 5) await page.getByRole('button', {name: 'つづきを やる', exact: true}).click();
  }
  expect(seen.size).toBe(count);
  await openUnit(page, id); for (const m of ['spelling', 'sentence-order', 'dialogue', ...(id === 'en-g1-animals' ? [] : ['pronunciation'])]) await expect(page.locator(`div[data-mode=${m}]`)).toContainText('いまの はんいには ありません');
  if (id === 'en-g1-animals') { await page.locator('button[data-mode=pronunciation]').click(); await expect(page.locator('#pos')).toHaveText('1 / 5'); await fits(page); }
  expect(log).toEqual({errors: [], outside: []});
}));

// 学年を変えて、ことばを1つまちがえた次の日にする
const missDog = async (page, grade) => {
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00')); await ready(page);
  await page.evaluate(async grade => {
    const P = await import('/js/core/profiles.js'), R = await import('/js/core/records.js'), {loadSubject} = await import('/js/subjects/index.js'), kid = P.current();
    await P.updateProfile(kid.profileId, {name: kid.displayName, grade});
    const subject = await loadSubject('english'), item = (await subject.getQuestions(await subject.getUnit('en-g1-animals'))).find(q => q.modeId === 'listening' && q.en === 'dog');
    const s = await R.startSession({profileId: kid.profileId, subjectId: 'english', unitId: 'en-g1-animals', modeId: 'listening', contentVersion: '1'});
    await R.saveAttempt(s, {index: 0, attemptNo: 0, item, result: 'incorrect', hintUsed: false}); await R.endSession(s.sessionId, 'quit');
  }, grade);
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00')); await page.locator('#homeBtn').click(); await page.locator('[data-go=english]').click();
  await expect(page.locator('[data-mode=review]')).toContainText('1もん');
};

test('1年生の復習は、3年生にも同じことばがあっても、ひらがなの問題が出る。図鑑もひらがな', async ({page}) => {
  await missDog(page, 1); await expect(page.locator('#range')).toContainText('1年生（5単元）');
  await page.locator('[data-mode=review]').click(); await expect(page.locator('#unit')).toHaveText('どうぶつ'); await expect(page.locator('.ask')).toHaveText('きこえた ことばは どれかな');
  await hear(page); await choice(page, 'いぬ').click(); await next(page); await expect(page.locator('.score')).toHaveText('1 / 1');
  await page.getByRole('button', {name: 'メニューへ'}).click(); await expect(page.locator('[data-mode=collection]')).toContainText('1 / 28'); await page.locator('[data-mode=collection]').click();
  await expect(page.locator('.zukan button')).toContainText('いぬ'); await page.locator('.zukan button').click(); await expect(page.locator('dialog')).toContainText('わたしは いぬが すきです。');
});

test('3年生からの復習は、今までどおり、同じことばの別の問題が先に出る', async ({page}) => {
  await missDog(page, 3); await page.locator('[data-mode=review]').click(); await expect(page.locator('#unit')).not.toHaveText('どうぶつ'); await expect(page.locator('.ask')).toHaveText('聞こえた ことばは どれかな');
});
