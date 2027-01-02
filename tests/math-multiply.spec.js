// 算数（計算道場の、3年生のかけ算の筆算：1けたをかける・2けたをかける）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {MULTIPLY, build, make, help, judge, text, answerText} from '../js/subjects/math/multiply.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const ONE = 'math-g3-multiply-one', TWO = 'math-g3-multiply-two', UNITS = [ONE, TWO];
const read = id => JSON.parse(fs.readFileSync(`content/math/${id}.json`, 'utf8')), typesOf = id => read(id).types.map(t => t.type);
const must = (ok, at) => { if (!ok) throw new Error(at); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const want = p => p.rows.map(r => r.want);

/* ---------- 計算だけの部分 ---------- */
test('単元と型：3年生の中では、あまりのあるわり算のあと', () => {
  expect(UNITS.flatMap(typesOf)).toEqual(MULTIPLY);
  const {units} = read('units'), all = units.flatMap(u => u.targets.map(t => t.conceptId)); expect(new Set(all).size).toBe(all.length);
  expect(units.filter(u => u.grade === 3).sort((a, b) => a.order - b.order).map(u => u.unitId).slice(1, 4)).toEqual(['math-g3-remainder', ...UNITS]);
  for (const id of UNITS) expect(units.find(u => u.unitId === id).targets.map(t => t.conceptId)).toEqual(read(id).types.map(t => t.conceptId));
});
test('作れる全部の問題：数、段、ヒントと説明の式が正しく、番号から同じ問題にもどせる', () => {
  test.setTimeout(120_000); const count = {}, seen = new Set();
  const calc = s => s.split('＋').map(x => x.split('×').map(Number).reduce((a, b) => a * b)).reduce((a, b) => a + b);
  for (let a = 1; a <= 1000; a++) for (let b = 1; b <= 100; b++) for (const t of (a > 100 ? ['mul1-three', 'mul1-zero', 'mul2-three'] : MULTIPLY)) {
    const p = build(t, `m${a}_${b}`); if (!p) continue;
    const at = `${t} ${text(p)}`, {hint, lines} = help(p), w = want(p); count[t] = (count[t] || 0) + 1; must(!seen.has(text(p)), `${at} が2つの型にある`); seen.add(text(p));
    must(same(build(t, p.key), p) && a % 10 > 0 && w.at(-1) === a * b && answerText(p) === String(a * b) && judge(p, w).ok, at);
    must(w.length === (b > 9 && b % 10 ? 3 : 1) && (w.length === 1 || w[0] + w[1] * 10 === a * b), at);
    must(p.rows.every(r => String(r.want).length <= r.n && r.n === String(a).length + (r.want === a * b && b > 9 ? 2 : 1)), `${at} の欄の数`);
    must(lines.at(-1) === `${text(p)}＝${a * b}` && !hint.includes(a * b), at);
    for (const s of [hint, ...lines]) { must(!/undefined|NaN|false|-/.test(s), `${at}：${s}`); for (const [, l, r] of s.matchAll(/(\d+(?:[＋×]\d+)+)＝(\d+)/g)) must(calc(l) === Number(r), `${at}：${s}`); }
  }
  expect(count).toEqual({'mul1-plain': 34, 'mul1-carry': 58, 'mul1-hundred': 556, 'mul1-three': 5728, 'mul1-zero': 614, 'mul2-tens': 648, 'mul2-plain': 122, 'mul2-carry': 999, 'mul2-big': 5440, 'mul2-three': 59049});
  expect([build('mul1-plain', 'm20_3'), build('mul1-plain', 'm27_3'), build('mul2-big', 'm046_38'), build('mul2-three', 'm305_24'), build('nai', 'm23_3'), build('mul2-tens', 'こわれた番号')]).toEqual(Array(6).fill(null));
});
test('作り方：このごろ出した数字は出さない', () => {
  for (const t of MULTIPLY) { const old = []; for (let i = 0; i < 20; i++) { const p = make(t, old); must(p && !old.includes(p.key) && same(build(t, p.key), p), t); old.push(p.key); } }
});
test('ヒントと説明の見本', () => {
  const h = (t, k) => { const {hint, lines} = help(build(t, k)); return [hint, ...lines]; };
  expect(h('mul1-plain', 'm23_3')).toEqual(['一のくらいから じゅんに かけよう', '一のくらい 3×3＝9', '十のくらい 2×3＝6', '23×3＝69']);
  expect(h('mul1-carry', 'm27_3')).toEqual(['7×3＝21だよ。十のくらいに 2 くり上がるよ', '一のくらい 7×3＝21', '十のくらい 2×3＝6、2 くり上がって 6＋2＝8', '27×3＝81']);
  expect(h('mul1-hundred', 'm47_6')[0]).toBe('一のくらいから じゅんに かけよう。くり上がった 数も たそう'); expect(h('mul1-hundred', 'm72_3')[0]).toBe('一のくらいから じゅんに かけよう');
  expect(h('mul1-three', 'm243_6').slice(1)).toEqual(['一のくらい 3×6＝18', '十のくらい 4×6＝24、1 くり上がって 24＋1＝25', '百のくらい 2×6＝12、2 くり上がって 12＋2＝14', '243×6＝1458']);
  expect(h('mul1-zero', 'm305_4')).toEqual(['十のくらいの 0にも 4を かけよう', '一のくらい 5×4＝20', '十のくらい 0×4＝0、2 くり上がって 0＋2＝2', '百のくらい 3×4＝12', '305×4＝1220']);
  expect(h('mul2-tens', 'm46_30')).toEqual(['30は 3の 10倍だよ。一のくらいに 0を 書いて、46×3を しよう', '46×3＝138', '10倍して 1380', '46×30＝1380']);
  expect(h('mul2-big', 'm46_38')).toEqual(['1だん目は 46×8、2だん目は 46×3だよ', '1だん目 46×8＝368', '2だん目 46×3＝138', '十のくらいから 書いたので、2だん目は 1380', '368＋1380＝1748', '46×38＝1748']);
});
test('答え合わせ：最後の答えで決め、ずれた段と、まちがいに合わせた言葉を返す', () => {
  const j = (t, k, ...got) => { const {ok, bad, why} = judge(build(t, k), got); return [ok, bad, why]; }, carry = 'くり上がった 数を たしわすれて いないかな';
  expect(j('mul1-hundred', 'm47_6', 242)).toEqual([false, [0], carry]); expect(j('mul1-hundred', 'm47_6', 283)).toEqual([false, [0], '']);
  for (const v of [1448, 1258, 1248]) expect(j('mul1-three', 'm243_6', v)).toEqual([false, [0], carry]); // 1つだけ忘れても、ぜんぶ忘れても
  expect(j('mul1-zero', 'm305_4', 140)).toEqual([false, [0], '十のくらいの 0にも 4を かけよう']);
  expect(j('mul2-tens', 'm46_30', 138)).toEqual([false, [0], '138は 46×3の 答えだよ。30は 3の 10倍だよ']);
  expect(j('mul2-big', 'm46_38', 328, 138, 1708)).toEqual([false, [0], '1だん目の 46×8を 見直そう']); expect(j('mul2-big', 'm46_38', 368, 128, 1648)).toEqual([false, [1], '2だん目の 46×3を 見直そう']); expect(j('mul2-big', 'm46_38', 328, 128, 1608)).toEqual([false, [0, 1], '1だん目の 46×8を 見直そう']);
  expect(j('mul2-big', 'm46_38', 368, 138, 1648)).toEqual([false, [2], '1だん目と 2だん目は 合っているよ。たし算を 見直そう']); expect(j('mul2-big', 'm46_38', 328, 138, 1748)).toEqual([true, [], '']);
});

/* ---------- 画面 ---------- */
const box = (page, r, k) => page.locator(`[data-box="${r}-${k}"]`), key = (page, k) => page.locator(`.pad [data-key="${k}"]`).click(), check = page => page.locator('[data-check]').click(), rows = page => page.locator('[data-rows] .hr');
const now = async page => { const s = (await page.locator('.hs [role=img]').getAttribute('aria-label')).split('×'), p = MULTIPLY.map(t => build(t, `m${s.join('_')}`)).find(Boolean); if (!p) throw new Error(`読めない式：${s}`); return p; };
const put = async (page, p, got = want(p)) => { for (const [i, x] of got.entries()) { const s = [...String(x)].reverse(); for (const c of s) await key(page, c); if (i < got.length - 1 && s.length < p.rows[i].n) await key(page, 'next'); } };
const right = async page => { const p = await now(page); await put(page, p); await expect(rows(page)).toHaveCount(p.rows.length); await check(page); await expect(fb(page)).toContainText('正解！'); return p; };
const tile = page => page.locator('[data-mode=calculation]'), pos = (page, i) => expect(page.locator('#pos')).toHaveText(`${i} / 5`);
const menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const enter = async (page, ids) => { const log = await open(page); await register(page); await pick(page, 'テストA'); await setRange(page, ids, 'math'); return log; };

test('1けたをかける：一のくらいから入れる。まちがえた型は、つぎの日に数字をかえて復習に出る', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page, [ONE]);
  await expect(tile(page)).toContainText('1周目 0／5'); await tile(page).click(); await pos(page, 1); await expect(page.locator('#unit')).toHaveText('かけ算の筆算（1けた）'); await expect(page.locator('[data-calc], .nx')).toHaveCount(0);
  for (const t of read(ONE).types) await expect(page.locator('main').first()).not.toContainText(t.title);
  await expect(box(page, 0, 0)).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('[data-check]')).toBeDisabled(); await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toContainText('一のくらいから'); await fits(page); await right(page); await fits(page); await next(page);
  await right(page); await next(page);
  // 3問目：最後の数字をまちがえる → もう一度（同じ問題）
  await pos(page, 3); const p = await now(page), no = p.a * p.b + (p.a * p.b % 10 === 9 ? -1 : 1); await put(page, p, [no]); await check(page); await expect(fb(page)).toContainText('もう一度 考えてみよう'); await expect(fb(page)).not.toContainText(answerText(p)); await expect(page.locator('.hr.no .here')).toHaveText('ここ'); await fits(page);
  await fb(page).getByRole('button', {name: 'もう一度'}).click(); expect((await right(page)).key).toBe(p.key); await expect(fb(page).locator('.steps')).toContainText('一のくらい'); await next(page);
  await right(page); await next(page); expect((await right(page)).type).toBe('mul1-zero'); await next(page);
  await expect(page.locator('.score')).toHaveText('4 / 5'); await expect(page.locator('ul.words li')).toHaveCount(5); await expect(page.locator('ul.words li', {hasText: `${text(p)}＝${answerText(p)}`})).toHaveCount(1); await fits(page);
  const {attempts} = await dump(page), first = attempts.filter(a => a.first); expect(first.map(a => a.questionId.split(/[.:]/)[1])).toEqual(typesOf(ONE)); expect(first.map(a => a.hintUsed)).toEqual([true, false, false, false, false]); expect(attempts.every(a => a.unitId === ONE && a.skill === 'calculate')).toBe(true);
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  const old = attempts.map(a => a.questionId.split(':')[1]); for (let i = 1; i <= 5; i++) { await pos(page, i); expect(old).not.toContain((await right(page)).key); await next(page); }
  await expect(page.locator('.lap')).toContainText('かけ算の筆算（1けた） 1周 できたよ！'); expect(log).toEqual({errors: [], outside: []});
});

test('2けたをかける：段が順に出て、「つぎ」で下の段にうつる。ずれた段が分かる', async ({page}) => {
  await startAt(page); const log = await enter(page, [TWO]); await tile(page).click();
  // 1問目：何十をかける。段は1つだけで、0を書きわすれると言葉が出る
  await pos(page, 1); let p = await now(page); await expect(page.locator('.nx')).toHaveCount(0); const t = p.b / 10; await put(page, p, [p.a * t]); await check(page); await expect(fb(page)).toContainText(`${p.a * t}は ${p.a}×${t}の 答えだよ。${p.b}は ${t}の 10倍だよ`); await fits(page);
  await fb(page).getByRole('button', {name: 'もう一度'}).click(); await right(page); await next(page);
  // 2問目：左はしが空く段では「つぎ」を押す
  await pos(page, 2); p = await now(page); const [u, v, w] = want(p), nx = page.locator('.nx'); await expect(rows(page)).toHaveCount(1); await expect(nx).toBeDisabled();
  await key(page, u % 10); await key(page, Math.floor(u / 10)); await expect(rows(page)).toHaveCount(1); await expect(nx).toBeEnabled(); await nx.click(); await expect(rows(page)).toHaveCount(2); await expect(box(page, 1, 0)).toHaveAttribute('aria-pressed', 'true'); await expect(box(page, 1, 0)).toHaveAttribute('aria-label', '2だん目 十のくらい 空き'); await fits(page);
  // 空の欄で「けす」を押すと、前の段の数字が消える。数字を押せば、その欄から直せる
  await key(page, 'del'); await expect(box(page, 0, 1)).toHaveAttribute('aria-pressed', 'true'); await expect(box(page, 0, 1)).toHaveAttribute('aria-label', '1だん目 十のくらい 空き'); await key(page, Math.floor(u / 10)); await nx.click();
  await page.keyboard.type([...String(v)].reverse().join('')); await nx.click(); await expect(nx).toBeDisabled(); await expect(page.locator('[data-check]')).toBeDisabled(); await page.keyboard.type([...String(w)].reverse().join('')); await page.keyboard.press('Enter'); await expect(fb(page)).toContainText('正解！'); await expect(fb(page).locator('.steps')).toContainText('十のくらいから 書いたので'); await fits(page); await next(page);
  await right(page); await next(page);
  // 4問目：2だん目がずれる → こたえを見る
  await pos(page, 4); p = await now(page); const [a1, a2, sum] = want(p), off = a2 % 10 ? -1 : 1; await put(page, p, [a1, a2 + off, sum + off * 10]); await page.locator('[data-hint]').click(); await fits(page); await check(page);
  await expect(fb(page)).toContainText(`2だん目の ${p.a}×${Math.floor(p.b / 10)}を 見直そう`); await expect(page.locator('.hr.no')).toHaveCount(1); await expect(page.locator('.hr.no')).toHaveAttribute('aria-label', '2だん目'); await expect(fb(page)).not.toContainText(answerText(p)); await fits(page);
  await page.getByRole('button', {name: 'こたえを見る'}).click(); await expect(fb(page)).toContainText(`${a1}＋${a2 * 10}＝${sum}`); await fits(page); await next(page);
  await pos(page, 5); await fits(page); expect((await right(page)).type).toBe('mul2-three'); await fits(page); await next(page); await expect(page.locator('.score')).toHaveText('3 / 5');
  const {attempts} = await dump(page); expect(attempts.filter(a => a.first).map(a => [a.questionId.split(/[.:]/)[1], a.result])).toEqual(typesOf(TWO).map((x, i) => [x, i === 0 || i === 3 ? 'incorrect' : 'correct'])); expect(log).toEqual({errors: [], outside: []});
});

for (const [w, h] of [[320, 568], [375, 553], [375, 667], [390, 664], [390, 780], [768, 1024]]) test(`画面 ${w}×${h}：どの型も、こたえあわせまで1画面に入り、重ならない`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page, UNITS); await tile(page).click(); await pos(page, 1);
  const bad = await page.evaluate(async () => {
    const {renderRows, steps} = await import('/js/subjects/math/rowsview.js'), {MULTIPLY, build, make, help} = await import('/js/subjects/math/multiply.js'), out = [], q = document.querySelector('#q');
    for (const t of MULTIPLY) for (const p of [make(t), ...(t === 'mul2-three' ? [build(t, 'm999_99')] : t === 'mul2-tens' ? [build(t, 'm99_90')] : [])]) {
      scrollTo(0, 0); const at = `${t} ${p.key}`, end = renderRows(q, {p, hint: help(p).hint}, {answer() {}}); q.querySelector('[data-hint]').click();
      const look = when => {
        const low = Math.round(q.querySelector('[data-check]').getBoundingClientRect().bottom - innerHeight), card = q.getBoundingClientRect(); if (low > 0) out.push(`${at} ${when} こたえあわせ ${low}`); if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} 横`);
        for (const b of q.querySelectorAll('.btn, .fbox, .pad button')) { if (b.scrollWidth > b.clientWidth) out.push(`${at} 「${b.textContent}」の字が切れる`); const r = b.getBoundingClientRect(); if (r.width < 43.9 || r.height < 43.9) out.push(`${at} 「${b.textContent}」が小さい ${r.width}×${r.height}`); if (r.left < card.left + 3 || r.right > card.right - 3) out.push(`${at} 「${b.textContent}」がわくからはみ出す`); }
        const r = [...q.querySelectorAll('button, .hs [role=img] .hr')].map(b => [b.textContent, b.getBoundingClientRect()]);
        for (const [i, [a, x]] of r.entries()) for (const [b, y] of r.slice(i + 1)) if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) out.push(`${at} 「${a}」と「${b}」が重なる`);
      };
      look('はじめ'); for (const r of p.rows) for (let i = 0; i < r.n; i++) q.querySelector('[data-key="8"]').click(); look('ぜんぶ入れた'); // 左はしまで入れると、つぎの段にうつる
      end(); q.innerHTML = steps(p); if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} 説明が横にはみ出す`); for (const e of q.querySelectorAll('.eqn')) if (e.getClientRects().length > 1) out.push(`${at} 「${e.textContent}」が2行に割れる`);
    }
    return [...new Set(out)];
  });
  expect(bad).toEqual([]);
});
