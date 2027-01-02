// 算数（とけい・たんいの、長さと かさ・長さと 重さ）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {MEASURE, all, build, make, judge} from '../js/subjects/math/measure.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const read = id => JSON.parse(fs.readFileSync(`content/math/${id}.json`, 'utf8')), G2 = 'math-g2-measure', G3 = 'math-g3-measure', UNITS = [G2, G3];
const typesOf = id => read(id).types.map(t => t.type), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 「3cm7mm」のような言葉を、いちばん小さい単位の数にする（アプリの計算とは別のやり方）
const SIZE = {mm: 1, cm: 10, m: 1000, km: 1e6, g: 1, kg: 1000, t: 1e6, mL: 1, dL: 100, L: 1000}, PART = /(\d+)(km|cm|mm|kg|mL|dL|m|g|t|L)/g;
const amounts = s => (s.match(/(?:\d+(?:km|cm|mm|kg|mL|dL|m|g|t|L))+/g) || []).map(t => [...t.matchAll(PART)].reduce((n, [, x, u]) => n + x * SIZE[u], 0));
const total = ans => ans.reduce((n, [x, u]) => n + x * SIZE[u], 0);
// 問題文の言葉から、答えの量を出す（めもりを読む問題は、絵の量を使う）
const solve = (text, shown) => { const [a, b] = amounts(text); return a === undefined ? shown : b === undefined ? a : text.includes('合わせる') ? a + b : a - b; };
// 量を、答えの欄の単位に分ける（2400g と [kg, g] → [2, 400]）
const split = (n, units) => units.map((u, i) => { const x = i === units.length - 1 ? n / SIZE[u] : Math.floor(n / SIZE[u]); n -= x * SIZE[u]; return x; });

/* ---------- 計算だけの部分 ---------- */
test('問題：作れる全部の問題で、答えが正しく、番号からもどせる', () => {
  expect(UNITS.flatMap(typesOf)).toEqual(MEASURE);
  expect(Object.fromEntries(MEASURE.map(t => [t, all(t).length]))).toEqual({ruler: 45, cmmm: 162, mcm: 162, water: 45, litre: 114, scale: 130, kgg: 162, kmm: 162, tkg: 72, weight: 72});
  const bad = [], seen = new Set(), ok = (c, at) => { if (!c) bad.push(at); };
  for (const t of MEASURE) for (const p of all(t)) {
    const at = `${t} ${p.key} ${p.text}`, id = `${p.text}${p.ruler || p.water || p.scale || ''}`, shown = p.ruler || p.water * 100 || p.scale?.[0];
    ok(same(build(t, p.key), p), `${at} 番号からもどせない`); ok(!seen.has(id), `${at} が2つある`); seen.add(id);
    if (p.set) { ok(amounts(p.text)[0] === p.set * 100 && p.from === 0 && p.set < 30 && p.set % 10, at); continue; }
    ok(total(p.ans) === solve(p.text, shown), at); ok(p.ans.every(([n]) => Number.isInteger(n) && n > 0), `${at} 0や半ぱがある`);
    if (p.ans.length > 1) ok(p.ans[1][0] * SIZE[p.ans[1][1]] < SIZE[p.ans[0][1]], `${at} 小さい単位が大きすぎる`);
    if (p.ruler) ok(p.ruler > 10 && p.ruler < 60 && p.ruler % 10, `${at} 条件`);
    if (p.scale) ok(p.scale[0] < p.scale[1] && p.scale[0] % 100 && p.scale[0] * 100 % p.scale[1] === 0, `${at} めもりの とちゅう`);
  }
  expect(bad).toEqual([]);
  expect([build('ruler', '30'), build('water', 'p_35'), build('scale', '2_1230'), build('kgg', 'a_4_50'), build('litre', 'a_xx_3'), build('nai', '37'), build('weight', 'こわれた番号')]).toEqual(Array(7).fill(null));
});
test('ヒントと説明：式が正しく、最後に答えが出る。漢字は、その学年までのものだけ', () => {
  const bad = [], ok = (c, at) => { if (!c) bad.push(at); }, allowed = {2: '長何水大入読分答', 3: '何分答合軽短表同'};
  for (const [i, id] of UNITS.entries()) for (const t of typesOf(id)) for (const p of all(t)) {
    const at = `${t} ${p.key}`, why = [p.near, p.join && p.than].filter(Boolean);
    for (const s of [p.text, p.label, p.hint, ...p.lines, ...why]) {
      ok(!/undefined|NaN|-|\.\d/.test(s), `${at} ${s}`); for (const c of s.match(/\p{Script=Han}/gu) || []) ok(allowed[i + 2].includes(c), `${i + 2}年の ${c}：${s}`);
      for (const [, x, op, y, z] of s.matchAll(/(\d+)([＋−])(\d+)＝(\d+)/g)) ok((op === '＋' ? Number(x) + Number(y) : x - y) === Number(z), `${at} ${s}`);
    }
    if (!p.ans) continue;
    const word = p.ans.map(([n, u]) => n + u).join(''); ok(!p.hint.includes(word) || (!p.scale && !p.hint.includes(p.text.match(/^\d+[a-zA-Z]+/)[0])) || p.key === '1_10', `${at} ヒントに答え`); // はかりの10gだけは、1めもりの重さがそのまま答えになる
    if (['ruler', 'water'].includes(t)) ok(p.ans.every(([n, u], k) => p.lines[k].endsWith(n + u)), `${at} 説明`); else ok(p.lines.at(-1) === `答えは ${word}`, `${at} 最後の行`);
  }
  expect([...new Set(bad)]).toEqual([]);
});
test('答え合わせ：よくあるまちがいには言葉を出す。大きい単位に直していない答えは「おしい」', () => {
  const j = (t, k, v) => judge(build(t, k), v);
  expect(j('ruler', '37', [3, 7])).toEqual({r: 'ok'}); expect(j('ruler', '37', [4, 7])).toEqual({r: 'ng', why: 'テープは、まだ 4cmに とどいて いないよ'}); expect(j('ruler', '37', [0, 37]).r).toBe('near');
  expect(j('mcm', 'a_1_5', [15])).toEqual({r: 'ng', why: '15cmだと、1mより みじかいよ'}); expect(j('mcm', 'a_1_50', [150])).toEqual({r: 'ok'}); expect(j('kgg', 'a_1_50', [150]).why).toBe('150gだと、1kgより 軽いよ'); expect(j('kmm', 'a_2_50', [250]).why).toBe('250mだと、1kmより 短いよ');
  expect(j('scale', '2_1240', [1, 240])).toEqual({r: 'ok'}); expect(j('scale', '2_1240', [1, 220])).toEqual({r: 'ng', why: 'この はかりは、1めもり 20gだよ'}); expect(j('scale', '1_340', [320])).toEqual({r: 'ng'});
  expect(j('weight', 'add_700_600', [0, 1300])).toEqual({r: 'near', why: 'おしい！ 1000gで 1kgに なるよ'}); expect(j('litre', 'b_ld_2_3', [0, 23]).why).toBe('おしい！ 10dLで 1Lに なるよ'); expect(j('weight', 'add_700_600', [1, 200])).toEqual({r: 'ng'});
  expect([j('water', 'p_13', 13).r, j('water', 'p_13', 12).r, j('tkg', 'a_3_0', [300]).r]).toEqual(['ok', 'ng', 'ng']);
});
test('問題：0が入る数と、水を入れる問題と、2つのはかりが、半分くらいずつ出る。このごろ出した数字は出さない', () => {
  const rate = (t, f) => Array.from({length: 600}, () => make(t)).filter(f).length / 600, half = x => { expect(x).toBeGreaterThan(.4); expect(x).toBeLessThan(.6); };
  half(rate('mcm', p => Number(p.key.split('_')[2]) < 10)); half(rate('kgg', p => Number(p.key.split('_')[2]) < 100)); half(rate('water', p => p.set)); half(rate('scale', p => p.scale[1] === 2000)); half(rate('tkg', p => p.key.endsWith('_0'))); half(rate('litre', p => p.key.includes('ld'))); half(rate('cmmm', p => p.key[0] === 'a'));
  const skip = []; for (let i = 0; i < 45; i++) { const p = make('ruler', skip); expect(skip).not.toContain(p.key); skip.push(p.key); } expect(make('ruler', skip).key).toBe(skip[0]);
});

/* ---------- 画面 ---------- */
const MODE = '[data-mode=measurement]', menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const begin = async page => { await menu(page); await page.locator(`button${MODE}`).click(); await expect(page.locator('#pos')).toHaveText('1 / 5'); };
const enter = async (page, ids) => { const log = await open(page); await register(page); await pick(page, 'テストA'); await setRange(page, ids, 'math'); return log; };
const qtext = async page => (await page.locator('.cmain .wq').textContent()).replace(/ /g, '');
const poured = page => page.locator('#q .cup .w').evaluateAll(list => Math.round(list.reduce((n, w) => n + Number(w.style.transform.match(/scaleY\(([\d.]+)\)/)[1]), 0) * 10)); // 絵の水の高さ（dL）
// 絵から、量を読む：テープの右はし・水の高さ・はりの向き
async function shown(page) {
  if (await page.locator('#q .ruler').count()) return page.locator('#q .ruler').evaluate(s => { const x = Number(s.querySelector('.tp').getAttribute('width')), at = [...s.querySelectorAll('line')].findIndex(l => Number(l.getAttribute('x1')) === x); return at; });
  if (await page.locator('#q .cup').count()) return await poured(page) * 100;
  if (await page.locator('#q .dial').count()) return page.locator('#q .dial').evaluate(s => { const n = s.querySelector('.n'), turn = (Math.atan2(n.getAttribute('x2'), -n.getAttribute('y2')) / Math.PI / 2 + 1) % 1, max = parseInt(s.querySelector('.k').textContent) * 1000; return Math.round(turn * 100) * max / 100; });
}
const put = async (page, v) => { for (const [i, x] of v.entries()) { await page.locator(`[data-box="${i}"]`).click(); for (const c of String(x)) await page.locator(`[data-key="${c}"]`).click(); } await expect(page.locator('.tans .fbox')).toHaveText(v.map(String)); };
const check = page => page.locator('[data-check]').click(), turn = async (page, step, n = 1) => { for (let i = 0; i < n; i++) await page.locator(`[data-turn="${step}"]`).click(); };
const answer = async page => split(solve(await qtext(page), await shown(page)), await page.locator('.tans span').allTextContents());
const fill = async page => { if (await page.locator('.turn').count()) { const n = amounts(await qtext(page))[0] / 100, now = await poured(page); await turn(page, -1, now % 10); await turn(page, 10, Math.floor(n / 10) - Math.floor(now / 10)); await turn(page, 1, n % 10); expect(await poured(page)).toBe(n); } else await put(page, await answer(page)); };
const right = async page => { await fill(page); await check(page); await expect(fb(page)).toContainText('正解！'); };

test('2年：読みちがい・「おしい」・こたえを見る。つぎの日は、数字をかえて復習に出る', async ({page}) => {
  test.slow(); await startAt(page); const log = await enter(page, [G2]); await menu(page); await expect(page.locator(MODE)).toContainText('1周目 0／5');
  await begin(page); await expect(page.locator('#unit')).toHaveText('長さと かさ'); await expect(page.locator('[data-check]')).toBeDisabled(); await fits(page);
  for (const t of read(G2).types) await expect(page.locator('main').first()).not.toContainText(t.title); // 型の名前はヒントになるので、出さない
  // 1問目：つぎの cm を読んだまちがい → もう一度（同じ問題）
  const [c, m] = await answer(page); await put(page, [c + 1, m]); await check(page); await expect(fb(page)).toContainText(`テープは、まだ ${c + 1}cmに とどいて いないよ`); await fits(page); await fb(page).getByRole('button', {name: 'もう一度'}).click(); expect(await answer(page)).toEqual([c, m]); await right(page); await next(page);
  await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toHaveText('1cmは 10mmだよ'); await right(page); await next(page);
  await right(page); await fits(page); await next(page); await right(page); await fits(page); await next(page);
  // 5問目：まちがえて、こたえを見る
  const n = (await answer(page)).length; await put(page, Array(n).fill(9)); if (!same(await answer(page), Array(n).fill(9))) { await check(page); await fb(page).getByRole('button', {name: 'こたえを見る'}).click(); await expect(fb(page).locator('.steps')).toContainText('答えは'); await fits(page); } else await check(page);
  await next(page); await expect(page.locator('ul.words li')).toHaveCount(5); await expect(page.locator('ul.words li', {hasText: `${c}cm${m}mmの テープ`})).toHaveCount(1); await fits(page);
  const {attempts} = await dump(page); expect(attempts.every(a => a.unitId === G2 && a.subjectId === 'math' && a.modeId === 'measurement' && a.skill === 'measure')).toBe(true); expect(attempts.filter(a => a.first).map(a => a.questionId.split(/[.:]/)[1])).toEqual(typesOf(G2));
  await page.reload(); await expect(page.locator('ul.words li', {hasText: `${c}cm${m}mmの テープ`})).toHaveCount(1);
  await page.evaluate(() => sessionStorage.setItem('test-off', Number(sessionStorage.getItem('test-off')) + 864e5)); await page.goto('/'); await expect(page.locator('.kids button, #stDays').first()).toBeVisible(); if (await page.locator('.kids button').count()) await pick(page, 'テストA');
  await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  for (let i = 0; i < 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); await right(page); await next(page); }
  const old = attempts.map(a => a.questionId), again = (await dump(page)).attempts.filter(a => a.localDate === '2026-12-21'); // 取り出した記録は、学習の順には並んでいない
  expect(again).toHaveLength(5); expect(again.filter(a => old.includes(a.questionId))).toEqual([]); expect(log).toEqual({errors: [], outside: []});
});

test('3年：1周できる。「0kg1300g」は「おしい」で、ヒントを使ったのと同じになる', async ({page}) => {
  test.slow(); await startAt(page); const log = await enter(page, [G3]); await begin(page); await expect(page.locator('#unit')).toHaveText('長さと 重さ'); await expect(page.locator('#q .dial')).toBeVisible();
  let near = 0;
  for (let i = 0; i < 5; i++) {
    await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); const v = await answer(page), units = await page.locator('.tans span').allTextContents();
    if (v.length > 1 && units[0] !== 't') { near++; await put(page, [0, v[0] * 1000 + v[1]]); await check(page); await expect(page.locator('.hint')).toContainText('おしい！ 1000'); await expect(fb(page)).toBeEmpty(); }
    await right(page); await fits(page); await next(page);
  }
  await expect(page.locator('.lap')).toContainText('長さと 重さ 1周 できたよ！'); const {attempts} = await dump(page); expect(attempts.map(a => a.questionId.split(/[.:]/)[1])).toEqual(typesOf(G3)); expect(attempts.filter(a => a.hintUsed)).toHaveLength(near); expect(log).toEqual({errors: [], outside: []});
});

test('水を入れる：0より下と 3Lより上には動かない。こたえを見ると、正しい かさになる', async ({page}) => {
  await startAt(page); await enter(page, [G2]); await begin(page);
  await page.evaluate(async () => { const {renderMeasure} = await import('/js/subjects/math/measureview.js'), {build} = await import('/js/subjects/math/measure.js'), p = build('water', 'p_13'); window.item = {p, hint: p.hint}; window.got = []; renderMeasure(document.querySelector('#q'), window.item, {answer: (...a) => window.got.push(a)}); });
  const b = n => page.locator(`[data-turn="${n}"]`); await expect(b(-10)).toBeDisabled(); await expect(b(-1)).toBeDisabled(); await expect(page.locator('[data-check]')).toBeDisabled(); await expect(page.locator('.turn')).not.toContainText('すすめる');
  await b(1).click(); await expect(b(-10)).toBeDisabled(); await expect(b(-1)).toBeEnabled(); await turn(page, 10, 2); expect(await poured(page)).toBe(21); await expect(b(10)).toBeDisabled(); await turn(page, 1, 9); expect(await poured(page)).toBe(30); await expect(b(1)).toBeDisabled();
  await check(page); expect(await page.evaluate(() => { window.item.reveal(); return window.got; })).toEqual([['incorrect', {hintUsed: false}]]); expect(await poured(page)).toBe(13);
});

for (const [w, h] of [[320, 568], [375, 667], [390, 780]]) test(`画面 ${w}×${h}：どの型も、こたえあわせまで1画面に入る`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page, [G2]); await begin(page); await fits(page);
  const bad = await page.evaluate(async () => {
    const {renderMeasure} = await import('/js/subjects/math/measureview.js'), {steps} = await import('/js/subjects/math/clockview.js'), {all, MEASURE} = await import('/js/subjects/math/measure.js'), out = [], q = document.querySelector('#q'), low = s => Math.round(document.querySelector(s).getBoundingClientRect().bottom - innerHeight);
    for (const t of MEASURE) { // いちばん長い問題文と説明、2つの欄、水の いれものが多いもの、動かす問題
      const list = all(t), long = f => list.reduce((m, p) => f(p) > f(m) ? p : m);
      for (const p of new Set([long(p => p.text.length), long(p => p.lines.join('').length), long(p => p.ans?.length || 0), long(p => p.water || 0), long(p => p.set || 0)])) {
        scrollTo(0, 0); const end = renderMeasure(q, {p, hint: p.hint}, {answer() {}});
        if (low('[data-check]') > 0) out.push(`${t} ${p.key} こたえあわせ ${low('[data-check]')}`);
        q.querySelector('[data-hint]').click(); if (document.documentElement.scrollWidth > innerWidth) out.push(`${t} ${p.key} 横`);
        for (let i = 0; i < (p.ans?.length || 0); i++) { q.querySelector(`[data-box="${i}"]`).click(); for (const c of '3000') q.querySelector(`[data-key="${c}"]`).click(); }
        for (const b of q.querySelectorAll('button')) if (b.scrollWidth > b.clientWidth + 1) out.push(`${t} ${b.textContent} の字が切れる`);
        const boxes = [...q.querySelectorAll('button, .tans span, .clocks svg')].map(b => [b.textContent.slice(0, 9), b.getBoundingClientRect()]), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        boxes.forEach(([x, a], i) => boxes.slice(i + 1).forEach(([y, b]) => { if (hit(a, b)) out.push(`${t} 「${x}」と「${y}」が重なる`); }));
        end(); q.innerHTML = steps(p); if (document.documentElement.scrollWidth > innerWidth) out.push(`${t} ${p.key} 説明が横にはみ出す`);
      }
    }
    return [...new Set(out)];
  });
  expect(bad).toEqual([]);
});
