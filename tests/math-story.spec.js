// 算数（文章題たんていの、1〜3年の おはなしの けいさん・お話の 計算・わり算の 文章題）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {STORY, all, build, make, judge, lines, label} from '../js/subjects/math/story.js';
import {RATIO} from '../js/subjects/math/ratio.js';
import {PER} from '../js/subjects/math/per.js';
import {SPEED} from '../js/subjects/math/speed.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const read = id => JSON.parse(fs.readFileSync(`content/math/${id}.json`, 'utf8')), G1 = 'math-g1-story', G2 = 'math-g2-story', G3 = 'math-g3-story', UNITS = [G1, G2, G3];
const typesOf = id => read(id).types.map(t => t.type), scenesOf = type => read(UNITS.find(id => typesOf(id).includes(type))).scenes, B = (type, key) => build(type, scenesOf(type), key);
const ALL = new Map(STORY.flatMap(t => all(t, scenesOf(t))).map(p => [p.text, p])); // 作れる問題の全部（問題文 → 問題）

/* ---------- 計算だけの部分 ---------- */
test('問題：作れる全部の問題で、答えが正しく、型の条件に合う', () => {
  expect(UNITS.flatMap(typesOf)).toEqual(STORY); expect(STORY.filter(t => [...RATIO, ...PER, ...SPEED].includes(t))).toEqual([]);
  expect(Object.fromEntries(STORY.map(t => [t, all(t, scenesOf(t)).length]))).toEqual({join: 241, left: 196, diff: 224, more: 140, less: 132, plus: 3585, minus: 5914, mul: 168, start: 4219, moved: 4116, share: 185, group: 156, fold: 196, up: 642, down: 504});
  expect(ALL.size).toBe(20618); // 同じ問題文は1つもない
  const bad = [], ok = (c, at) => { if (!c) bad.push(at); };
  for (const p of ALL.values()) {
    const {type, a, b, ans, unit} = p, at = `${type} ${p.key}`, has = n => new RegExp(`(?<!\\d)${n}(?!\\d)`).test(p.text), add = ['join', 'more', 'plus'].includes(type) || type === 'start' && ['paper', 'shop'].includes(p.scene);
    const want = typesOf(G3).includes(type) ? type === 'up' ? Math.ceil(a / b) : Math.floor(a / b) : type === 'mul' ? a * b : add ? a + b : a - b;
    ok(ans === want && ans > 1, `${at} 答え`); ok(has(a) && has(b) && !has(ans), `${at} 文の数`); ok(judge(p, ans).ok && !judge(p, ans + 1).ok, `${at} 答え合わせ`); ok(JSON.stringify(B(type, p.key)) === JSON.stringify(p), `${at} 番号からもどせない`);
    if (typesOf(G1).includes(type)) ok(ans <= 18 && a <= 18 && b <= 9, `${at} 1年の数`);
    if (typesOf(G2).includes(type)) ok(type === 'mul' ? a < 10 && b < 10 : ans < 100 && ans > 9 && a > 9 && b > 9 && (add ? a % 10 + b % 10 < 10 : a % 10 >= b % 10), `${at} 2年の数`);
    if (typesOf(G3).includes(type)) ok(b < 10 && a < b * 10 && a % b > 0 === ['up', 'down'].includes(type), `${at} 3年の数`);
    if (unit === 'にん') ok(Math.min(b, ans) > 2, `${at} 「2にん」は「ふたり」`);
    for (const s of [p.text, p.hint, p.note, label(p), ...lines(p)]) { ok(!/[{}$@]|undefined|NaN/.test(s), `${at} ${s}`); for (const [, x, op, y, z] of s.matchAll(/(\d+)([＋−×])(\d+)＝(\d+)/g)) ok({'＋': +x + +y, '−': x - y, '×': x * y}[op] === +z, `${at} ${s}`); }
    ok(!new RegExp(`(?<!\\d)${ans}${unit}`).test(p.hint), `${at} ヒントに答え`); ok(lines(p).at(-1).endsWith(`は ${ans}${unit}`), `${at} 最後の行`);
  }
  expect(bad).toEqual([]);
  for (const [t, k] of [['join', 'apple_8'], ['join', 'apple_8_5_1'], ['join', 'nai_8_5'], ['left', 'bus_12_2'], ['left', 'candy_12_6'], ['plus', 'paper_24_38'], ['minus', 'book_72_35'], ['mul', 'berry_4_4'], ['group', 'pencil_33_4'], ['up', 'bench_24_4'], ['down', 'flower_38_9'], ['share', 'こわれた番号']]) expect(B(t, k), `${t} ${k}`).toBeNull();
});
test('言葉：1年は漢字なし。2・3年は、その学年までに習う漢字だけ', async () => {
  const known = new Set(), bad = new Set();
  for (const [g, id] of UNITS.entries()) {
    for (const k of Object.keys((await import(`../kanji/data/g${g + 1}.js`)).K)) known.add(k);
    const {types, scenes} = read(id), words = [read('units').units.find(u => u.unitId === id).title, JSON.stringify(scenes), ...types.flatMap(t => all(t.type, scenes).flatMap(lines))].join('');
    for (const c of words.match(/\p{Script=Han}/gu) || []) if (!g || !known.has(c)) bad.add(`${g + 1}年 ${c}`);
  }
  expect([...bad]).toEqual([]);
});
test('ヒント・説明・結果の言い方と、あまりのまちがいの言葉の見本', () => {
  const see = (t, k) => { const p = B(t, k); return [p.hint, ...lines(p), label(p)]; };
  expect(see('left', 'candy_12_4')).toEqual(['12こから 4こ へるよ', '12−4＝8', 'こたえは 8こ', 'あめ 12−4 → 8こ']); expect(see('diff', 'chair_14_9')[3]).toBe('いす 14−9 → 5こ');
  expect(see('start', 'paper_25_14')).toEqual(['つかった 14まいを もどすと、はじめの 数に なるよ', '25＋14＝39', '答えは 39まい', '色紙 25＋14 → 39まい']); expect(see('start', 'train_58_16')[1]).toBe('58−16＝42');
  expect(see('fold', 'ribbon_48_8')).toEqual(['48cmは、8cmの いくつ分かな', '48÷8＝6', '答えは 6倍', 'リボン 48÷8 → 6倍']);
  expect(see('up', 'bench_23_4')).toEqual(['あまった 人も すわるには、どう すれば いいかな', '23÷4＝5 あまり 3', 'あまった 3人の 分で 1こ いるから、5＋1＝6', '答えは 6こ', '長いす 23÷4 → 6こ']);
  expect(see('down', 'flower_38_5').slice(1, 4)).toEqual(['38÷5＝7 あまり 3', 'あまった 3本では、花たばに ならないよ', '答えは 7こ']);
  expect([judge(B('up', 'bench_23_4'), 5), judge(B('up', 'bench_23_4'), 7), judge(B('down', 'flower_38_5'), 8), judge(B('down', 'flower_38_5'), 6)].map(r => r.why)).toEqual(['あまった 3人も すわるよ', '', 'あまった 3本では、花たばに ならないよ', '']);
});
test('問題：このごろ出した数字は出さない。なるべく別の場面にする', () => {
  for (const t of STORY) { const s = scenesOf(t), skip = []; for (let i = 0; i < 20; i++) { const p = make(t, s, skip); expect(skip).not.toContain(p.key); expect(ALL.get(p.text)).toEqual(p); skip.push(p.key); } }
  const s = scenesOf('left'); for (let i = 0; i < 30; i++) expect(make('left', s, [], ['candy', 'bus', 'hat']).scene).toBe('origami');
  expect(make('left', s, all('left', s).map(p => p.key))).not.toBeNull(); // 全部出したあとも、止まらない
});

/* ---------- 画面 ---------- */
const MODE = '[data-mode=word-problem]', menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const begin = async page => { await menu(page); await page.locator(`button${MODE}`).click(); await expect(page.locator('#pos')).toHaveText('1 / 5'); };
const enter = async (page, ids) => { const log = await open(page); await register(page); await pick(page, 'テストA'); if (ids) await setRange(page, ids, 'math'); return log; };
const now = async page => { const t = await page.locator('.wq').textContent(), p = ALL.get(t); if (!p) throw new Error(`問題文を読めません ${t}`); return p; };
const put = async (page, v) => { for (const c of String(v)) await page.locator(`[data-key="${c}"]`).click(); await page.locator('[data-check]').click(); };
const right = async page => { const p = await now(page); await put(page, p.ans); await expect(fb(page)).toContainText('正解！'); return p; };
const answerKey = page => fb(page).getByRole('button', {name: 'こたえを見る'});

test('1年：丸の絵は、ヒントと答え合わせのあと。つぎの日は、数字をかえて復習に出る', async ({page}) => {
  test.slow(); await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page), seen = [];
  await menu(page); await expect(page.locator(MODE)).toContainText('おはなしの けいさん 1周目 0／5'); await expect(page.locator('[data-mode=calculation]')).toContainText('たしざん 1周目 0／5');
  await begin(page); await expect(page.locator('#unit')).toHaveText('おはなしの けいさん'); await expect(page.locator('[data-check]')).toBeDisabled(); await expect(page.locator('[data-calc]')).toHaveCount(0);
  for (let i = 0; i < 5; i++) {
    await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); const p = await now(page); seen.push(p); await fits(page); await expect(page.locator('.sfig')).toHaveCount(0);
    for (const t of read(G1).types) await expect(page.locator('.phead')).not.toContainText(t.title); // 型の名前は出さない
    if (i === 0) { // まちがい → もう一度（同じ問題。絵は、またかくれる）→ ヒント
      await put(page, 99); await expect(fb(page)).toContainText(p.hint); await expect(page.locator('.sfig')).toHaveCount(1); await expect(page.locator('.pad')).toHaveCount(0); await fb(page).getByRole('button', {name: 'もう一度'}).click();
      expect(await now(page)).toEqual(p); await expect(page.locator('.sfig')).toHaveCount(0);
    }
    if (i < 2) { await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toHaveText(p.hint); await expect(page.locator('.sfig')).toHaveCount(1); await expect(page.locator('[data-hint]')).toBeDisabled(); await fits(page); }
    await right(page); await expect(page.locator('.sfig')).toHaveCount(1); await expect(fb(page).locator('.steps')).toContainText(`こたえは ${p.ans}${p.unit}`); await fits(page); await next(page);
  }
  expect(seen.map(p => p.type)).toEqual(typesOf(G1)); expect(new Set(seen.map(p => p.scene)).size).toBeGreaterThan(3);
  await expect(page.locator('.score')).toHaveText('4 / 5'); await expect(page.locator('.lap')).toContainText('おはなしの けいさん 1周目 4／5'); await expect(page.locator('ul.words li')).toHaveCount(5); await fits(page);
  const {attempts} = await dump(page), first = attempts.filter(a => a.first); expect(attempts).toHaveLength(6); expect(attempts.every(a => a.unitId === G1 && a.subjectId === 'math' && a.modeId === 'word-problem' && a.skill === 'solve')).toBe(true);
  expect(first.map(a => a.questionId)).toEqual(seen.map(p => `${G1}.${p.type}:${p.key}`)); expect(first.map(a => [a.result, a.hintUsed])).toEqual([['incorrect', false], ['correct', true], ['correct', false], ['correct', false], ['correct', false]]);
  const list = await page.locator('ul.words li').allTextContents(); await page.reload(); await expect(page.locator('ul.words li')).toHaveText(list);
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  for (let i = 0; i < 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); const p = await right(page); expect(seen.map(x => x.key)).not.toContain(p.key); await next(page); }
  await expect(page.locator('.lap')).toContainText('おはなしの けいさん 1周 できたよ！'); await menu(page); await expect(page.locator(MODE)).toContainText('お話の 計算 1周目 0／5'); expect(log).toEqual({errors: [], outside: []});
});

test('2・3年：テープの図は「？」ではじまり、答えが分かると数が入る。あまりのまちがいは、言葉を出して記録する', async ({page}) => {
  test.slow(); await startAt(page); const log = await enter(page, [G2, G3]); await begin(page); await expect(page.locator('#unit')).toHaveText('お話の 計算');
  for (let i = 0; i < 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); await expect(page.locator('.sfig')).toContainText('？'); await fits(page); const p = await right(page); await expect(page.locator('.sfig')).not.toContainText('？'); await expect(page.locator('.sfig')).toContainText(`${p.ans}${p.unit}`); await fits(page); await next(page); }
  await expect(page.locator('.lap')).toContainText('お話の 計算 1周 できたよ！'); await begin(page); await expect(page.locator('#unit')).toHaveText('わり算の 文章題');
  for (let i = 0; i < 3; i++) { await right(page); await expect(page.locator('.sfig')).not.toContainText('？'); await next(page); }
  for (const [n, d] of [[4, -1], [5, 1]]) {
    await expect(page.locator('#pos')).toHaveText(`${n} / 5`); const p = await now(page); await expect(page.locator('.sfig')).not.toContainText('あまり'); await put(page, p.ans + d);
    await expect(fb(page)).toContainText('もう一度 考えてみよう'); await expect(fb(page)).toContainText(p.note); await expect(page.locator('.sfig')).toContainText('？'); await fits(page); await answerKey(page).click();
    await expect(page.locator('.sfig')).toContainText(`あまり ${p.m}${p.au}`); await expect(fb(page).locator('.steps')).toContainText(`答えは ${p.ans}${p.unit}`); await fits(page); await next(page);
  }
  await expect(page.locator('.score')).toHaveText('3 / 5'); await expect(page.locator('.lap')).toContainText('わり算の 文章題 1周目 3／5');
  expect((await dump(page)).attempts.filter(a => /\.(up|down):/.test(a.questionId)).map(a => [a.result, a.hintUsed])).toEqual([['incorrect', false], ['incorrect', false]]); expect(log).toEqual({errors: [], outside: []});
});

test('5年生の単元だけのはんいでは、割合から出る。キーボードでも入れられる', async ({page}) => {
  await startAt(page); const log = await enter(page, ['math-g5-ratio', 'math-g5-speed']); await menu(page); await expect(page.locator(MODE)).toContainText('割合 1周目 0／5');
  await setRange(page, [G3], 'math'); await begin(page); const p = await now(page); await page.keyboard.type(`${p.ans}5`); await page.keyboard.press('Backspace'); await expect(page.locator('.wbox')).toHaveText(String(p.ans)); await page.keyboard.press('Enter'); await expect(fb(page)).toContainText('正解！'); expect(log).toEqual({errors: [], outside: []});
});

for (const [w, h] of [[320, 568], [375, 667], [390, 780]]) test(`1〜3年の文章題 ${w}×${h}：こたえあわせまで1画面に入り、図の字が切れない`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page, [G1]); await begin(page);
  // 場面ごとに、いちばん長い問題文・数のいちばん大きい問題・図の部分がいちばんかたよる問題
  const list = Object.values(Object.groupBy([...ALL.values()], p => `${p.type} ${p.scene}`)).flatMap(ps => [...new Set([p => p.text.length, p => p.a, p => p.ans, p => -p.ans, p => p.a / p.b].map(f => ps.reduce((m, p) => f(p) > f(m) ? p : m)))]);
  const bad = await page.evaluate(async list => {
    const {renderStory, steps} = await import('/js/subjects/math/storyview.js'), out = [], q = document.querySelector('#q'), low = s => Math.round(q.querySelector(s).getBoundingClientRect().bottom - innerHeight);
    const look = at => {
      const c = q.getBoundingClientRect(); if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} 横`);
      for (const e of q.querySelectorAll('.tp i, .ends span, .tot span, .sfig p, .sfig svg, .wans > *, button')) { const r = e.getBoundingClientRect(); if (r.left < c.left || r.right > c.right || e.scrollWidth > e.clientWidth + 1 && e.matches('i, button')) out.push(`${at} 切れる ${e.textContent}`); }
      const u = q.querySelector('.wans > span:last-child'); if (u.getBoundingClientRect().height > parseFloat(getComputedStyle(u).fontSize) * 2) out.push(`${at} 単位が 2行に 分かれる`);
      for (const e of q.querySelectorAll('.ends')) if (e.children[0].getBoundingClientRect().right > e.children[1].getBoundingClientRect().left) out.push(`${at} 図の字が重なる`);
      const boxes = [...q.querySelectorAll('button, .wans > span')].map(b => [b.textContent, b.getBoundingClientRect()]), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      boxes.forEach(([x, a], i) => boxes.slice(i + 1).forEach(([y, b]) => { if (hit(a, b)) out.push(`${at} 「${x}」と「${y}」が重なる`); }));
    };
    for (const p of list) {
      const item = {p, hint: p.hint}, at = `${p.type} ${p.key}`, marks = () => (q.querySelector('.sfig').textContent.match(/？/g) || []).length; scrollTo(0, 0); const end = renderStory(q, item, {answer() {}});
      if (low('[data-check]') > 0) out.push(`${at} こたえあわせ ${low('[data-check]')}`);
      if ([...q.querySelectorAll('.wq span')].some(s => s.getClientRects().length !== 1)) out.push(`${at} 言葉の とちゅうで 行が 分かれる`);
      if (!p.young && marks() !== 1) out.push(`${at} ？が ${marks()}こ`); look(`${at} はじめ`);
      q.querySelector('[data-hint]').click(); look(`${at} ヒント`); // いちばん小さい画面では、ヒントの分だけ下にのびる
      if (innerHeight > 600 && low('[data-check]') > 0) out.push(`${at} ヒントのあとの こたえあわせ ${low('[data-check]')}`);
      if (p.young) { const n = s => q.querySelectorAll(`.sfig circle${s}`).length, {a, b, ans} = p, want = {join: [a, b, 0, 0], left: [ans, 0, b, 0], diff: [a, b, 0, 0], more: [a + a, b, 0, 0], less: [a, ans, 0, b]}[p.type]; if (String(['.a', '.b', '.x', '.o'].map(n)) !== String(want)) out.push(`${at} 丸の数`); }
      item.reveal(); if (marks()) out.push(`${at} 答えのあとに ？`); look(`${at} 答え`); end(); q.innerHTML = steps(p); if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} 説明が横にはみ出す`);
    }
    return out;
  }, list);
  expect(bad).toEqual([]);
});
