// 算数（図形こうぼうの、長方形と正方形の面積・三角形と四角形の面積）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {AREA, all, build, make, judge} from '../js/subjects/math/area.js';
import {shape} from '../js/subjects/math/areaview.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const G4 = 'math-g4-area', G5 = 'math-g5-area';
const read = id => JSON.parse(fs.readFileSync(`content/math/${id}.json`, 'utf8')), typesOf = id => read(id).types.map(t => t.type);
const must = (ok, at) => { if (!ok) throw new Error(at); };
// 図の点から、面積を計算し直す
const size = P => Math.abs(P.reduce((s, [x, y], i) => { const [u, v] = P[(i + 1) % P.length]; return s + x * v - u * y; }, 0)) / 2, near = (a, b) => Math.abs(a - b) < 1e-6;
const painted = (p, t) => shape(p, t).polys.filter(x => x[0] !== 'ghost').reduce((s, x) => s + size(x[1]), 0), far = ([a, b], [c, d]) => Math.hypot(a - c, b - d);

/* ---------- 計算だけの部分 ---------- */
test('単元と型：4年と5年に5つずつ。作れる問題の数と番号', () => {
  expect([...typesOf(G4), ...typesOf(G5)]).toEqual(AREA); const {units} = read('units');
  for (const [id, grade] of [[G4, 4], [G5, 5]]) { const u = units.find(x => x.unitId === id); expect([u.grade, u.modeIds]).toEqual([grade, ['geometry', 'review']]); expect(units.filter(x => x.grade === grade).every(x => x.order <= u.order)).toBe(true); }
  const ids = units.flatMap(u => u.targets.map(t => t.conceptId)); expect(new Set(ids).size).toBe(ids.length);
  expect(Object.fromEntries(AREA.map(t => [t, all(t).length]))).toEqual({grid: 1586, rect: 150, square: 13, side: 208, dent: 1093, para: 86, tri: 68, triout: 78, trap: 260, rhomb: 90});
  for (const t of AREA) for (const p of all(t)) { must(/^[\w-]+$/.test(p.key), p.key); must(JSON.stringify(build(t, p.key)) === JSON.stringify(p), `${t} ${p.key}`); }
  for (const [t, k] of [['rect', '4_4'], ['rect', '3_6'], ['square', '4'], ['para', '8_5'], ['tri', '5_3_4'], ['grid', '33'], ['circle', '3'], ['side', 'c_3_4']]) expect(build(t, k), `${t} ${k}`).toBeNull();
});
test('図：書いてある長さのとおりの形で、面積が答えと合う。動いたあとも合う', () => {
  for (const t of AREA) for (const p of all(t)) {
    const at = `${t} ${p.key}`, want = t === 'side' ? p.area : p.ans, twice = ['tri', 'triout', 'trap', 'rhomb'].includes(t) ? 2 : 1;
    must(Number.isInteger(p.ans) && p.ans > 0 && p.ans < 1000, at); must(near(painted(p, 0), want) && near(painted(p, 1), want * twice), `${at} 面積`);
    if (['para', 'tri', 'triout'].includes(t)) { const P = shape(p, 0).polys[0][1], foot = t === 'triout' ? far(P[1], P[2]) : far(P[0], P.at(-1)); must(near(foot, p.s) && near(far(P[0], P[1]), p.b) && near(Math.max(...P.map(q => q[1])), p.h) && p.s > p.h, `${at} 長さ`); }
    if (t === 'trap') { const P = shape(p, 0).polys[0][1]; must(near(far(P[0], P[1]), p.b) && near(far(P[2], P[3]), p.a), `${at} 長さ`); }
    const last = p.lines.at(-1).replace(/[−]/g, '-'); if (t !== 'grid' || p.halves.length) must(Number(last.split('＝').at(-1)) === p.ans, `${at} 説明`);
    must(!p.near?.[p.ans], `${at} 正解が、まちがいの言葉に入っている`); must(![p.hint, ...Object.values(p.near || {})].some(s => new RegExp(`(^|\\D)${p.ans}(\\D|$)`).test(s.replace(/1cm²|2つ|1つ/g, ''))), `${at} ヒントに答え`);
  }
});
test('答え合わせ：よくあるまちがいには言葉を出す', () => {
  const j = (t, k, v) => judge(build(t, k), v), A = 'まわりの 長さだよ', S = 'ななめの 辺を 使って いるよ', T = '同じ 形を 2つ 合わせた 面積だよ';
  for (const [t, k, v, why] of [['rect', '6_9', 30, A], ['square', '7', 28, A], ['dent', '8_10_3_4', 80, 'かけた ところも 入って いるよ'], ['para', '8_5_6', 48, S], ['tri', '8_5_6', 24, S], ['tri', '8_5_6', 40, T], ['triout', '6_7_8', 24, S], ['triout', '6_7_8', 42, T], ['trap', '4_8_5', 60, T], ['rhomb', '6_10', 60, 'まわりの 長方形の 面積だよ']]) { const r = j(t, k, v); expect([r.ok, r.why.includes(why)], `${t} ${v}`).toEqual([false, true]); }
  for (const [t, k, v] of [['grid', '432-12', 10], ['rect', '6_9', 54], ['square', '7', 49], ['side', 'a_7_12', 12], ['dent', '8_10_3_4', 68], ['para', '8_5_6', 40], ['tri', '8_5_6', 20], ['triout', '6_7_8', 21], ['trap', '4_8_5', 30], ['rhomb', '6_10', 30]]) expect(j(t, k, v), t).toEqual({ok: true, why: ''});
  expect(j('para', '8_5_6', 41)).toEqual({ok: false, why: ''}); expect(build('side', 'a_7_12').unit).toBe('cm');
});
test('問題：このごろ出した数字は出さない。半分のますは、半分の問題に出る', () => {
  const skip = []; for (let i = 0; i < 13; i++) { const p = make('square', skip); expect(skip).not.toContain(p.key); skip.push(p.key); } expect(make('square', skip).key).toBe(skip[0]);
  const half = Array.from({length: 400}, () => make('grid')).filter(p => p.halves.length).length; expect(half).toBeGreaterThan(130); expect(half).toBeLessThan(270);
});

/* ---------- 画面 ---------- */
const MODE = '[data-mode=geometry]', menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const begin = async page => { await menu(page); await page.locator(`button${MODE}`).click(); await expect(page.locator('#pos')).toHaveText('1 / 5'); };
const enter = async (page, ids) => { const log = await open(page); await register(page); await pick(page, 'テストA'); if (ids) await setRange(page, ids, 'math'); return log; };
// 画面の図と問題文だけから、型と答えを求める
async function solve(page) {
  const {texts, polys, ext, high, q} = await page.locator('#q').evaluate(el => ({texts: [...el.querySelectorAll('.afig text')].map(t => t.textContent), polys: [...el.querySelectorAll('.afig polygon')].map(p => p.getAttribute('points').split(' ').map(Number)), ext: el.querySelectorAll('.afig .ext').length, high: el.querySelectorAll('.afig .h').length, q: el.querySelector('.wq').textContent}));
  const n = texts.map(t => parseInt(t, 10)), P = polys[0];
  if (texts[0].startsWith('1ます')) { const half = polys.filter(p => p.length === 6).length; return {type: 'grid', ans: polys.length - half / 2}; }
  if (q.includes('長方形だよ')) { const [area] = q.match(/\d+/), k = n.find(x => x > 0); return {type: 'side', ans: area / k}; }
  if (P.length === 12) return {type: 'dent', ans: n[0] * n[1] - n[2] * n[3], slip: n[0] * n[1]};
  if (!high) return {type: n[0] === n[1] ? 'square' : 'rect', ans: n[0] * n[1], slip: 2 * (n[0] + n[1])};
  if (high === 2) return {type: 'rhomb', ans: n[0] * n[1] / 2, slip: n[0] * n[1]};
  if (P.length === 6) return {type: ext ? 'triout' : 'tri', ans: n[0] * n[1] / 2, slip: n[0] * n[1], slant: n[0] * n[2] / 2};
  return Math.abs((P[2] - P[0]) - (P[4] - P[6])) < 1 ? {type: 'para', ans: n[0] * n[1], slip: n[0] * n[2]} : {type: 'trap', ans: (n[0] + n[1]) * n[2] / 2, slip: (n[0] + n[1]) * n[2]};
}
const put = async (page, v) => { for (const c of String(v)) await page.locator(`[data-key="${c}"]`).click(); await expect(page.locator('.tans .fbox')).toHaveText(String(v)); };
const answer = async (page, v) => { await put(page, v); await page.locator('[data-check]').click(); };
const right = async (page, type) => { const s = await solve(page); if (type) expect(s.type).toBe(type); await answer(page, s.ans); await expect(fb(page)).toContainText('正解！'); return s; };
const moved = page => page.locator('#q .afig .move');

test('5年：図が動くヒント・まちがいの言葉・こたえを見る。つぎの日は、数字をかえて復習に出る', async ({page}) => {
  test.slow(); await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page, [G5]);
  await menu(page); await expect(page.locator(MODE)).toContainText('図形こうぼう'); await expect(page.locator(MODE)).toContainText('1周目 0／5'); await expect(page.locator(`${MODE} .shapes`)).toBeVisible();
  await begin(page); await expect(page.locator('#unit')).toHaveText('三角形と四角形の面積'); await expect(page.locator('[data-check]')).toBeDisabled(); await expect(page.locator('.ahint')).toBeHidden(); await fits(page);
  for (const t of read(G5).types) await expect(page.locator('#q')).not.toContainText(t.title); // 型の名前はヒントになるので、出さない
  // 1問目：ヒントで図が動いて、もどせる
  await page.locator('[data-hint]').click(); await expect(page.locator('.ahint')).toContainText('はしを 切って 動かすと'); await expect(page.locator('[data-hint]')).toBeDisabled(); await expect(moved(page)).toHaveCount(0); await expect(page.locator('[data-moved]')).toBeHidden(); await fits(page);
  const first0 = await solve(page), go = page.locator('.ahint [data-move]'); await expect(go).toHaveText('図を 動かす'); await go.click(); await expect(moved(page)).toHaveCount(1); await expect(page.locator('[data-moved]')).toHaveText('長方形に なったね'); await expect(go).toHaveText('図を もどす'); await fits(page);
  await go.click(); await expect(moved(page)).toHaveCount(0); await expect(page.locator('[data-moved]')).toBeHidden(); expect(await solve(page)).toEqual(first0); await right(page, 'para'); await expect(moved(page)).toHaveCount(1); await next(page);
  // 2問目：「÷2」を忘れる → もう一度（同じ問題で、図は はじめの形）
  const tri = await solve(page); await answer(page, tri.slip); await expect(fb(page)).toContainText('同じ 形を 2つ 合わせた 面積だよ'); await expect(page.locator('.pad')).toHaveCount(0); await expect(moved(page)).toHaveCount(0); await fits(page);
  await fb(page).getByRole('button', {name: 'もう一度'}).click(); expect(await solve(page)).toEqual(tri); await right(page, 'tri'); await next(page);
  // 3問目：まちがえて答えを見ると、図が動く。説明のボタンで、もどして見られる
  const out = await solve(page); expect(out.type).toBe('triout'); const slip = Number.isInteger(out.slant) ? out.slant : out.slip; await answer(page, slip); await expect(fb(page)).toContainText(slip === out.slip ? '2つ 合わせた' : 'ななめの 辺を 使って いるよ'); await fb(page).getByRole('button', {name: 'こたえを見る'}).click();
  await expect(fb(page).locator('.steps')).toContainText(`÷2＝${out.ans}`); await expect(moved(page)).toHaveCount(1); const back = fb(page).locator('[data-move]'); await expect(back).toHaveText('図を もどす'); await fits(page); await back.click(); await expect(moved(page)).toHaveCount(0); await expect(back).toHaveText('図を 動かす'); await next(page);
  await right(page, 'trap'); await fits(page); await next(page); await right(page, 'rhomb'); await expect(moved(page)).toHaveCount(4); await fits(page); await next(page);
  await expect(page.locator('.score')).toHaveText('3 / 5'); await expect(page.locator('.lap')).toContainText('三角形と四角形の面積 1周目 3／5'); const row = page.locator('ul.words li', {hasText: `平行四辺形 → ${first0.ans}cm²`}); await expect(page.locator('ul.words li')).toHaveCount(5); await expect(row).toHaveCount(1); await fits(page);
  const {attempts} = await dump(page), first = attempts.filter(a => a.first); expect(attempts).toHaveLength(6); expect(attempts.every(a => a.unitId === G5 && a.subjectId === 'math' && a.modeId === 'geometry' && a.skill === 'figure')).toBe(true);
  expect(first.map(a => a.questionId.split(/[.:]/)[1])).toEqual(typesOf(G5)); expect(first.map(a => [a.result, a.hintUsed])).toEqual([['correct', true], ['incorrect', false], ['incorrect', false], ['correct', false], ['correct', false]]);
  await page.reload(); await expect(page.locator('ul.words li')).toHaveCount(5); await expect(row).toHaveCount(1);
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  const old = attempts.map(a => a.questionId); for (let i = 0; i < 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); await right(page); await next(page); }
  const again = (await dump(page)).attempts.filter(a => !old.includes(a.questionId)); expect(again).toHaveLength(5); expect(again.map(a => a.conceptId).sort()).toEqual(first.map(a => a.conceptId).sort()); await expect(page.locator('.lap')).toContainText('三角形と四角形の面積 1周 できたよ！');
  expect(log).toEqual({errors: [], outside: []});
});

test('4年：ヒントで線や色が出る。キーボードでも入れられる。1周すると、5年の単元になる', async ({page}) => {
  test.slow(); await startAt(page); const log = await enter(page, [G4, G5]); await begin(page); await expect(page.locator('#unit')).toHaveText('長方形と正方形の面積');
  await page.locator('[data-hint]').click(); await expect(page.locator('.ahint')).toContainText('1cm²だよ'); await expect(page.locator('[data-move]')).toHaveCount(0); await right(page, 'grid'); await fits(page); await next(page);
  const rect = await solve(page); await answer(page, rect.slip); await expect(fb(page)).toContainText('まわりの 長さだよ'); await fb(page).getByRole('button', {name: 'もう一度'}).click();
  await expect(page.locator('.afig .cell')).toHaveCount(0); await page.locator('[data-hint]').click(); await expect(page.locator('.afig .cell')).not.toHaveCount(0); await right(page, 'rect'); await next(page);
  const sq = await solve(page); await page.keyboard.type(`0${sq.ans}9`.slice(0, 5)); await page.keyboard.press('Backspace'); await expect(page.locator('.tans .fbox')).toHaveText(String(sq.ans).length === 3 ? String(sq.ans).slice(0, 2) : String(sq.ans)); if (sq.ans > 99) await page.keyboard.type(String(sq.ans)[2]); await page.keyboard.press('Enter'); await expect(fb(page)).toContainText('正解！'); await next(page);
  await expect(page.locator('.tans')).toHaveText(/こたえcm$/); await expect(page.locator('.afig')).toContainText('□cm'); await right(page, 'side'); await expect(page.locator('.afig')).toContainText('＝'); await next(page);
  const dent = await solve(page); await answer(page, dent.slip); await expect(fb(page)).toContainText('かけた ところも 入って いるよ'); await expect(page.locator('.ghost')).toHaveCount(0); await fb(page).getByRole('button', {name: 'こたえを見る'}).click(); await expect(page.locator('.ghost')).toHaveCount(1); await expect(fb(page).locator('.steps')).toContainText('分けて、たしても'); await fits(page); await next(page);
  await expect(page.locator('.lap')).toContainText('長方形と正方形の面積 1周目 3／5'); await begin(page); for (const t of ['rect', 'dent']) { const s = await solve(page); expect(['rect', 'dent']).toContain(s.type); await right(page); await next(page); }
  for (let i = 0; i < 3; i++) { await right(page); await next(page); } await expect(page.locator('.lap')).toContainText('長方形と正方形の面積 1周 できたよ！'); await begin(page); await expect(page.locator('#unit')).toHaveText('三角形と四角形の面積');
  await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); await setRange(page, ['math-g1-add'], 'math'); await expect(page.locator(`div.coming${MODE}`)).toContainText('いまの はんいには ありません'); expect(log).toEqual({errors: [], outside: []});
});

test('「動きを減らす」の設定なら、図は すぐに形だけ変わる', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'}); await startAt(page); await enter(page, [G5]); await begin(page); await page.locator('[data-hint]').click();
  const now = await page.evaluate(() => { document.querySelector('.ahint [data-move]').click(); return [document.querySelector('[data-moved]').hidden, document.querySelectorAll('.afig .move').length]; }); expect(now).toEqual([false, 1]);
});

for (const [w, h] of [[320, 568], [375, 667], [390, 780]]) test(`画面 ${w}×${h}：どの型も、こたえあわせまで1画面に入る。図の字が重ならない`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await page.emulateMedia({reducedMotion: 'reduce'}); await startAt(page); await enter(page, [G5]); await begin(page); await fits(page);
  const bad = await page.evaluate(async () => {
    const {renderArea, steps, draw} = await import('/js/subjects/math/areaview.js'), {all, AREA} = await import('/js/subjects/math/area.js'), out = [], q = document.querySelector('#q'), low = s => Math.round(document.querySelector(s).getBoundingClientRect().bottom - innerHeight);
    for (const t of AREA) {
      const list = all(t), long = f => list.reduce((m, p) => f(p) > f(m) ? p : m);
      for (const p of new Set([long(p => p.text.length), long(p => p.hint.length), long(p => p.lines.join('').length)])) {
        scrollTo(0, 0); const end = renderArea(q, {p, hint: p.hint}, {answer() {}});
        if (low('[data-check]') > 0) out.push(`${t} ${p.key} こたえあわせ ${low('[data-check]')}`);
        q.querySelector('[data-hint]').click(); q.querySelector('[data-move]')?.click(); if (document.documentElement.scrollWidth > innerWidth) out.push(`${t} ${p.key} 横`);
        for (const b of q.querySelectorAll('button')) if (b.scrollWidth > b.clientWidth + 1) out.push(`${t} ${b.textContent} の字が切れる`);
        const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1, boxes = [...q.querySelectorAll('button, .tans > span')].map(b => [b.textContent, b.getBoundingClientRect()]);
        boxes.forEach(([x, a], i) => boxes.slice(i + 1).forEach(([y, b]) => { if (hit(a, b)) out.push(`${t} 「${x}」と「${y}」が重なる`); }));
        end(); q.innerHTML = steps(p); if (document.documentElement.scrollWidth > innerWidth) out.push(`${t} ${p.key} 説明が横にはみ出す`);
      }
      // 図の中の字：全部の問題で（数の多い型は、とびとびに）、重なりと はみ出しがないか
      const p0 = list[0], end = renderArea(q, {p: p0, hint: ''}, {answer() {}}), fig = q.querySelector('.afig'), W = fig.clientWidth, H = fig.clientHeight, step = Math.ceil(list.length / 150); let n = 0;
      for (let i = 0; i < list.length; i += step) for (const k of [0, 1]) {
        fig.innerHTML = draw(list[i], k, W, H); const bs = [...fig.querySelectorAll('text')].map(x => [x.textContent, x.getBBox()]), tall = 13; // 字の背の高さ（行の高さではなく）
        bs.forEach(([x, a], j) => { const m = a.y + a.height / 2; if (a.x < 0 || a.x + a.width > W || m - tall / 2 < 0 || m + tall / 2 > H) { if (n++ < 2) out.push(`${t} ${list[i].key} 動き${k} 「${x}」が図の外`); }
          bs.slice(j + 1).forEach(([y, b]) => { if (a.x < b.x + b.width && b.x < a.x + a.width && Math.abs(m - b.y - b.height / 2) < tall) { if (n++ < 2) out.push(`${t} ${list[i].key} 動き${k} 「${x}」と「${y}」`); } }); });
      }
      if (n > 2) out.push(`${t} 図の字 ほか${n - 2}件`); end();
    }
    return out;
  });
  expect(bad).toEqual([]);
});
