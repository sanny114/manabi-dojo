// 算数（計算道場の、分数のたし算・ひき算）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {SAFE, build, make, judge, key, parse} from '../js/subjects/math/fraction.js';
import {laps, pickTypes} from '../js/subjects/math/plan.js';
import {rebuild} from '../js/core/mastery.js';
import {addDays, localDate} from '../js/core/util.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const UNIT = 'math-g5-fraction-add-subtract', {types} = JSON.parse(fs.readFileSync(`content/math/${UNIT}.json`, 'utf8')), IDS = types.map(t => t.type);
const gcd = (a, b) => b ? gcd(b, a % b) : a;

/* ---------- 計算だけの部分 ---------- */
test('問題：どの型も、条件に合った正しい問題だけを作る', () => {
  expect(IDS).toEqual(Object.keys(SAFE).filter(t => !t.includes('-same'))); // 分母が同じ分数は math-middle.spec.js
  for (const t of IDS) {
    expect(build(t, SAFE[t]), t).not.toBeNull();
    const [op, kind] = t.split('-');
    for (let i = 0; i < 1500; i++) {
      const p = make(t), v = (p.w1 + p.a / p.b) + (op === 'add' ? 1 : -1) * (p.w2 + p.c / p.d), at = `${t} ${key(p)}`;
      expect(Math.abs(v - p.n / p.m) < 1e-9 && v > 0 && gcd(p.n, p.m) === 1, at).toBe(true);
      expect(p.b !== p.d && p.b <= 12 && p.d <= 12 && p.l <= 40 && gcd(p.a, p.b) === 1 && gcd(p.c, p.d) === 1, at).toBe(true);
      expect(kind === 'reduce' ? p.g > 1 : p.g === 1, at).toBe(true); expect((p.w1 > 0 && p.w2 > 0) === (kind === 'mixed'), at).toBe(true);
      if (kind === 'one') expect([p.b, p.d], at).toContain(p.l); else if (kind === 'both') expect([p.b, p.d], at).not.toContain(p.l);
      expect(build(t, parse(key(p))), at).toEqual(p); // 番号から同じ問題にもどせる
    }
  }
  expect(build('add-one', parse('0_1_0:0_1_2'))).toBeNull(); expect(build('add-one', parse('こわれた番号'))).toBeNull(); expect(build('nai', SAFE['add-one'])).toBeNull();
});
test('問題：このごろ出した数字は出さない', () => { // いちばん少ない型は全部で36問。使い切る近くまで続けると、作れずに同じ問題が出ることがある
  const skip = []; for (let i = 0; i < 20; i++) { const p = make('sub-reduce', skip); expect(skip).not.toContain(key(p)); skip.push(key(p)); }
});
test('答え合わせ：仮分数でも帯分数でもよい。約分がまだ・分数が1より大きいのは「おしい」', () => {
  const p = build('add-both', [0, 2, 3, 0, 3, 4]), j = (w, n, d, q = p) => judge(q, {w, n, d}); // 17/12
  expect([j('', '17', '12'), j('1', '5', '12')]).toEqual(['ok', 'ok']);
  expect([j('', '34', '24'), j('1', '10', '24'), j('1', '5', '13'), j('', '5', '12'), j('1', '', ''), j('', '12', '17')]).toEqual(['reduce', 'reduce', 'ng', 'ng', 'ng', 'ng']);
  const m = build('add-mixed', SAFE['add-mixed']); // 1と1/2＋2と2/3＝4と1/6
  expect([j('4', '1', '6', m), j('', '25', '6', m), j('3', '7', '6', m), j('4', '2', '12', m)]).toEqual(['ok', 'ok', 'form', 'reduce']);
});

const T = types.map(t => ({questionId: `${UNIT}.${t.type}`, conceptId: t.conceptId, skill: 'calculate', generated: true}));
let n = 0;
const ans = (i, result = 'correct', x = {}) => ({attemptId: `t${++n}`, sessionId: 's1', profileId: 'p', subjectId: 'math', conceptId: T[i].conceptId, skill: 'calculate', first: true, hintUsed: false, result, localDate: localDate(), occurredAt: `2026-01-01T00:00:00.${String(n).padStart(3, '0')}Z`, ...x});
const at = x => T.indexOf(x);
test('1周：8つの型を全部1回ずつ正解したら1周。やり直しは数えず、ヒントを使った正解は数える', () => {
  const seven = [0, 1, 2, 3, 4, 5, 6].map(i => ans(i));
  expect([laps(T, seven).n, laps(T, seven).clear.size]).toEqual([0, 7]);
  expect(laps(T, [...seven, ans(0), ans(0), ans(7, 'incorrect'), ans(7, 'correct', {first: false})]).n).toBe(0);
  const done = laps(T, [...seven, ans(7, 'correct', {hintUsed: true, sessionId: 's2'}), ans(3, 'correct', {sessionId: 's2'})]);
  expect([done.n, done.clear.size, done.ended]).toEqual([1, 1, ['s2']]);
});
test('出す型：復習日が来た型 → この周でまだの型 → 苦手な型', () => {
  const day = d => ({localDate: addDays(localDate(), d)}), go = list => pickTypes(T, 'math', rebuild(list), list, 5).map(at);
  expect(go([])).toEqual([0, 1, 2, 3, 4]);
  expect(go([ans(5, 'correct', day(-1)), ans(0)])).toEqual([5, 1, 2, 3, 4]); // 5は、きのう正解して、きょうが復習日
  const late = [0, 1, 2, 3, 4, 5].map(i => ans(i, i === 4 ? 'incorrect' : 'correct')); // きょう6つ解いて、4だけまちがえた
  expect(go(late).slice(0, 3)).toEqual([4, 6, 7]); expect(new Set(go(late)).size).toBe(5);
  const lap = [...late, ans(4, 'incorrect'), ans(6), ans(7), ans(4), ans(2, 'incorrect'), ans(0), ans(1)]; // 2周目に入り、2をまちがえた
  expect(go(lap)).toEqual([2, 3, 4, 5, 6]);
});

/* ---------- 画面 ---------- */
const now = page => page.locator('.fsum').evaluate(el => { // 画面の式から数を読む
  const [x, y] = [...el.querySelectorAll('.mx')].map(m => { const [a, b] = [...m.querySelectorAll('i')].map(i => Number(i.textContent)); return [parseInt(m.firstChild.nodeType === 3 ? m.firstChild.data : 0) || 0, a, b]; });
  return {nums: [...x, ...y], op: el.querySelector('.minus') ? 'sub' : 'add'};
});
const solve = async page => { const {nums, op} = await now(page); for (const k of ['one', 'both', 'reduce', 'mixed']) { const p = build(`${op}-${k}`, nums); if (p) return p; } throw new Error(`式を読めません ${op} ${nums}`); };
const put = async (page, box, v) => {
  await page.locator(`[data-box=${box}]`).click();
  for (let i = 0; i < 3; i++) await page.locator('.fmain [data-key=del]').click();
  for (const c of String(v)) await page.locator(`.fmain [data-key="${c}"]`).click();
  await expect(page.locator(`[data-box=${box}]`)).toHaveText(String(v));
};
const check = page => page.locator('[data-check]').click();
const right = async page => { const p = await solve(page); await put(page, 'd', p.m); await put(page, 'n', p.n); await check(page); await expect(fb(page)).toContainText('正解！'); return p; };
const menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const begin = async (page, mode = 'calculation') => { await menu(page); await page.locator(`button[data-mode=${mode}]`).click(); await expect(page.locator('#pos')).toContainText('1 /'); };
const enter = async page => { const log = await open(page); await register(page); await pick(page, 'テストA'); await setRange(page, [UNIT], 'math'); return log; }; // 分数だけにする（ほかの単元は math-basic.spec.js）

test('計算道場：約分忘れは直せて、まちがいはやり直せる。つぎの日は、同じ型が数字をかえて復習に出る', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page);
  await menu(page); await expect(page.locator('#range')).toHaveText(/5年生（1単元）/); await expect(page.locator('[data-mode=calculation]')).toContainText('1周目 0／8'); await expect(page.locator('[data-mode=review]')).toContainText('おやすみ');
  await begin(page); await expect(page.locator('#unit')).toHaveText('分数のたし算・ひき算'); await expect(page.locator('#pos')).toHaveText('1 / 5');
  // 1問目：最初は分母の欄。約分を忘れても、そのまま直せる
  await expect(page.locator('[data-box=d]')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('[data-check]')).toBeDisabled();
  let p = await solve(page); await put(page, 'd', p.m * 2); await expect(page.locator('[data-check]')).toBeDisabled(); await put(page, 'n', p.n * 2); await fits(page); await check(page);
  await expect(page.locator('.hint')).toHaveText('おしい！ まだ 約分できるよ'); expect((await dump(page)).attempts).toHaveLength(0); await fits(page);
  await put(page, 'd', p.m); await put(page, 'n', p.n); await check(page); await expect(fb(page)).toContainText('正解！'); await expect(fb(page).locator('.steps')).toContainText(`分母を ${p.l}に そろえる`); await fits(page); await next(page);
  // 2問目：まちがい → もう一度（同じ問題）
  p = await solve(page); await put(page, 'd', 99); await put(page, 'n', 1); await check(page); await expect(fb(page)).toContainText(`分母を ${p.l}に そろえてみよう`); await expect(page.locator('.pad')).toHaveCount(0); await fits(page);
  await fb(page).getByRole('button', {name: 'もう一度'}).click(); expect(key(await solve(page))).toBe(key(p)); await right(page); await next(page);
  // 3問目：ヒント、4問目：こたえを見る、5問目：正解
  p = await solve(page); await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toHaveText(`分母を ${p.l}に そろえてみよう`); await right(page); await next(page);
  await put(page, 'w', 99); await check(page); await fb(page).getByRole('button', {name: 'こたえを見る'}).click(); await expect(fb(page).locator('.steps')).toBeVisible(); await fits(page); await next(page);
  await right(page); await next(page);
  await expect(page.locator('.score')).toHaveText('3 / 5'); await expect(page.locator('.card')).toContainText('ヒントを使った問題 2'); await expect(page.locator('.lap')).toContainText('1周目 3／8'); await expect(page.locator('.lap .on')).toHaveCount(3);
  await expect(page.locator('ul.words li')).toHaveCount(5); await expect(page.locator('[data-go*=calculation]')).toHaveText('つづきを やる'); await fits(page);
  const {attempts} = await dump(page), first = attempts.filter(a => a.first);
  expect(first.map(a => a.conceptId).sort()).toEqual(types.slice(0, 5).map(t => t.conceptId).sort()); expect(attempts).toHaveLength(6); expect(attempts.every(a => a.unitId === UNIT && a.subjectId === 'math')).toBe(true);
  await page.reload(); await expect(page.locator('ul.words li')).toHaveCount(5); await expect(page.locator('.score')).toHaveText('3 / 5');
  // つぎの日：5つの型とも、ちがう数字で出る
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん');
  await page.locator('[data-mode=review]').click(); const old = attempts.map(a => a.questionId.split(':').slice(1).join(':'));
  for (let i = 0; i < 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); expect(old).not.toContain(key(await right(page))); await next(page); }
  await expect(page.locator('.score')).toHaveText('5 / 5'); await expect(page.locator('.lap')).toHaveCount(0);
  await menu(page); await expect(page.locator('[data-mode=calculation]')).toContainText('1周目 5／8'); await page.locator('[data-mode=review]').click(); await expect(page.locator('.card')).toContainText('きょうの復習は おやすみ！');
  expect(log).toEqual({errors: [], outside: []});
});

test('1周：2回つづけて全部正解すると「1周 できたよ！」が出て、2周目に進める。止まらない', async ({page}) => {
  await startAt(page); const log = await enter(page); await begin(page);
  const seen = [];
  for (let i = 0; i < 5; i++) { seen.push((await right(page)).type); await next(page); }
  await expect(page.locator('.lap')).toContainText('1周目 5／8'); await page.getByRole('button', {name: 'つづきを やる'}).click();
  for (let i = 0; i < 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); seen.push((await right(page)).type); await next(page); }
  expect([...new Set(seen.slice(0, 8))]).toEqual(IDS);
  await expect(page.locator('.lap')).toContainText('1周 できたよ！'); await fits(page);
  await page.getByRole('button', {name: '2周目をやる'}).click(); await expect(page.locator('#pos')).toHaveText('1 / 5'); await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click();
  await expect(page.locator('[data-mode=calculation]')).toContainText('2周目 2／8');
  await page.locator('#homeBtn').click(); await expect(page.locator('#stCorrect')).toHaveText('10'); await expect(page.locator('#stStamps')).toHaveText('1');
  expect(log).toEqual({errors: [], outside: []});
});

test('キーボードでも入れられる。やめたあとは反応しない', async ({page}) => {
  await startAt(page); const log = await enter(page); await begin(page);
  const p = await solve(page); await page.keyboard.type(`0${p.m}5`); await page.keyboard.press('Backspace'); await expect(page.locator('[data-box=d]')).toHaveText(String(p.m)); // 0からは始まらない
  await page.locator('[data-box=n]').click(); await page.keyboard.type(String(p.n)); await page.keyboard.press('Enter'); await expect(fb(page)).toContainText('正解！'); await expect(page.locator('[data-box=w]')).toBeHidden(); await next(page);
  await page.locator('#quit').click(); await expect(page.locator('dialog')).toBeVisible(); await page.keyboard.type('7'); await page.locator('dialog [data-close=""]').click(); await expect(page.locator('[data-box=d]')).toHaveText('分母');
  await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); await expect(page.locator('#range')).toBeVisible(); await page.keyboard.type('12'); expect(log).toEqual({errors: [], outside: []});
});

test('計算道場のでんたく：えらんだ欄に整数だけ入れられる。使っても、ヒントを使ったことにはならない', async ({page}) => {
  await startAt(page); const log = await enter(page); await begin(page);
  const key = async s => { for (const k of s) await page.locator(`.calc [data-key="${k}"]`).click(); }, use = page.locator('[data-use]'), box = k => page.locator(`[data-box=${k}]`), openCalc = () => page.locator('.fmain [data-calc]').click();
  const p = await solve(page); await openCalc(); await expect(page.locator('.fmain')).toBeHidden(); await expect(page.locator('.fsum')).toBeVisible(); await expect(use).toHaveText('分母に 入れる'); await expect(use).toBeDisabled(); await fits(page);
  await key('1÷2＝'); await expect(page.locator('.lcd')).toHaveText('1÷2＝0.5'); await expect(use).toBeDisabled(); // 小数は、分数の欄に入れられない
  await key('5−5＝'); await expect(use).toBeDisabled(); await key('99×99＝'); await expect(use).toBeDisabled(); // 0と、けたの多すぎる数も入れられない
  await key(`${p.m}×1＝`); await use.click(); await expect(box('d')).toHaveText(String(p.m)); await expect(page.locator('.calc')).toBeHidden();
  // 開いたまま、入れる欄を変えられる。数は残っている
  await openCalc(); await expect(page.locator('.lcd')).toHaveText(`${p.m}×1＝${p.m}`); await box('w').click(); await expect(use).toHaveText('整数に 入れる'); await box('n').click(); await expect(use).toHaveText('分子に 入れる');
  await key(`${p.n}＋0＝`); await use.click(); await expect(box('n')).toHaveText(String(p.n)); await check(page); await expect(fb(page)).toContainText('正解！'); await expect(page.locator('.calc, .pad')).toHaveCount(0); await fits(page);
  expect((await dump(page)).attempts.map(a => [a.result, a.hintUsed])).toEqual([['correct', false]]); await next(page);
  // やり直しても数は残り、次の問題では空になる
  await expect(page.locator('#pos')).toHaveText('2 / 5'); await openCalc(); await expect(page.locator('.lcd')).toHaveText('でんたく'); await key('7'); await page.locator('.calc [data-calc]').click(); await put(page, 'w', 99); await check(page); await fb(page).getByRole('button', {name: 'もう一度'}).click();
  await openCalc(); await expect(page.locator('.lcd')).toHaveText('7');
  // キーボード
  await page.locator('.lcd').click(); await page.keyboard.press('Backspace'); await page.keyboard.type('6*4'); await page.keyboard.press('Enter'); await expect(page.locator('.lcd')).toHaveText('6×4＝24'); await page.keyboard.press('Escape'); await expect(page.locator('.calc')).toBeHidden(); await expect(box('d')).toHaveText('分母');
  expect(log).toEqual({errors: [], outside: []});
});

for (const [w, h] of [[320, 568], [375, 667], [390, 780]]) test(`画面 ${w}×${h}：こたえあわせも、でんたくも1画面に入る`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page); await begin(page); await fits(page);
  const bad = await page.evaluate(async list => {
    const {renderCalc} = await import('/js/subjects/math/calc.js'), {build} = await import('/js/subjects/math/fraction.js'), out = [], q = document.querySelector('#q'), low = s => Math.round(document.querySelector(s).getBoundingClientRect().bottom - innerHeight);
    for (const [type, nums] of list) {
      scrollTo(0, 0); const end = renderCalc(q, {p: build(type, nums), hint: 'x'}, {answer() {}});
      if (low('[data-check]') > 0) out.push(`${type} こたえあわせ ${low('[data-check]')}`);
      if (new Set([...q.querySelectorAll('.fmain .tools .btn')].map(b => Math.round(b.getBoundingClientRect().top + b.offsetHeight / 2))).size > 1) out.push(`${type} ボタンが2段`);
      q.querySelector('.fmain [data-calc]').click(); for (const k of '2400÷789＝') q.querySelector(`.calc [data-key="${k}"]`).click();
      if (low('[data-use]') > 0) out.push(`${type} でんたく ${low('[data-use]')}`);
      if (q.querySelector('.fin').getBoundingClientRect().top < 0) out.push(`${type} 答えの欄が見えない`);
      if (document.documentElement.scrollWidth > innerWidth) out.push(`${type} 横`);
      end();
    }
    return out;
  }, Object.entries(SAFE));
  expect(bad).toEqual([]);
});
