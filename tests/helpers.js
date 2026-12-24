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
