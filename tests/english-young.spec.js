// 1・2年生の、ことばだけの単元と、文のリスニングだけの「すきなもの」（ひらがなで出す）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {expand} from '../js/subjects/english/content.js';
import {choose} from '../js/subjects/english/listening.js';
import {ready, fb, next, fits, openUnit, YOUNG, UNITS} from './helpers.js';

const json = id => JSON.parse(fs.readFileSync(`content/english/${id}.json`, 'utf8')), read = id => json(id).words;
const speaks = id => json('units').units.find(u => u.unitId === id).modeIds.includes('pronunciation'); // 発音チャレンジのある単元
const hear = async page => { await page.locator('#q').getByRole('button', {name: '聞く', exact: true}).click(); return page.evaluate(() => window.spoken.at(-1)); };
const choice = (page, label) => page.locator('.choices button').getByText(label, {exact: true});
const loaded = (page, sel) => expect.poll(() => page.locator(sel).evaluateAll(xs => xs.length > 0 && xs.every(i => i.complete && i.naturalWidth > 0))).toBe(true);
const KANJI = /\p{Script=Han}/u;

// 図鑑のなかまを、上の学年と変えたことば。同じなかまが4語だけだと、リスニングの選択肢がいつも同じになるため
const MOVED = {'thank you': 'あいさつ', sorry: 'あいさつ', swim: 'うごき', dance: 'うごき'};
test('教材：日本語に漢字がなく、上の学年にもあることばは、絵・なかま・英語の例文が同じ。3年生からの文は変わらない', () => {
  const upper = UNITS.flatMap(([, id]) => read(id)), only = [];
  for (const [id, , count] of YOUNG) {
    const words = read(id); expect(words).toHaveLength(count);
    for (const w of words) {
      expect(w.ja + w.exJa, w.en).not.toMatch(KANJI);
      const same = upper.find(x => x.conceptId === w.conceptId); if (!same) { only.push(w.en); continue; }
      for (const k of ['en', 'image', 'ex']) expect(w[k], w.en).toBe(same[k]);
      expect(w.theme, w.en).toBe(MOVED[w.en] || same.theme);
    }
  }
  expect(only).toEqual(['eyes', 'ears', 'nose', 'mouth', 'hand', 'foot', 'stop', 'clap', 'book', 'pencil', 'bag', 'desk', 'chair', 'mother', 'father', 'brother', 'sister']); // 1・2年生だけのことば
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
  await openUnit(page, id); for (const m of ['spelling', 'sentence-order', 'dialogue', ...(speaks(id) ? [] : ['pronunciation'])]) await expect(page.locator(`div[data-mode=${m}]`)).toContainText('いまの はんいには ありません');
  if (speaks(id)) { await page.locator('button[data-mode=pronunciation]').click(); await expect(page.locator('#pos')).toHaveText('1 / 5'); await fits(page); }
  expect(log).toEqual({errors: [], outside: []});
}));

test('リスニングの選択肢は、あとから足した5単元では、どのことばも毎回同じにならない', () => {
  for (const id of ['en-g1-hello', 'en-g1-body', 'en-g1-actions', 'en-g2-school', 'en-g2-family']) for (const q of expand({unitId: id, grade: 1, modeIds: ['listening']}, json(id))) {
    const sets = new Set(Array.from({length: 200}, () => choose(q).map(o => o.optionId).sort().join())); expect(sets.size, q.en).toBeGreaterThan(1);
  }
});

test('「すきなもの」：文を聞いて3つの絵からえらぶ。漢字がなく、8問とも最後までできる', async ({page}) => {
  const {questions} = json('en-g2-likes'), log = await ready(page); expect(questions).toHaveLength(8);
  for (const q of questions) { expect(q.prompt + q.explanationJa + q.options.map(o => o.label), q.sayText).not.toMatch(KANJI); expect(q.options.filter(o => o.image)).toHaveLength(3); }
  await openUnit(page, 'en-g2-likes'); for (const m of ['flashcards', 'spelling', 'sentence-order', 'dialogue', 'pronunciation', 'collection']) await expect(page.locator(`div[data-mode=${m}]`)).toContainText('いまの はんいには ありません');
  await page.locator('button[data-mode=listening]').click(); await expect(page.locator('#unit')).toHaveText('すきなもの'); const seen = new Set();
  for (const n of [5, 3]) {
    for (let i = 1; i <= n; i++) {
      await expect(page.locator('#pos')).toHaveText(`${i} / ${n}`); await expect(page.locator('.choices .pic')).toHaveCount(3); await loaded(page, '.choices .pic');
      const say = await hear(page), q = questions.find(x => x.sayText === say); seen.add(say); await expect(page.locator('.ask')).toHaveText(q.prompt); await fits(page);
      await choice(page, q.options[0].label).click(); await expect(fb(page)).toContainText(q.explanationJa); await fits(page); await next(page);
    }
    await expect(page.locator('.score')).toHaveText(`${n} / ${n}`);
    if (n === 5) await page.getByRole('button', {name: 'つづきを やる', exact: true}).click();
  }
  expect(seen.size).toBe(8); expect(log).toEqual({errors: [], outside: []});
});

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
  await missDog(page, 1); await expect(page.locator('#range')).toContainText('1年生（8単元）');
  await page.locator('[data-mode=review]').click(); await expect(page.locator('#unit')).toHaveText('どうぶつ'); await expect(page.locator('.ask')).toHaveText('きこえた ことばは どれかな');
  await hear(page); await choice(page, 'いぬ').click(); await next(page); await expect(page.locator('.score')).toHaveText('1 / 1');
  await page.getByRole('button', {name: 'メニューへ'}).click(); await expect(page.locator('[data-mode=collection]')).toContainText('1 / 46'); await page.locator('[data-mode=collection]').click();
  await expect(page.locator('.zukan button')).toContainText('いぬ'); await page.locator('.zukan button').click(); await expect(page.locator('dialog')).toContainText('わたしは いぬが すきです。');
});

test('3年生からの復習は、今までどおり、同じことばの別の問題が先に出る', async ({page}) => {
  await missDog(page, 3); await page.locator('[data-mode=review]').click(); await expect(page.locator('#unit')).not.toHaveText('どうぶつ'); await expect(page.locator('.ask')).toHaveText('聞こえた ことばは どれかな');
});
