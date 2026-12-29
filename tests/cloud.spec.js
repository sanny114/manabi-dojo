// 端末どうしで記録をそろえる（英語など）の確認。Supabase のふりをするテスト用サーバーを使い、本番には通信しない。子どもも記録も、すべて架空。
import {test, expect} from '@playwright/test';
import {FakeSupabase} from './fake-supabase.js';
import {open, register, pick, switchTo, openParent, showSample, startQuiz, playQuiz, right, stats, dump} from './helpers.js';

const EMAIL = 'parent@example.com', PW = 'secret123';
function account() {
  const fake = new FakeSupabase();
  fake.addUser(EMAIL, PW);
  return {fake, a: fake.addKid(EMAIL, '架空の姉', {}, 0), b: fake.addKid(EMAIL, '架空の妹', {}, 1)};
}
// 新しい端末：2人を登録して「おためし」を出し、漢字のページでログインして、子どもをつなぐ
async function device(page, fake, links) {
  await fake.install(page);
  const log = await open(page);
  await register(page); await pick(page, 'テストA'); await showSample(page);
  if (links) await connect(page, links);
  return log;
}
async function connect(page, links) {
  await page.locator('button[data-subject=kanji]').click();
  await page.locator('#goLogin').click();
  await page.locator('#lgE').fill(EMAIL); await page.locator('#lgP').fill(PW); await page.locator('#lgBtn').click();
  await expect(page.locator('#lkBtn')).toBeVisible();
  await relink(page, links);
  await page.locator('#pmPortal').click();
  await expect(page.locator('#stDays')).toBeVisible();
}
const relink = (page, links) => page.evaluate(async byName => {
  const m = await import('/js/core/profiles.js');
  await m.setKanjiKids(Object.fromEntries(m.profiles().filter(p => p.displayName in byName).map(p => [p.profileId, byName[p.displayName]])));
}, links);
// 保護者メニューから、そろえるのを始める
async function begin(page) {
  await openParent(page);
  await page.evaluate(() => { navigator.canShare = () => false; });
  await page.locator('#shareStart').click();
  await expect(page.locator('#shOk')).toBeDisabled(); // 先にファイルへ書き出す
  const text = await page.locator('dialog ul').innerText();
  await page.locator('#shBk').click();
  await Promise.all([page.waitForEvent('download'), page.locator('#saveFile').click()]);
  await page.locator('#shOk').click();
  await expect(page.locator('#shareState')).toContainText('そろえた時刻');
  return text;
}
const sync = page => page.evaluate(async () => { const m = await import('/js/core/cloud.js'); await m.syncNow(); return m.status().phase; });
// 1回分（5問）の学習を、画面を通さずに記録する（2台分をやると長くなるため）。wrong：まちがえる問題
const study = (page, name, wrong = []) => page.evaluate(async ([name, wrong]) => {
  const R = await import('/js/core/records.js'), {profiles} = await import('/js/core/profiles.js'), {loadSubject} = await import('/js/subjects/index.js');
  const subject = await loadSubject('sample'), unit = await subject.getUnit('sample-g5-basic'), qs = (await subject.getQuestions(unit)).filter(q => q.modeId === 'choice').slice(0, 5);
  const s = await R.startSession({profileId: profiles().find(p => p.displayName === name).profileId, subjectId: 'sample', unitId: unit.unitId, modeId: 'choice', contentVersion: unit.contentVersion});
  for (const [index, item] of qs.entries()) await R.saveAttempt(s, {index, attemptNo: 0, item, result: wrong.includes(index) ? 'incorrect' : 'correct', hintUsed: false});
  await R.endSession(s.sessionId, 'done');
  return qs.length;
}, [name, wrong]);
const stampCount = async page => { await page.locator('#homeBtn').click(); await expect(page.locator('#stStamps')).toBeVisible(); return Number(await page.locator('#stStamps').textContent()); };
const strip = rows => rows.map(({profileId, cloud, ...r}) => r).sort((x, y) => JSON.stringify(x) < JSON.stringify(y) ? -1 : 1);
const kanjiTables = fake => structuredClone({kids: fake.db.kids, kid_state: fake.db.kid_state, activity_log: fake.db.activity_log});

test('始めるまでは、英語などの記録を送らない。ログインしていないときは案内だけ出る', async ({page}) => {
  const {fake, a, b} = account();
  await device(page, fake);
  await openParent(page);
  await expect(page.locator('#share')).toContainText('先に、上の「漢字の設定をひらく」で');
  await expect(page.locator('#share button')).toHaveCount(0);
  await page.locator('#homeBtn').click();
  await connect(page, {テストA: a, テストB: b});
  await playQuiz(page);
  await page.reload();
  expect(await stats(page)).toEqual([1, 5, 5]);
  expect(fake.requests.filter(r => r.includes('study_log'))).toEqual([]);
});

test('2台の記録を足し合わせる。二重にならず、2人は混ざらず、漢字の表は変わらない', async ({page, browser}, info) => {
  test.setTimeout(120_000); // 2台分の画面を動かすので、長めに待つ
  const {fake, a, b} = account();
  const log = await device(page, fake, {テストA: a, テストB: b});
  expect(await study(page, 'テストA', [1])).toBe(5); // 5問（1問まちがい）
  const ctx = await browser.newContext(info.project.use), p2 = await ctx.newPage();
  await device(p2, fake, {テストA: a, テストB: b});
  await study(p2, 'テストA');
  await study(p2, 'テストB', [0, 2]);
  const kanji = kanjiTables(fake);

  expect(await begin(page)).toMatch(/テストA」 → かんじ道場の「架空の姉」\s+この端末の回答 5件・アカウントの回答 0件/);
  expect(await begin(p2)).toMatch(/架空の姉」\s+この端末の回答 5件・アカウントの回答 5件/);
  expect(await sync(page)).toBe('idle');
  for (const p of [page, p2]) {
    await switchTo(p, 'テストA'); expect(await stats(p)).toEqual([1, 10, 9]); expect(await stampCount(p)).toBe(1);
    await switchTo(p, 'テストB'); expect(await stats(p)).toEqual([1, 5, 3]);
  }
  // 何度そろえても、読み込み直しても、増えない
  const n = fake.db.study_log.length;
  for (const p of [page, p2]) { await p.reload(); await sync(p); await sync(p); }
  expect(fake.db.study_log).toHaveLength(n);
  expect(n).toBe(15 + 3); // 回答15、学習3回分
  // 中身も同じ（端末ごとの番号と印のほかは）。習熟度も同じになる
  const [d1, d2] = await Promise.all([dump(page), dump(p2)]);
  for (const s of ['sessions', 'attempts', 'mastery']) expect(strip(d1[s])).toEqual(strip(d2[s]));
  // 名前は送らない。漢字の表は1文字も変わらない
  expect(JSON.stringify(fake.db.study_log)).not.toMatch(/テスト|架空/);
  expect(kanjiTables(fake)).toEqual(kanji);
  expect(fake.db.study_log.every(r => [a, b].includes(r.kid_id))).toBe(true);
  expect(log.errors).toEqual([]);
  await ctx.close();
});

test('学習が終わるか、途中でやめると送る。ほかの端末は、開いたときに受け取り、ホームの数が変わる', async ({page, browser}, info) => {
  test.setTimeout(120_000); // 2台分を動かすので、長めに待つ
  const {fake, a} = account();
  await device(page, fake, {テストA: a}); await begin(page);
  const ctx = await browser.newContext(info.project.use), p2 = await ctx.newPage();
  await device(p2, fake, {テストA: a}); await begin(p2);
  await playQuiz(page);
  await expect.poll(() => fake.db.study_log.length).toBe(6);
  await startQuiz(page); await right(page).click();
  await expect(page.locator('#fb')).toContainText('正解');
  expect(fake.db.study_log).toHaveLength(6); // まだ途中
  await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click();
  await expect.poll(() => fake.db.study_log.length).toBe(8);
  await p2.goto('/'); // 開き直す（だれが使うかは、覚えている）
  await expect(p2.locator('#stAnswered')).toHaveText('6');
  await expect(p2.locator('#stStamps')).toHaveText('1');
  await ctx.close();
});

test('電波がないときも遊べて、つながったら1回だけ送る。返事が届かなくても二重にならない', async ({page}) => {
  const {fake, a} = account();
  await device(page, fake, {テストA: a}); await begin(page);
  fake.down = true;
  await playQuiz(page);
  await sync(page);
  expect(fake.db.study_log).toHaveLength(0);
  await openParent(page);
  await expect(page.locator('#shareState')).toContainText('まだ送っていない回答 5件');
  fake.down = false; fake.dropStudyResponse = 1;
  await sync(page); // 届いたが、返事がない
  expect(fake.db.study_log).toHaveLength(6);
  await page.locator('#shareNow').click();
  await expect(page.locator('#shareState')).toContainText('そろえた時刻');
  await expect(page.locator('#shareState')).not.toContainText('まだ送っていない');
  expect(fake.db.study_log).toHaveLength(6);
  expect(await stats(page)).toEqual([1, 5, 5]);
});

test('つなぐ子を変えると止まる。子どもを消してもアカウントには残り、つなぎ直すと元どおり受け取れる', async ({page}) => {
  test.setTimeout(120_000); // 何度もつなぎ直すので、長めに待つ
  const {fake, a, b} = account();
  await device(page, fake, {テストA: a}); await begin(page);
  await playQuiz(page);
  await expect.poll(() => fake.db.study_log.length).toBe(6);
  await relink(page, {テストA: b});
  await playQuiz(page); await sync(page);
  expect(fake.db.study_log).toHaveLength(6); // 妹のほうへ勝手に送らない
  await relink(page, {テストA: a}); await sync(page);
  await expect.poll(() => fake.db.study_log.length).toBe(12);
  // 端末から消す
  await openParent(page);
  await page.locator('form[data-id]', {has: page.locator('input[value="テストA"]')}).locator('[data-del]').click();
  await expect(page.locator('dialog')).toContainText('ほかの端末の記録は消えません');
  await page.locator('dialog [data-close=yes]').click();
  await expect.poll(async () => (await dump(page)).attempts.length).toBe(0);
  expect((await dump(page)).meta.find(m => m.key === 'cloud').value).toEqual({});
  expect(fake.db.study_log).toHaveLength(12);
  // 残っているテストBを姉につなぐと、全部受け取る
  await relink(page, {テストB: a});
  await page.goto('/'); await page.locator('.kids button', {hasText: 'テストB'}).click();
  await begin(page);
  expect(await stats(page)).toEqual([1, 10, 10]);
  expect(fake.db.study_log).toHaveLength(12);
});

test('アプリが途中で閉じられた学習も、あとで送る。読めない行がまじっていても、ほかは受け取る', async ({page}) => {
  const {fake, a} = account();
  await device(page, fake, {テストA: a}); await begin(page);
  await startQuiz(page); await right(page).click(); await expect(page.locator('#fb')).toContainText('正解');
  // 2時間前に始めたまま閉じられたことにする
  await page.evaluate(() => new Promise(res => { const r = indexedDB.open('manabi-dojo'); r.onsuccess = () => { const t = r.result.transaction('sessions', 'readwrite'), s = t.objectStore('sessions'); s.getAll().onsuccess = e => { for (const x of e.target.result) s.put({...x, startedAt: new Date(Date.now() - 7200000).toISOString()}); }; t.oncomplete = () => { r.result.close(); res(); }; }; }));
  const u = fake.userOf(EMAIL).id;
  fake.db.study_log.push({seq: 1, owner: u, kid_id: a, kind: 'attempt', client_id: 'bad', subject: 'x', data: {result: '<b>'}});
  await page.goto('/');
  await expect.poll(() => fake.db.study_log.length).toBe(3);
  expect(fake.db.study_log.find(r => r.kind === 'session').data.status).toBe('quit');
  const d = await dump(page);
  expect(d.sessions.map(s => s.status)).toEqual(['quit']);
  expect(d.attempts).toHaveLength(1);
});
