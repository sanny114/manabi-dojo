// 算数（計算道場の、5年生の小数のかけ算・小数のわり算）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {DECIMAL, build, make, help, judge, why, text, answerText, num} from '../js/subjects/math/decimal.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const MUL = 'math-g5-decimal-multiply', DIV = 'math-g5-decimal-divide', UNITS = [MUL, DIV];
const read = id => JSON.parse(fs.readFileSync(`content/math/${id}.json`, 'utf8')), typesOf = id => read(id).types.map(t => t.type);
const must = (ok, at) => { if (!ok) throw new Error(at); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 式を、分数（分子・分母とも整数）で計算し直して確かめる
const frac = s => { const [w, f = ''] = s.split('.'); return [BigInt(w + f), 10n ** BigInt(f.length)]; };
const calc = s => { const t = s.split(/([＋×÷])/); let [n, d] = frac(t[0]); for (let i = 1; i < t.length; i += 2) { const [x, y] = frac(t[i + 1]); [n, d] = t[i] === '×' ? [n * x, d * y] : t[i] === '÷' ? [n * y, d * x] : [n * y + x * d, d * y]; } return [n, d]; };
const eq = ([a, b], [c, d]) => a * d === c * b, under = ([a, b], [c, d]) => a * d < c * b;
const right3 = p => p.rest ? {q: p.ans, r: p.rest} : {v: p.ans};
const KEYS = t => { const [A, B] = t === 'decmul-hundredths' ? [[101, 999], [2, 99]] : t.startsWith('decmul') ? [[2, 99], [2, 99]] : [[1, 99], [2, 99]], out = []; for (let a = A[0]; a <= A[1]; a++) for (let b = B[0]; b <= B[1]; b++) out.push([a, b]); return out; };
const PRE = Object.fromEntries(DECIMAL.map(t => [t, make(t).key.split('_')[0]]));

/* ---------- 計算だけの部分 ---------- */
test('単元と型：5年生の中では、かけ算 → わり算 → 分数の順', () => {
  expect(UNITS.flatMap(typesOf)).toEqual(DECIMAL);
  const {units} = read('units'), all = units.flatMap(u => u.targets.map(t => t.conceptId)); expect(new Set(all).size).toBe(all.length);
  expect(units.filter(u => u.grade === 5).sort((a, b) => a.order - b.order).map(u => u.unitId).slice(0, 3)).toEqual([...UNITS, 'math-g5-fraction-add-subtract']);
  for (const id of UNITS) expect(units.find(u => u.unitId === id).targets.map(t => t.conceptId)).toEqual(read(id).types.map(t => t.conceptId));
});
test('作れる全部の問題：数、答え、ヒントと説明の式が正しく、番号から同じ問題にもどせる', () => {
  test.setTimeout(120_000); const count = {}, seen = new Set();
  for (const t of DECIMAL) for (const [a, b] of KEYS(t)) {
    const p = build(t, `${PRE[t]}_${a}_${b}`); if (!p) continue;
    const at = `${t} ${text(p)}`, one = [1n, 1n], x = frac(p.x), y = frac(p.y); count[t] = (count[t] || 0) + 1; must(!seen.has(text(p)), `${at} が2つの型にある`); seen.add(text(p));
    must(same(build(t, p.key), p) && judge(p, right3(p)) === 'ok' && p.ans.length <= 6 && !/\.\d*0$/.test(`${p.x} ${p.y} ${p.ans}`), at);
    if (p.rest) must(eq(calc(`${p.y}×${p.ans}＋${p.rest}`), x) && under(frac(p.rest), y) && /^[1-9]$/.test(p.ans) && /^0\.[1-9]$/.test(p.rest), at); else must(eq(calc(text(p)), frac(p.ans)), at);
    must(under(y, one) === ['decmul-whole', 'decmul-tenths', 'decdiv-whole', 'decdiv-tenths', 'decdiv-small', 'decdiv-rest'].includes(t), at);
    must(!!p.given === (p.op === '×' && !under(y, one)), at); if (p.given) { const [l, r] = p.given.split('＝'); must(eq(calc(l), frac(r)) && (t === 'decmul-zero') === r.endsWith('0'), at); }
    const {hint, lines} = help(p); must(lines.includes(`${text(p)}＝${answerText(p)}`) && !hint.includes('＝'), at);
    for (const s of [hint, ...lines]) {
      must(!/undefined|NaN|-/.test(s), `${at}：${s}`);
      if (!s.includes('あまり ')) for (const [, l, r] of s.matchAll(/([\d.]+(?:[＋×÷][\d.]+)+)＝([\d.]+)/g)) must(eq(calc(l), frac(r)), `${at}：${s}`);
      for (const [, l, r] of s.matchAll(/^([\d.÷]+)と ([\d.÷]+)は、答えが 同じ/g)) must(eq(calc(l), calc(r)), `${at}：${s}`);
      for (const [, v, n] of s.matchAll(/([\d.]+)は 0\.1が (\d+)こ/g)) must(eq(frac(v), calc(`0.1×${n}`)), `${at}：${s}`);
    }
    if (lines.at(-1).includes('小さくなるよ')) must(under(frac(p.ans), x), at); if (lines.at(-1).includes('大きくなるよ')) must(under(x, frac(p.ans)), at);
  }
  expect(count).toEqual({'decmul-whole': 56, 'decmul-tenths': 56, 'decmul-two': 5913, 'decmul-hundredths': 59130, 'decmul-zero': 648, 'decdiv-whole': 80, 'decdiv-tenths': 56, 'decdiv-over': 82, 'decdiv-small': 56, 'decdiv-rest': 296});
  expect([build('decmul-two', 'x1_25_36'), build('decmul-two', 'x2_24_36'), build('decmul-two', 'x1_024_36'), build('nai', 'x1_1_1'), build('decdiv-rest', 'w1_24_6'), build('decdiv-rest', 'こわれた番号'), build('decdiv-whole', 'w0_7_3')]).toEqual(Array(7).fill(null));
});
test('作り方：このごろ出した数字は出さない。終わりの0を消す型は、答えが整数の問題を半分にする', () => {
  for (const t of DECIMAL) { const old = []; for (let i = 0; i < 50; i++) { const p = make(t, old); must(p && !old.includes(p.key) && same(build(t, p.key), p), t); old.push(p.key); } }
  const n = Array.from({length: 2000}, () => make('decmul-zero')).filter(p => !p.ans.includes('.')).length; expect(Math.abs(n / 2000 - .5)).toBeLessThan(.06);
  expect([num(42, 2), num(6, 2), num(900, 2), num(850, 2), num(8164, 3), num(1, 1), num(20, 0)]).toEqual(['0.42', '0.06', '9', '8.5', '8.164', '0.1', '20']);
});
test('ヒントと説明の見本', () => {
  const h = (t, k) => { const {hint, lines} = help(build(t, k)); return [hint, ...lines]; }, small = '1より 小さい数を かけると、答えは もとの数より 小さくなるよ', big = '1より 小さい数で わると、答えは もとの数より 大きくなるよ';
  expect(h('decmul-whole', 'x0_6_7')).toEqual(['0.7は 0.1が 7こ分。6×7を 使って 考えよう', '6×7＝42', '0.1が 42こで 4.2', '6×0.7＝4.2', small]);
  expect(h('decmul-tenths', 'x1_6_7')).toEqual(['どちらも 10倍すると 6×7。答えは 何倍に なるかな', '6×7＝42', '10倍と 10倍で、100倍に なっている', '42÷100＝0.42', '0.6×0.7＝0.42', small]);
  expect(h('decmul-two', 'x1_24_36')).toEqual(['24×36は、どちらも 10倍した 式だよ。答えは 何倍に なっているかな', '10倍と 10倍で、100倍に なっている', '864÷100＝8.64', '2.4×3.6＝8.64']);
  expect(h('decmul-hundredths', 'x2_314_26')).toEqual(['314は 3.14の 100倍、26は 2.6の 10倍だよ。答えは 何倍に なっているかな', '100倍と 10倍で、1000倍に なっている', '8164÷1000＝8.164', '3.14×2.6＝8.164']);
  expect(h('decdiv-whole', 'w0_6_3')).toEqual(['どちらも 10倍して、整数の わり算に しよう', '6÷0.3と 60÷3は、答えが 同じ', '60÷3＝20', '6÷0.3＝20', big]);
  expect(h('decdiv-over', 'w1_96_16')).toEqual(['どちらも 10倍して、整数の わり算に しよう。16の 何こ分かな', '9.6÷1.6と 96÷16は、答えが 同じ', '96÷16＝6', '9.6÷1.6＝6', 'たしかめ 1.6×6＝9.6']);
  expect(h('decdiv-small', 'w2_42_7')).toEqual(['どちらも 10倍して、わる数を 整数に しよう', '0.42÷0.7と 4.2÷7は、答えが 同じ', '4.2は 0.1が 42こ', '42÷7＝6だから、0.1が 6こ', '0.42÷0.7＝0.6', big]);
  expect(h('decdiv-rest', 'w1_25_6')).toEqual(['どちらも 10倍すると 25÷6。あまりは、もとの 大きさに もどそう', '25÷6＝4 あまり 1', 'あまりも 10倍に なっているので 1÷10＝0.1', '2.5÷0.6＝4 あまり 0.1', 'たしかめ 0.6×4＋0.1＝2.5']);
});
test('答え合わせ：さいごの0と大きすぎるあまりは「おしい」。10倍したままのあまりは、まちがいとして言葉を出す', () => {
  const zero = 'おしい！ さいごの 0は いらないよ', z = build('decmul-zero', 'x1_25_36'), m = build('decmul-two', 'x1_24_36'), r = build('decdiv-rest', 'w1_25_6');
  expect(['9', '9.0', '9.00', '0.9', '90', '900', '9.01'].map(v => judge(z, {v}))).toEqual(['ok', zero, zero, 'ng', 'ng', 'ng', 'ng']); expect(['8.64', '8.640', '86.4', '864', '0.864'].map(v => judge(m, {v}))).toEqual(['ok', zero, 'ng', 'ng', 'ng']);
  const big = 'おしい！ あまりが 0.6より 大きいよ。まだ わけられるよ';
  expect([['4', '0.1'], ['4', '0.10'], ['3', '0.7'], ['4', '1'], ['4', '0.01'], ['5', '0.1'], ['1', '4']].map(([q, v]) => judge(r, {q, r: v}))).toEqual(['ok', zero, big, 'ng', 'ng', 'ng', 'ng']);
  expect([why(r, {q: '4', r: '1'}), why(r, {q: '3', r: '1'}), why(r, {q: '4', r: '0.2'}), why(m, {v: '86.4'})]).toEqual(['あまりの 1は、10倍した 数の あまりだよ。もとの 大きさに もどそう', '', '', '']);
});

/* ---------- 画面 ---------- */
const box = (page, k) => page.locator(`[data-box=${k}]`), key = (page, k) => page.locator(`.pad:visible [data-key="${k}"]`).click(), check = page => page.locator('[data-check]').click();
const now = async page => { // 画面の式を読んで、問題を作り直す
  const s = (await page.locator('.fsum').textContent()).replace('＝', ''), [x, y] = s.split(/[×÷]/), given = await page.locator('.given span').count(), rest = await box(page, 'r').count(), bare = v => Number(v.replace('.', ''));
  const p = DECIMAL.map(t => build(t, `${PRE[t]}_${bare(x)}_${bare(y)}`)).find(p => p && text(p) === s && !!p.given === !!given && !!p.rest === !!rest); if (!p) throw new Error(`読めない式：${s}`); return p;
};
const put = async (page, p) => { for (const v of Object.values(right3(p))) for (const c of v) await key(page, c); }; // 欄は自分でうつる
const right = async page => { const p = await now(page); await put(page, p); for (const [k, v] of Object.entries(right3(p))) await expect(box(page, k)).toHaveText(v); await check(page); await expect(fb(page)).toContainText('正解！'); return p; };
const tile = page => page.locator('[data-mode=calculation]'), pos = (page, i) => expect(page.locator('#pos')).toHaveText(`${i} / 5`);
const menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const enter = async (page, ids) => { const log = await open(page); await register(page); await pick(page, 'テストA'); await setRange(page, ids, 'math'); return log; };

test('かけ算：整数の計算を見て、小数点を打つ。さいごの0は「おしい」。つぎの日は、数字をかえて復習に出る', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page, [MUL]);
  await tile(page).click(); await pos(page, 1); await expect(page.locator('#unit')).toHaveText('小数のかけ算'); await expect(page.locator('[data-calc]')).toHaveCount(0);
  for (const t of read(MUL).types) await expect(page.locator('main').first()).not.toContainText(t.title);
  await expect(page.locator('.given')).toHaveCount(0); await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toContainText('0.1が'); await fits(page); await right(page); await expect(fb(page).locator('.steps')).toContainText('小さくなるよ'); await next(page);
  await right(page); await next(page);
  // 3問目：小数点を打ちわすれる → もう一度（同じ問題）
  await pos(page, 3); const p = await now(page); await expect(page.locator('.given')).toHaveText(`${p.given} を 使って 考えよう`); await fits(page); for (const c of String(p.a * p.b)) await key(page, c); await check(page); await expect(fb(page)).toContainText('何倍に なっているかな'); await fits(page);
  await fb(page).getByRole('button', {name: 'もう一度'}).click(); expect((await right(page)).key).toBe(p.key); await expect(fb(page).locator('.steps')).toContainText('100倍に なっている'); await fits(page); await next(page);
  expect((await right(page)).type).toBe('decmul-hundredths'); await fits(page); await next(page);
  const z = await now(page), dot = z.ans.includes('.'); for (const c of `${z.ans}${dot ? '' : '.'}0`) await key(page, c); await check(page); await expect(page.locator('.hint')).toHaveText('おしい！ さいごの 0は いらないよ'); await fits(page); await key(page, 'del'); if (!dot) await key(page, 'del'); await check(page); await expect(fb(page)).toContainText('正解！'); await next(page);
  await expect(page.locator('.score')).toHaveText('4 / 5'); await expect(page.locator('ul.words li')).toHaveCount(5); await fits(page);
  const {attempts} = await dump(page), first = attempts.filter(a => a.first); expect(first.map(a => a.questionId.split(/[.:]/)[1])).toEqual(typesOf(MUL)); expect(first.map(a => a.hintUsed)).toEqual([true, false, false, false, true]); expect(attempts.every(a => a.unitId === MUL && a.skill === 'calculate')).toBe(true);
  await page.reload(); await expect(page.locator('ul.words li', {hasText: text(p)})).toHaveCount(1);
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  const old = attempts.map(a => a.questionId.split(':')[1]); for (let i = 1; i <= 5; i++) { await pos(page, i); expect(old).not.toContain((await right(page)).key); await next(page); }
  await expect(page.locator('.lap')).toContainText('小数のかけ算 1周 できたよ！'); expect(log).toEqual({errors: [], outside: []});
});

test('わり算：あまりにも小数点を打てる。10倍したままのあまりは、言葉が出て、まちがいとして残る', async ({page}) => {
  await startAt(page); const log = await enter(page, [DIV]); await tile(page).click();
  for (let i = 1; i <= 4; i++) { await pos(page, i); await fits(page); await right(page); await fits(page); await next(page); }
  await pos(page, 5); const p = await now(page), m = p.a % p.b; await expect(page.locator('.given')).toHaveText('答えは 整数で、あまりも 出そう'); await fits(page);
  // 欄のうつり方：答えの欄には「.」が入らない。あまりの欄は「.」から打つと 0. になる
  await key(page, '.'); await expect(box(page, 'q')).toHaveText('こたえ'); await key(page, p.ans); await expect(box(page, 'r')).toHaveAttribute('aria-pressed', 'true'); await key(page, '.'); await expect(box(page, 'r')).toHaveText('0.'); await expect(page.locator('[data-check]')).toBeDisabled();
  await key(page, 'del'); await key(page, 'del'); await key(page, m); await check(page); await expect(fb(page)).toContainText(`あまりの ${m}は、10倍した 数の あまりだよ。もとの 大きさに もどそう`); await expect(fb(page)).not.toContainText(p.rest); await fits(page);
  await fb(page).getByRole('button', {name: 'もう一度'}).click(); await expect(box(page, 'r')).toHaveText('あまり'); await page.keyboard.type(`${p.ans}${p.rest}`); await expect(box(page, 'r')).toHaveText(p.rest); await page.keyboard.press('Enter'); await expect(fb(page)).toContainText('正解！'); await expect(fb(page).locator('.steps')).toContainText(`たしかめ ${p.y}×${p.ans}＋${p.rest}＝${p.x}`); await fits(page); await next(page);
  const {attempts} = await dump(page); expect(attempts.filter(a => a.first).map(a => a.result)).toEqual(['correct', 'correct', 'correct', 'correct', 'incorrect']); expect(log).toEqual({errors: [], outside: []});
});

for (const [w, h] of [[320, 568], [375, 667], [390, 780]]) test(`画面 ${w}×${h}：どの型も、こたえあわせまで1画面に入り、重ならない`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page, UNITS); await tile(page).click(); await pos(page, 1);
  const bad = await page.evaluate(async () => {
    const {renderBoxes, steps} = await import('/js/subjects/math/boxes.js'), {DECIMAL, make, help, text} = await import('/js/subjects/math/decimal.js'), out = [], q = document.querySelector('#q');
    for (const t of DECIMAL) for (const p of [0, 1].map(k => Array.from({length: 200}, () => make(t)).reduce((m, p) => { const f = p => (k ? help(p).hint : p.given + text(p)).length; return f(p) > f(m) ? p : m; }))) {
      scrollTo(0, 0); const at = `${t} ${p.key}`, end = renderBoxes(q, {p, hint: help(p).hint}, {answer() {}}); for (const b of q.querySelectorAll('.fbox')) if (b.scrollWidth > b.clientWidth || b.firstElementChild.getBoundingClientRect().width > b.clientWidth) out.push(`${at} 空の欄の「${b.textContent}」がはみ出す`);
      for (const k of p.rest ? '80.88' : '88.888') q.querySelector(`[data-key="${k}"]`).click(); q.querySelector('[data-hint]').click();
      const low = Math.round(q.querySelector('[data-check]').getBoundingClientRect().bottom - innerHeight); if (low > 0) out.push(`${at} こたえあわせ ${low}`); if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} 横`);
      for (const b of q.querySelectorAll('.btn, .fbox, .pad button')) { if (b.scrollWidth > b.clientWidth) out.push(`${at} 「${b.textContent}」の字が切れる`); const r = b.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) out.push(`${at} 「${b.textContent}」が小さい ${Math.round(r.width)}×${Math.round(r.height)}`); }
      const r = [...q.querySelectorAll('button, .fsum, .given, .fin2>span')].map(b => [b.textContent, b.getBoundingClientRect()]).filter(x => x[1].width);
      for (const [i, [a, x]] of r.entries()) for (const [b, y] of r.slice(i + 1)) if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) out.push(`${at} 「${a}」と「${b}」が重なる`);
      end(); q.innerHTML = steps(p); if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} 説明が横にはみ出す`);
      for (const e of q.querySelectorAll('.eqn')) if (e.getClientRects().length > 1) out.push(`${at} 「${e.textContent}」が2行に割れる`);
    }
    return out;
  });
  expect(bad).toEqual([]);
});
