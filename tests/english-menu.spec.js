// 英語のメニュー（単元をえらばずに始める）。本物の教材で確かめる
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {parseBackup} from '../js/core/backup.js';
import {switchTo, dump, ready, next, put, check, fits, openUnit, UNITS} from './helpers.js';

const WORDS = UNITS.flatMap(([, id]) => JSON.parse(fs.readFileSync(`content/english/${id}.json`, 'utf8')).words);
const TITLES = ['好きなものを伝えよう', '食べ物と注文', '一日の生活と時刻'];
const menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=english]').click(); await expect(page.locator('#toUnits')).toBeVisible(); };
const big = page => page.locator('#q .big').textContent();
const solve = async (page, miss = false) => { // スペルパズルを1問。miss：間違えてから答えを見る
  const ja = await big(page), w = [...WORDS.find(x => x.ja === ja).en];
  await put(page, miss ? w.reverse() : w); await check(page);
  if (miss) await page.locator('#fb').getByRole('button', {name: 'こたえを見る'}).click();
  await next(page);
};
const leave = async page => { await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); await expect(page.locator('#back')).toBeVisible(); };

test('英語をえらぶと、すぐモードが並ぶ。単元はアプリがえらび、問題の画面に名前が出る。ひと通りやると次の単元へ進む', async ({page}) => {
  const log = await ready(page); await menu(page);
  await expect(page.locator('button.tile')).toHaveCount(8); await expect(page.locator('.tile.coming')).toHaveCount(0); await expect(page.locator('#grade')).toHaveValue('5');
  await expect(page.locator('[data-mode=collection]')).toContainText(`0 / ${WORDS.length}`); await expect(page.locator('[data-mode=review]')).toContainText('おやすみ');
  const seen = [];
  await page.locator('[data-mode=spelling]').click();
  for (let n = 0; n < 3; n++) { // 1つ目の単元は8語なので、2回でひと通り終わる
    await expect(page.locator('#unit')).toHaveText(TITLES[n < 2 ? 0 : 1]); await fits(page);
    for (let i = 1; i <= 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 5`); seen.push(await big(page)); await solve(page); }
    await expect(page.locator('.score')).toHaveText('5 / 5'); await expect(page.locator('.note')).toContainText(TITLES[n < 2 ? 0 : 1]);
    await page.reload(); await expect(page.locator('.score')).toHaveText('5 / 5'); // 結果を読み込み直しても同じ
    await page.getByRole('button', {name: 'もう一度', exact: true}).click();
  }
  expect(new Set(seen.slice(0, 10)).size).toBe(8);
  await leave(page); await expect(page.locator('#toUnits')).toBeVisible(); // メニューにもどる
  await page.locator('[data-mode=dialogue]').click(); await expect(page.locator('#unit')).toHaveText(TITLES[0]); // 進み方はモードごと
  expect(log).toEqual({errors: [], outside: []});
});

test('自分で単元をえらぶと、次からのおまかせも、その続きになる。2人は別々', async ({page}) => {
  await ready(page); await openUnit(page, 'en-g5-routine'); await page.locator('button[data-mode=spelling]').click(); await expect(page.locator('#unit')).toHaveText(TITLES[2]);
  for (let i = 1; i <= 5; i++) await solve(page);
  await page.getByRole('button', {name: '単元へ'}).click(); await expect(page.locator('h2')).toHaveText(TITLES[2]);
  await page.locator('#back').click(); await expect(page.locator('h2')).toHaveText('単元をえらぶ'); await page.locator('#back').click(); await expect(page.locator('#toUnits')).toBeVisible();
  await expect(page.locator('.state')).toContainText('練習中 5');
  await page.locator('[data-mode=spelling]').click(); await expect(page.locator('#unit')).toHaveText(TITLES[2]);
  await leave(page);
  await switchTo(page, 'テストB'); await menu(page); await expect(page.locator('.state')).toContainText('練習中 0');
  await page.locator('[data-mode=spelling]').click(); await expect(page.locator('#unit')).toHaveText(TITLES[0]);
});

test('復習と図鑑は、全部の単元をまとめる。記録には、問題ごとの本当の単元が残る', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00')); await ready(page);
  for (const [, id] of UNITS) { // 3つの単元で、1問ずつ間違える
    await openUnit(page, id); await page.locator('button[data-mode=spelling]').click(); await expect(page.locator('#pos')).toHaveText('1 / 5');
    await solve(page, true); await leave(page);
  }
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00')); await menu(page);
  await expect(page.locator('[data-mode=review]')).toContainText('3もん'); await expect(page.locator('[data-mode=collection]')).toContainText(`3 / ${WORDS.length}`);
  await page.locator('[data-mode=review]').click(); const titles = [];
  for (let i = 1; i <= 3; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 3`); titles.push(await page.locator('#unit').textContent()); await fits(page); await solve(page); }
  expect(titles.sort()).toEqual([...TITLES].sort());
  await expect(page.locator('.score')).toHaveText('3 / 3'); await expect(page.locator('.words').first().locator('li')).toHaveCount(3);
  const d = await dump(page), done = d.attempts.filter(a => a.modeId === 'review');
  expect(done.map(a => a.unitId).sort()).toEqual(UNITS.map(u => u[1]).sort()); expect(done.every(a => a.questionId.startsWith(a.unitId))).toBe(true);
  expect(parseBackup(JSON.stringify({format: 'manabi-dojo-backup', schemaVersion: 1, ...d})).sessions).toHaveLength(4); // 書き出したファイルとしても読める
  await page.getByRole('button', {name: 'メニューへ'}).click(); await expect(page.locator('[data-mode=review]')).toContainText('おやすみ');
  await page.locator('[data-mode=review]').click(); await page.getByRole('button', {name: 'メニューへ'}).click();
  await page.locator('[data-mode=collection]').click(); await expect(page.locator('.zukan button')).toHaveCount(3); await expect(page.locator('.zukan > *')).toHaveCount(WORDS.length);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await page.locator('#back').click(); await expect(page.locator('#toUnits')).toBeVisible();
});

test('学年を変えると、その学年のメニューになる。問題がない学年は準備中と出る', async ({page}) => {
  await ready(page); await menu(page);
  await page.locator('#grade').selectOption('6'); await expect(page.locator('.card')).toContainText('この学年は まだ準備中だよ'); await expect(page.locator('.tile')).toHaveCount(0);
  await page.locator('#toUnits').click(); await expect(page.locator('[data-g="6"]')).toHaveAttribute('aria-pressed', 'true'); await page.locator('#back').click();
  await page.locator('#grade').selectOption('5'); await expect(page.locator('button.tile')).toHaveCount(8);
  await menu(page); await expect(page.locator('#grade')).toHaveValue('5');
});
