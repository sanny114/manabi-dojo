// 算数（文章題たんていの、速さ）。えらぶボタンと、でんたくの前の計算の細かい動きは math-per.spec.js で見る
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {SPEED, build, make, judge, lines, label, hint, table} from '../js/subjects/math/speed.js';
import {PER} from '../js/subjects/math/per.js';
import {RATIO} from '../js/subjects/math/ratio.js';
import {EMPTY, press, result} from '../js/subjects/math/calculator.js';
import {open, register, pick, dump, fits, fb, next, startAt, setRange} from './helpers.js';

const UNIT = 'math-g5-speed', {types, scenes} = JSON.parse(fs.readFileSync(`content/math/${UNIT}.json`, 'utf8'));
const B = (type, key) => build(type, scenes, key);
// 作れる問題の全部（問題文 → 問題）
const ALL = new Map(), add = q => { if (!q) return; if (ALL.has(q.text)) throw new Error(`同じ問題文：${q.text}`); ALL.set(q.text, q); };
for (const t of SPEED) for (const s of scenes.filter(s => s.text[t])) for (const k of s.k) {
  if (t === 'change') add(B(t, `${s.id}_${s.dir}_${k}`));
  else for (const b of s.B) { if (t !== 'faster') add(B(t, `${s.id}_${b}_${k}`)); else for (const c of s.B) for (const j of s.k) add(B(t, `${s.id}_${b}_${b * k}_${c}_${c * j}`)); }
}
const words = q => q.text + label(q) + hint(q) + [...lines(q), ...table(q), ...table(q, true)].flat().join('');

/* ---------- 計算だけの部分 ---------- */
test('問題：作れる全部の問題で、答えが正しく、文章に穴がない', () => {
  expect(types.map(t => t.type)).toEqual(SPEED); expect(SPEED.filter(t => RATIO.includes(t) || PER.includes(t))).toEqual([]); expect(ALL.size).toBe(14194);
  const PER_HOUR = {時速: 1, 分速: 60, 秒速: 3600};
  const fine = q => {
    if (/[{}]|undefined|NaN/.test(words(q)) || judge(q, q.ans) !== 'ok' || judge(q, '999999') !== 'ng') return false;
    for (const [, x, op, y, z] of words(q).matchAll(/([\d.]+)([×÷])([\d.]+)＝([\d.]+)/g)) if ((op === '×' ? x * y : x / y) !== Number(z)) return false;
    if (q.names) { const more = q.A / q.B - q.a / q.b; return q.B !== q.b && q.B > q.b === q.A > q.a && q.A !== q.a && q.ans === (!more ? '2' : more > 0 ? '0' : '1') && !table(q).flat().join('').includes('あたり'); }
    if (table(q).flat().join('').split('？').length !== 2 || table(q, true).flat().join('').includes('？') || !Number.isInteger(Number(q.ans))) return false;
    if (q.type === 'change') { const [[, f, x], [, t, y]] = [...label(q).matchAll(/(時速|分速|秒速) (\d+)/g)]; return y === q.ans && x * PER_HOUR[f] === y * PER_HOUR[t] && q.text.includes(`${f} ${x}`) && q.text.includes(`${t} 何${q.v}`); }
    return q.A === q.B * q.k && q.B !== q.k && Number(q.ans) === {speed: q.k, distance: q.A, time: q.B}[q.type] && q.text.includes(`何${q.unit}`);
  };
  expect([...ALL.values()].filter(q => !fine(q)).map(q => `${q.type} ${q.key}`)).toEqual([]);
  for (const [t, k] of [['speed', 'train_3_81'], ['speed', 'train_9_80'], ['speed', 'car_3_60'], ['speed', 'train_3'], ['speed', 'train_3_80_1'], ['speed', 'こわれた番号'], ['time', 'swallow_15_15'], ['faster', 'car_3_180_5'], ['faster', 'car_3_180_3_165'], ['faster', 'car_3_240_5_275'], ['faster', 'car_3_210_4_200'], ['faster', 'walk_25_1500_5_350'], ['change', 'swallow_down_15'], ['change', 'swallow_15'], ['change', 'swallow_up_9'], ['change', 'plane_down_601'], ['speed', 'swallow_up_15'], ['nai', 'train_3_80']]) expect(B(t, k), `${t} ${k}`).toBeNull();
});
test('問題文・ヒント・説明に、6年生以上で習う漢字がない', async () => {
  const known = new Set(); for (const g of [1, 2, 3, 4, 5]) for (const k of Object.keys((await import(`../kanji/data/g${g}.js`)).K)) known.add(k);
  const seen = new Set(); for (const q of ALL.values()) for (const c of words(q)) seen.add(c);
  expect([...seen].filter(c => /\p{Script=Han}/u.test(c) && !known.has(c))).toEqual([]);
});
test('問題：このごろ出した数字は出さない。なるべく別の場面にする。答えは、かたよらない', () => {
  for (const t of SPEED) { const skip = []; for (let i = 0; i < 20; i++) { const q = make(t, scenes, skip); expect(skip).not.toContain(q.key); expect(ALL.get(q.text)).toEqual(q); skip.push(q.key); } }
  for (let i = 0; i < 50; i++) expect(make('speed', scenes, [], ['train', 'bike', 'walk']).scene).toBe('horse');
  for (let i = 0; i < 50; i++) expect(['plane', 'shinkansen', 'bike']).toContain(make('change', scenes, [], ['cheetah', 'swallow', 'horse']).scene);
  const n = {same: 0, big: 0, small: 0, up: 0};
  for (let i = 0; i < 3000; i++) { const q = make('faster', scenes); n[q.ans === '2' ? 'same' : q.k > q.j === q.B > q.b ? 'big' : 'small']++; if (make('change', scenes).up) n.up++; }
  expect(n.same).toBeGreaterThan(450); expect(n.same).toBeLessThan(750); expect(Math.abs(n.big - n.small)).toBeLessThan(300); expect(Math.abs(n.up - 1500)).toBeLessThan(200);
});
test('答え・ヒント・説明・表の見本', () => {
  const see = (t, k) => { const q = B(t, k); return [q.ans, hint(q), label(q), ...lines(q).map(x => x.join(' '))]; };
  expect(see('speed', 'train_3_80')).toEqual(['80', '時速は、1時間に 進む 道のりだよ', '3時間で 240km → 時速 80km', '道のりを 時間で わる 240÷3＝80（km）']);
  expect(see('distance', 'car_4_60')).toEqual(['240', '1時間に 60km 進むよ。4時間では、その 4つ分だよ', '時速 60kmで 4時間 → 240km', '速さに 時間を かける 60×4＝240（km）']); expect(hint(B('distance', 'walk_15_70'))).toContain('その 15こ分だよ');
  expect(see('time', 'walk_12_70')).toEqual(['12', '840mは、70mの 何こ分かな', '分速 70mで 840m → 12分', '道のりを 速さで わる 840÷70＝12（分）']);
  expect(see('faster', 'car_3_180_5_275')).toEqual(['0', '1時間に 進む 道のりを、それぞれ 出してみよう', '青い 車 3時間 180km・赤い 車 5時間 275km → 青い 車', '青い 車 180÷3＝60（km）', '赤い 車 275÷5＝55（km）', '1時間に 進む 道のりが 長い 青い 車']);
  expect(see('faster', 'dog_6_60_9_90').slice(2)).toEqual(['白い 犬 6秒 60m・茶色の 犬 9秒 90m → 同じ', '白い 犬 60÷6＝10（m）', '茶色の 犬 90÷9＝10（m）', '1秒に 進む 道のりが 同じ 速さは 同じ']);
  expect(see('change', 'swallow_up_15')).toEqual(['900', '1分は 60秒。1秒に 進む 道のりの 60こ分だよ', '秒速 15m ＝ 分速 900m', '1分は 60秒 15×60＝900（m）']);
  expect(see('change', 'shinkansen_down_300')).toEqual(['5', '1時間は 60分。1時間に 進む 道のりを、60に 分けよう', '時速 300km ＝ 分速 5km', '1時間は 60分 300÷60＝5（km）']);
  expect(table(B('speed', 'train_3_80'))).toEqual([['時間', '1時間', '3時間'], ['道のり', '？km', '240km']]); expect(table(B('distance', 'car_4_60'))[1]).toEqual(['道のり', '60km', '？km']); expect(table(B('time', 'walk_12_70'))).toEqual([['時間', '1分', '？分'], ['道のり', '70m', '840m']]);
  expect(table(B('change', 'swallow_up_15'))).toEqual([['時間', '1秒', '60秒'], ['道のり', '15m', '？m']]); expect(table(B('change', 'shinkansen_down_300'))).toEqual([['時間', '1分', '60分'], ['道のり', '？km', '300km']]); expect(table(B('faster', 'car_3_180_5_275'), true).at(-1)).toEqual(['1時間あたり', '60km', '55km']);
});
test('でんたく：正しい式を入れれば、どの問題も答えが出る', () => {
  const run = s => result([...s].reduce((c, k) => press(c, k), EMPTY)), form = q => ({speed: `${q.A}÷${q.B}＝`, distance: `${q.k}×${q.B}＝`, time: `${q.A}÷${q.k}＝`, change: `${q.k}${q.up ? '×' : '÷'}60＝`})[q.type];
  expect([...ALL.values()].filter(q => q.names ? run(`${q.A}÷${q.B}＝`) !== String(q.k) || run(`${q.a}÷${q.b}＝`) !== String(q.j) : run(form(q)) !== q.ans).map(q => q.key)).toEqual([]);
});

/* ---------- 画面 ---------- */
const solve = async page => { const t = await page.locator('.wq').textContent(), q = ALL.get(t); if (!q) throw new Error(`問題文を読めません ${t}`); return q; };
const put = async (page, v) => { for (const c of String(v)) await page.locator(`.wmain [data-key="${c}"]`).click(); await page.locator('[data-check]').click(); };
const right = async page => { const q = await solve(page); if (q.names) await page.locator(`[data-pick="${q.ans}"]`).click(); else await put(page, q.ans); await expect(fb(page)).toContainText('正解！'); return q; };
const menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=math]').click(); await expect(page.locator('#range')).toBeVisible(); };
const begin = async page => { await menu(page); await page.locator('button[data-mode=word-problem]').click(); await expect(page.locator('#pos')).toContainText('1 /'); };
const enter = async (page, units = [UNIT]) => { const log = await open(page); await register(page); await pick(page, 'テストA'); await setRange(page, units, 'math'); return log; };

test('速さ：5つの型・ヒント・こたえを見る。つぎの日は、数字をかえて復習に出る', async ({page}) => {
  test.slow(); await page.clock.setFixedTime(new Date('2026-12-20T10:00:00')); const log = await enter(page); await begin(page); await expect(page.locator('#unit')).toHaveText('速さ');
  const seen = [];
  for (let i = 0; i < 5; i++) {
    await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); const q = await solve(page); seen.push(q); await fits(page);
    for (const t of types) await expect(page.locator('#app, main').first()).not.toContainText(t.title); // 型の名前はヒントになるので、出さない
    await expect(page.locator('.wtab')).toHaveCount(1);
    if (q.type === 'time') { await put(page, Number(q.ans) + 1); await fb(page).getByRole('button', {name: 'こたえを見る'}).click(); await expect(fb(page).locator('.steps')).toContainText('道のりを 速さで わる'); }
    else if (q.names) { await expect(page.locator('.choices button')).toHaveText([...q.names, '同じ']); await right(page); await expect(page.locator('.wtab')).toContainText(`1${q.u}あたり`); }
    else { if (q.type === 'change') { await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toHaveText(hint(q)); await fits(page); } await right(page); }
    await expect(page.locator('.wtab')).not.toContainText('？'); await fits(page); await next(page);
  }
  expect(seen.map(q => q.type)).toEqual(SPEED);
  await expect(page.locator('.score')).toHaveText('4 / 5'); await expect(page.locator('.lap')).toContainText('速さ 1周目 4／5');
  expect((await page.locator('ul.words li').allTextContents()).sort()).toEqual(seen.map(label).sort()); await fits(page);
  const {attempts} = await dump(page); expect(attempts).toHaveLength(5); expect(attempts.every(a => a.unitId === UNIT && a.subjectId === 'math' && a.modeId === 'word-problem' && a.skill === 'solve')).toBe(true);
  await page.reload(); await expect(page.locator('ul.words li')).toHaveCount(5);
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('きょうの復習 5もん'); await page.locator('[data-mode=review]').click();
  for (let i = 0; i < 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`); const q = await right(page); expect(seen.map(x => x.key)).not.toContain(q.key); await next(page); }
  await expect(page.locator('.lap')).toContainText('速さ 1周 できたよ！'); await fits(page); expect(log).toEqual({errors: [], outside: []});
});

test('混み具合が先に出て、混み具合の周の数は変わらない', async ({page}) => {
  await startAt(page); await enter(page, ['math-g5-per-unit', UNIT]); await menu(page); await expect(page.locator('[data-mode=word-problem]')).toContainText('混み具合 1周目 0／5');
});

// 画面の大きさを変えて、いちばん長い文章を直接出す
for (const [w, h] of [[320, 568], [375, 667], [390, 780]]) test(`速さ ${w}×${h}：ボタンも、でんたくも1画面に入り、横にはみ出さない`, async ({page}) => {
  await page.setViewportSize({width: w, height: h}); await startAt(page); await enter(page); await begin(page);
  const long = [...ALL.values()].reduce((m, q) => { const k = `${q.type}${q.scene}${q.up}`; if (!m[k] || q.text.length > m[k].text.length) m[k] = q; return m; }, {});
  const bad = await page.evaluate(async list => {
    const {renderWord} = await import('/js/subjects/math/word.js'), out = [], q = document.querySelector('#q'), low = s => Math.round(q.querySelector(s).getBoundingClientRect().bottom - innerHeight);
    for (const [p, hint] of list) {
      scrollTo(0, 0); const item = {p, hint}, end = renderWord(q, item, {answer() {}}), at = `${p.type} ${p.key}`, last = p.names ? '.wmain .tools' : '[data-check]';
      const wide = s => { const c = q.getBoundingClientRect(); for (const e of q.querySelectorAll('.wtab, .choices button, .wlog span, .wans > *')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < c.left || r.right > c.right || e.scrollWidth > e.clientWidth + 2 && e.tagName === 'BUTTON')) out.push(`${at} ${s} 横 ${e.textContent}`); } if (document.documentElement.scrollWidth > innerWidth) out.push(`${at} ${s} 横`); };
      if (low(last) > 0) out.push(`${at} ${last} ${low(last)}`);
      if ([...q.querySelectorAll('.wq span')].some(s => s.getClientRects().length !== 1)) out.push(`${at} 言葉の とちゅうで 行が 分かれる`); // Safari 系では、分かれた言葉が2回見えることがある
      if (/[時分秒]速$/m.test([...q.querySelectorAll('.wq span')].map(s => s.textContent).join('\n'))) out.push(`${at} 「時速」と 数が はなれる`);
      wide('はじめ'); [...q.querySelectorAll('.wmain [data-calc]')].find(b => b.offsetWidth).click(); for (const k of '1350÷9＝1350÷7＝') q.querySelector(`.calc [data-key="${k}"]`).click();
      if (low('.calc .tools') > 0) out.push(`${at} でんたく ${low('.calc .tools')}`); if (q.querySelector('.wtab').getBoundingClientRect().top < 0) out.push(`${at} でんたくを開くと、表がかくれる`);
      wide('でんたく'); q.querySelector('.calc [data-calc]').click(); wide('計算のあと'); item.reveal(); wide('こたえ'); end();
    }
    return out;
  }, Object.values(long).map(q => [q, hint(q)]));
  expect(bad).toEqual([]);
});
