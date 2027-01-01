import {expect} from '@playwright/test';

// かんじ道場が使う保存データの見本（中身は架空）。まなび道場を使っても1文字も変わらないことを確かめる
export const KANJI = {
  'kanji-dojo-v1': JSON.stringify({kids: [{id: '11111111-1111-4111-8111-111111111111', name: 'テスト', color: '#ff5d73', sort: 0, u: 1}], state: {}}),
  'kanji-dojo-sync': '{"owner":null,"dirtyKids":{},"dirtyState":{}}', 'kanji-dojo-queue': '[]', 'kanji-dojo-auth': '{"dummy":true}',
};
// 新しい端末のつもりでアプリを開く。errors：画面で起きたエラー、outside：自分とフォント以外への通信
export async function open(page, path = '/') {
  const log = {errors: [], outside: []};
  page.on('pageerror', e => log.errors.push(e.message));
  page.on('request', r => { const h = new URL(r.url()); if (/^http/.test(h.protocol) && h.hostname !== 'localhost' && !/^fonts\.(googleapis|gstatic)\.com$/.test(h.hostname)) log.outside.push(r.url()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.goto(path);
  return log;
}
// 画面の中の日付を、その日の10時から始める（時間はふつうに進む）。実際の日付のまま流すと、季節限定の仲間の期間だけ仲間が1人多くなる。
// open より先に呼ぶ。page.clock と一緒には使わない。date を書かなければ、どの季節でもないふつうの日
export const startAt = (page, date = '2026-12-20') => page.addInitScript(date => {
  const D = Date, off = Number(sessionStorage.getItem('test-off') ?? new D(`${date}T10:00:00`) - D.now()); sessionStorage.setItem('test-off', off); // 読み込み直しても、時間が戻らない
  window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } };
}, date);
export async function register(page, names = ['テストA', 'テストB']) {
  for (const n of names) {
    await page.getByLabel('名前').fill(n);
    await page.getByRole('button', {name: '追加'}).click();
    await expect(page.locator('.kidlist')).toContainText(n);
  }
  await page.getByRole('button', {name: 'はじめる'}).click();
}
export const pick = (page, name) => page.locator('.kids button', {hasText: name}).click();
export async function switchTo(page, name) { await page.locator('#whoBtn').click(); await pick(page, name); await expect(page.locator('#whoBtn')).toContainText(name); }
export async function openParent(page) {
  await page.locator('#homeBtn').click();
  await page.locator('#parentBtn').click();
  const b = await page.locator('#hold').boundingBox();
  await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down();
  await expect(page.locator('#exp')).toBeVisible();
  await page.mouse.up();
}
export async function showSample(page) { await openParent(page); await page.locator('#showTest').check(); await page.locator('#homeBtn').click(); await expect(page.locator('[data-go=sample]')).toBeVisible(); }
export async function startQuiz(page) {
  await page.locator('#homeBtn').click();
  await page.locator('[data-go=sample]').click();
  await page.locator('[data-u=sample-g5-basic]').click();
  await page.locator('[data-mode=choice]').click();
  await expect(page.locator('.choices')).toBeVisible();
}
export const right = page => page.locator('.choices [data-id=a]');
export const wrong = page => page.locator('.choices [data-id=b]');
// クイズを最後までやる。wrongAt 番目（0から）は間違えてから答えを見る
export async function playQuiz(page, wrongAt = []) {
  await startQuiz(page);
  for (let i = 0; i < 5; i++) {
    await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`);
    if (wrongAt.includes(i)) { await wrong(page).click(); await page.getByRole('button', {name: 'こたえを見る'}).click(); }
    else await right(page).click();
    await page.getByRole('button', {name: /つぎへ|けっかを見る/}).click();
  }
  await expect(page.locator('.score')).toBeVisible();
}
export const stats = async page => { await page.locator('#homeBtn').click(); await expect(page.locator('#stDays')).toBeVisible(); return Promise.all(['#stDays', '#stAnswered', '#stCorrect'].map(async s => Number(await page.locator(s).textContent()))); };
// 保存されている中身を直接読む
export const dump = page => page.evaluate(() => new Promise((res, rej) => {
  const r = indexedDB.open('manabi-dojo'); r.onerror = () => rej(r.error);
  r.onsuccess = async () => { const db = r.result, out = {}; for (const s of db.objectStoreNames) out[s] = await new Promise(ok => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => ok(q.result); }); db.close(); res(out); };
}));

/* ---------- 英語のモード ---------- */
// 「出すはんい」で、書いた単元だけを選び、メニューにもどる
export async function setRange(page, ids, subject = 'english') {
  await page.locator('#homeBtn').click(); await page.locator(`[data-go=${subject}]`).click(); await page.locator('#range').click();
  await expect(page.locator('#rangeOk')).toBeVisible();
  // 1つずつ押すと、単元が増えるほど遅くなり時間切れになるので、画面の中でまとめて押す（本当に押す確かめは、english-menu.spec.js の「出すはんい」にある）
  await page.evaluate(ids => { for (const id of [...document.querySelectorAll('[data-u]')].map(b => b.dataset.u)) { const b = document.querySelector(`[data-u="${id}"]`); if ((b.getAttribute('aria-pressed') === 'true') !== ids.includes(id)) b.click(); } }, ids);
  expect((await page.locator('[data-u][aria-pressed=true]').evaluateAll(bs => bs.map(b => b.dataset.u))).sort()).toEqual([...ids].sort());
  await page.locator('#rangeOk').click(); await expect(page.locator('#range')).toBeVisible();
}
export const openUnit = (page, id) => setRange(page, [id]);
// 英語で n 問 正解したことにする（画面を通さない）。学習はとちゅうでやめたことにする（スタンプは、1問でも答えた日に1こ付く）
export const addCorrect = (page, n) => page.evaluate(async n => {
  const R = await import('/js/core/records.js'), {current} = await import('/js/core/profiles.js');
  const s = await R.startSession({profileId: current().profileId, subjectId: 'english', unitId: 'all', modeId: 'spelling', contentVersion: 'mix'});
  for (let i = 0; i < n; i++) await R.saveAttempt(s, {index: i, attemptNo: 0, item: {questionId: `t${i}`, conceptId: `t${i}`, skill: 'spell'}, result: 'correct', hintUsed: false});
  await R.endSession(s.sessionId, 'quit');
}, n);
// 公開している単元 [名前, 単元ID, 図鑑でしぼる仲間, その数]
export const UNITS = [['3年のあいさつ', 'en-g3-greetings', 'お礼・おわび', 3], ['3年の名前・気持ち', 'en-g3-name-feelings', '気持ち・ようす', 9], ['3年の数', 'en-g3-numbers', '数', 20], ['3年の好きなもの', 'en-g3-likes', '色', 4], ['3年の何が好き', 'en-g3-food-sports', '食べもの', 7], ['3年の色と形', 'en-g3-colors-shapes', '形', 7], ['3年の何かな', 'en-g3-who-what', 'どうぶつ', 6], ['4年の天気と服', 'en-g4-weather-clothes', '天気', 6], ['4年の遊び', 'en-g4-actions', '遊び', 12], ['4年の曜日', 'en-g4-days', '曜日', 7], ['4年の時刻', 'en-g4-times', '時間', 11], ['4年の学校', 'en-g4-school', '文房具', 6], ['4年の食べ物', 'en-g4-food-order', '野菜', 7], ['4年の町の場所', 'en-g4-place', '町の場所', 7], ['4年の一日', 'en-g4-day', 'すること', 12], ['自己紹介', 'en-g5-intro', 'じぶんのこと', 3], ['好きなもの', 'en-g5-likes', 'くだもの', 3], ['誕生日', 'en-g5-birthday', '日にち', 4], ['できること', 'en-g5-can', 'うごき', 4], ['時間割', 'en-g5-subjects', '教科', 9], ['道案内', 'en-g5-directions', '道案内', 3], ['食べ物と注文', 'en-g5-order', '飲みもの', 4], ['一日の生活と時刻', 'en-g5-routine', '食事', 3], ['季節と行事', 'en-g5-seasons-events', '季節', 4], ['6年の紹介', 'en-g6-intro', '国', 3], ['6年のふだんの生活', 'en-g6-daily-life', 'どのくらい', 4], ['6年の世界の国', 'en-g6-world', '国', 6], ['6年の思い出', 'en-g6-summer', 'したこと', 6], ['6年の食べ物と味', 'en-g6-food', '味', 4], ['6年の町のよさ', 'en-g6-town', '気持ち・ようす', 5], ['6年の生き物', 'en-g6-life', 'すむ ところ', 4], ['6年のなりたい職業', 'en-g6-future', '職業', 12], ['6年の中学校', 'en-g6-junior-high', '部活', 4]];
// アルファベットの単元 [単元ID, 単元の名前]。ことばがないので、ほかの単元とは別に確かめる
export const LETTERS = [['en-g1-letters', 'アルファベットの形'], ['en-g2-letters', '大文字と小文字'], ['en-g3-alphabet', '大文字の名前'], ['en-g4-alphabet', '小文字の名前']];
// 1・2年生の、ことばだけの単元 [単元ID, 単元の名前, ことばの数]。英文も会話もないので、ほかの単元とは別に確かめる
export const YOUNG = [['en-g1-colors', 'いろ', 6], ['en-g1-numbers', '1から10', 10], ['en-g1-animals', 'どうぶつ', 6], ['en-g1-fruit', 'くだもの', 6], ['en-g2-numbers', '11から20', 10], ['en-g2-food', 'たべもの・のみもの', 8], ['en-g2-feelings', 'きぶん', 6], ['en-g2-weather', 'おてんき', 6], ['en-g1-hello', 'あいさつ', 6], ['en-g1-body', 'からだ', 6], ['en-g1-actions', 'うごき', 6], ['en-g2-school', '学校にあるもの', 6], ['en-g2-family', 'かぞく・ともだち', 6]];
// 仮の読み上げ。呼ばれた文と、止めた回数を残す
export const fakeVoice = page => page.addInitScript(() => {
  const spoken = window.spoken = []; let cur = null;
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  Object.defineProperty(window, 'speechSynthesis', {value: {fail: false, get speaking() { return !!cur; }, pending: false, getVoices: () => [{name: 'Samantha', lang: 'en-US', voiceURI: 'v'}], addEventListener() {},
    speak(u) { spoken.push(u.text); if (this.fail) return setTimeout(() => u.onerror({error: 'synthesis-failed'})); cur = u; u.onstart?.(); if (this.auto) setTimeout(() => { if (cur === u) { cur = null; u.onend(); } }, 20); }, cancel() { const u = cur; cur = null; u?.onerror({error: 'canceled'}); }}});
});
export async function ready(page) { await fakeVoice(page); const log = await open(page); await register(page); await pick(page, 'テストA'); await showSample(page); return log; }
export async function start(page, mode) {
  await page.locator('#homeBtn').click(); await page.locator('[data-go=sample]').click();
  await page.locator('[data-u=sample-g5-english]').click(); await page.locator(`button[data-mode="${mode}"]`).click();
  await expect(page.locator('#pos')).toContainText('1 /');
}
export const fb = page => page.locator('#fb');
export const next = page => fb(page).getByRole('button', {name: /つぎへ|けっかを見る/}).click();
export async function put(page, list) { for (const t of list) await page.locator('.tray button:enabled').getByText(t, {exact: true}).first().click(); }
export const check = page => page.locator('[data-check]').click();
// 横にはみ出していないか・押すところが小さすぎないか
export async function fits(page) {
  const r = await page.evaluate(() => ({over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('#q button, #fb button')].map(b => [b.textContent, b.getBoundingClientRect()]).filter(([, r]) => r.width && (r.height < 44 || r.width < 44 || r.right > innerWidth || r.left < 0)).map(([t]) => t)}));
  expect(r).toEqual({over: 0, small: []});
}
