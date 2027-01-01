// 算数（文章題たんていの、混み具合）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {PER, build, make, judge, lines, label, hint, table} from '../js/subjects/math/per.js';
import {RATIO} from '../js/subjects/math/ratio.js';
import {EMPTY, press, result} from '../js/subjects/math/calculator.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const UNIT = 'math-g5-per-unit', read = id => JSON.parse(fs.readFileSync(`content/math/${id}.json`, 'utf8')), {types, scenes} = read(UNIT), TWO = ['crowd', 'price'];
const B = (type, key) => build(type, scenes, key);
// 作れる問題の全部（問題文 → 問題）
const ALL = new Map(), add = q => { if (!q) return; if (ALL.has(q.text)) throw new Error(`同じ問題文：${q.text}`); ALL.set(q.text, q); };
for (const t of PER) for (const s of scenes.filter(s => s.text[t])) for (const b of s.B) for (const k of s.k) { if (!TWO.includes(t)) add(B(t, `${s.id}_${b}_${k}`)); else for (const c of s.B) for (const j of s.k) add(B(t, `${s.id}_${b}_${b * k}_${c}_${c * j}`)); }

/* ---------- 計算だけの部分 ---------- */
test('問題：作れる全部の問題で、答えが正しく、文章に穴がない', () => {
  expect(types.map(t => t.type)).toEqual(PER); expect(PER.filter(t => RATIO.includes(t))).toEqual([]); expect(ALL.size).toBeGreaterThan(20000);
  const fine = q => {
    const words = q.text + label(q) + hint(q) + lines(q).flat().join('') + table(q).flat().join('') + table(q, true).flat().join('');
    if (/[{}]|undefined|NaN/.test(words) || judge(q, q.ans) !== 'ok' || judge(q, '999999') !== 'ng') return false;
    for (const [, x, op, y, z] of words.matchAll(/([\d.]+)([×÷])([\d.]+)＝([\d.]+)/g)) if ((op === '×' ? x * y : x / y) !== Number(z)) return false;
    if (!q.names) return q.A === q.B * q.k && Number.isInteger(q.k) && Number(q.ans) === (q.type === 'whole' ? q.A : q.k) && table(q).flat().join('').split('？').length === 2 && !table(q, true).flat().join('').includes('？');
    const more = q.A / q.B - q.a / q.b; // くらべる問題：見ただけでは分からない（多いほうは、どちらの数も多い）
    return q.B !== q.b && q.B > q.b === q.A > q.a && q.A !== q.a && q.ans === (!more ? '2' : (q.type === 'crowd') === more > 0 ? '0' : '1') && !table(q).flat().join('').includes('あたり') && (q.type === 'crowd' || Number.isInteger(q.k));
  };
  expect([...ALL.values()].filter(q => !fine(q)).map(q => `${q.type} ${q.key}`)).toEqual([]);
  for (const [t, k] of [['one', 'mat_6_9'], ['one', 'mat_6_6'], ['one', 'coop_6_3'], ['one', 'mat_6'], ['one', 'mat_6_4_1'], ['one', 'こわれた番号'], ['crowd', 'mat_6_24_4'], ['crowd', 'mat_6_24_6_18'], ['crowd', 'mat_6_24_4_24'], ['crowd', 'mat_6_12_4_16'], ['crowd', 'mat_6_25_4_18'], ['price', 'mat_6_24_4_18'], ['nai', 'mat_6_4']]) expect(B(t, k), `${t} ${k}`).toBeNull();
});
test('問題文・ヒント・説明に、6年生以上で習う漢字がない', async () => {
  const known = new Set(); for (const g of [1, 2, 3, 4, 5]) for (const k of Object.keys((await import(`../kanji/data/g${g}.js`)).K)) known.add(k);
  const seen = new Set(); for (const q of ALL.values()) for (const c of q.text + label(q) + hint(q) + lines(q).flat().join('') + table(q, true).flat().join('')) seen.add(c);
  expect([...seen].filter(c => /\p{Script=Han}/u.test(c) && !known.has(c))).toEqual([]);
});
test('問題：このごろ出した数字は出さない。なるべく別の場面にする。くらべる問題の答えは、かたよらない', () => {
  for (const t of PER) { const skip = []; for (let i = 0; i < 30; i++) { const q = make(t, scenes, skip); expect(skip).not.toContain(q.key); expect(ALL.get(q.text)).toEqual(q); skip.push(q.key); } }
  for (let i = 0; i < 50; i++) expect(make('one', scenes, [], ['mat', 'flower', 'train']).scene).toBe('potato');
  for (const t of TWO) {
    const n = {same: 0, big: 0, small: 0}; for (let i = 0; i < 3000; i++) { const q = make(t, scenes); n[q.ans === '2' ? 'same' : q.k > q.j === q.B > q.b ? 'big' : 'small']++; }
    expect(n.same).toBeGreaterThan(450); expect(n.same).toBeLessThan(750); expect(Math.abs(n.big - n.small)).toBeLessThan(300);
  }
});
test('答え・ヒント・説明・表の見本', () => {
  const see = (t, k) => { const q = B(t, k); return [q.ans, hint(q), label(q), ...lines(q).map(x => x.join(' '))]; };
  expect(see('one', 'mat_6_4')).toEqual(['4', '24人を 6まいに 同じ 数ずつ 分けると 考えよう', '6まいで 24人 → 1まいあたり 4人', '1まいあたりを 求める 24÷6＝4（人）']);
  expect(see('crowd', 'mat_6_24_4_18')).toEqual(['1', '1まいあたりの 人数を、それぞれ 出してみよう', '青い マット 6まい 24人・赤い マット 4まい 18人 → 赤い マット', '青い マット 24÷6＝4（人）', '赤い マット 18÷4＝4.5（人）', '1まいあたりが 多い 赤い マット']);
  expect(see('price', 'note_5_600_8_920')).toEqual(['1', '1さつあたりの ねだんを、それぞれ 出してみよう', 'A店 5さつ 600円・B店 8さつ 920円 → B店', 'A店 600÷5＝120（円）', 'B店 920÷8＝115（円）', '1さつあたりが 安い B店']);
  expect(see('crowd', 'room_40_60_24_36').slice(2)).toEqual(['1階の 部屋 40m² 60人・2階の 部屋 24m² 36人 → 同じ', '1階の 部屋 60÷40＝1.5（人）', '2階の 部屋 36÷24＝1.5（人）', '1m²あたりが 同じ 混み具合は 同じ']);
  expect(see('rate', 'car_30_16')).toEqual(['16', '1Lあたりだから、Lの 数で わるよ', '30Lで 480km → 1Lあたり 16km', '1Lあたりを 求める 480÷30＝16（km）']);
  expect(see('whole', 'flower_8_12')).toEqual(['96', '12本の 8つ分だよ', '1m²あたり 12本 → 8m²で 96本', '1つ分の 量に かける 12×8＝96（本）']); expect(hint(B('whole', 'car_30_16'))).toBe('16kmの 30こ分だよ');
  expect(table(B('one', 'mat_6_4'))).toEqual([['マット', '1まい', '6まい'], ['人数', '？人', '24人']]); expect(table(B('whole', 'flower_8_12'))[1]).toEqual(['花の 数', '12本', '？本']);
  expect(table(B('crowd', 'mat_6_24_4_18'), true).at(-1)).toEqual(['1まいあたり', '4人', '4.5人']);
});
test('でんたく：正しい式を入れれば、どの問題も答えが出る', () => {
  const run = s => result([...s].reduce((c, k) => press(c, k), EMPTY));
  expect([...ALL.values()].filter(q => q.names ? run(`${q.A}÷${q.B}＝`) !== String(q.k) || run(`${q.a}÷${q.b}＝`) !== String(q.j) : run(q.type === 'whole' ? `${q.k}×${q.B}＝` : `${q.A}÷${q.B}＝`) !== q.ans).map(q => q.key)).toEqual([]);
});

/* ---------- 画面 ---------- */
const solve = async page => { const t = await page.locator('.wq').textContent(), q = ALL.get(t); if (!q) throw new Error(`問題文を読めません ${t}`); return q; };
const put = async (page, v) => { for (const c of String(v)) await page.locator(`.wmain [data-key="${c}"]`).click(); await page.locator('[data-check]').click(); };
const answer = async (page, q, ans = q.ans) => q.names ? page.locator(`[data-pick="${ans}"]`).click() : put(page, ans);
const right = async page => { const q = await solve(page); await answer(page, q); await expect(fb(page)).toContainText('正解！'); return q; };
const menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const begin = async page => { await menu(page); await page.locator('button[data-mode=word-problem]').click(); await expect(page.locator('#pos')).toContainText('1 /'); };
const enter = async (page, units = [UNIT]) => { const log = await open(page); await register(page); await pick(page, 'テストA'); await setRange(page, units, 'math'); return log; };
const keys = async (page, s) => { for (const k of s) await page.locator(`.calc [data-key="${k}"]`).click(); };

test('混み具合：表・えらぶボタン・前の計算・こたえを見る。つぎの日は、数字をかえて復習に出る', async ({page}) => {
  test.slow(); await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page); await begin(page); await expect(page.locator('#unit')).toHaveText('混み具合');
  const seen = [];
  for (let i = 0; i < 5; i++) {
    await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); const q = await solve(page); seen.push(q); await fits(page);
    for (const t of types) await expect(page.locator('#app, main').first()).not.toContainText(t.title); // 型の名前はヒントになるので、出さない
    if (q.names) {
      await expect(page.locator('.choices button')).toHaveText([...q.names, '同じ']); await expect(page.locator('[data-check], [data-use], .wbox')).toHaveCount(0); await expect(page.locator('.wtab')).not.toContainText('あたり');
      // わり算を2回：1回目の式が、でんたくにも、えらぶ画面にも残る
      const one = `${q.A}÷${q.B}＝`, two = `${q.a}÷${q.b}＝`, past = page.locator('.calc .wlog');
      await page.locator('.wmain [data-calc]').click(); await expect(page.locator('.wmain')).toBeHidden(); await expect(past).toHaveText('まえの 計算が ここに のこるよ'); await keys(page, one); await keys(page, '＝'); await expect(past).toHaveText('まえの 計算が ここに のこるよ');
      await keys(page, String(q.a)); await expect(past).toHaveText(`まえの 計算${one}${q.k}`); await keys(page, two.slice(String(q.a).length)); await expect(past).toHaveText(`まえの 計算${one}${q.k}`); await expect(page.locator('.lcd')).toHaveText(`${two}${q.j}`); await fits(page);
      await page.locator('.calc [data-calc]').click(); await expect(page.locator('.wmain .wlog span')).toHaveText([`${one}${q.k}`, `${two}${q.j}`]); await fits(page);
      if (q.type === 'crowd') { // まちがい → もう一度（同じ問題で、計算も残る）→ 正解
        const miss = (Number(q.ans) + 1) % 3; await answer(page, q, miss); await expect(fb(page)).toContainText('もう一度 考えてみよう'); await expect(page.locator(`[data-pick="${miss}"]`)).toHaveClass('no'); await expect(page.locator('.choices .yes')).toHaveCount(0); await expect(page.locator('.wtab')).not.toContainText('あたり');
        await fb(page).getByRole('button', {name: 'もう一度'}).click(); expect((await solve(page)).key).toBe(q.key); await expect(page.locator('.wmain .wlog span')).toHaveCount(2); await right(page);
      } else { await answer(page, q, (Number(q.ans) + 1) % 3); await fb(page).getByRole('button', {name: 'こたえを見る'}).click(); await expect(page.locator('.choices .yes')).toHaveText(q.names[q.ans] || '同じ'); await expect(fb(page).locator('.steps li')).toHaveCount(3); }
      await expect(page.locator('.wtab')).toContainText(`1${q.u}あたり`); await expect(page.locator('.calc, .wlog, .wmain .tools')).toHaveCount(0);
    } else if (q.type === 'rate') { await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toHaveText(hint(q)); await right(page); await expect(page.locator('.wtab')).not.toContainText('？'); }
    else { await expect(page.locator('.wtab')).toContainText('？'); await right(page); }
    await fits(page); await next(page);
  }
  expect(seen.map(q => q.type)).toEqual(PER);
  await expect(page.locator('.score')).toHaveText('3 / 5'); await expect(page.locator('.card')).toContainText('ヒントを使った問題 1'); await expect(page.locator('.lap')).toContainText('混み具合 1周目 3／5');
  expect((await page.locator('ul.words li').allTextContents()).sort()).toEqual(seen.map(label).sort()); await fits(page);
  const {attempts} = await dump(page); expect(attempts).toHaveLength(6); expect(attempts.every(a => a.unitId === UNIT && a.subjectId === 'math' && a.modeId === 'word-problem' && a.skill === 'solve')).toBe(true); expect(attempts.filter(a => a.first).map(a => [a.result, a.hintUsed])).toEqual([['correct', false], ['incorrect', false], ['incorrect', false], ['correct', true], ['correct', false]]);
  await page.reload(); await expect(page.locator('ul.words li')).toHaveCount(5);
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  for (let i = 0; i < 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); const q = await right(page); expect(seen.map(x => x.key)).not.toContain(q.key); await next(page); }
  await expect(page.locator('.lap')).toContainText('混み具合 1周 できたよ！'); await fits(page); expect(log).toEqual({errors: [], outside: []});
});

test('割合とは別に数える。割合が先に出て、割合の周の数は変わらない', async ({page}) => {
  await startAt(page); await enter(page, ['math-g5-ratio', UNIT]); await menu(page); await expect(page.locator('[data-mode=word-problem]')).toContainText('割合 1周目 0／5');
  await begin(page); await expect(page.locator('#unit')).toHaveText('割合'); await expect(page.locator('.wtab')).toHaveCount(0);
});

test('くらべる問題：キーボードの数字では答えにならない。でんたくには入れられる', async ({page}) => {
  await startAt(page); const log = await enter(page); await begin(page); await right(page); await next(page); await expect(page.locator('#pos')).toHaveText('2 / 5');
  await page.locator('.wq').click(); await page.keyboard.type('12'); await page.keyboard.press('Enter'); await page.keyboard.press('Backspace'); await expect(page.locator('#fb')).toBeEmpty();
  await page.locator('.wmain [data-calc]').click(); await page.locator('.lcd').click(); await page.keyboard.type('18/4='); await expect(page.locator('.lcd')).toHaveText('18÷4＝4.5'); await page.keyboard.press('Escape'); await expect(page.locator('.wmain .wlog')).toHaveText('18÷4＝4.5'); await right(page);
  expect(log).toEqual({errors: [], outside: []});
});

// 画面の大きさを変えて、いちばん長い文章を直接出す
for (const [w, h] of [[320, 568], [375, 667], [390, 780]]) test(`混み具合 ${w}×${h}：ボタンも、でんたくも1画面に入り、横にはみ出さない`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page); await begin(page);
  const long = [...ALL.values()].reduce((m, q) => { const k = `${q.type}${q.scene}`; if (!m[k] || q.text.length > m[k].text.length) m[k] = q; return m; }, {});
  const bad = await page.evaluate(async list => {
    const {renderWord} = await import('/js/subjects/math/word.js'), out = [], q = document.querySelector('#q'), low = s => Math.round(q.querySelector(s).getBoundingClientRect().bottom - innerHeight);
    for (const p of list) {
      scrollTo(0, 0); const item = {p, hint: 'x'}, end = renderWord(q, item, {answer() {}}), at = `${p.type} ${p.key}`, last = p.names ? '.wmain .tools' : '[data-check]';
      const wide = s => { const c = q.getBoundingClientRect(); for (const e of q.querySelectorAll('.wtab, .choices button, .wlog span')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < c.left || r.right > c.right || e.scrollWidth > e.clientWidth + 2 && e.tagName === 'BUTTON')) out.push(`${at} ${s} 横 ${e.textContent}`); } if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} ${s} 横`); };
      if (low(last) > 0) out.push(`${at} ${last} ${low(last)}`);
      for (const b of q.querySelectorAll('button')) if (b.offsetWidth && (b.offsetWidth < 44 || b.offsetHeight < 38)) out.push(`${at} 小さい ${b.textContent}`);
      wide('はじめ'); [...q.querySelectorAll('.wmain [data-calc]')].find(b => b.offsetWidth).click(); for (const k of '1350÷9＝1350÷7＝') q.querySelector(`.calc [data-key="${k}"]`).click();
      if (low('.calc .tools') > 0) out.push(`${at} でんたく ${low('.calc .tools')}`); if (q.querySelector('.wtab').getBoundingClientRect().top < 0) out.push(`${at} でんたくを開くと、表がかくれる`);
      wide('でんたく'); q.querySelector('.calc [data-calc]').click(); wide('計算のあと'); item.reveal(); wide('こたえ'); end();
    }
    return out;
  }, Object.values(long));
  expect(bad).toEqual([]);
});
