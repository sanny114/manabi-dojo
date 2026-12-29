// アルファベット（文字の形と名前）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {dump, ready, fb, next, fits, openUnit, LETTERS} from './helpers.js';

const read = id => JSON.parse(fs.readFileSync(`content/english/${id}.json`, 'utf8'));
const choice = (page, x) => page.locator(`.choices [data-id="${x}"]`);
const hear = async page => { await page.locator('#q').getByRole('button', {name: '聞く', exact: true}).click(); return page.evaluate(() => window.spoken.at(-1)); };
const begin = async (page, id) => { await openUnit(page, id); await page.locator('button[data-mode=letters]').click(); await expect(page.locator('#pos')).toHaveText('1 / 5'); };

test('教材：26文字が1問ずつ。聞く問題には、音の似た文字を一緒に出さない', () => {
  const same = ['BCDEGPTVZ', 'AHJK', 'FLMNSX', 'QUW', 'IY', 'O', 'R'], sound = x => same.findIndex(s => s.includes(x.toUpperCase()));
  LETTERS.forEach(([id], i) => {
    const {letters} = read(id);
    expect(letters.map(x => x.letter).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    for (const {letter, others} of letters) {
      const all = [letter, ...others];
      expect(others, id + letter).toHaveLength(3); expect(new Set(all.map(x => x.toUpperCase())).size, id + letter).toBe(4);
      expect(others.every(x => x === (i % 2 ? x.toLowerCase() : x.toUpperCase())), id + letter).toBe(true);
      if (i > 1) expect(new Set(all.map(sound)).size, id + letter).toBe(4);
    }
  });
  expect(read('en-g2-letters').letters.find(x => x.letter === 'I').others).not.toContain('l'); // I と l は、見た目で区別できない
});

LETTERS.forEach(([id, title], i) => test(`「${title}」：正解・ヒント・まちがい直しができ、つぎの日の復習に出る`, async ({page}) => {
  const {letters} = read(id), listens = i > 1, right = L => i % 2 ? L.toLowerCase() : L;
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00')); const log = await ready(page); await begin(page, id);
  await expect(page.locator('#unit')).toHaveText(title);
  const letter = async () => {
    if (!listens) return page.locator('.abcbig').textContent();
    await expect(page.locator('.choices button:enabled')).toHaveCount(0); // 聞くまでは えらべない
    const said = await hear(page); expect(said).toMatch(/^[a-z]$/); // 大文字を渡すと、iPhoneで文字の名前のとおりに読まれない
    await expect(page.locator('.choices button:enabled')).toHaveCount(4); return said.toUpperCase();
  };
  const seen = [];
  for (let n = 0; n < 5; n++) {
    await expect(page.locator('#pos')).toHaveText(`${n + 1} / 5`);
    const L = await letter(), {others} = letters.find(x => x.letter === L), ok = right(L); seen.push(L);
    expect((await page.locator('.choices button').allTextContents()).sort()).toEqual([ok, ...others].sort()); await fits(page);
    if (n === 0) { // ヒントは、まちがいを2つ消す
      await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toHaveText('2つに へらしたよ');
      await expect(page.locator('.choices button:visible')).toHaveCount(2); await expect(choice(page, ok)).toBeVisible(); await fits(page);
    }
    if (n === 1) {
      await choice(page, others[0]).click(); await expect(fb(page)).toContainText('もう一度 考えてみよう');
      await fb(page).getByRole('button', {name: 'もう一度'}).click(); if (listens) await letter();
    }
    await choice(page, ok).click(); await expect(fb(page)).toContainText('正解'); await expect(fb(page).locator('.ans')).toHaveText(i === 1 ? `${L} ${ok}` : ok); await fits(page); await next(page);
  }
  expect(new Set(seen).size).toBe(5);
  await expect(page.locator('.score')).toHaveText('4 / 5'); await expect(page.locator('.card')).toContainText('ヒントを使った問題 1');
  const d = await dump(page); expect(d.attempts).toHaveLength(6); expect(d.attempts.every(a => a.modeId === 'letters' && a.unitId === id)).toBe(true);
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00')); await openUnit(page, id);
  await expect(page.locator('div[data-mode=collection]')).toContainText('いまの はんいには ありません'); // 図鑑には入れない
  await page.locator('button[data-mode=review]').click(); await expect(page.locator('#unit')).toHaveText(title); await expect(page.locator('.choices.abc button')).toHaveCount(4);
  expect(log).toEqual({errors: [], outside: []});
}));

test('音が出ないときは、読み方を見てえらぶ練習になり、点数に入らない', async ({page}) => {
  await ready(page); await begin(page, 'en-g3-alphabet'); await page.evaluate(() => { speechSynthesis.fail = true; });
  await page.locator('#q').getByRole('button', {name: '聞く', exact: true}).click(); await expect(page.locator('#q')).toContainText('音を出せませんでした');
  await page.locator('[data-read]').click(); const name = await page.locator('.line').textContent(), x = read('en-g3-alphabet').letters.find(l => l.name === name);
  await expect(page.locator('[data-hint]')).toHaveCount(0); await expect(page.locator('.choices.abc button:enabled')).toHaveCount(4); await fits(page);
  await choice(page, x.letter).click(); await expect(fb(page)).toContainText('正解');
  await expect.poll(async () => (await dump(page)).attempts.map(a => a.result)).toEqual(['practiced']);
});
