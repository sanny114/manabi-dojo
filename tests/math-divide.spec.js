// 算数（計算道場の、4年生のわり算の筆算：1けたでわる・2けたでわる）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {DIVIDE, build, make, replay, judge, hint, lines, text, answerText} from '../js/subjects/math/divide.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const ONE = 'math-g4-divide-one', TWO = 'math-g4-divide-two', UNITS = [ONE, TWO];
const read = id => JSON.parse(fs.readFileSync(`content/math/${id}.json`, 'utf8')), typesOf = id => read(id).types.map(t => t.type);
const must = (ok, at) => { if (!ok) throw new Error(at); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), len = x => String(x).length, back = x => [...String(x)].reverse();
// 正しく解くときに押すキー（アプリとは別に作る）
const keysOf = ({a, b}) => {
  const out = [], D = [...String(a)].map(Number); let cur = 0, on = false;
  D.forEach((d, i) => { cur = cur * 10 + d; const t = Math.floor(cur / b), v = t * b, r = cur - v; if (!t && !on) return out.push('next'); on = true; out.push(String(t)); if (!t) return;
    out.push(...back(v)); if (len(v) < len(cur)) out.push('next'); out.push(...back(r)); if (i < D.length - 1 && len(r) < len(b)) out.push('next'); cur = r; });
  return out;
};

/* ---------- 計算だけの部分 ---------- */
test('単元と型：4年生の先頭に、1けた → 2けたの順', () => {
  expect(UNITS.flatMap(typesOf)).toEqual(DIVIDE);
  const {units} = read('units'), all = units.flatMap(u => u.targets.map(t => t.conceptId)); expect(new Set(all).size).toBe(all.length);
  expect(units.filter(u => u.grade === 4).sort((a, b) => a.order - b.order).map(u => u.unitId)).toEqual([...UNITS, 'math-g4-decimal', 'math-g4-fraction-same', 'math-g4-area']);
  for (const id of UNITS) expect(units.find(u => u.unitId === id).targets.map(t => t.conceptId)).toEqual(read(id).types.map(t => t.conceptId));
});
test('作れる全部の問題：数、すすみ方、ヒントと説明の式が正しく、番号から同じ問題にもどせる', () => {
  test.setTimeout(120_000); const count = {}, seen = new Set();
  const calc = s => s.split('＋').map(x => x.split(/([×÷−])/).reduce((v, t, i, l) => i % 2 ? v : !i ? Number(t) : l[i - 1] === '×' ? v * t : l[i - 1] === '−' ? v - t : v / t, 0)).reduce((a, b) => a + b);
  for (let b = 1; b <= 100; b++) for (let a = 1; a <= 1000; a++) for (const t of DIVIDE) {
    const p = build(t, `d${a}_${b}`); if (!p) continue;
    const at = `${t} ${text(p)}`, log = keysOf(p); count[t] = (count[t] || 0) + 1; must(!seen.has(text(p)), `${at} が2つの型にある`); seen.add(text(p)); must(same(build(t, p.key), p), at);
    for (let i = 0; i <= log.length; i++) { const s = replay(p, log.slice(0, i)), h = hint(p, s); must(!s.stop && (s.phase === 'end' || h && !/undefined|NaN/.test(h)), `${at} ${i}番目 ${s.stop?.say} ${h}`); }
    let s = replay(p, log); if (s.phase !== 'end') s = replay(p, [...log, 'next']); must(s.phase === 'end' && judge(p, s).ok && Number(s.q.join('')) === Math.floor(a / b) && s.rest === a % b, at);
    const out = lines(p); must(out.includes(`${text(p)}＝${answerText(p)}`) && calc(out.at(-1).slice(5).split('＝')[0]) === a, at);
    for (const l of out) { must(!/undefined|NaN|-/.test(l), `${at}：${l}`); if (!l.includes('あまり')) for (const [, x, y] of l.matchAll(/(\d+(?:[＋−×÷]\d+)+)＝(\d+)/g)) must(calc(x) === Number(y), `${at}：${l}`); for (const [, x, y, q, r] of l.matchAll(/(\d+)÷(\d+)(?:は |＝)(\d+)(?: あまり (\d+))?/g)) must(Number(y) * q + Number(r || 0) === Number(x) && Number(r || 0) < y, `${at}：${l}`); }
  }
  expect(count).toEqual({'div1-exact': 92, 'div1-rest': 208, 'div1-three': 2679, 'div1-short': 3264, 'div1-zero': 861, 'div2-exact': 54, 'div2-rest': 470, 'div2-fix': 714, 'div2-three': 30071, 'div2-two': 21588});
  expect([build('div1-exact', 'd62_3'), build('div1-zero', 'd802_4'), build('div2-exact', 'd80_20'), build('div2-two', 'd630_21'), build('div1-rest', 'd076_3'), build('nai', 'd72_3'), build('div2-fix', 'こわれた番号')]).toEqual(Array(7).fill(null));
});
test('作り方：このごろ出した数字は出さない。わりきれる問題などは、半分ずつ出す', () => {
  for (const t of DIVIDE) { const old = []; for (let i = 0; i < 20; i++) { const p = make(t, old); must(p && !old.includes(p.key) && same(build(t, p.key), p), t); old.push(p.key); } }
  const rate = (t, f) => Array.from({length: 1000}, () => make(t)).filter(f).length / 1000, exact = p => p.a % p.b === 0;
  for (const r of [rate('div1-three', exact), rate('div1-short', exact), rate('div2-two', exact), rate('div1-zero', p => Math.floor(p.a / p.b) % 10 === 0), rate('div2-three', p => lines(p).some(l => l.includes('ひけない')))]) expect(Math.abs(r - .5)).toBeLessThan(.09);
});
test('先に進めないところ：言葉を返し、直すところまでもどす', () => {
  const at = (t, k, keys) => { const s = replay(build(t, k), keys.split(' ')); return s.stop && [s.stop.say, s.stop.back]; };
  expect(at('div2-three', 'd158_26', 'next next 7 2 8 1')).toEqual(['158から 182は ひけないね。1 小さくして みよう', 2]); expect(at('div1-exact', 'd72_3', '4')).toEqual(['7から 12は ひけないね。1 小さくして みよう', 0]);
  expect(at('div1-rest', 'd76_3', '1 3')).toEqual(['ひいた のこりが 3と 同じか、3より 大きく なるよ。1 大きくして みよう', 0]);
  expect(at('div1-short', 'd254_6', '1')).toEqual(['2は 6より 小さいから、ここには たたないよ。「つぎ」を 押そう', 0]); expect(at('div1-exact', 'd72_3', 'next')).toEqual(['7の 中に 3は あるよ。ここに たてよう', 0]);
  expect(at('div1-zero', 'd620_3', '2 6 0 1')).toEqual(['2は 3より 小さいね。ここには 何を 書くかな', 3]); expect(at('div1-exact', 'd72_3', '2 6 1 0')).toEqual(['12の 中に 3は あるよ。0では ないよ', 3]);
  expect(at('div2-three', 'd158_26', 'next next 6 6 6 1')).toEqual(['26×6を 見直そう', 3]); expect(at('div2-three', 'd158_26', 'next next 6 6 5 1 2 3')).toEqual(['158−156を 見直そう', 6]);
  expect(at('div1-short', 'd254_6', 'next 4 3 2 2')).toBe(null); // 先に進めるまちがいは、止めない
});
test('ヒントは入れているところに合わせる。答え合わせは、はじめにずれた段を返す', () => {
  const h = (t, k, keys = '') => { const p = build(t, k); return hint(p, replay(p, keys ? keys.split(' ') : [])); };
  expect([h('div1-short', 'd254_6'), h('div1-short', 'd254_6', 'next'), h('div1-short', 'd254_6', 'next 4'), h('div1-short', 'd254_6', 'next 4 4 2')]).toEqual(['2と 6は どちらが 大きいかな', '25の 中に 6は いくつ あるかな', '6×4の 答えを 書こう', '25−24の 答えを 書こう']);
  expect([h('div2-rest', 'd87_21', 'next'), h('div2-three', 'd158_26', 'next next')]).toEqual(['87を 80、21を 20と みて、8÷2で 見当を つけよう', '158を 150、26を 20と みて、15÷2で 見当を つけよう']);
  const j = (t, k, keys) => { const p = build(t, k); return judge(p, replay(p, keys.split(' '))); };
  expect(j('div1-short', 'd254_6', 'next 4 3 2 2 4 4 2 0')).toEqual({ok: false, row: 0, why: '6×4を 見直そう'}); expect(j('div1-short', 'd254_6', 'next 4 4 2 2 4 4 2 0')).toEqual({ok: false, row: 1, why: '25−24を 見直そう'}); expect(j('div1-short', 'd254_6', 'next 4 4 2 1 2 2 1 2').ok).toBe(true);
});
test('説明の見本', () => {
  const l = (t, k) => lines(build(t, k));
  expect(l('div1-rest', 'd76_3')).toEqual(['十のくらい 7÷3は 2 あまり 1', '6を おろして 16', '一のくらい 16÷3は 5 あまり 1', '76÷3＝25 あまり 1', 'たしかめ 3×25＋1＝76']);
  expect(l('div1-short', 'd254_6').slice(0, 3)).toEqual(['百のくらいには たたない', '十のくらい 25÷6は 4 あまり 1', '4を おろして 14']);
  expect(l('div1-zero', 'd620_3')).toEqual(['百のくらい 6÷3は 2', '2を おろして 2', '2は 3より 小さいので、0を たてる', '0を おろして 20', '一のくらい 20÷3は 6 あまり 2', '620÷3＝206 あまり 2', 'たしかめ 3×206＋2＝620']);
  expect(l('div2-three', 'd158_26')).toEqual(['150÷20と みると 7', '26×7＝182で ひけないので、6に する', '26×6＝156', '158−156＝2', '158÷26＝6 あまり 2', 'たしかめ 26×6＋2＝158']);
  expect(l('div2-two', 'd736_23')).toEqual(['73÷23は 3 あまり 4', '6を おろして 46', '46÷23は 2', '736÷23＝32', 'たしかめ 23×32＝736']);
});

/* ---------- 画面 ---------- */
const key = (page, k) => page.locator(`.pad [data-key="${k}"]`).click(), check = page => page.locator('[data-check]').click(), say = page => page.locator('.hint'), step = page => page.locator('.dn').filter({hasText: /./});
const now = async page => { const k = (await page.locator('.dv').getAttribute('aria-label')).replace('÷', '_'), p = DIVIDE.map(t => build(t, `d${k}`)).find(Boolean); if (!p) throw new Error(`読めない式：${k}`); return p; };
const put = async (page, keys) => { for (const k of keys) await key(page, k); };
const right = async page => { const p = await now(page); await put(page, keysOf(p)); await check(page); await expect(fb(page)).toContainText('正解！'); return p; };
const tile = page => page.locator('[data-mode=calculation]'), pos = (page, i) => expect(page.locator('#pos')).toHaveText(`${i} / 5`);
const menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const enter = async (page, ids) => { const log = await open(page); await register(page); await pick(page, 'テストA'); await setRange(page, ids, 'math'); return log; };

test('1けたでわる：止まったところは記録に残らず、計算のまちがいは残る。つぎの日は、数字をかえて復習に出る', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page, [ONE]);
  await expect(tile(page)).toContainText('1周目 0／5'); await tile(page).click(); await pos(page, 1); await expect(page.locator('#unit')).toHaveText('わり算の筆算（1けた）'); await expect(page.locator('[data-calc]')).toHaveCount(0);
  for (const t of read(ONE).types) await expect(page.locator('main').first()).not.toContainText(t.title);
  // 1問目：たつのに「つぎ」→ 言葉が出て、先に進むと消える。「けす」で最初までもどれる
  await expect(step(page)).toHaveText('たてる'); await expect(page.locator('[data-check]')).toBeDisabled(); await expect(page.locator('.del')).toBeDisabled(); await key(page, 'next'); await expect(say(page)).toContainText('ここに たてよう'); await fits(page);
  let p = await now(page), ks = keysOf(p); await key(page, ks[0]); await expect(say(page)).toHaveText(''); await expect(step(page)).toHaveText('かける'); await put(page, ks.slice(1)); await expect(page.locator('[data-check]')).toBeEnabled(); for (const _ of ks) await key(page, 'del'); await expect(step(page)).toHaveText('たてる'); await expect(page.locator('.del')).toBeDisabled();
  await right(page); await fits(page); await next(page);
  // 2問目：ヒントは、入れているところに合わせて変わる
  await pos(page, 2); p = await now(page); ks = keysOf(p); await page.locator('[data-hint]').click(); await expect(say(page)).toHaveText(`${p.D[0]}の 中に ${p.b}は いくつ あるかな`); await key(page, ks[0]); await expect(say(page)).toHaveText(''); await page.locator('[data-hint]').click(); await expect(say(page)).toHaveText(`${p.b}×${ks[0]}の 答えを 書こう`); await fits(page); await put(page, ks.slice(1)); await check(page); await expect(fb(page)).toContainText('正解！'); await next(page);
  await right(page); await next(page);
  // 4問目：かけ算をまちがえたまま、先へ進む → もう一度（同じ問題）
  await pos(page, 4); p = await now(page); const c = Math.floor(p.a / 10), t = Math.floor(c / p.b), no = t * p.b - 1 + (c - t * p.b + 1 >= p.b ? 2 : 0), seenWrong = replay(p, ['next', String(t), ...back(no), ...(len(no) < 2 ? ['next'] : [])]); expect(seenWrong.stop === null || no > c).toBe(true);
  if (!seenWrong.stop) {
    await put(page, ['next', t, ...back(no), ...(len(no) < 2 ? ['next'] : []), c - no]); let cur = (c - no) * 10 + p.D[2]; const q = Math.floor(cur / p.b), v = q * p.b; await put(page, q ? [q, ...back(v), ...(len(v) < len(cur) ? ['next'] : []), cur - v] : [0]); await check(page);
    await expect(fb(page)).toContainText(`${p.b}×${t}を 見直そう`); await expect(fb(page)).not.toContainText(answerText(p)); await expect(page.locator('.bad .dn')).toHaveText('ここ'); await fits(page); await fb(page).getByRole('button', {name: 'もう一度'}).click();
  }
  expect((await right(page)).key).toBe(p.key); await next(page); expect((await right(page)).type).toBe('div1-zero'); await expect(fb(page).locator('.steps')).toContainText('0を たてる'); await fits(page); await next(page);
  await expect(page.locator('.score')).toHaveText(`${seenWrong.stop ? 5 : 4} / 5`); await expect(page.locator('ul.words li')).toHaveCount(5); await expect(page.locator('ul.words li', {hasText: `${text(p)}＝${answerText(p)}`})).toHaveCount(1); await fits(page);
  const {attempts} = await dump(page), first = attempts.filter(a => a.first); expect(first.map(a => a.questionId.split(/[.:]/)[1])).toEqual(typesOf(ONE)); expect(first.map(a => a.hintUsed)).toEqual([false, true, false, false, false]); expect(attempts).toHaveLength(seenWrong.stop ? 5 : 6); expect(attempts.every(a => a.unitId === ONE && a.skill === 'calculate')).toBe(true);
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  const old = attempts.map(a => a.questionId.split(':')[1]); for (let i = 1; i <= 5; i++) { await pos(page, i); expect(old).not.toContain((await right(page)).key); await next(page); }
  await expect(page.locator('.lap')).toContainText('わり算の筆算（1けた） 1周 できたよ！'); expect(log).toEqual({errors: [], outside: []});
});

test('2けたでわる：見当が大きすぎると「ひけないね」と出て直せる。まちがいにもヒントにも数えない', async ({page}) => {
  await startAt(page); const log = await enter(page, [TWO]); await tile(page).click();
  await pos(page, 1); await key(page, 5); await expect(say(page)).toContainText('「つぎ」を 押そう'); await right(page); await next(page); await right(page); await next(page);
  // 3問目：見当のまま入れると止まる。たてた数にもどって、直して正解
  await pos(page, 3); const p = await now(page), e = Math.floor(Math.floor(p.a / 10) / Math.floor(p.b / 10)); await key(page, 'next'); await page.keyboard.type(String(e)); if (len(e * p.b) === 2) await page.keyboard.type(back(e * p.b).join(''));
  await expect(say(page)).toHaveText(`${p.a}から ${e * p.b}は ひけないね。1 小さくして みよう`); await expect(step(page)).toHaveText('たてる'); await fits(page); const ks = keysOf(p).slice(1); await page.keyboard.type(ks.filter(k => k !== 'next').join('')); // わられる数が2けたなので、かけた答えも2けた
  await page.keyboard.press('Enter'); await expect(fb(page)).toContainText('正解！'); await expect(fb(page).locator('.steps')).toContainText('ひけないので'); await fits(page); await next(page);
  await right(page); await next(page);
  // 5問目：途中でやめても、記録は4問のまま
  await pos(page, 5); await put(page, keysOf(await now(page)).slice(0, 3)); await fits(page); const {attempts} = await dump(page); expect(attempts.map(a => [a.questionId.split(/[.:]/)[1], a.result, a.hintUsed])).toEqual(typesOf(TWO).slice(0, 4).map(t => [t, 'correct', false]));
  await expect(page.locator('.dr .dx.on')).toHaveCount(1); await put(page, keysOf(await now(page)).slice(3)); await check(page); await expect(fb(page)).toContainText('正解！'); await next(page); await expect(page.locator('.score')).toHaveText('5 / 5'); await expect(page.locator('.lap')).toContainText('1周 できたよ！'); expect(log).toEqual({errors: [], outside: []});
});

for (const [w, h] of [[320, 568], [375, 553], [375, 667], [390, 664], [390, 780], [768, 1024]]) test(`画面 ${w}×${h}：どの型も、こたえあわせまで1画面に入り、重ならない`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page, UNITS); await tile(page).click(); await pos(page, 1);
  const list = DIVIDE.flatMap(t => [make(t), make(t)]).concat(build('div1-three', 'd859_5'), build('div2-two', 'd997_31')).map(p => ({type: p.type, key: p.key, keys: keysOf(p)}));
  const bad = await page.evaluate(async list => {
    const {renderDivide, steps} = await import('/js/subjects/math/divideview.js'), {build} = await import('/js/subjects/math/divide.js'), out = [], q = document.querySelector('#q');
    for (const {type, key, keys} of list) {
      scrollTo(0, 0); const p = build(type, key), at = `${type} ${key}`, tops = new Set(), end = renderDivide(q, {p}, {answer() {}});
      for (const k of keys) {
        q.querySelector('[data-hint]').click(); const card = q.getBoundingClientRect(), low = Math.round(q.querySelector('[data-check]').getBoundingClientRect().bottom - innerHeight); if (low > 0) out.push(`${at} こたえあわせ ${low}`); if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} 横`); tops.add(Math.round(q.querySelector('.da').getBoundingClientRect().top));
        for (const b of q.querySelectorAll('.btn, .pad button')) { if (b.scrollWidth > b.clientWidth) out.push(`${at} 「${b.textContent}」の字が切れる`); const r = b.getBoundingClientRect(); if (r.width < 43.9 || r.height < 43.9) out.push(`${at} 「${b.textContent}」が小さい ${r.width}×${r.height}`); }
        const r = [...q.querySelectorAll('button, .dr, .hint')].map(b => [b.textContent, b.getBoundingClientRect()]); for (const [, x] of r) if (x.left < card.left + 3 || x.right > card.right - 3) out.push(`${at} わくからはみ出す`);
        for (const [i, [a, x]] of r.entries()) for (const [b, y] of r.slice(i + 1)) if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) out.push(`${at} 「${a}」と「${b}」が重なる`);
        for (const l of q.querySelectorAll('.dl')) if (new Set([...l.querySelectorAll('.u')].map(i => Math.round(i.getBoundingClientRect().bottom))).size > 1) out.push(`${at} 横線が段ちがい`);
        for (const n of q.querySelectorAll('.dn')) { const x = document.createRange(); x.selectNodeContents(n); const g = x.getBoundingClientRect(); if (g.width && g.right > n.parentElement.getBoundingClientRect().left + parseFloat(getComputedStyle(n.parentElement).gridTemplateColumns) + 1) out.push(`${at} 「${n.textContent}」が数字の列にはみ出す`); }
        q.querySelector(`[data-key="${k}"]`).click();
      }
      if (tops.size > 1) out.push(`${at} 式の場所が動く ${[...tops]}`); if (q.querySelector('[data-check]').disabled) out.push(`${at} 終わっていない`);
      end(); q.innerHTML = steps(p); if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} 説明が横にはみ出す`); for (const e of q.querySelectorAll('.eqn')) if (e.getClientRects().length > 1) out.push(`${at} 「${e.textContent}」が2行に割れる`);
    }
    return [...new Set(out)];
  }, list);
  expect(bad).toEqual([]);
});
