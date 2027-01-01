// 算数（文章題たんていの、割合）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {RATIO, build, make, judge, dec, lines, label, hint} from '../js/subjects/math/ratio.js';
import {EMPTY, press, screen, result} from '../js/subjects/math/calculator.js';
import {laps, currentUnit} from '../js/subjects/math/plan.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const UNIT = 'math-g5-ratio', read = id => JSON.parse(fs.readFileSync(`content/math/${id}.json`, 'utf8')), {types, scenes} = read(UNIT), FR = read('math-g5-fraction-add-subtract').types;
const B = (type, key) => build(type, scenes, key);
// 作れる問題の全部（問題文 → 問題）
const ALL = new Map();
for (const t of RATIO) for (const s of t === 'convert' ? ['toP', 'toD'].map(id => ({id, base: [0]})) : scenes) for (const b of s.base) for (let p = 1; p <= 99; p++) { const q = B(t, `${s.id}_${b}_${p}`); if (q) { if (ALL.has(q.text)) throw new Error(`同じ問題文：${q.text}`); ALL.set(q.text, q); } }

/* ---------- 計算だけの部分 ---------- */
test('問題：作れる全部の問題で、答えが正しく、文章に穴がない', () => {
  expect(types.map(t => t.type)).toEqual(RATIO); expect(ALL.size).toBeGreaterThan(4000);
  const fine = q => {
    const a = Number(q.ans), words = q.text + label(q) + hint(q) + lines(q).flat().join('');
    if (/[{}]|undefined|NaN/.test(words) || judge(q, q.ans) !== 'ok' || judge(q, '999999') !== 'ng') return false;
    if (q.type === 'convert') return Math.round((q.toP ? a / 100 : a) * 100) === q.p;
    if (!Number.isInteger(a)) return false;
    if (q.type === 'off') return q.B - a === q.B * q.p / 100 && a !== q.B - a && q.p >= 10 && q.p <= 40;
    return q.A * 100 === q.B * q.p && a === {percent: q.p, part: q.A, base: q.B}[q.type] && q.p % 5 === 0 && q.B !== 100 && q.A !== q.p;
  };
  expect([...ALL.values()].filter(q => !fine(q)).map(q => `${q.type} ${q.key}`)).toEqual([]); // 1問ずつ expect にすると遅いので、だめなものを集めて見る
  for (const [t, k] of [['percent', 'dog_80_44'], ['percent', 'dog_81_45'], ['percent', 'tshirt_2400_25'], ['off', 'dog_80_25'], ['off', 'tshirt_2400_50'], ['part', 'book_100_35'], ['convert', 'toP_0_100'], ['convert', 'toX_0_7'], ['percent', 'こわれた番号'], ['percent', 'dog_80_45_1'], ['nai', 'dog_80_45']]) expect(B(t, k), k).toBeNull();
});
test('問題：このごろ出した数字は出さない。同じ回では、なるべく別の場面にする', () => {
  for (const t of RATIO) { const skip = []; for (let i = 0; i < 40; i++) { const q = make(t, scenes, skip); expect(skip).not.toContain(q.key); expect(ALL.get(q.text)).toEqual(q); skip.push(q.key); } }
  for (let i = 0; i < 50; i++) expect(make('part', scenes, [], ['book', 'dog', 'bus', 'shoot', 'field']).scene).toBe('juice');
});
test('答え合わせ：％の答えを小数のまま入れたら「おしい」。おわりの0はあってもよい', () => {
  const j = (t, k, ...v) => v.map(x => judge(B(t, k), x));
  expect(j('percent', 'dog_80_45', '45', '45.0', '0.45', '0.450', '4.5', '36')).toEqual(['ok', 'ok', 'near', 'near', 'ng', 'ng']);
  expect(j('percent', 'dog_80_30', '30', '0.3', '0.30', '3')).toEqual(['ok', 'near', 'near', 'ng']);
  expect(j('convert', 'toD_0_30', '0.3', '0.30', '30')).toEqual(['ok', 'ok', 'ng']); expect(j('convert', 'toP_0_7', '7', '0.07', '70')).toEqual(['ok', 'ng', 'ng']);
  expect(j('off', 'tshirt_2400_25', '1800', '600')).toEqual(['ok', 'ng']);
});
const run = s => [...s].reduce((c, k) => press(c, k === 'D' ? 'del' : k), EMPTY);
test('でんたく：小数も正しく計算し、式が見える。正しい式を入れれば、どの問題も答えが出る', () => {
  for (const [keys, text, out = ''] of [['36÷80＝', '36÷80＝0.45', '0.45'], ['.1＋.2＝', '0.1＋0.2＝0.3', '0.3'], ['80÷36＝', '80÷36＝2.22222222…'], ['5÷0＝', '0では われないよ'], ['5÷0＝7', '7'], ['25−100＝', '25−100＝−75'], ['25−100＝＋5＝', '−75＋5＝−70'],
    ['100−25＝', '100−25＝75', '75'], ['2＋3×4＝', '5×4＝20', '20'], ['36÷＋80＝', '36＋80＝116', '116'], ['36÷D8', '368'], ['36÷80D＝', '36÷8＝4.5', '4.5'], ['36÷80＝D', ''], ['36÷80＝5', '5'], ['＝＋÷', ''], ['1234567', '123456'], ['0.5.5', '0.55'], ['007', '7'], ['5.＋1＝', '5＋1＝6', '6'], ['999999×999999＝', '数が 大きすぎるよ']]) expect([screen(run(keys)), result(run(keys))], keys).toEqual([text, out]);
  const solved = ({type, A, p, ...q}) => result(run({percent: `${A}÷${q.B}×100＝`, part: `${q.B}×${dec(p)}＝`, base: `${A}÷${dec(p)}＝`, off: `${q.B}×${dec(100 - p)}＝`}[type])) === q.ans && (type !== 'percent' || judge({type, p, ans: q.ans}, result(run(`${A}÷${q.B}＝`))) === 'near');
  expect([...ALL.values()].filter(q => q.type !== 'convert' && !solved(q)).map(q => `${q.type} ${q.key}`)).toEqual([]);
});
test('1周は単元ごと：割合を足しても、分数の周の数は変わらない。いちばん周の少ない単元から進める', () => {
  const toT = (id, list) => list.map(t => ({questionId: `${id}.${t.type}`, conceptId: t.conceptId, skill: 's'})), a = {unit: 'A', types: toT('a', FR)}, b = {unit: 'B', types: toT('b', types)};
  const ok = (list, sessionId = 's1') => list.map(t => ({conceptId: t.conceptId, skill: 's', first: true, result: 'correct', sessionId}));
  const log = [...ok(a.types), ...ok(a.types.slice(0, 3)), ...ok(b.types.slice(0, 2))];
  expect([laps(a.types, log).n, laps(a.types, log).clear.size, laps(b.types, log).n, laps(b.types, log).clear.size]).toEqual([1, 3, 0, 2]);
  const now = l => currentUnit([a, b], l).unit;
  expect([now([]), now(ok(b.types.slice(0, 1))), now(log), now([...ok(a.types), ...ok(b.types)]), now([...ok(b.types), ...ok(a.types.slice(0, 1))])]).toEqual(['A', 'B', 'B', 'A', 'A']);
  expect(currentUnit([], [])).toBeUndefined();
});

/* ---------- 画面 ---------- */
const solve = async page => { const t = await page.locator('.wq').textContent(), q = ALL.get(t); if (!q) throw new Error(`問題文を読めません ${t}`); return q; };
const put = async (page, v) => { for (let n = (await page.locator('.wbox').textContent()).replace('こたえ', '').length; n > 0; n--) await page.locator('.wmain [data-key=del]').click(); for (const c of String(v)) await page.locator(`.wmain [data-key="${c}"]`).click(); await expect(page.locator('.wbox')).toHaveText(String(v)); };
const check = page => page.locator('[data-check]').click();
const right = async page => { const q = await solve(page); await put(page, q.ans); await check(page); await expect(fb(page)).toContainText('正解！'); return q; };
const menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const begin = async page => { await menu(page); await page.locator('button[data-mode=word-problem]').click(); await expect(page.locator('#pos')).toContainText('1 /'); };
const enter = async page => { const log = await open(page); await register(page); await pick(page, 'テストA'); await setRange(page, ['math-g5-fraction-add-subtract', UNIT], 'math'); return log; };
const calcBtn = page => page.locator('.wmain [data-calc]:visible');
// 図の字が重なっていないか
const clear = page => page.locator('.wfig .lb').evaluateAll(rows => rows.every(r => { const x = [...r.children].map(e => e.getBoundingClientRect()); return x[0].right <= x[1].left && x[1].right <= x[2].left; }));

test('文章題たんてい：でんたく・おしい・ヒント・こたえを見る。つぎの日は、数字をかえて復習に出る', async ({page}) => {
  test.slow(); await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page);
  await menu(page); await expect(page.locator('[data-mode=word-problem]')).toContainText('1周目 0／5'); await expect(page.locator('[data-mode=calculation]')).toContainText('1周目 0／8');
  await begin(page); await expect(page.locator('#unit')).toHaveText('割合'); await expect(page.locator('#pos')).toHaveText('1 / 5');
  const seen = [];
  for (let i = 0; i < 5; i++) {
    await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); const q = await solve(page); seen.push(q); await fits(page); expect(await clear(page)).toBe(true);
    for (const t of types) await expect(page.locator('#app, main').first()).not.toContainText(t.title); // 型の名前はヒントになるので、出さない
    await expect(page.locator('[data-check]')).toBeDisabled();
    if (q.type === 'percent') { // でんたく → こたえに入れる → おしい → 直して正解
      await expect(page.locator('.wfig')).toContainText('？％'); await calcBtn(page).click(); await expect(page.locator('.wmain')).toBeHidden(); await fits(page);
      for (const k of `${q.A}÷${q.B}`) await page.locator(`.calc [data-key="${k}"]`).click();
      await expect(page.locator('[data-use]')).toBeDisabled(); await page.locator('.calc [data-key="＝"]').click(); await expect(page.locator('.lcd')).toHaveText(`${q.A}÷${q.B}＝${dec(q.p)}`); await fits(page);
      await page.locator('[data-use]').click(); await expect(page.locator('.wbox')).toHaveText(dec(q.p)); const n = (await dump(page)).attempts.length; await check(page);
      await expect(page.locator('.hint')).toHaveText('おしい！ ％に 直してみよう'); expect((await dump(page)).attempts).toHaveLength(n); await fits(page); await right(page); await expect(page.locator('.wfig')).toContainText(`${q.p}％`); await expect(page.locator('.wfig')).not.toContainText('？');
    } else if (q.type === 'part') { // まちがい → もう一度（同じ問題で、でんたくの数は残る）
      await calcBtn(page).click(); await page.locator('.calc [data-key="7"]').click(); await page.locator('.calc [data-calc]').click();
      await put(page, 1); await check(page); await expect(fb(page)).toContainText('％を 小数に 直してみよう'); await expect(page.locator('.wfig')).toContainText('？'); await expect(page.locator('.pad, .calc')).toHaveCount(0); await fits(page);
      await fb(page).getByRole('button', {name: 'もう一度'}).click(); expect((await solve(page)).key).toBe(q.key); await calcBtn(page).click(); await expect(page.locator('.lcd')).toHaveText('7'); await page.locator('.calc [data-calc]').click(); await right(page);
    } else if (q.type === 'base') { // ヒント
      await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toHaveText(`もとの 量に ${dec(q.p)}を かけると ${q.A}だよ`); await expect(page.locator('[data-hint]')).toBeDisabled(); await right(page);
    } else if (q.type === 'off') { // こたえを見る
      await put(page, 1); await check(page); await fb(page).getByRole('button', {name: 'こたえを見る'}).click(); await expect(fb(page).locator('.steps')).toContainText(`＝${q.ans}（円）`); await expect(page.locator('.wfig')).toContainText(`${q.ans}円`);
    } else { await calcBtn(page).click(); await page.locator('.calc [data-calc]').click(); await right(page); } // でんたくを開いただけなら、ヒントを使ったことにならない
    await fits(page); await next(page);
  }
  expect(seen.map(q => q.type)).toEqual(RATIO); expect(new Set(seen.slice(1).map(q => q.scene)).size).toBe(4);
  await expect(page.locator('.score')).toHaveText('3 / 5'); await expect(page.locator('.card')).toContainText('ヒントを使った問題 2'); await expect(page.locator('.lap')).toContainText('割合 1周目 3／5'); await expect(page.locator('.lap .on')).toHaveCount(3);
  await expect(page.locator('ul.words li')).toHaveText([0, 1, 3, 2, 4].map(i => seen[i]).sort((x, y) => (x.type === 'convert' ? 0 : 1) - (y.type === 'convert' ? 0 : 1) || seen.indexOf(x) - seen.indexOf(y)).map(label)); await fits(page);
  const {attempts} = await dump(page), first = attempts.filter(a => a.first);
  expect(attempts).toHaveLength(6); expect(attempts.every(a => a.unitId === UNIT && a.subjectId === 'math' && a.modeId === 'word-problem' && a.skill === 'solve')).toBe(true); expect(first.map(a => [a.result, a.hintUsed])).toEqual([['correct', false], ['correct', true], ['incorrect', false], ['correct', true], ['incorrect', false]]);
  await page.reload(); await expect(page.locator('ul.words li')).toHaveCount(5);
  await menu(page); await expect(page.locator('[data-mode=word-problem]')).toContainText('1周目 3／5'); await expect(page.locator('[data-mode=calculation]')).toContainText('1周目 0／8');
  // つぎの日：5つの型とも、ちがう数字で復習に出る。残りの型が正解になり、割合が1周する
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  for (let i = 0; i < 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); const q = await right(page); expect(seen.map(x => x.key)).not.toContain(q.key); await next(page); }
  await expect(page.locator('.score')).toHaveText('5 / 5'); await expect(page.locator('.lap')).toHaveCount(1); await expect(page.locator('.lap')).toContainText('割合 1周 できたよ！'); await fits(page);
  expect(log).toEqual({errors: [], outside: []});
});

test('1回で全部正解すると、割合だけが1周する。分数の計算道場は、割合と混ざらない', async ({page}) => {
  await startAt(page); const log = await enter(page); await begin(page);
  for (let i = 0; i < 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); await right(page); await next(page); }
  await expect(page.locator('.lap')).toContainText('割合 1周 できたよ！'); await expect(page.locator('.lap')).toContainText('5つの型を ぜんぶ 正解したよ'); await fits(page);
  await page.getByRole('button', {name: '2周目をやる'}).click(); await expect(page.locator('#pos')).toHaveText('1 / 5'); await expect(page.locator('.wq')).toBeVisible(); await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click();
  await expect(page.locator('[data-mode=word-problem]')).toContainText('2周目 0／5'); await expect(page.locator('[data-mode=calculation]')).toContainText('1周目 0／8');
  await page.locator('[data-mode=calculation]').click(); await expect(page.locator('#unit')).toHaveText('分数のたし算・ひき算'); await expect(page.locator('.fsum')).toBeVisible(); await expect(page.locator('.wq')).toHaveCount(0);
  expect(log).toEqual({errors: [], outside: []});
});

test('出すはんいを分数だけにすると、文章題たんていは押せない', async ({page}) => {
  await startAt(page); await enter(page); await menu(page); await page.locator('#range').click(); await page.locator(`[data-u=${UNIT}]`).click(); await page.locator('#rangeOk').click();
  await expect(page.locator('#range')).toHaveText(/1単元/); await expect(page.locator('div.coming[data-mode=word-problem]')).toContainText('いまの はんいには ありません'); await expect(page.locator('button[data-mode=calculation]')).toBeVisible();
});

test('キーボードでも、答えとでんたくに入れられる。やめたあとは反応しない', async ({page}) => {
  await startAt(page); const log = await enter(page); await begin(page);
  const q = await solve(page); await page.keyboard.type(`${q.ans}5`); await page.keyboard.press('Backspace'); await expect(page.locator('.wbox')).toHaveText(q.ans);
  await calcBtn(page).click(); await page.locator('.lcd').click(); await page.keyboard.type('36/80='); await expect(page.locator('.lcd')).toHaveText('36÷80＝0.45'); await page.keyboard.press('Escape'); await expect(page.locator('.calc')).toBeHidden(); await expect(page.locator('.wbox')).toHaveText(q.ans);
  await page.locator('.wq').click(); await page.keyboard.press('Enter'); await expect(fb(page)).toContainText('正解！'); await next(page);
  await page.locator('#quit').click(); await expect(page.locator('dialog')).toBeVisible(); await page.keyboard.type('7'); await page.locator('dialog [data-close=""]').click(); await expect(page.locator('.wbox')).toHaveText('こたえ');
  await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); await expect(page.locator('#range')).toBeVisible(); await page.keyboard.type('12'); expect(log).toEqual({errors: [], outside: []});
});

// 画面の大きさを変えて、いちばん長い文章・いちばんはしの図を直接出す
for (const [w, h] of [[320, 568], [375, 667], [390, 780]]) test(`画面 ${w}×${h}：こたえあわせも、でんたくも1画面に入り、図の字が重ならない`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page); await begin(page);
  const long = [...ALL.values()].filter(q => q.type !== 'convert').reduce((m, q) => { const k = `${q.type}${q.scene}`; for (const [n, f] of [['len', x => x.text.length], ['lo', x => -x.p], ['hi', x => x.p]]) if (!m[k + n] || f(q) > f(m[k + n])) m[k + n] = q; return m; }, {});
  const bad = await page.evaluate(async list => {
    const {renderWord} = await import('/js/subjects/math/word.js'), out = [], q = document.querySelector('#q'), low = s => Math.round(document.querySelector(s).getBoundingClientRect().bottom - innerHeight);
    for (const p of list) {
      scrollTo(0, 0); const end = renderWord(q, {p, hint: 'x'}, {answer() {}}), at = `${p.type} ${p.key}`;
      for (const r of q.querySelectorAll('.lb')) { const x = [...r.children].map(e => e.getBoundingClientRect()); if (x[0].right > x[1].left || x[1].right > x[2].left) out.push(`${at} 図の字`); }
      if (low('[data-check]') > 0) out.push(`${at} こたえあわせ ${low('[data-check]')}`);
      [...q.querySelectorAll('.wmain [data-calc]')].find(b => b.offsetWidth).click(); for (const k of '2400÷789＝') q.querySelector(`.calc [data-key="${k}"]`).click();
      if (low('[data-use]') > 0) out.push(`${at} でんたく ${low('[data-use]')}`);
      if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} 横`);
      end();
    }
    return out;
  }, Object.values(long));
  expect(bad).toEqual([]);
});
