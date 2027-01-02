// 算数（計算道場の、2けたのたし算・ひき算、あまりのあるわり算、小数のたし算・ひき算、分母が同じ分数）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {MIDDLE, build, make, help, judge, text, answerText} from '../js/subjects/math/middle.js';
import * as fraction from '../js/subjects/math/fraction.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const TWO = 'math-g2-two-digit', REM = 'math-g3-remainder', DEC = 'math-g4-decimal', SAME = 'math-g4-fraction-same', UNITS = [TWO, REM, DEC, SAME];
const read = id => JSON.parse(fs.readFileSync(`content/math/${id}.json`, 'utf8')), typesOf = id => read(id).types.map(t => t.type);
const cents = s => { const [w, f = ''] = s.split('.'); return Number(w) * 10000 + Number(f.padEnd(4, '0')); }; // 小数を整数に直して確かめる
const calc = s => { const t = s.split(/([＋−×])/); let v = cents(t[0]); for (let i = 1; i < t.length; i += 2) v = t[i] === '＋' ? v + cents(t[i + 1]) : t[i] === '−' ? v - cents(t[i + 1]) : v * Number(t[i + 1]); return v; };
const right3 = p => p.op === '÷' ? {q: String(p.ans), r: String(p.rest)} : p.type.startsWith('dec') ? {v: answerText(p)} : {h: p.ans > 99 ? '1' : '', t: String(Math.floor(p.ans / 10) % 10), o: String(p.ans % 10)};

// 何万回も確かめるところは、expect だと時間がかかりすぎるので、ふつうの比べ方にする
const must = (ok, at) => { if (!ok) throw new Error(at); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- 計算だけの部分 ---------- */
test('単元と型：IDと並び順。学年の中では、2けたが九九の前、あまりがわり算のあと', () => {
  expect([TWO, REM, DEC].flatMap(typesOf)).toEqual(MIDDLE); expect(typesOf(SAME)).toEqual(['add-same', 'sub-same', 'add-sameover', 'add-samemixed', 'sub-samemixed']);
  const {units} = read('units'), all = units.flatMap(u => u.targets.map(t => t.conceptId)); expect(new Set(all).size).toBe(all.length);
  expect([...units].sort((a, b) => a.grade - b.grade || a.order - b.order).map(u => u.unitId)).toEqual(['math-g1-add', 'math-g1-subtract', 'math-g1-clock', 'math-g1-story', TWO, 'math-g2-kuku', 'math-g2-time', 'math-g2-story', 'math-g2-measure', 'math-g3-divide', REM, 'math-g3-multiply-one', 'math-g3-multiply-two', 'math-g3-time', 'math-g3-story', 'math-g3-measure', 'math-g4-divide-one', 'math-g4-divide-two', DEC, SAME, 'math-g4-area', 'math-g5-decimal-multiply', 'math-g5-decimal-divide', 'math-g5-fraction-add-subtract', 'math-g5-ratio', 'math-g5-per-unit', 'math-g5-speed', 'math-g5-area']);
  for (const id of UNITS) expect(units.find(u => u.unitId === id).targets.map(t => t.conceptId)).toEqual(read(id).types.map(t => t.conceptId));
});
test('2けた・あまり：作れる全部の問題の数と、答えが正しい', () => {
  const count = {}, seen = new Set();
  for (const t of MIDDLE.filter(t => !t.startsWith('dec'))) for (let a = 1; a < 100; a++) for (let b = 1; b < 100; b++) for (const m of 'asd') {
    const p = build(t, `${m}${a}_${b}`); if (!p) continue;
    const at = `${t} ${text(p)}`; count[t] = (count[t] || 0) + 1; must(!seen.has(text(p)), `${at} が2つの型にある`); seen.add(text(p));
    if (p.op === '÷') must(p.ans * b + p.rest === a && p.rest > 0 && p.rest < b && p.ans > 0 && p.ans < 10, at);
    else must(p.ans === (p.op === '＋' ? a + b : a - b) && p.ans >= 10 && a > 9 && b > 9, at);
  }
  expect(count).toEqual({'add2-plain': 1944, 'add2-carry': 1260, 'add2-hundred': 4815, 'sub2-plain': 1944, 'sub2-borrow': 1260, 'rem-2-5': 45, 'rem-3-4': 38, 'rem-6-7': 66, 'rem-8-9': 75, 'rem-borrow': 100});
  expect([build('add2-plain', 'a47_38'), build('add2-plain', 's68_25'), build('dec-add-1', 'a240_380'), build('nai', 'a1_1'), build('rem-2-5', 'こわれた番号'), build('rem-2-5', 'd30_5')]).toEqual([null, null, null, null, null, null]);
});
test('どの型も、作った問題の答え・ヒント・説明が正しく、番号から同じ問題にもどせる', () => {
  for (const t of MIDDLE) for (let i = 0; i < 1500; i++) {
    const p = make(t), at = `${t} ${text(p)}`, {hint, lines} = help(p);
    must(same(build(t, p.key), p) && judge(p, right3(p)) === 'ok', at);
    if (p.op !== '÷') must(cents(answerText(p)) === calc(text(p)), at);
    if (t.startsWith('dec')) { const n = text(p).split(p.op).map(x => (x.split('.')[1] || '').length); must((t === 'dec-uneven' ? n[0] !== n[1] : n[0] === n[1] && n[0] === Number(t.at(-1))) && Math.max(...text(p).split(p.op).map(Number), Number(answerText(p))) < 10 && p.ans > 0 && !/\.\d*0$/.test(answerText(p)), at); }
    for (const s of [hint, ...lines]) { must(!/undefined|NaN|-/.test(s), `${at}：${s}`); for (const [, l, r] of s.matchAll(/([\d.]+(?:[＋−×][\d.]+)+)＝([\d.]+)/g)) must(calc(l) === cents(r), `${at}：${s}`); for (const [, x, y] of s.matchAll(/^([\d.]+)は ([\d.]+)と 同じ/g)) must(cents(x) === cents(y), `${at}：${s}`); }
    must(lines.includes(`${text(p)}＝${answerText(p)}`) && !hint.includes(`${text(p)}＝`), at);
  }
  const ops = new Set(Array.from({length: 60}, () => make('dec-uneven').op)); expect(ops.size).toBe(2); // けたの数がちがう小数は、たし算も ひき算も出る
});
test('ヒントと説明の見本', () => {
  const h = (t, k) => { const {hint, lines} = help(build(t, k)); return [hint, ...lines]; };
  expect(h('add2-carry', 'a47_38')).toEqual(['7＋8＝15だよ。十のくらいに 1 くり上がるよ', '一のくらい 7＋8＝15', '十のくらいに 1 くり上がる', '十のくらい 1＋4＋3＝8', '47＋38＝85']);
  expect(h('sub2-borrow', 's52_27')).toEqual(['2から 7は ひけないね。十のくらいから 1 かりよう', '一のくらい 12−7＝5', '十のくらいは 1 かしたので 4', '十のくらい 4−2＝2', '52−27＝25']);
  expect(h('rem-6-7', 'd45_6')).toEqual(['6の だんで、45を こえない いちばん 大きい数は？', '6×7＝42', '45−42＝3', '45÷6＝7 あまり 3', 'たしかめ 6×7＋3＝45']);
  expect(h('dec-add-1', 'ha240_380')).toEqual(['0.1が 何こ分かで 考えよう', '0.1が 24こと 38こで 62こ', '2.4＋3.8＝6.2']); expect(h('dec-sub-2', 'hs532_175')).toEqual(['0.01が 何こ分かで 考えよう', '0.01が 532こから 175こ ひいて 357こ', '5.32−1.75＝3.57']);
  expect(h('dec-uneven', 'hs600_274')).toEqual(['6は 6.00と 同じだよ', '6.00−2.74 と 考える', '6−2.74＝3.26']); expect(h('dec-uneven', 'ha420_135')[0]).toBe('4.2は 4.20と 同じだよ');
});
test('答え合わせ：あまりが大きすぎる・小数のさいごの0は「おしい」', () => {
  const r = build('rem-2-5', 'd37_5'), d = build('dec-add-1', 'ha240_360'), D = v => judge(d, {v}), big = 'おしい！ あまりが 5より 大きいよ。まだ わけられるよ', zero = 'おしい！ さいごの 0は いらないよ';
  expect([['7', '2'], ['6', '7'], ['5', '12'], ['7', '3'], ['8', '2'], ['2', '7']].map(([q, r1]) => judge(r, {q, r: r1}))).toEqual(['ok', big, big, 'ng', 'ng', 'ng']);
  expect(['6', '6.0', '6.00', '0.6', '60', '6.01', '5.9', '6.0001'].map(D)).toEqual(['ok', zero, zero, 'ng', 'ng', 'ng', 'ng', 'ng']);
  const t = build('add2-carry', 'a47_38'); expect([judge(t, {h: '', t: '8', o: '5'}), judge(t, {h: '1', t: '8', o: '5'}), judge(t, {h: '', t: '7', o: '5'}), judge(build('add2-hundred', 'a74_58'), {h: '', t: '3', o: '2'})]).toEqual(['ok', 'ng', 'ng', 'ng']);
});
test('分母が同じ分数：約分がいる問題と、答えが整数の問題は出さない', () => {
  const gcd = (a, b) => b ? gcd(b, a % b) : a, count = {};
  for (const t of typesOf(SAME)) {
    for (let b = 2; b <= 12; b++) for (let a = 1; a < b; a++) for (let c = 1; c < b; c++) for (const w1 of t.endsWith('mixed') ? [1, 2, 3, 4] : [0]) for (const w2 of t.endsWith('mixed') ? [1, 2, 3] : [0]) if (fraction.build(t, [w1, a, b, w2, c, b])) count[t] = (count[t] || 0) + 1;
    let step = 0; for (let i = 0; i < 1500; i++) {
      const p = fraction.make(t), at = `${t} ${fraction.key(p)}`, v = (p.w1 * p.b + p.a) + p.sign * (p.w2 * p.b + p.c);
      must(p.b === p.d && p.b >= 3 && p.b <= 10 && p.m === p.b && p.n === v && v > 0 && gcd(v, p.b) === 1 && same(fraction.build(t, fraction.parse(fraction.key(p))), p) && fraction.judge(p, {w: '', n: String(p.n), d: String(p.m)}) === 'ok', at);
      if (!t.endsWith('mixed')) must((v > p.b) === (t === 'add-sameover'), at); else step += p.sign > 0 ? p.a + p.c > p.b : p.a < p.c;
      must(!/undefined|NaN|そろえて/.test(fraction.hint(p)), at);
    }
    if (t.endsWith('mixed')) expect(Math.abs(step / 1500 - .5), t).toBeLessThan(.08);
  }
  expect(count).toEqual({'add-same': 77, 'sub-same': 77, 'add-sameover': 77, 'add-samemixed': 1848, 'sub-samemixed': 924});
  expect(fraction.hint(fraction.build('sub-samemixed', [3, 1, 5, 1, 3, 5]))).toBe('5分の1から 5分の3は ひけないね。3の 1つ分を 5分の5に かえよう');
});

/* ---------- 画面 ---------- */
const box = (page, k) => page.locator(`[data-box=${k}]`), key = (page, k) => page.locator(`.pad:visible [data-key="${k}"]`).click(), check = page => page.locator('[data-check]').click();
// 画面の式を読んで、問題を作り直す
const now = async page => {
  const s = await page.evaluate(() => { const c = document.querySelector('.csum'); if (c) return c.getAttribute('aria-label'); return [...document.querySelector('.fsum').childNodes].map(n => n.className === 'minus' ? '−' : n.textContent).join('').replace('＝', ''); });
  const op = s.match(/[＋−÷]/)[0], [a, b] = s.split(op), m = {'＋': 'a', '−': 's', '÷': 'd'}[op];
  const dec = await page.locator('.fx.dec').count(), x = v => dec ? cents(v) / 100 : v; return MIDDLE.map(t => build(t, `${dec ? 'h' : ''}${m}${x(a)}_${x(b)}`)).find(Boolean);
};
const put = async (page, p) => { const v = right3(p); if (v.v) for (const c of v.v) await key(page, c); else for (const k of p.op === '÷' ? ['q', 'r'] : ['o', 't', 'h']) if (v[k]) await key(page, v[k]); }; // 欄は自分でうつる
const right = async page => { const p = await now(page); await put(page, p); for (const [k, v] of Object.entries(right3(p))) if (v) await expect(box(page, k)).toHaveText(v); await check(page); await expect(fb(page)).toContainText('正解！'); return p; };
const menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const tile = page => page.locator('[data-mode=calculation]'), pos = (page, i) => expect(page.locator('#pos')).toHaveText(`${i} / 5`);
const enter = async (page, ids) => { const log = await open(page); await register(page); await pick(page, 'テストA'); await setRange(page, ids, 'math'); return log; };
const frac = async page => { // 分数の画面
  const nums = await page.locator('.fsum').evaluate(el => [...el.querySelectorAll('.mx')].flatMap(m => [parseInt(m.firstChild.nodeType === 3 ? m.firstChild.data : 0) || 0, ...[...m.querySelectorAll('i')].map(i => Number(i.textContent))])), op = await page.locator('.fsum .minus').count() ? 'sub' : 'add';
  const p = ['same', 'sameover', 'samemixed'].map(k => fraction.build(`${op}-${k}`, nums)).find(Boolean); for (const [k, v] of [['d', p.m], ['n', p.n]]) { await box(page, k).click(); for (const c of String(v)) await key(page, c); } await check(page); await expect(fb(page)).toContainText('正解！'); return p;
};

test('2けた：筆算の形で、一のくらいから入れる。つぎの日は、数字をかえて復習に出る', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page, [TWO]);
  await tile(page).click(); await pos(page, 1); await expect(page.locator('#unit')).toHaveText('2けたのたし算・ひき算'); await expect(page.locator('[data-calc]')).toHaveCount(0); await expect(page.locator('.cans .fbox')).toHaveCount(3); await fits(page);
  for (const t of read(TWO).types) await expect(page.locator('main').first()).not.toContainText(t.title);
  // 1問目：欄のうつり方と、けす。まちがい → もう一度（同じ問題）
  const p = await now(page); await expect(box(page, 'o')).toHaveAttribute('aria-pressed', 'true'); await key(page, 9); await expect(box(page, 't')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('[data-check]')).toBeDisabled();
  await key(page, 'del'); await expect(box(page, 'o')).toHaveText('一'); await key(page, 9); await key(page, 9); await expect(box(page, 'h')).toHaveAttribute('aria-pressed', 'true'); await key(page, 9); await box(page, 't').click(); await key(page, 8); await expect(page.locator('.cans')).toHaveText('989');
  await check(page); await expect(fb(page)).toContainText('一のくらいから'); await expect(page.locator('.pad')).toHaveCount(0); await fits(page); await fb(page).getByRole('button', {name: 'もう一度'}).click(); expect((await right(page)).key).toBe(p.key); await expect(box(page, 'h')).toBeHidden(); await expect(fb(page).locator('.steps')).toContainText('十のくらい'); await next(page);
  // 2問目：ヒント、3問目：答えが100より大きい、4・5問目：ひき算
  await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toContainText('くり上がるよ'); await fits(page); await right(page); await next(page);
  expect((await right(page)).ans).toBeGreaterThan(99); await next(page); await expect(page.locator('.cans .fbox')).toHaveCount(2); await right(page); await next(page); await right(page); await next(page);
  await expect(page.locator('.score')).toHaveText('4 / 5'); await expect(page.locator('ul.words li')).toHaveCount(5); await fits(page);
  const {attempts} = await dump(page); expect(attempts.filter(a => a.first).map(a => a.questionId.split(/[.:]/)[1])).toEqual(typesOf(TWO)); expect(attempts.every(a => a.unitId === TWO && a.skill === 'calculate')).toBe(true); expect(attempts.filter(a => a.first).map(a => a.hintUsed)).toEqual([false, true, false, false, false]);
  await page.reload(); await expect(page.locator('ul.words li', {hasText: text(p)})).toHaveCount(1);
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  const old = attempts.map(a => a.questionId.split(':')[1]); for (let i = 1; i <= 5; i++) { await pos(page, i); expect(old).not.toContain((await right(page)).key); await next(page); }
  await expect(page.locator('.lap')).toContainText('2けたのたし算・ひき算 1周 できたよ！'); expect(log).toEqual({errors: [], outside: []});
});

test('あまり：大きすぎるあまりは「おしい」で直せる。キーボードでも入れられる', async ({page}) => {
  await startAt(page); const log = await enter(page, [REM]); await tile(page).click(); await pos(page, 1); await fits(page);
  let p; for (let i = 1; i <= 5; i++) { // 答えが2以上の問題で、1つ少なく答える
    await pos(page, i); p = await now(page);
    if (p.ans > 1) { await key(page, p.ans - 1); for (const c of String(p.rest + p.b)) await key(page, c); await check(page); await expect(page.locator('.hint')).toHaveText(`おしい！ あまりが ${p.b}より 大きいよ。まだ わけられるよ`); await fits(page); await expect(box(page, 'q')).toHaveAttribute('aria-pressed', 'true'); }
    await page.keyboard.type(`${p.ans}${p.rest}`); await expect(box(page, 'q')).toHaveText(String(p.ans)); await expect(box(page, 'r')).toHaveText(String(p.rest)); await page.keyboard.press('Enter'); await expect(fb(page)).toContainText('正解！'); await expect(fb(page).locator('.steps')).toContainText(`たしかめ ${p.b}×${p.ans}＋${p.rest}＝${p.a}`); await fits(page); await next(page);
  }
  await expect(page.locator('.lap')).toContainText('あまりのあるわり算 1周 できたよ！'); const {attempts} = await dump(page); expect(attempts).toHaveLength(5); expect(attempts.some(a => a.hintUsed)).toBe(true); expect(log).toEqual({errors: [], outside: []});
});

test('小数：さいごの0は「おしい」で直せる。やめたあとは、キーボードに反応しない', async ({page}) => {
  await startAt(page); const log = await enter(page, [DEC]); await tile(page).click(); await pos(page, 1); await fits(page);
  const p = await now(page), a = answerText(p); for (const c of a.includes('.') ? `${a}0` : `${a}.0`) await key(page, c); await check(page); await expect(page.locator('.hint')).toHaveText('おしい！ さいごの 0は いらないよ'); await fits(page); expect((await dump(page)).attempts).toHaveLength(0);
  await key(page, 'del'); if (!a.includes('.')) { await expect(page.locator('[data-check]')).toBeDisabled(); await key(page, 'del'); } await expect(box(page, 'v')).toHaveText(a); await check(page); await expect(fb(page)).toContainText('正解！'); await fits(page); await next(page);
  for (let i = 2; i <= 4; i++) { await pos(page, i); await right(page); await next(page); }
  await pos(page, 5); await page.keyboard.type('.5'); await expect(box(page, 'v')).toHaveText('0.5'); await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); await expect(tile(page)).toContainText('1周目 4／5'); await page.keyboard.type('12');
  expect((await dump(page)).attempts.map(a => a.hintUsed).filter(Boolean)).toHaveLength(1); expect(log).toEqual({errors: [], outside: []});
});

test('分母が同じ分数：5問で1周。でんたくは使える。4つの単元は、やさしい順に進む', async ({page}) => {
  test.slow(); await startAt(page); const log = await enter(page, UNITS); await tile(page).click();
  for (const name of ['2けたのたし算・ひき算', 'あまりのあるわり算', '小数のたし算・ひき算', '分母が同じ分数']) {
    for (let i = 1; i <= 5; i++) {
      await pos(page, i); await expect(page.locator('#unit')).toHaveText(name);
      if (name === '分母が同じ分数') { await expect(page.locator('.fmain [data-calc]')).toBeVisible(); await fits(page); const p = await frac(page); await expect(fb(page).locator('.steps')).not.toContainText('そろえる'); if (!p.w1) await expect(fb(page).locator('.steps')).toContainText('分母は そのまま'); } else await right(page);
      await fits(page); await next(page);
    }
    await expect(page.locator('.lap')).toContainText(`${name} 1周 できたよ！`); await fits(page); await menu(page); await fits(page); await tile(page).click();
  }
  await expect(page.locator('#unit')).toHaveText('2けたのたし算・ひき算'); expect(log).toEqual({errors: [], outside: []});
});

for (const [w, h] of [[320, 568], [375, 667], [390, 780]]) test(`画面 ${w}×${h}：どの型も、こたえあわせまで1画面に入り、重ならない`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page, UNITS); await tile(page).click(); await pos(page, 1);
  const bad = await page.evaluate(async sames => {
    const {renderBoxes, steps} = await import('/js/subjects/math/boxes.js'), {MIDDLE, make, help} = await import('/js/subjects/math/middle.js'), F = await import('/js/subjects/math/fraction.js'), {renderCalc} = await import('/js/subjects/math/calc.js'), out = [], q = document.querySelector('#q');
    const see = (at, hint = true) => {
      if (hint) q.querySelector('[data-hint]').click(); const low = Math.round(q.querySelector('[data-check]').getBoundingClientRect().bottom - innerHeight);
      if (low > 0) out.push(`${at} こたえあわせ ${low}`); for (const b of q.querySelectorAll('.tools .btn')) if (b.scrollWidth > b.clientWidth) out.push(`${at} 「${b.textContent}」の字が切れる`); if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} 横`);
      const r = [...q.querySelectorAll('button, .fsum, .csum')].map(b => [b.textContent, b.getBoundingClientRect()]).filter(x => x[1].width);
      for (const [i, [a, x]] of r.entries()) for (const [b, y] of r.slice(i + 1)) if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) out.push(`${at} 「${a}」と「${b}」が重なる`);
    };
    for (const t of MIDDLE) for (const p of [0, 1].map(k => Array.from({length: 200}, () => make(t)).reduce((m, p) => { const f = p => k ? help(p).hint.length : `${p.a}${p.b}`.length + (p.op === '−' ? .5 : 0); return f(p) > f(m) ? p : m; }))) {
      scrollTo(0, 0); const end = renderBoxes(q, {p, hint: help(p).hint}, {answer() {}}); for (const k of t.startsWith('dec') ? '88.888' : '888') q.querySelector(`[data-key="${k}"]`).click(); see(`${t} ${p.key}`); end();
      q.innerHTML = steps(p); if (document.documentElement.scrollWidth > innerWidth) out.push(`${t} ${p.key} 説明が横にはみ出す`);
    }
    for (const t of sames) { scrollTo(0, 0); const p = F.build(t, F.SAFE[t]), end = renderCalc(q, {p, hint: F.hint(p)}, {answer() {}}); see(t, false); end(); } // 分数は、5年生の分数と同じ画面なので、ヒントを出す前だけ確かめる
    return out;
  }, typesOf(SAME));
  expect(bad).toEqual([]);
});
