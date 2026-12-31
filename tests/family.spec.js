// おうちの人のページ。Supabase のふりをするテスト用サーバーを使い、本番には通信しない。子どもも記録も、すべて架空。
import {test, expect} from '@playwright/test';
import {FakeSupabase} from './fake-supabase.js';
import {open, register, pick, openParent, dump} from './helpers.js';

const EMAIL = 'parent@example.com', NOW = '2027-01-05T10:00:00';
const iso = (date, time = '10:00:00') => new Date(`${date}T${time}`).toISOString();
let seq = 0;
// アカウントに英語などの学習を1回分足す。marks：1問ごとの結果（先頭が r のものは、前の問題のやり直し）
function learn(fake, kid, date, subjectId, marks, status = 'quit') {
  const owner = fake.users[0].id, sessionId = `s${++seq}`, base = {subjectId, unitId: 'u', modeId: 'listening', contentVersion: '1'};
  const push = (kind, client_id, at, data) => fake.db.study_log.push({seq: fake.db.study_log.length + 1, owner, kid_id: kid, kind, client_id, subject: subjectId, at, data});
  let index = -1, no = 0;
  for (const m of marks) {
    const retry = m.startsWith('r '); if (retry) no++; else { index++; no = 0; }
    push('attempt', `${sessionId}:${index}:${no}`, iso(date), {...base, sessionId, questionId: `q${index}`, conceptId: 'c', skill: 's', result: retry ? m.slice(2) : m, first: !retry, hintUsed: false, occurredAt: iso(date), localDate: date});
  }
  push('session', sessionId, iso(date, '10:05:00'), {...base, startedAt: iso(date), endedAt: iso(date, '10:05:00'), status});
}
// 漢字：まとめのスタンプの日と、1問ごとの記録
function write(fake, kid, date, n) {
  const st = fake.state(kid); st.days[date] = {c: n, w: 0}; st.correct += n;
  for (let i = 0; i < n; i++) fake.db.activity_log.push({id: fake.db.activity_log.length + 1, client_id: crypto.randomUUID(), owner: fake.users[0].id, kid_id: kid, at: iso(date), mode: 'write', kanji: '一', correct: true});
}
function account() {
  const fake = new FakeSupabase(); fake.addUser(EMAIL, 'secret123');
  return {fake, a: fake.addKid(EMAIL, '架空の姉', {}, 0), b: fake.addKid(EMAIL, '<b>架空の妹</b>', {}, 1), c: fake.addKid(EMAIL, 'ためしの子', {}, 2)};
}
async function device(page, fake, login = true) {
  await page.clock.setFixedTime(new Date(NOW)); await fake.install(page);
  const log = await open(page); await register(page, ['テストA']); await pick(page, 'テストA');
  if (login) await page.evaluate(s => localStorage.setItem('manabi-kanji-auth', s), JSON.stringify({...fake.session(fake.users[0]), expires_at: 4e9}));
  return log;
}
const enter = async page => { await openParent(page); await page.locator('#family').click(); };
const choose = async (page, names) => { for (const n of names) await page.getByLabel(n).check(); await page.getByRole('button', {name: '決定'}).click(); await expect(page.locator('#readAt')).toBeVisible(); };
const kid = (page, id) => page.locator(`[data-kid="${id}"]`);
const row = (page, id, s) => kid(page, id).locator(`tr[data-subject=${s}] td`);
const fits = async page => expect(await page.evaluate(() => ({over: document.documentElement.scrollWidth - innerWidth, out: [...document.querySelectorAll('.cal .d')].filter(d => [...d.querySelectorAll('.mark,u b')].some(m => m.getBoundingClientRect().right > d.getBoundingClientRect().right + .5 || m.getBoundingClientRect().left < d.getBoundingClientRect().left - .5)).length, small: [...document.querySelectorAll('#familyBox button')].filter(b => b.getBoundingClientRect().height < 44).length}))).toEqual({over: 0, out: 0, small: 0});

test('選んだ子だけ、今日のスタンプ・月の日数と問題の数・カレンダーが出る。読むだけで、書きこまない', async ({page}) => {
  const {fake, a, b, c} = account();
  learn(fake, a, '2027-01-05', 'english', ['correct', 'incorrect', 'r correct', 'skipped']); // 3問（やり直しは数えない）
  learn(fake, a, '2027-01-03', 'english', ['practiced', 'practiced', 'r practiced']); // カードだけの日も2問
  write(fake, a, '2027-01-05', 4); write(fake, a, '2026-12-30', 2); write(fake, a, '2026-12-29', 7); // 前の月の分は、今月の表に入らない
  learn(fake, a, '2026-11-20', 'english', ['correct']); fake.state(a).srs = {一: {b: 0, ok: 1, ng: 2}};
  learn(fake, b, '2027-01-02', 'english', ['correct']); learn(fake, b, '2027-01-02', 'math', ['correct', 'correct']); write(fake, b, '2027-01-02', 1);
  learn(fake, c, '2027-01-04', 'english', ['correct']);
  const log = await device(page, fake), before = structuredClone(fake.db), local = await dump(page);
  await enter(page);
  await page.getByRole('button', {name: '決定'}).click(); await expect(page.locator('[role=alert]')).toHaveText('ひとり以上 選んでください');
  await choose(page, ['架空の姉', '架空の妹']);
  await expect(page.locator('.kid')).toHaveCount(2); await expect(kid(page, c)).toHaveCount(0); await expect(kid(page, b).locator('h3')).toHaveText('<b>架空の妹</b>');
  await expect(page.locator('#readAt')).toHaveText('1月5日 10:00 に読みこみ');
  await expect(kid(page, a).locator('.got')).toHaveText('★ きょう スタンプあり'); await expect(kid(page, b).locator('.got')).toHaveText('きょうは まだ');
  await expect(row(page, a, 'english')).toHaveText(['2日', '5問']); await expect(row(page, a, 'kanji')).toHaveText(['1日', '4問']); await expect(kid(page, a).locator('th').first()).toHaveText('今月');
  await expect(kid(page, a).locator('.total')).toHaveText('18問'); await expect(kid(page, b).locator('.total')).toHaveText('4問'); // ホームと同じ：採点する最初の回答だけ（英語3）＋漢字の正解13とまちがい2
  await expect(row(page, b, 'math')).toHaveText(['1日', '2問']); await expect(row(page, a, 'math')).toHaveText(['0日', '0問']); await expect(kid(page, a).locator('tr[data-subject=science]')).toHaveCount(0); // やっていない準備中の教科は出さない
  await expect(kid(page, a).locator('.count')).toHaveText('2日'); await expect(kid(page, a)).toContainText('/ 5日');
  await expect(kid(page, a).locator('.dayline')).toHaveText('1月5日（火）漢 漢字 4問英 英語 3問'); // きょうの分は最初から出ている
  await kid(page, a).locator('[data-date="2027-01-03"]').click(); await expect(kid(page, a).locator('.dayline')).toHaveText('1月3日（日）英 英語 2問');
  await expect(kid(page, a).locator('[data-date="2027-01-03"]')).toHaveAttribute('aria-pressed', 'true'); await expect(kid(page, b).locator('.dayline')).toContainText('★の日を押すと');
  await expect(kid(page, b).locator('[data-date="2027-01-02"]')).toHaveText('2★漢+2'); await fits(page);
  await expect(page.locator('#familyBox')).not.toContainText('正解');
  // 前の月。いちばん古い記録の月まで
  await page.locator('[data-move="-1"]').click(); await expect(page.locator('.mon h2')).toHaveText('2026年 12月'); await expect(kid(page, a).locator('.count')).toHaveText('2日'); await expect(kid(page, a)).toContainText('/ 31日');
  await kid(page, a).locator('[data-date="2026-12-29"]').click(); await expect(kid(page, a).locator('.dayline')).toHaveText('12月29日（火）漢 漢字 7問');
  await expect(row(page, a, 'kanji')).toHaveText(['2日', '9問']); await expect(row(page, a, 'english')).toHaveText(['0日', '0問']); await expect(kid(page, a).locator('th').first()).toHaveText('2026年 12月'); await expect(kid(page, a).locator('.total')).toHaveText('18問'); // 表は、カレンダーの月に合わせて変わる。はじめからの数は変わらない
  await page.locator('[data-move="-1"]').click(); await expect(page.locator('.mon h2')).toHaveText('2026年 11月'); await expect(kid(page, a).locator('.count')).toHaveText('1日'); await expect(page.locator('[data-move="-1"]')).toBeDisabled();
  expect(fake.db).toEqual(before); expect(fake.writes()).toEqual([]);
  const after = await dump(page); expect({...after, meta: null}).toEqual({...local, meta: null});
  expect(log.errors).toEqual([]);
});

test('選んだ子を覚えていて、選び直せる。開き直すと、また2秒おさないと見られない', async ({page}) => {
  const {fake, a, c} = account(); write(fake, a, '2027-01-05', 1);
  await device(page, fake); await enter(page); await choose(page, ['架空の姉']);
  write(fake, c, '2027-01-05', 2); await page.locator('#choose').click(); await expect(page.getByLabel('架空の姉')).toBeChecked(); await choose(page, ['ためしの子']);
  await expect(kid(page, c).locator('.dayline')).toContainText('漢字 2問');
  write(fake, a, '2027-01-05', 3); await page.locator('#reload').click(); await expect(kid(page, a).locator('.dayline')).toContainText('漢字 4問');
  await page.reload(); await expect(page.locator('#hold')).toBeVisible(); await expect(page.locator('.kid')).toHaveCount(0);
  await enter(page); await expect(page.locator('.kid')).toHaveCount(2);
  await page.locator('#back').click(); await expect(page.locator('#exp')).toBeVisible(); // 保護者メニューへは、そのままもどれる
  await page.locator('#homeBtn').click(); await expect(page.locator('#stDays')).toBeVisible(); await page.evaluate(() => { location.hash = '#/parent/family'; }); await expect(page.locator('#hold')).toBeVisible();
});

test('ログインしていない・電波がないときは、わけと次にすることが出る', async ({page}) => {
  const {fake, a} = account(); write(fake, a, '2027-01-05', 1);
  await device(page, fake, false); await enter(page);
  await expect(page.locator('#familyBox')).toContainText('ログインすると見られます'); await expect(page.locator('#login')).toBeVisible();
  await page.evaluate(s => localStorage.setItem('manabi-kanji-auth', s), JSON.stringify({...fake.session(fake.users[0]), expires_at: 4e9}));
  await page.locator('#back').click(); await page.context().setOffline(true); await page.locator('#family').click(); await expect(page.locator('[role=alert]')).toContainText('インターネットにつながっていない');
  await page.context().setOffline(false); await page.locator('#retry').click(); await choose(page, ['架空の姉']);
  await page.locator('#reload').click(); await expect(kid(page, a).locator('.got')).toContainText('スタンプあり');
});

test('1000件より多い日も、最後まで数える。前の月を読めなかったときは、今の月のまま', async ({page}) => {
  const {fake, a} = account(); learn(fake, a, '2027-01-04', 'english', Array(1203).fill('correct')); write(fake, a, '2027-01-04', 1101); write(fake, a, '2026-12-20', 1);
  await device(page, fake); await enter(page); await choose(page, ['架空の姉']);
  await expect(row(page, a, 'english')).toHaveText(['1日', '1203問']); await expect(row(page, a, 'kanji')).toHaveText(['1日', '1101問']); await fits(page);
  fake.down = true; await page.locator('[data-move="-1"]').click(); await expect(page.locator('.toast')).toContainText('読みこめませんでした', {timeout: 15_000}); await expect(page.locator('.mon h2')).toHaveText('1月'); // 通信の部品が、約7秒やり直してからあきらめる
  fake.down = false; await page.locator('[data-move="-1"]').click(); await expect(page.locator('.mon h2')).toHaveText('2026年 12月'); await expect(kid(page, a).locator('.count')).toHaveText('1日');
});
