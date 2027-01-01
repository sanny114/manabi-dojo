// 算数（とけい・たんいの、とけい・時こくと 時間・時間の計算）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {CLOCK, all, build, make, judge} from '../js/subjects/math/clock.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const read = id => JSON.parse(fs.readFileSync(`content/math/${id}.json`, 'utf8')), G1 = 'math-g1-clock', G2 = 'math-g2-time', G3 = 'math-g3-time', UNITS = [G1, G2, G3];
const typesOf = id => read(id).types.map(t => t.type), nums = s => (s.match(/\d+/g) || []).map(Number);
const wrap = t => { t = (t % 720 + 720) % 720; return [Math.floor(t / 60) || 12, t % 60]; }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 問題文の数字だけから、答えを出す（アプリの計算とは別のやり方）
function solve(type, text) {
  const [a, b, c, d] = nums(text);
  if (/^after/.test(type)) return wrap(a * 60 + b + c);
  if (/^before/.test(type)) return wrap(a * 60 + b - c);
  if (type === 'span') return [d - b];
  if (type === 'span2') { const x = c * 60 + d - a * 60 - b; return [Math.floor(x / 60), x % 60]; }
  if (type === 'noon') return [12 - a + b];
  if (type === 'sum') return [1, a + b - 60];
  return b === undefined ? [Math.floor(a / 60), a % 60] : [a * 60 + b]; // hm・ms
}

/* ---------- 計算だけの部分 ---------- */
test('問題：作れる全部の問題で、答えが正しく、型の条件に合う', () => {
  expect(UNITS.flatMap(typesOf)).toEqual(CLOCK);
  expect(Object.fromEntries(CLOCK.map(t => [t, all(t).length]))).toEqual({hour: 12, half: 12, by5: 120, by1: 576, set: 4248, after: 540, before: 540, span: 540, hm: 22, noon: 29, after2: 605, before2: 605, span2: 1045, sum: 55, ms: 44});
  const bad = [], seen = new Set(), ok = (c, at) => { if (!c) bad.push(at); };
  for (const t of CLOCK) for (const p of all(t)) {
    const at = `${t} ${p.key} ${p.text}`, [h, m, d] = nums(p.key), ans = p.ans?.map(a => a[0]), id = `${p.text}${p.clocks || ''}${p.from || ''}`;
    ok(same(build(t, p.key), p), `${at} 番号からもどせない`); ok(!seen.has(id), `${at} が2つある`); seen.add(id);
    if (typesOf(G1).includes(t)) {
      ok(t === 'set' ? same(wrap(p.set), [h, m]) && p.from % 60 === 0 && [60, 120, 180].includes(Math.min(...[0, 720].map(x => Math.abs(Math.abs(p.from - h % 12 * 60) % 720 - x)))) : same(wrap(p.clocks[0]), [h, m]) && same(ans, m && t !== 'half' ? [h, m] : [h]), at);
      ok({hour: m === 0, half: m === 30, by5: m % 5 === 0 && m % 30 > 0, by1: m % 5 > 0, set: m > 0}[t], `${at} 条件`);
      continue;
    }
    ok(same(ans, solve(t, p.text)), at); ok(ans.every(x => x > 0), `${at} 0がある`);
    if (p.clocks) ok(same(wrap(p.clocks[0]), nums(p.text).slice(0, 2)), `${at} 時計`);
    if (p.clocks?.length > 1) ok(same(wrap(p.clocks[1]), nums(p.text).slice(2, 4)), `${at} 2つ目の時計`);
    if (p.show !== undefined) ok(same(wrap(p.show), ans), `${at} 答えの時計`);
    if (['after', 'before'].includes(t)) ok(ans[0] === h && d >= 10, `${at} またがない`);
    if (t === 'after2') ok(ans[0] === h + 1, `${at} またぐ`);
    if (t === 'before2') ok(ans[0] === h - 1, `${at} またぐ`);
  }
  expect(bad).toEqual([]);
  expect([build('hour', '8_5'), build('by5', '8_30'), build('nai', '8_0'), build('noon', '7_6'), build('set', '7_20_7'), build('hm', 'こわれた番号')]).toEqual([null, null, null, null, null, null]);
});
test('ヒントと説明：式が正しく、最後に答えが出る。漢字は、その学年までのものだけ', () => {
  const level = Object.fromEntries([1, 2, 3].map(g => [g, new Set()])), bad = [], ok = (c, at) => { if (!c) bad.push(at); };
  const allowed = {1: '', 2: '時分何間前後午正長考答', 3: '時分秒何間前後合答'}; // 使ってよい漢字（2年生までと、3年生の「秒」）
  for (const [g, id] of UNITS.entries()) for (const t of typesOf(id)) for (const p of all(t)) {
    const at = `${t} ${p.key}`;
    for (const s of [p.text, p.label, p.hint, ...p.lines]) {
      ok(!/undefined|NaN|-/.test(s), `${at} ${s}`); for (const c of s.match(/\p{Script=Han}/gu) || []) level[g + 1].add(c);
      for (const [, x, op, y, z] of s.matchAll(/(\d+)([＋−])(\d+)＝(\d+)/g)) ok((op === '＋' ? Number(x) + Number(y) : x - y) === Number(z), `${at} ${s}`);
    }
    if (p.ans && g) { ok(p.lines.at(-1).endsWith(p.ans.map(([n, u]) => n + u).join('')), `${at} 最後の行 ${p.lines.at(-1)}`); ok(!p.hint.includes(p.ans.map(([n, u]) => n + u).join('')), `${at} ヒントに答え`); }
    if (!g) for (const s of [p.label, ...p.lines]) for (const [, n, u] of s.matchAll(/(\d+)(ふん|ぷん)/g)) ok((u === 'ぷん') === /[013468]$/.test(n), `${at} ${s}`);
  }
  expect(bad).toEqual([]); for (const g of [1, 2, 3]) for (const c of level[g]) expect(allowed[g], `${g}年の ${c}`).toContain(c);
});
test('答え合わせ：よくある読みちがいには言葉を出す。90分のままの答えは「おしい」', () => {
  const j = (t, k, v) => judge(build(t, k), v);
  expect(j('by5', '8_55', [8, 55])).toEqual({r: 'ok'}); expect(j('by5', '8_55', [9, 55])).toEqual({r: 'ng', why: 'みじかい はりは、まだ 9に とどいていないよ'}); expect(j('half', '12_30', [1]).why).toContain('まだ 1に');
  expect(j('by5', '7_20', [7, 4])).toEqual({r: 'ng', why: 'ながい はりの 4は、20ぷんだよ'}); expect(j('by5', '7_15', [7, 3]).why).toContain('15ふん'); expect(j('by1', '7_22', [7, 4])).toEqual({r: 'ng'}); expect(j('hour', '3_0', [4])).toEqual({r: 'ng'});
  expect([j('hour', '12_0', [0]).r, j('by1', '12_7', [0, 7]).r, j('before', '12_40_20', [0, 20]).r, j('hour', '11_0', [0]).r]).toEqual(['ok', 'ok', 'ok', 'ng']);
  expect(j('sum', '40_50', [0, 90])).toEqual({r: 'near', why: 'おしい！ 60分で 1時間に なるよ'}); expect(j('hm', 'b_80', [0, 80]).r).toBe('near'); expect(j('ms', 'b_135', [1, 75]).why).toContain('60秒で 1分'); expect(j('sum', '40_50', [1, 20]).r).toBe('ng');
  expect([j('set', '7_20_9', 440).r, j('set', '7_20_9', 440 + 720).r, j('set', '7_20_9', 440 - 720).r, j('set', '7_20_9', 441).r]).toEqual(['ok', 'ok', 'ok', 'ng']);
});
test('問題：このごろ出した数字は出さない。はりの問題は、5分きざみと 1分きざみが半分ずつ', () => {
  const skip = []; for (let i = 0; i < 12; i++) { const p = make('hour', skip); expect(skip).not.toContain(p.key); skip.push(p.key); } expect(make('hour', skip).key).toBe(skip[0]);
  const tidy = Array.from({length: 400}, () => make('set')).filter(p => p.set % 5 === 0).length; expect(tidy).toBeGreaterThan(130); expect(tidy).toBeLessThan(270);
});

/* ---------- 画面 ---------- */
const MODE = '[data-mode=measurement]', menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const begin = async page => { await menu(page); await page.locator(`button${MODE}`).click(); await expect(page.locator('#pos')).toHaveText('1 / 5'); };
const enter = async (page, ids) => { const log = await open(page); await register(page); await pick(page, 'テストA'); if (ids) await setRange(page, ids, 'math'); return log; };
// 時計のはりの角度から、時刻を読む
const clocks = page => page.locator('#q .clock').evaluateAll(list => list.map(c => ['h', 'm'].map(k => Number(c.querySelector(`[data-hand=${k}]`).getAttribute('style').match(/rotate\((-?[\d.]+)/)[1])))).then(list => list.map(([h, m]) => { const min = Math.round((m % 360 + 360) % 360 / 6) % 60, hour = ((h % 360 + 360) % 360 - min / 2) / 30; expect(hour, '短いはりと長いはりが合う').toBeCloseTo(Math.round(hour), 5); return [Math.round(hour) % 12 || 12, min]; }));
const qtext = page => page.locator('.cmain .wq').textContent();
async function answerOf(page, type) { return ['hour', 'half'].includes(type) ? [(await clocks(page))[0][0]] : ['by5', 'by1'].includes(type) ? (await clocks(page))[0] : solve(type, (await qtext(page)).replace(/ /g, '')); }
const put = async (page, v) => { for (const [i, x] of v.entries()) { if (i) await page.locator('[data-key=next]').click(); for (const c of String(x)) await page.locator(`[data-key="${c}"]`).click(); } await expect(page.locator('.tans .fbox')).toHaveText(v.map(String)); };
const check = page => page.locator('[data-check]').click();
async function turnTo(page) {
  const [h, m] = nums(await qtext(page)), [[now]] = await clocks(page), d = ((h - now) % 12 + 18) % 12 - 6, press = async (step, n) => { for (let i = 0; i < Math.abs(n); i++) await page.locator(`[data-turn="${n > 0 ? step : -step}"]`).click(); };
  await press(60, d); await press(5, Math.floor((m || 0) / 5)); await press(1, (m || 0) % 5); expect((await clocks(page))[0]).toEqual([h, m || 0]);
}
const right = async (page, type) => { if (type === 'set') await turnTo(page); else await put(page, await answerOf(page, type)); await check(page); await expect(fb(page)).toContainText('正解！'); };
const five = async (page, types) => { for (const [i, t] of types.entries()) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); await right(page, t); await fits(page); await next(page); } };

test('とけい：読みちがい・ヒント・こたえを見る・はりを動かす。つぎの日は、数字をかえて復習に出る', async ({page}) => {
  test.slow(); await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page);
  await menu(page); await expect(page.locator(MODE)).toContainText('とけい 1周目 0／5'); await expect(page.locator(`${MODE} .clock`)).toBeVisible(); await expect(page.locator('[data-mode=calculation]')).toContainText('たしざん 1周目 0／5');
  await begin(page); await expect(page.locator('#unit')).toHaveText('とけい'); await expect(page.locator('[data-check]')).toBeDisabled(); await expect(page.locator('[data-key=next]')).toHaveCount(0); await fits(page);
  for (const t of read(G1).types) await expect(page.locator('main').first()).not.toContainText(t.title); // 型の名前はヒントになるので、出さない
  await right(page, 'hour'); await next(page);
  // 2問目：「はん」の読みちがい → もう一度（同じ問題）
  const [[h]] = await clocks(page); await put(page, [h % 12 + 1]); await check(page); await expect(fb(page)).toContainText(`みじかい はりは、まだ ${h % 12 + 1}に とどいていないよ`); await expect(page.locator('.pad')).toHaveCount(0); await fits(page);
  await fb(page).getByRole('button', {name: 'もう一度'}).click(); expect((await clocks(page))[0]).toEqual([h, 30]); await right(page, 'half'); await next(page);
  // 3問目：ヒント
  await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toContainText('5ふん すすむよ'); await expect(page.locator('[data-hint]')).toBeDisabled(); await fits(page); await right(page, 'by5'); await next(page);
  await right(page, 'by1'); await next(page);
  // 5問目：はりを動かす。まちがえて答えを見ると、正しい時刻まで動く
  const goal = nums(await qtext(page)); await expect(page.locator('.pad')).toHaveCount(0); await page.locator('[data-turn="-60"]').click(); await page.locator('[data-turn="-1"]').click(); await expect.poll(async () => (await clocks(page))[0][1]).toBe(59); await page.locator('[data-turn="1"]').click(); await page.locator('[data-turn="60"]').click(); await check(page);
  await expect(fb(page)).toContainText('もう一度 考えてみよう'); await expect(page.locator('.turn')).toHaveCount(0); await fb(page).getByRole('button', {name: 'こたえを見る'}).click(); expect((await clocks(page))[0]).toEqual(goal); await expect(fb(page).locator('.steps')).toContainText(`${goal[0]}を とおりすぎた`); await fits(page); await next(page);
  await expect(page.locator('.score')).toHaveText('3 / 5'); await expect(page.locator('.lap')).toContainText('とけい 1周目 3／5'); await expect(page.locator('ul.words li')).toHaveCount(5); await expect(page.locator('ul.words li', {hasText: `${h}じはん`})).toHaveCount(1); await fits(page);
  const {attempts} = await dump(page), first = attempts.filter(a => a.first); expect(attempts).toHaveLength(6); expect(attempts.every(a => a.unitId === G1 && a.subjectId === 'math' && a.modeId === 'measurement' && a.skill === 'measure')).toBe(true);
  expect(first.map(a => a.questionId.split(/[.:]/)[1])).toEqual(typesOf(G1)); expect(first.map(a => [a.result, a.hintUsed])).toEqual([['correct', false], ['incorrect', false], ['correct', true], ['correct', false], ['incorrect', false]]);
  await page.reload(); await expect(page.locator('ul.words li')).toHaveCount(5); await expect(page.locator('ul.words li', {hasText: `${h}じはん`})).toHaveCount(1);
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  const old = attempts.map(a => a.questionId); await expect(page.locator('#pos')).toHaveText('1 / 5');
  for (let i = 0; i < 5; i++) { // 復習の順は決まっていないので、画面から型を見分ける
    await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); const t = await qtext(page), type = t.includes('しよう') ? 'set' : t.startsWith('なんじはん') ? 'half' : t.startsWith('なんじ なんぷん') ? 'by5' : 'hour'; await right(page, type); await next(page);
  }
  const again = (await dump(page)).attempts.filter(a => !old.includes(a.questionId)); expect(again).toHaveLength(5); await expect(page.locator('.lap')).toContainText('とけい 1周 できたよ！');
  await menu(page); await expect(page.locator(MODE)).toContainText('時こくと 時間 1周目 0／5'); await expect(page.locator('[data-mode=calculation]')).toContainText('たしざん 1周目 0／5');
  expect(log).toEqual({errors: [], outside: []});
});

test('2・3年：答えの時計・正午の線・「おしい」。1周すると、つぎの単元になる', async ({page}) => {
  test.slow(); await startAt(page); const log = await enter(page, [G2, G3]); await begin(page); await expect(page.locator('#unit')).toHaveText('時こくと 時間');
  await right(page, 'after'); await expect(fb(page).locator('.clock')).toHaveCount(1); await expect(fb(page).locator('figcaption')).toContainText('答え'); await fits(page); await next(page);
  await right(page, 'before'); await next(page); await expect(page.locator('#q .clock')).toHaveCount(2); await right(page, 'span'); await next(page); await expect(page.locator('#q .clock')).toHaveCount(0); await right(page, 'hm'); await next(page);
  const [a, b] = nums(await qtext(page)); await expect(page.locator('.day .bd')).toHaveText(''); await right(page, 'noon'); await expect(page.locator('.day .bd')).toHaveText(`${12 - a}時間${b}時間`); await fits(page); await next(page);
  await expect(page.locator('.lap')).toContainText('時こくと 時間 1周 できたよ！'); await begin(page); await expect(page.locator('#unit')).toHaveText('時間の計算');
  for (const t of ['after2', 'before2', 'span2']) { await right(page, t); await fits(page); await next(page); }
  const [x, y] = nums(await qtext(page)); if (x + y < 100) { await put(page, [0, x + y]); await check(page); await expect(page.locator('.hint')).toHaveText('おしい！ 60分で 1時間に なるよ'); await page.locator('[data-key="1"]').click(); await page.locator('[data-key=next]').click(); for (const c of String(x + y - 60)) await page.locator(`[data-key="${c}"]`).click(); await check(page); await expect(fb(page)).toContainText('正解！'); } else await right(page, 'sum');
  await next(page); await right(page, 'ms'); await next(page); await expect(page.locator('.lap')).toContainText('時間の計算 1周 できたよ！');
  const sum = (await dump(page)).attempts.filter(a => a.questionId.includes('.sum:')); expect(sum.map(a => [a.result, a.hintUsed])).toEqual([['correct', x + y < 100]]); expect(log).toEqual({errors: [], outside: []});
});

test('キーボードでも入れられる。Enterで、つぎの欄にうつる。計算だけのはんいでは押せない', async ({page}) => {
  await startAt(page); const log = await enter(page, [G3]); await begin(page); const [h, m] = await answerOf(page, 'after2');
  await page.keyboard.type(`${h}9`); await page.keyboard.press('Backspace'); await page.locator('[data-box="0"]').click(); await page.keyboard.type(String(h)); await page.keyboard.press('Enter'); await page.keyboard.type(String(m)); await page.keyboard.press('Enter'); await expect(fb(page)).toContainText('正解！');
  await next(page); await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); await setRange(page, ['math-g1-add'], 'math'); await expect(page.locator(`div.coming${MODE}`)).toContainText('いまの はんいには ありません'); expect(log).toEqual({errors: [], outside: []});
});

for (const [w, h] of [[320, 568], [375, 667], [390, 780]]) test(`画面 ${w}×${h}：どの型も、こたえあわせまで1画面に入る`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page); await begin(page); await fits(page);
  const bad = await page.evaluate(async () => {
    const {renderClock, steps} = await import('/js/subjects/math/clockview.js'), {all, CLOCK} = await import('/js/subjects/math/clock.js'), out = [], q = document.querySelector('#q'), low = s => Math.round(document.querySelector(s).getBoundingClientRect().bottom - innerHeight);
    for (const t of CLOCK) { // いちばん長い問題文と、いちばん長いヒント
      const list = all(t), long = f => list.reduce((m, p) => f(p) > f(m) ? p : m);
      for (const p of new Set([long(p => p.text.length), long(p => p.hint.length), long(p => p.lines.join('').length)])) {
        scrollTo(0, 0); const end = renderClock(q, {p, hint: p.hint}, {answer() {}});
        if (low('[data-check]') > 0) out.push(`${t} ${p.key} こたえあわせ ${low('[data-check]')}`);
        q.querySelector('[data-hint]').click(); if (document.documentElement.scrollWidth > innerWidth) out.push(`${t} ${p.key} 横`);
        for (const b of q.querySelectorAll('button')) if (b.scrollWidth > b.clientWidth + 1) out.push(`${t} ${b.textContent} の字が切れる`);
        const boxes = [...q.querySelectorAll('button, .tans span')].map(b => [b.textContent, b.getBoundingClientRect()]), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        boxes.forEach(([x, a], i) => boxes.slice(i + 1).forEach(([y, b]) => { if (hit(a, b)) out.push(`${t} 「${x}」と「${y}」が重なる`); }));
        end(); q.innerHTML = steps(p); if (document.documentElement.scrollWidth > innerWidth) out.push(`${t} ${p.key} 説明が横にはみ出す`);
      }
    }
    return out;
  });
  expect(bad).toEqual([]);
});
