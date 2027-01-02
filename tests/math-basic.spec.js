// 算数（計算道場の、たしざん・ひきざん・九九・わり算）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {BASIC, DANS, all, build, make, help, say, text} from '../js/subjects/math/basic.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const read = id => JSON.parse(fs.readFileSync(`content/math/${id}.json`, 'utf8')), ADD = 'math-g1-add', SUB = 'math-g1-subtract', KUKU = 'math-g2-kuku', DIV = 'math-g3-divide', UNITS = [ADD, SUB, KUKU, DIV];
const typesOf = id => read(id).types.map(t => t.type);
const calc = s => Function(`return ${s.replace(/＋/g, '+').replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/')}`)();

/* ---------- 計算だけの部分 ---------- */
test('問題：作れる全部の問題で、答えが正しく、型の条件に合う', () => {
  expect(UNITS.flatMap(typesOf)).toEqual(BASIC); expect(DANS).toHaveLength(9);
  const count = Object.fromEntries(BASIC.map(t => [t, all(t).length])), seen = new Set();
  expect(count).toEqual({'add-to10': 45, 'add-teen': 45, 'add-carry': 20, 'add-carry-back': 16, 'add-three': 81, 'sub-to10': 45, 'sub-teen': 45, 'sub-borrow': 21, 'sub-borrow-small': 15, 'sub-three': 72, ...Object.fromEntries(DANS.map(d => [`kuku-${d}`, 9])), 'div-2-5': 18, 'div-3-4': 18, 'div-6-7': 18, 'div-8-9': 18, 'div-tens': 48});
  for (const t of BASIC) for (const p of all(t)) {
    const at = `${t} ${text(p)}`, [a, b] = p.nums;
    expect(p.ans, at).toBe(calc(text(p))); expect(Number.isInteger(p.ans) && p.ans > 0 && p.ans < 100, at).toBe(true); expect(build(t, p.key), at).toEqual(p); // 番号から同じ問題にもどせる
    expect(seen.has(text(p)), `${at} が2つの型にある`).toBe(false); seen.add(text(p));
    if (t.startsWith('add-carry')) expect([a % 10 + b > 10, t.endsWith('back')], at).toEqual([true, a < b]);
    if (t === 'add-teen' || t === 'sub-teen') expect(p.ans >= 10 && p.ans < 20, at).toBe(true);
    if (t.startsWith('sub-borrow')) expect([b > a % 10 && a > 10 && p.ans < 10, t.endsWith('small')], at).toEqual([true, b < 7]);
    if (t.endsWith('three')) expect(calc(text({...p, nums: p.nums.slice(0, 2)})), at).toBe(10);
  }
  expect([build('add-to10', 'a9_9'), build('kuku-7', 'm8_7'), build('nai', 'a1_1'), build('add-to10', 'こわれた番号')]).toEqual([null, null, null, null]);
});
test('ヒントと説明：どの問題でも、書いてある式が正しい。ヒントに答えは出さない', () => {
  for (const t of BASIC) for (const p of all(t)) {
    const {hint, lines} = help(p), at = `${t} ${text(p)}`;
    for (const s of [hint, ...lines]) { expect(s, at).not.toMatch(/undefined|NaN|[^\d]0つ|-/); for (const [, l, r] of s.matchAll(/([\d＋−×÷]+)＝(\d+)/g)) expect(calc(l), `${at}：${s}`).toBe(Number(r)); for (const [, x, y, z] of s.matchAll(/^(\d+)と (\d+)で (\d+)$/g)) expect(Number(x) + Number(y), `${at}：${s}`).toBe(Number(z)); }
    expect(lines.at(-1), at).toMatch(new RegExp(t === 'sub-to10' ? `＝${p.ans}$` : `(^|\\D)${p.ans}$`)); expect(hint, at).not.toContain(`${text(p)}＝`);
  }
});
test('九九の となえ方：81こ全部。答えが1けたのときだけ「が」が付く', () => {
  const list = DANS.flatMap(d => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => [d, n, say(d, n)])); expect(new Set(list.map(x => x[2])).size).toBe(81);
  for (const [d, n, s] of list) expect(s, `${d}×${n}`).toMatch(new RegExp(`^[ぁ-ん]+${d * n < 10 ? 'が' : ''} ${d * n}$`));
  expect([say(7, 6), say(3, 3), say(8, 8), say(1, 1), say(9, 9), say(3, 8), say(2, 5)]).toEqual(['しちろく 42', 'さざんが 9', 'はっぱ 64', 'いんいちが 1', 'くく 81', 'さんぱ 24', 'にご 10']);
});
test('問題：このごろ出した数字は出さない。使い切ったら、いちばん前に出したものにもどる', () => {
  const skip = []; for (let i = 0; i < 9; i++) { const p = make('kuku-7', skip); expect(skip).not.toContain(p.key); skip.push(p.key); }
  for (let i = 0; i < 20; i++) { expect(make('kuku-7', skip).key).toBe(skip[i]); skip.push(skip[i]); }
});

/* ---------- 画面 ---------- */
// 画面の式を読んで、答えを出す
const now = page => page.locator('.fsum').evaluate(el => [...el.childNodes].map(n => n.className === 'minus' ? '−' : n.textContent).join('').replace('＝', ''));
const type = async (page, v) => { await expect(page.locator('.fbox')).toHaveText('こたえ'); for (const c of String(v)) await page.locator(`[data-key="${c}"]`).click(); await expect(page.locator('.fbox')).toHaveText(String(v)); };
const check = page => page.locator('[data-check]').click();
const right = async page => { const s = await now(page); await type(page, calc(s)); await check(page); await expect(fb(page)).toContainText('正解！'); await expect(page.locator('.fbox')).toHaveCSS('border-color', await page.evaluate(() => { const d = document.body.appendChild(document.createElement('i')); d.style.color = 'var(--ok)'; const c = getComputedStyle(d).color; d.remove(); return c; })); return s; }; // 正解の欄は緑
const menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const tile = page => page.locator('[data-mode=calculation]');
const begin = async page => { await menu(page); await tile(page).click(); await expect(page.locator('#pos')).toHaveText('1 / 5'); };
const enter = async page => { const log = await open(page); await register(page); await pick(page, 'テストA'); return log; };
const five = async page => { const out = []; for (let i = 0; i < 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); out.push(await right(page)); await fits(page); await next(page); } return out; };

test('たしざん：まちがい・ヒント・こたえを見る。つぎの日は、数字をかえて復習に出る', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page);
  await menu(page); await expect(page.locator('#range')).toContainText('1・2・3・4・5年生（28単元）'); await expect(tile(page)).toContainText('たしざん 1周目 0／5'); await expect(page.locator('[data-mode=word-problem]')).toContainText('1周目 0／5');
  await begin(page); await expect(page.locator('#unit')).toHaveText('たしざん'); await expect(page.locator('[data-check]')).toBeDisabled(); await expect(page.locator('[data-calc]')).toHaveCount(0); await fits(page);
  for (const t of read(ADD).types) await expect(page.locator('main').first()).not.toContainText(t.title); // 型の名前はヒントになるので、出さない
  // 1問目：まちがい → もう一度（同じ問題）
  let s = await now(page); await type(page, 99); await check(page); await expect(fb(page)).toContainText('つぎから'); await expect(page.locator('.pad')).toHaveCount(0); await fits(page);
  await fb(page).getByRole('button', {name: 'もう一度'}).click(); expect(await right(page)).toBe(s); await next(page);
  // 2問目：ヒント、3問目：こたえを見る、4・5問目：正解
  await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toContainText(/10と/); await fits(page); await right(page); await next(page);
  s = await now(page); await type(page, 1); await check(page); await fb(page).getByRole('button', {name: 'こたえを見る'}).click(); await expect(fb(page).locator('.steps li').last()).toContainText(`＝${calc(s)}`); await fits(page); await next(page);
  await right(page); await next(page); await right(page); await next(page);
  await expect(page.locator('.score')).toHaveText('3 / 5'); await expect(page.locator('.lap')).toContainText('たしざん 1周目 3／5'); await expect(page.locator('ul.words li')).toHaveCount(5); await fits(page);
  const {attempts} = await dump(page); expect(attempts).toHaveLength(6); expect(attempts.every(a => a.unitId === ADD && a.subjectId === 'math' && a.modeId === 'calculation' && a.skill === 'calculate')).toBe(true);
  expect(attempts.filter(a => a.first).map(a => a.questionId.split(/[.:]/)[1])).toEqual(typesOf(ADD)); expect(attempts.filter(a => a.first).map(a => [a.result, a.hintUsed])).toEqual([['incorrect', false], ['correct', true], ['incorrect', false], ['correct', false], ['correct', false]]);
  await page.reload(); await expect(page.locator('ul.words li')).toHaveCount(5); await expect(page.locator('ul.words li', {hasText: s})).toHaveCount(1);
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  const old = attempts.map(a => text(build(a.questionId.split(/[.:]/)[1], a.questionId.split(':')[1]))); for (const x of await five(page)) expect(old).not.toContain(x);
  await expect(page.locator('.lap')).toContainText('たしざん 1周 できたよ！'); await menu(page); await expect(tile(page)).toContainText('ひきざん 1周目 0／5'); // 1周したら、まだの単元に進む
  expect(log).toEqual({errors: [], outside: []});
});

test('やさしい単元から順に進み、全部1周すると分数になる', async ({page}) => {
  test.slow(); await startAt(page); const log = await enter(page); await setRange(page, [...UNITS, 'math-g5-fraction-add-subtract'], 'math'); await begin(page); // ほかの単元は math-middle.spec.js
  for (const [name, times, to] of [['たしざん', 1, 'ひきざん'], ['ひきざん', 1, '九九'], ['九九', 2, 'わり算'], ['わり算', 1, '分数のたし算・ひき算']]) for (let i = 0; i < times; i++) {
    await expect(page.locator('#unit')).toHaveText(name); await five(page);
    await expect(page.locator('.lap')).toContainText(i + 1 < times ? `${name} 1周目 5／9` : `${name} 1周 できたよ！`); await expect(page.locator('[data-go*=calculation]')).toHaveText(i + 1 < times ? 'つづきを やる' : `つぎの「${to}」へ`); // 1周したら、つぎに出る単元の名前がボタンに出る
    await fits(page); await menu(page); await tile(page).click();
  }
  await expect(page.locator('#unit')).toHaveText('分数のたし算・ひき算'); await expect(page.locator('.fmain')).toBeVisible();
  const ids = (await dump(page)).attempts.sort((a, b) => a.occurredAt < b.occurredAt ? -1 : 1).map(a => a.questionId.split(/[.:]/)[1]); expect(ids.slice(0, 19)).toEqual([...typesOf(ADD), ...typesOf(SUB), ...typesOf(KUKU)]); expect(ids.slice(20)).toEqual(typesOf(DIV)); expect(new Set(ids.slice(15, 20)).size).toBe(5);
  expect(log).toEqual({errors: [], outside: []});
});

test('九九だけにすると、となえ方が出る。キーボードでも入れられ、やめたあとは反応しない', async ({page}) => {
  await startAt(page); const log = await enter(page); await setRange(page, [KUKU], 'math'); await expect(tile(page)).toContainText('1周目 0／9'); await expect(tile(page)).not.toContainText('九九'); await begin(page);
  const [a, b] = (await now(page)).split('×').map(Number); expect(a).toBe(5); await page.keyboard.type(`0${a * b}`); await expect(page.locator('.fbox')).toHaveText(String(a * b)); await page.keyboard.press('Backspace'); await page.keyboard.type(String(a * b).slice(-1)); await page.keyboard.press('Enter');
  await expect(fb(page)).toContainText('正解！'); await expect(fb(page).locator('.steps')).toHaveText(say(a, b)); await next(page);
  await page.locator('#quit').click(); await expect(page.locator('dialog')).toBeVisible(); await page.keyboard.type('7'); await page.locator('dialog [data-close=""]').click(); await expect(page.locator('.fbox')).toHaveText('こたえ');
  await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); await expect(page.locator('#range')).toBeVisible(); await page.keyboard.type('12'); expect(log).toEqual({errors: [], outside: []});
});

for (const [w, h] of [[320, 568], [375, 667], [390, 780]]) test(`画面 ${w}×${h}：どの型も、こたえあわせまで1画面に入る`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page); await begin(page); await fits(page);
  const bad = await page.evaluate(async types => {
    const {renderSingle, steps} = await import('/js/subjects/math/single.js'), {all, help} = await import('/js/subjects/math/basic.js'), out = [], q = document.querySelector('#q'), low = s => Math.round(document.querySelector(s).getBoundingClientRect().bottom - innerHeight);
    for (const t of types) { // いちばん長い式と、いちばん長いヒント
      const list = all(t), long = f => list.reduce((m, p) => f(p) > f(m) ? p : m);
      for (const p of [long(p => p.nums.join().length), long(p => help(p).hint.length)]) {
        scrollTo(0, 0); const end = renderSingle(q, {p, hint: help(p).hint}, {answer() {}}); q.querySelector('[data-hint]').click(); q.querySelector('[data-key="8"]').click();
        if (low('[data-check]') > 0) out.push(`${t} ${p.key} こたえあわせ ${low('[data-check]')}`);
        if (document.documentElement.scrollWidth > innerWidth) out.push(`${t} ${p.key} 横`);
        end(); q.innerHTML = steps(p); if (document.documentElement.scrollWidth > innerWidth) out.push(`${t} ${p.key} 説明が横にはみ出す`);
      }
    }
    return out;
  }, BASIC);
  expect(bad).toEqual([]);
});
