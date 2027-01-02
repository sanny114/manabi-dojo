// 漢字のページ（かんじ道場と同じ記録を、保護者のアカウント経由で使う）の確認。
// Supabase のふりをするテスト用サーバーを使う。本番には通信しない。子どもも記録も、すべて架空。
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {FakeSupabase} from './fake-supabase.js';
import {CH} from '../kanji/js/characters.js';
import {KANJI, open, register, pick, switchTo, openParent, showSample, playQuiz, addCorrect, startAt} from './helpers.js';

const EMAIL = 'parent@example.com', PW = 'secret123';
const SEED = {correct: 10, chars: ['fude', 'usa'], days: {'2026-12-01': {c: 10, w: 2}}, passed: {圧: 1, 確: 1}, srs: {圧: {b: 2, ok: 2, ng: 0, due: '2026-12-08'}}, settings: {grades: [5]}};
// まとめに入っている回答の数（正解の数 ＋ 漢字ごとの「まちがえた回数」）。クイズで1問答えると、必ず1増える
const answered = r => r.correct + Object.values(r.srs).reduce((n, s) => n + s.ng, 0);

function account() {
  const fake = new FakeSupabase();
  fake.addUser(EMAIL, PW);
  const a = fake.addKid(EMAIL, '架空の姉', SEED, 0), b = fake.addKid(EMAIL, '架空の妹', {correct: 3}, 1);
  return {fake, a, b};
}
// まなび道場に2人を登録し、Aを選ぶ。かんじ道場の保存データの見本も置いておく
async function start(page, fake, date) {
  await startAt(page, date);
  await fake.install(page);
  await page.addInitScript(k => { if (!localStorage.getItem('kanji-dojo-v1')) for (const [x, y] of Object.entries(k)) localStorage.setItem(x, y); }, KANJI);
  const log = await open(page);
  await register(page);
  await pick(page, 'テストA');
  return log;
}
async function openSettings(page) {
  await openParent(page);
  await page.locator('#kanjiSet').click();
  await expect(page.getByRole('heading', {name: '漢字の設定（おうちの人）'})).toBeVisible();
}
async function login(page, pw = PW) {
  await page.locator('#pmLogin').click();
  await page.locator('#lgE').fill(EMAIL);
  await page.locator('#lgP').fill(pw);
  await page.locator('#lgBtn').click();
}
const selectFor = (page, name) => page.locator('.same', {hasText: `まなび道場の「${name}」`}).locator('select');
// バックアップの窓で保存し、保存されたファイルの中身を返す
async function saveBackup(page) {
  await expect(page.locator('#bkGo')).toBeVisible();
  await page.evaluate(() => { navigator.canShare = () => false; });
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('#bkGo').click()]);
  await expect(page.locator('#bkMsg')).toContainText('保存しました');
  const file = await d.path();
  await page.locator('.modal:has(#bkBox) [data-close]').click();
  return {file, name: d.suggestedFilename(), json: JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))};
}
// 対応づけを選んで決める。links：{まなび道場の名前: かんじ道場の名前（つながないときは null）}
async function link(page, links) {
  for (const [name, kid] of Object.entries(links)) await selectFor(page, name).selectOption(kid ? {label: await selectFor(page, name).locator('option', {hasText: `「${kid}」`}).textContent()} : '');
  await page.locator('#lkBtn').click();
  if (Object.values(links).some(Boolean)) {
    await expect(page.locator('#cfOk')).toBeDisabled(); // 先にバックアップ
    await page.locator('#cfBk').click();
    await saveBackup(page);
  }
  await page.locator('#cfOk').click();
  await expect(page.locator('.toast', {hasText: '対応づけを保存しました'})).toBeVisible();
}
// ログインして対応づけ、漢字のホームまで進む
async function setup(page, fake, links = {テストA: '架空の姉', テストB: '架空の妹'}, date) {
  const log = await start(page, fake, date);
  await openSettings(page);
  await login(page);
  await link(page, links);
  await page.locator('#pmDone').click();
  await expect(page.locator('.hero')).toBeVisible();
  return log;
}
// 送りがなクイズに n 問答える（1つ目の選択肢を押すだけ）
async function answer(page, n, {begin = true, home = true} = {}) {
  if (begin) await page.locator('[data-go=okuri]').click();
  for (let i = 0; i < n; i++) {
    await page.locator('.ch button').first().click();
    await page.locator('#nx').click();
  }
  if (home) { await page.locator('#homeBtn').click(); await expect(page.locator('.hero')).toBeVisible(); }
}
// 端末にたまっている分を、いますぐ全部送る
const flush = page => page.evaluate(async () => { await (await import('/kanji/js/sync.js')).flushAll(); });
const local = page => page.evaluate(() => ({v: JSON.parse(localStorage.getItem('manabi-kanji-v1')), queue: JSON.parse(localStorage.getItem('manabi-kanji-queue') || '[]')}));
const pending = async page => { const {v, queue} = await local(page); return Object.values(v.ops).reduce((n, a) => n + a.length, 0) + queue.length; };
const stat = (page, label) => page.locator('.stat', {hasText: label}).locator('b');
const kanjiStore = page => page.evaluate(() => Object.fromEntries(Object.entries({...localStorage}).filter(([k]) => k.startsWith('kanji-dojo-'))));

test('漢字のカードは、はじめから押せる。ログインがまだなら、その案内になる', async ({page}) => {
  const {fake} = account();
  await start(page, fake);
  await expect(page.locator('button[data-subject=kanji]')).toContainText('かく・よむ');
  await page.locator('button[data-subject=kanji]').click();
  await expect(page.getByText('漢字をつかうには、おうちの人のログインが必要です')).toBeVisible();
  expect(fake.writes()).toEqual([]);
  // まなび道場へもどれる
  await page.locator('#toPortal').click();
  await expect(page.locator('#stDays')).toBeVisible();
});

test('保護者メニューでチェックを外すと、漢字のカードは押せなくなる。入れ直すと、もどる', async ({page}) => {
  const {fake} = account();
  await start(page, fake);
  await openParent(page);
  await expect(page.locator('#showKanji')).toBeChecked();
  await page.locator('#showKanji').uncheck();
  await page.locator('#homeBtn').click();
  await expect(page.locator('div[data-subject=kanji]')).toContainText('いまは、かんじ道場のアイコンからひらいてね');
  await expect(page.locator('button[data-subject=kanji]')).toHaveCount(0);
  // 開き直しても、外したまま
  await page.reload();
  await expect(page.locator('div[data-subject=kanji]')).toBeVisible();
  await openParent(page);
  await expect(page.locator('#showKanji')).not.toBeChecked();
  await page.locator('#showKanji').check();
  await page.locator('#homeBtn').click();
  await expect(page.locator('button[data-subject=kanji]')).toBeVisible();
  expect(fake.requests).toEqual([]);
});

test('だれも選んでいないときに漢字のページを開くと、まなび道場のホームにもどる', async ({page}) => {
  const {fake} = account();
  await fake.install(page);
  await open(page, '/kanji/');
  await expect(page.getByText('はじめに、つかう人を登録しよう')).toBeVisible();
  expect(fake.requests).toEqual([]);
});

test('ログインして対応づけるだけでは何も書かない。遊ぶと、その子の記録にだけ足される', async ({page}) => {
  const {fake, a, b} = account();
  const log = await start(page, fake);
  await openSettings(page);
  // まちがったパスワード
  await login(page, 'wrong-pass');
  await expect(page.locator('#lgMsg')).toHaveText('メールアドレスかパスワードがちがいます');
  await page.locator('#lgP').fill(PW);
  await page.locator('#lgBtn').click();
  // 対応づけ：はじめは、だれもつながっていない（名前で勝手につながない）。選択肢に、見分けるための数が出る
  await expect(selectFor(page, 'テストA')).toHaveValue('');
  await expect(selectFor(page, 'テストA').locator('option')).toHaveText(['つながない（漢字はつかわない）', '「架空の姉」書けた字 2字・正解 10・スタンプ 1こ・5年生', '「架空の妹」書けた字 0字・正解 3・スタンプ 0こ・5年生']);
  await link(page, {テストA: '架空の姉', テストB: '架空の妹'});
  expect(fake.writes()).toEqual([]); // ここまでは読むだけ
  const before = structuredClone(fake.db);

  await page.locator('#pmDone').click();
  await expect(page.locator('.bubble')).toContainText('架空の姉ちゃん');
  await expect(page.locator('#whoBtn')).toContainText('テストA');
  await expect(stat(page, '正解した数')).toHaveText('10');
  await expect(stat(page, '書けた字')).toContainText('2');
  await answer(page, 3);
  await flush(page);
  expect(await pending(page)).toBe(0);

  // 姉のまとめに3問分が足され、前からある記録はそのまま
  const st = fake.state(a);
  expect(answered(st)).toBe(answered(SEED) + 3);
  expect(st.passed).toEqual(SEED.passed);
  expect(st.days['2026-12-01']).toEqual(SEED.days['2026-12-01']);
  expect(st.srs.圧).toEqual(SEED.srs.圧);
  expect(st.settings).toEqual(SEED.settings);
  expect(st.client_ts).toBeGreaterThan(1000);
  const logs = fake.db.activity_log;
  expect(logs).toHaveLength(3);
  expect(logs.every(r => r.kid_id === a && r.mode === 'okuri')).toBe(true);
  await expect(stat(page, '正解した数')).toHaveText(String(st.correct));
  // 妹の記録と、子どもの名簿は1文字も変わらない。名簿には書こうともしない
  expect(fake.state(b)).toEqual(before.kid_state.find(r => r.kid_id === b));
  expect(fake.db.kids).toEqual(before.kids);
  expect(fake.writes('kids')).toEqual([]);

  // 開き直しても、ログインと対応づけが残っている
  await page.reload();
  await expect(stat(page, '正解した数')).toHaveText(String(st.correct));

  // きりかえ → テストBは妹の記録になる
  await page.locator('#whoBtn').click();
  await pick(page, 'テストB');
  await page.locator('button[data-subject=kanji]').click();
  await expect(page.locator('.bubble')).toContainText('架空の妹ちゃん');
  await expect(stat(page, '正解した数')).toHaveText('3');
  await answer(page, 2);
  await flush(page);
  expect(answered(fake.state(b))).toBe(5);
  expect(answered(fake.state(a))).toBe(answered(SEED) + 3);
  expect(fake.db.activity_log.filter(r => r.kid_id === b)).toHaveLength(2);

  // かんじ道場の保存データは1文字も変わらない。通信した相手は、漢字の記録の保存場所だけ
  expect(await kanjiStore(page)).toEqual(KANJI);
  expect(log.outside.every(u => new URL(u).hostname === 'ejtgwrslbhuqlywipenw.supabase.co')).toBe(true);
  expect(log.errors).toEqual([]);
});

// まなび道場のホームに出ている数 [べんきょうした日, こたえた問題, 正解, スタンプ]
const totals = async page => {
  await expect(page.locator('#stDays')).toBeVisible();
  return Promise.all(['#stDays', '#stAnswered', '#stCorrect', '#stStamps'].map(async s => Number(await page.locator(s).textContent())));
};
const STAMP = 'きょうのスタンプをゲット！';

test('漢字を先にやった日：ホームの数に漢字の分が足される。英語をやってもスタンプは増えない', async ({page}) => {
  const {fake, a, b} = account();
  fake.state(a).srs.確 = {b: 0, ok: 1, ng: 4, due: '2026-12-08'}; // まちがえた4問も「こたえた問題」に入る
  const log = await start(page, fake);
  expect(await totals(page)).toEqual([0, 0, 0, 0]); // ログインするまでは、漢字の分はない
  await openSettings(page);
  await login(page);
  await link(page, {テストA: '架空の姉', テストB: '架空の妹'});
  await page.locator('#pmDone').click();
  await page.locator('#portalBtn').click();
  expect(await totals(page)).toEqual([1, 14, 10, 1]); // これまでの漢字の分
  await page.locator('button[data-subject=kanji]').click();
  await page.locator('[data-go=okuri]').click();
  await page.locator('.ch button').first().click();
  await expect(page.locator('.toast', {hasText: STAMP})).toBeVisible();
  await page.locator('#nx').click();
  await answer(page, 2, {begin: false});
  await flush(page);
  await page.locator('#portalBtn').click();
  const correct = fake.state(a).correct;
  expect(await totals(page)).toEqual([2, 17, correct, 2]);
  // 同じ日に、ほかの教科を最後までやる：問題は増え、日数とスタンプは増えない
  await showSample(page);
  const before = structuredClone(fake.db), n = fake.requests.length;
  await playQuiz(page);
  await expect(page.locator('.sheet')).toContainText('きょうのスタンプは もうもらったよ（ぜんぶで 2こ）');
  await page.locator('#homeBtn').click();
  expect(await totals(page)).toEqual([2, 22, correct + 5, 2]);
  // 妹には、妹の分だけ
  await switchTo(page, 'テストB');
  expect(await totals(page)).toEqual([0, 3, 3, 0]);
  // ホームでは漢字の保存場所と通信せず、漢字の記録も変わらない
  expect(fake.requests).toHaveLength(n);
  expect(fake.db).toEqual(before);
  expect(fake.state(b).correct).toBe(3);
  expect(await kanjiStore(page)).toEqual(KANJI);
  expect(log.errors).toEqual([]);
});

test('英語などを先にやった日：漢字をやると問題は増えるが、スタンプは増えず「ゲット」も出ない', async ({page}) => {
  const {fake, a} = account();
  await setup(page, fake);
  await page.locator('#portalBtn').click();
  await showSample(page);
  await playQuiz(page);
  await expect(page.locator('.sheet')).toContainText('スタンプ +1（ぜんぶで 2こ）');
  await page.locator('#homeBtn').click();
  expect(await totals(page)).toEqual([2, 15, 15, 2]);
  await page.locator('button[data-subject=kanji]').click();
  await expect(page.locator('[data-go=okuri]')).toBeVisible(); // .hero はまなび道場のホームにもあるので、漢字のページだけにあるもので待つ
  // 出たお知らせを全部ためておく（すぐ消えるため）
  await page.evaluate(() => { window.toasts = []; new MutationObserver(ms => { for (const m of ms) for (const x of m.addedNodes) if (x.className === 'toast') window.toasts.push(x.textContent); }).observe(document.body, {childList: true}); });
  await answer(page, 3);
  await flush(page);
  expect(await page.evaluate(() => window.toasts)).not.toContain(STAMP);
  expect(Object.keys(fake.state(a).days)).toHaveLength(2); // 漢字の記録には、これまでどおり日付が入る
  await page.locator('#portalBtn').click();
  expect(await totals(page)).toEqual([2, 18, fake.state(a).correct + 5, 2]);
});

test('仲間は全教科の合計で増え、ホームと漢字のページに同じ仲間が出る。漢字の記録には、英語で増えた仲間を書かない', async ({page}) => {
  const {fake, a, b} = account();
  await setup(page, fake);
  const mas = page.locator('#nakamaBtn');
  await page.locator('#portalBtn').click();
  await expect(mas).toContainText('すずぴょん'); await expect(mas).toContainText(`なかま 2 / ${CH.length}`); // 漢字の仲間が、そのままホームにもいる
  await expect(page.locator('.bubble')).not.toContainText('ふえた'); // 前からいた仲間は、知らせない
  await addCorrect(page, 20); // 漢字の10問と合わせて30問
  await page.reload();
  await expect(mas).toContainText('もじにゃん'); await expect(mas).toContainText(`なかま 3 / ${CH.length}`);
  await page.locator('button[data-subject=kanji]').click();
  await expect(page.locator('[data-go=zukan]')).toContainText(`なかま 3/${CH.length}`); await expect(page.locator('.mas')).toContainText('もじにゃん');
  await page.locator('[data-go=zukan]').click(); await expect(page.locator('h2')).toHaveText(`なかま 3 / ${CH.length}`); await expect(page.locator('.chr', {hasText: 'もじにゃん'})).toBeVisible();
  await page.locator('#homeBtn').click(); await answer(page, 2); await expect(page.locator('.modal')).toHaveCount(0); await flush(page);
  expect(fake.state(a).chars).toEqual(SEED.chars);
  // 妹：前の日に英語でスタンプを1こ。きょう漢字をやると2こ目で、漢字のページで仲間がふえる
  await page.locator('#portalBtn').click(); await switchTo(page, 'テストB'); await expect(mas).toContainText(`なかま 1 / ${CH.length}`);
  await page.evaluate(async () => {
    const {tx, wait} = await import('/js/core/db.js'), {current} = await import('/js/core/profiles.js'), at = new Date(Date.now() - 864e5).toISOString();
    await tx(['sessions'], 'readwrite', t => wait(t.objectStore('sessions').add({sessionId: crypto.randomUUID(), profileId: current().profileId, subjectId: 'english', unitId: 'all', modeId: 'spelling', contentVersion: 'mix', startedAt: at, endedAt: at, status: 'done'})));
  });
  await page.locator('button[data-subject=kanji]').click(); await expect(page.locator('.mas')).toContainText('ふでまる');
  await page.locator('[data-go=okuri]').click(); await page.locator('.ch button').first().click();
  await expect(page.locator('.modal')).toContainText('すずぴょん'); await page.locator('.modal [data-close]').click(); await flush(page);
  expect(fake.state(b).chars).toEqual(['fude']); expect(Object.keys(fake.state(b).days)).toHaveLength(1);
  await page.locator('#homeBtn').click(); await expect(page.locator('.mas')).toContainText('すずぴょん');
  await page.locator('#portalBtn').click(); await expect(mas).toContainText('すずぴょん'); await expect(mas).toContainText(`なかま 2 / ${CH.length}`);
});

test('かんじ道場にいない仲間は、漢字だけで条件をみたしても、漢字の記録に書かない', async ({page}) => {
  const chars = ['fude', 'usa', 'neko', 'hana', 'kumo'], fake = new FakeSupabase(); fake.addUser(EMAIL, PW);
  const a = fake.addKid(EMAIL, '架空の姉', {...SEED, correct: 500, chars}, 0); fake.addKid(EMAIL, '架空の妹', {correct: 3}, 1);
  await setup(page, fake);
  await page.locator('[data-go=okuri]').click(); await page.locator('.ch button').first().click();
  await expect(page.locator('.modal')).toContainText('ほーはかせ'); await page.locator('.modal [data-close]').click(); await flush(page);
  expect(answered(fake.state(a))).toBe(501); expect(fake.state(a).chars).toEqual(chars); // 答えた分は記録に入り、仲間は元のまま
  await page.locator('#homeBtn').click(); await expect(page.locator('.mas')).toContainText('ほーはかせ'); await expect(page.locator('[data-go=zukan]')).toContainText(`なかま 6/${CH.length}`);
});

test('仲間の絵がとどくのを待たずに、漢字のホームが出る。絵が読めなかった仲間は、絵のかわりの図で出す', async ({page}) => {
  const {fake} = account(), asked = [], held = [];
  const log = await setup(page, fake);
  let fail = false;
  await page.route('**/assets/characters/*.png', r => { asked.push(r.request().url()); if (fail) return r.abort(); held.push(r); });
  const t = Date.now();
  await page.goto('/kanji/', {waitUntil: 'commit'});
  await expect(page.locator('.hero')).toBeVisible();
  const ms = Date.now() - t;
  expect(ms).toBeLessThan(1900); // 前は、絵がそろわないと2秒待っていた
  await expect.poll(() => new Set(asked).size).toBe(1); // ホームで読むのは、出ている仲間の絵だけ
  expect(await page.locator('.hero .chimg').boundingBox()).toMatchObject({width: 150, height: 150}); // 絵の場所は先に空けてあり、とどいても画面がずれない
  for (const r of held.splice(0)) await r.continue();
  await expect.poll(() => page.locator('.hero .chimg').evaluate(i => i.naturalWidth)).toBeGreaterThan(0);
  fail = true;
  await page.goto('/kanji/');
  await expect(page.locator('.hero .mas svg[role=img]')).toBeVisible();
  await page.locator('[data-go=zukan]').click();
  await expect(page.locator('.chr svg[role=img]')).toHaveCount(CH.length);
  expect(log.errors).toEqual([]);
});
test('記録を待つあいだに、漢字のデータも読みはじめる', async ({page}) => {
  const {fake} = account(), data = [];
  const log = await setup(page, fake);
  let release; const gate = new Promise(r => { release = r; });
  await page.route('**/rest/v1/kid_state*', async r => { await gate; await r.fallback(); }); // 記録の返事を止めておく
  page.on('request', r => { if (/\/kanji\/data\/g\d\.js/.test(r.url())) data.push(r.url().split('/').at(-1)); });
  await page.goto('/kanji/', {waitUntil: 'commit'});
  await expect(page.locator('#view')).toContainText('記録をよみこんでいます');
  await expect.poll(() => data).toEqual(['g5.js']); // 記録がとどく前に、この端末の写しにある学年のデータを読みはじめている
  release();
  await expect(page.locator('.hero')).toBeVisible();
  expect(data).toEqual(['g5.js']); // 同じデータを2回は読まない
  expect(log.errors).toEqual([]);
});

test('お正月に漢字をやると「もこもち」が仲間になる。漢字の記録には書かない', async ({page}) => {
  const {fake, a} = account(); await setup(page, fake, undefined, '2027-01-01');
  const at = id => page.locator('.chr').nth(CH.findIndex(c => c.id === id)), mochi = at('mochi'), yuki = at('yuki');
  await page.locator('[data-go=zukan]').click(); await expect(mochi).toContainText('？？？'); await expect(mochi.locator('small')).toHaveText('1月15日までにスタンプ 1こ'); await expect(yuki.locator('small')).toHaveText(['1月のスタンプ 10こ', '0 / 10']); await expect(at('oni').locator('small')).toHaveText('2月に 会えるよ');
  await page.locator('#homeBtn').click(); await page.locator('[data-go=okuri]').click(); await page.locator('.ch button').first().click();
  await expect(page.locator('.modal')).toContainText('もこもち'); await expect(page.locator('.modal')).toContainText('あけまして おめでとうメェ'); await page.locator('.modal [data-close]').click(); await flush(page);
  expect(answered(fake.state(a))).toBe(11); expect(fake.state(a).chars).toEqual(SEED.chars);
  await page.locator('#homeBtn').click(); await expect(page.locator('.mas')).toContainText('もこもち'); await page.locator('[data-go=zukan]').click(); await expect(mochi).toContainText('もこもち'); await expect(mochi.locator('small')).toHaveText('1月の なかま'); await expect(yuki.locator('small').last()).toHaveText('1 / 10');
  await page.locator('#portalBtn').click(); await expect(page.locator('#nakamaBtn')).toContainText('もこもち'); await expect(page.locator('#nakamaBtn')).toContainText(`なかま 3 / ${CH.length}`);
});

test('画面の写しからホームにもどったときも、漢字の分が最新になる。写しがこわれていても、ホームは開く', async ({page}) => {
  const {fake, a} = account();
  await setup(page, fake);
  await page.locator('#portalBtn').click();
  expect(await totals(page)).toEqual([1, 10, 10, 1]);
  await page.evaluate(id => { const j = JSON.parse(localStorage.getItem('manabi-kanji-v1')); j.state[id].correct = 12; localStorage.setItem('manabi-kanji-v1', JSON.stringify(j)); window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true})); }, a);
  await expect(page.locator('#stCorrect')).toHaveText('12');
  await page.evaluate(() => localStorage.setItem('manabi-kanji-v1', '{こわれた'));
  await page.reload();
  expect(await totals(page)).toEqual([0, 0, 0, 0]);
});

test('ほかの端末（かんじ道場）で進んだ分を、古い内容で上書きしない', async ({page}) => {
  const {fake, a} = account();
  await setup(page, fake);
  await answer(page, 2);
  await flush(page);
  expect(answered(fake.state(a))).toBe(answered(SEED) + 2);
  // かんじ道場のほうで5問進み、新しい字も書けた（まなび道場は開いたまま。「液」は送りがなの問題に出ないので、下の3問とは重ならない）
  fake.otherDevice(a, r => { r.correct += 5; r.passed.液 = 1; r.srs.液 = {b: 1, ok: 1, ng: 0, due: '2027-01-01'}; r.days['2026-12-02'] = {c: 5, w: 1}; });
  // まなび道場で、開き直さずに続けて3問
  await answer(page, 3);
  await flush(page);
  const st = fake.state(a);
  expect(answered(st)).toBe(answered(SEED) + 2 + 5 + 3);
  expect(st.passed.液).toBe(1);
  expect(st.srs.液).toEqual({b: 1, ok: 1, ng: 0, due: '2027-01-01'});
  expect(st.days['2026-12-02']).toEqual({c: 5, w: 1});
  expect(fake.db.activity_log).toHaveLength(5);
  // 画面も、合わせたあとの数になる
  await page.locator('#homeBtn').click();
  await expect(stat(page, '正解した数')).toHaveText(String(st.correct));
});

test('電波がないときは始められない。途中で切れた分は端末にためて、つながったら足す', async ({page, context}) => {
  const {fake, a} = account();
  await setup(page, fake);
  // 電波がない：始められない
  fake.down = true; await context.setOffline(true);
  await page.locator('[data-go=okuri]').click();
  await expect(page.locator('.toast', {hasText: 'いまは はじめられないよ'})).toBeVisible();
  await expect(page.locator('.hero')).toBeVisible();
  // いちらんは見られる
  await page.locator('[data-go=list]').click();
  await expect(page.locator('.klist button').first()).toBeVisible();
  await page.locator('#homeBtn').click();

  // つながっているときに始めて、途中で切れる
  fake.down = false; await context.setOffline(false);
  await page.locator('[data-go=okuri]').click();
  await expect(page.locator('.ch')).toBeVisible();
  fake.down = true; await context.setOffline(true);
  await answer(page, 4, {begin: false});
  expect(await pending(page)).toBeGreaterThan(0);
  expect(answered(fake.state(a))).toBe(answered(SEED));
  // そのあいだに、かんじ道場のほうで5問進む
  fake.otherDevice(a, r => { r.correct += 5; });
  // 電波がもどる → たまっていた分が、最新の記録の上に足される
  fake.down = false; await context.setOffline(false);
  await expect.poll(() => answered(fake.state(a))).toBe(answered(SEED) + 5 + 4);
  await flush(page);
  expect(fake.db.activity_log).toHaveLength(4);
  expect(await pending(page)).toBe(0);
});

test('電波がないまま開き直すと「おやすみ」になり、ためた分は消えない。つながったら1回だけ足される', async ({page, context}) => {
  const {fake, a} = account();
  await setup(page, fake);
  await page.locator('[data-go=okuri]').click();
  await expect(page.locator('.ch')).toBeVisible();
  fake.down = true;
  await context.setOffline(true);
  await answer(page, 3, {begin: false});
  await context.setOffline(false); // ページを読むためだけに端末の通信はもどす。保存場所にはつながらないまま
  await page.reload();
  await expect(page.getByText('いまは 漢字は おやすみです')).toBeVisible({timeout: 30000}); // 通信の部品が何度かやり直してから、あきらめる
  expect(await pending(page)).toBeGreaterThan(0);
  fake.down = false;
  await page.locator('#retry').click();
  await expect(page.locator('.hero')).toBeVisible();
  await flush(page);
  expect(answered(fake.state(a))).toBe(answered(SEED) + 3);
  expect(fake.db.activity_log).toHaveLength(3);
});

test('送ったのに返事が届かなかったときも、二重に足さない', async ({page}) => {
  const {fake, a} = account();
  await setup(page, fake);
  fake.dropStateResponse = 1; fake.dropActivityResponse = 1;
  await answer(page, 5);
  await expect.poll(() => answered(fake.state(a))).toBe(answered(SEED) + 5); // 保存場所には届いている
  await page.reload();
  await expect(page.locator('.hero')).toBeVisible();
  await flush(page);
  expect(await pending(page)).toBe(0);
  expect(answered(fake.state(a))).toBe(answered(SEED) + 5);
  expect(fake.db.activity_log).toHaveLength(5);
  await answer(page, 1);
  await flush(page);
  expect(answered(fake.state(a))).toBe(answered(SEED) + 6);
});

test('Windowsのように、共有はできても保存ができない端末では、ダウンロードで保存して対応づけできる', async ({page}, info) => {
  test.skip(info.project.name !== 'chromium', 'iPhone・iPadは共有メニューを使う');
  await page.addInitScript(() => { navigator.canShare = () => true; navigator.share = async () => { throw new DOMException('x', 'AbortError'); }; });
  const {fake, a} = account();
  await start(page, fake);
  await openSettings(page);
  await login(page);
  await selectFor(page, 'テストA').selectOption({index: 1});
  await page.locator('#lkBtn').click();
  await page.locator('#cfBk').click();
  await expect(page.locator('#bkBox')).toContainText('ダウンロードフォルダに保存します');
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('#bkGo').click()]);
  expect(d.suggestedFilename()).toMatch(/\.json$/);
  await page.locator('.modal:has(#bkBox) [data-close]').click();
  await page.locator('#cfOk').click();
  await expect(page.locator('.toast', {hasText: '対応づけを保存しました'})).toBeVisible();
  expect(await page.evaluate(async () => (await import('/js/core/profiles.js')).current().kanjiKidId)).toBe(a);
  // まなび道場の書き出しも同じ
  await page.locator('#pmPortal').click();
  await openParent(page);
  await page.locator('#exp').click();
  await Promise.all([page.waitForEvent('download'), page.locator('#saveFile').click()]);
  await expect(page.locator('#lastExport')).not.toHaveText('まだありません');
});

test('同じ子を2人につなげない。つないでいない子には、設定の案内が出る', async ({page}) => {
  const {fake} = account();
  await start(page, fake);
  await openSettings(page);
  await login(page);
  for (const n of ['テストA', 'テストB']) await selectFor(page, n).selectOption({index: 1});
  await page.locator('#lkBtn').click();
  await expect(page.locator('#lkMsg')).toHaveText('同じ子を、2人につなぐことはできません');
  await link(page, {テストA: null, テストB: '架空の妹'});
  await page.locator('#pmDone').click();
  await expect(page.getByText('テストAさんの 漢字の設定が まだです')).toBeVisible();
  // 子どもが設定に入るには、2秒おしつづける
  await page.locator('#goSet').click();
  await page.locator('#hold').click();
  await expect(page.locator('#hold')).toBeVisible();
  expect(fake.writes()).toEqual([]);
});

test('バックアップは読むだけで、全部の記録が入る。ファイルから、1人のまとめだけを戻せる', async ({page}) => {
  const {fake, a, b} = account();
  await setup(page, fake);
  await answer(page, 2);
  await flush(page);
  await page.locator('#portalBtn').click();
  await openSettings(page);
  const n = fake.writes().length;
  await page.locator('#bkSave').click();
  const bk = await saveBackup(page);
  expect(fake.writes()).toHaveLength(n);
  expect(bk.name).toMatch(/^manabi-kanji-backup_\d{4}-\d\d-\d\d\.json$/);
  expect(bk.json.kids.map(k => k.name)).toEqual(['架空の姉', '架空の妹']);
  expect(bk.json.kid_state).toHaveLength(2);
  expect(bk.json.activity_log).toHaveLength(2);
  const saved = structuredClone(fake.state(a)), sister = structuredClone(fake.state(b));

  // そのあと4問進む（まなび道場で2問、かんじ道場で2問のつもり）
  await page.locator('#pmDone').click();
  await answer(page, 2);
  await flush(page);
  fake.otherDevice(a, r => { r.correct += 2; });
  await page.locator('#portalBtn').click();
  await openSettings(page);

  // まなび道場のものではないファイルは読みこまない
  const bad = test.info().outputPath('bad.json');
  fs.writeFileSync(bad, '{"format":"x"}');
  let [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#bkRestore').click()]);
  await fc.setFiles(bad);
  await expect(page.locator('.modal')).toContainText('読みこめませんでした');
  await page.locator('.modal [data-close]').click();

  [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#bkRestore').click()]);
  await fc.setFiles(bk.file);
  await expect(page.locator('#rsOk')).toBeDisabled();
  await page.locator('#rsKid').selectOption({label: '架空の姉'});
  await expect(page.locator('#rsCmp')).toContainText(`いま：書けた字 2字・正解 ${fake.state(a).correct}`);
  await expect(page.locator('#rsCmp')).toContainText(`ファイル：書けた字 2字・正解 ${saved.correct}`);
  await expect(page.locator('#rsOk')).toBeDisabled();
  await page.locator('#rsSure').check();
  await page.locator('#rsOk').click();
  await expect(page.locator('.toast', {hasText: 'まとめを戻しました'})).toBeVisible();
  const now = fake.state(a);
  for (const k of ['srs', 'passed', 'chars', 'days', 'correct', 'settings']) expect(now[k]).toEqual(saved[k]);
  expect(now.client_ts).toBeGreaterThan(saved.client_ts); // かんじ道場の端末にも、戻した内容が伝わる
  expect(fake.state(b)).toEqual(sister);
  expect(fake.db.activity_log).toHaveLength(4); // 1問ごとの記録は消えない
  expect(fake.writes('kids')).toEqual([]);
  await page.locator('#pmDone').click();
  await expect(stat(page, '正解した数')).toHaveText(String(saved.correct));
});

test('ログアウトすると、まなび道場の漢字の写しだけが消える。かんじ道場の保存データとログインはそのまま', async ({page}) => {
  const {fake, a} = account();
  await setup(page, fake);
  await answer(page, 1);
  await flush(page);
  await page.locator('#portalBtn').click();
  await openSettings(page);
  await page.locator('#pmLogout').click();
  await page.getByRole('button', {name: 'ログアウトする'}).click();
  await expect(page.getByText('漢字をつかうには、おうちの人のログインが必要です')).toBeVisible();
  const ls = await page.evaluate(() => ({...localStorage}));
  expect(ls['manabi-kanji-v1']).toBe('{"kids":[],"state":{},"base":{},"ops":{},"sent":{}}');
  expect(ls['manabi-kanji-auth']).toBeUndefined();
  expect(await kanjiStore(page)).toEqual(KANJI);
  // ほかの端末のログインまで切る「全部ログアウト」は使わない
  expect(fake.requests.filter(r => r.includes('/auth/v1/logout')).every(r => r.includes('scope=local'))).toBe(true);
  expect(answered(fake.state(a))).toBe(answered(SEED) + 1); // アカウントの記録は残っている
});

test('かきとり：せまい画面では、書く場所の下にボタンがあり、スクロールしないで全部使える。広い画面では横に並ぶ', async ({page}) => {
  const {fake} = account();
  await setup(page, fake);
  const box = s => page.locator(s).evaluate(e => { const b = e.getBoundingClientRect(); return {top: b.top, bottom: b.bottom, left: b.left, right: b.right}; });
  const inOrder = async () => {
    const [p, pad, first, last] = await Promise.all(['.prompt', '#pad', '#hint', '#notyet'].map(box));
    expect(pad.top).toBeGreaterThanOrEqual(p.bottom);
    expect(first.top).toBeGreaterThan(pad.bottom + 20); // 書いていて、うっかりさわらないだけのすきま
    return {top: p.top, bottom: last.bottom};
  };
  await page.setViewportSize({width: 375, height: 667});
  await page.locator('[data-go=write]').click();
  for (let i = 0; i < 2; i++) { // 1問目も、「わからない」のあとの2問目も
    await expect(page.locator('.prog')).toContainText(`${i + 1} / 5`);
    const r = await inOrder();
    expect(r.top).toBeGreaterThanOrEqual(-1);
    expect(r.bottom).toBeLessThanOrEqual(668);
    await page.locator('#skip').click();
    await page.locator('#nx').click();
  }
  // いちばん小さい画面でも、横にはみ出さず、ボタンの字は1行におさまる
  await page.setViewportSize({width: 320, height: 568});
  await inOrder();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(await page.locator('.tools .btn').evaluateAll(bs => bs.filter(b => { const r = document.createRange(); r.selectNodeContents(b); return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size > 1; }).map(b => b.textContent))).toEqual([]);
  // 広い画面：左に問題とボタン、右に書く場所
  await page.setViewportSize({width: 1080, height: 810});
  const [p, t, pad] = await Promise.all(['.prompt', '.tools', '#pad'].map(box));
  expect(t.top).toBeCloseTo(p.bottom, 0);
  expect(pad.left).toBeGreaterThan(t.right);
  expect(pad.top).toBeCloseTo(p.top, 0);
});

test('かきとり：手のひら・ちょんとさわっただけ・途中で打ち切られた線は、まちがいに数えない。書く場所ではスクロールしない', async ({page}) => {
  const {fake} = account();
  await page.addInitScript(() => { Element.prototype.setPointerCapture = () => {}; }); // 作りものの指やペンは、つかまえられないため
  await setup(page, fake);
  const open = async k => {
    await page.locator('#homeBtn').click(); await page.locator('[data-go=list]').click();
    await page.locator('.klist button', {hasText: k}).click(); await page.locator('#ts').click(); await expect(page.locator('#pad')).toBeVisible();
  };
  // list：[合図, 番号, 場所, 種類]。場所は、いまの画の道のりの割合（0〜1）か、書く場所の中の [x, y]（幅が109）
  const act = (k, i, list) => page.evaluate(async ([k, i, list]) => {
    const {K} = await import('/kanji/data/g5.js'), NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    p.setAttribute('d', K[k].p[i]); s.append(p); document.body.append(s); const L = p.getTotalLength(), pad = document.querySelector('#pad'), b = pad.getBoundingClientRect();
    const xy = v => { if (Array.isArray(v)) return v; const q = p.getPointAtLength(L * v); return [q.x, q.y]; };
    for (const [type, id, v, kind = 'touch'] of list) { const [x, y] = xy(v); pad.dispatchEvent(new PointerEvent('pointer' + type, {pointerId: id, pointerType: kind, clientX: b.left + x / 109 * b.width, clientY: b.top + y / 109 * b.height, bubbles: true, cancelable: true})); }
    s.remove();
  }, [k, i, list]);
  const stroke = (id, kind, from = 1) => [...(from ? [['down', id, 0, kind]] : []), ...Array.from({length: 20}, (_, i) => ['move', id, (i + 1) / 20, kind]), ['up', id, 1, kind]];
  const is = (done, miss) => expect(page.locator('#cnt')).toHaveText(`${done} / 3 画　まちがい ${miss}`), PALM = [85, 98];

  await open('久');
  await act('久', 0, [['down', 1, 0], ['move', 1, .2], ['move', 1, .4], ['cancel', 1, .4]]); await is(0, 0); // 途中で打ち切られた
  await expect(page.locator('#msg')).toHaveText('もう一度 書いてね'); await expect(page.locator('#live')).toHaveAttribute('points', '');
  await act('久', 0, [['down', 2, PALM], ['up', 2, PALM]]); await is(0, 0); // ちょんとさわっただけ
  await act('久', 0, [['down', 3, PALM], ...stroke(4), ['move', 3, [80, 60]], ['up', 3, [80, 60]]]); await is(1, 0); // 手のひら → 指。あとから手のひらが動いても数えない
  await act('久', 1, [['down', 5, 0], ['down', 6, PALM], ['move', 5, .3], ['up', 6, PALM], ...stroke(5, 'touch', 0)]); await is(2, 0); // 指 → 手のひら
  await act('久', 2, [['down', 7, [20, 90]], ['move', 7, [60, 92]], ['move', 7, [95, 90]], ['up', 7, [95, 90]]]); await is(2, 1); // ちがう線は、今までどおり まちがい
  await page.locator('#redo').click(); await is(0, 1);
  await act('久', 0, [['down', 8, PALM], ['move', 8, [70, 90]], ...stroke(9, 'pen'), ['up', 8, PALM]]); await is(1, 1); // 手のひら → ペン
  await act('久', 1, [['down', 10, PALM], ['move', 10, [40, 95]], ['up', 10, [40, 95]]]); await is(1, 1); // ペンで書いたすぐあとの手のひら
  await page.waitForTimeout(1600); await act('久', 1, stroke(11)); await is(2, 1); // 少したてば、指でも書ける

  // 「、」のような短い画は、短く書いても正解になる
  await open('永'); await act('永', 0, [['down', 12, .4], ['move', 12, .5], ['up', 12, .6]]); await expect(page.locator('#cnt')).toHaveText('1 / 5 画　まちがい 0');

  // 書く場所の中だけ、スクロールを止める
  const stopped = s => page.locator(s).evaluate(e => ['touchstart', 'touchmove'].map(t => !e.dispatchEvent(new Event(t, {bubbles: true, cancelable: true}))));
  expect(await stopped('#pad')).toEqual([true, true]); expect(await stopped('.prompt')).toEqual([false, false]);
  expect(await page.locator('.padbox').evaluate(e => getComputedStyle(e).touchAction)).toBe('none');
});

test('かきとり・学年・「習ってない」・なかまが、かんじ道場と同じように記録される', async ({page}) => {
  const {fake, a} = account();
  await setup(page, fake);
  // いちらん → 詳細 → テストで「久」を書く
  await page.locator('[data-go=list]').click();
  await expect(page.locator('.klist button')).toHaveCount(193);
  await page.locator('.klist button', {hasText: '久'}).click();
  await page.locator('#ts').click();
  const strokes = await page.evaluate(async k => {
    const {K} = await import('/kanji/data/g5.js');
    const NS = 'http://www.w3.org/2000/svg', p = document.createElementNS(NS, 'path');
    const s = document.createElementNS(NS, 'svg'); s.append(p); document.body.append(s);
    const out = K[k].p.map(d => { p.setAttribute('d', d); const L = p.getTotalLength(); return Array.from({length: 21}, (_, i) => { const q = p.getPointAtLength(L * i / 20); return [q.x, q.y]; }); });
    s.remove(); return out;
  }, '久');
  await page.locator('#pad').scrollIntoViewIfNeeded();
  const box = await page.locator('#pad').boundingBox();
  const at = ([x, y]) => [box.x + x / 109 * box.width, box.y + y / 109 * box.height];
  for (const st of strokes) {
    await page.mouse.move(...at(st[0]));
    await page.mouse.down();
    for (const pt of st.slice(1)) await page.mouse.move(...at(pt));
    await page.mouse.up();
  }
  await expect(page.locator('#bigok')).toHaveClass(/on/);
  await expect(page.locator('.res .sc')).toContainText('1', {timeout: 5000});
  await flush(page);
  let st = fake.state(a);
  expect(st.passed).toEqual({...SEED.passed, 久: 1});
  expect(st.srs.久.b).toBe(1);
  expect(st.correct).toBe(SEED.correct + 1);
  expect(Object.values(st.days).reduce((n, d) => n + (d.w || 0), 0)).toBe(3);
  expect(fake.db.activity_log.map(r => [r.mode, r.kanji, r.correct])).toEqual([['write', '久', true]]);

  // かきとりで「習ってない」
  await page.locator('#homeBtn').click();
  await page.locator('[data-go=write]').click();
  await page.locator('#notyet').click();
  await flush(page);
  st = fake.state(a);
  expect(Object.keys(st.settings.notyet)).toHaveLength(1);
  expect(fake.db.activity_log).toHaveLength(1); // 1問ごとの記録には書かない

  // 学年を4年・5年にする
  await page.locator('#homeBtn').click();
  await page.locator('#gradeBtn').click();
  await page.locator('.grades [data-g="4"]').click();
  await page.locator('#gOk').click();
  await expect(page.locator('#gradeBtn')).toHaveText('4・5年生');
  await flush(page);
  st = fake.state(a);
  expect(st.settings.grades).toEqual([4, 5]);
  expect(Object.keys(st.settings.notyet)).toHaveLength(1);

  // なかまの画面
  await page.locator('[data-go=zukan]').click();
  await expect(page.locator('.chr')).toHaveCount(CH.length);
});
