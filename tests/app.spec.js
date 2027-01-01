// 画面の動き。パソコン（chromium）と、iPad・iPhoneの大きさの WebKit で流す
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {KANJI, open, register, pick, switchTo, openParent, showSample, startQuiz, playQuiz, right, wrong, stats, dump, startAt} from './helpers.js';

async function ready(page) { const log = await open(page); await register(page); await pick(page, 'テストA'); await showSample(page); return log; }
async function exportFile(page) {
  await openParent(page);
  // ダウンロードで保存する道を通す（共有メニューの道は別のテスト）
  await page.evaluate(() => { navigator.canShare = () => false; });
  await page.locator('#exp').click();
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('#saveFile').click()]);
  expect(d.suggestedFilename()).toMatch(/^manabi-dojo_\d{4}-\d\d-\d\d\.json$/);
  const text = fs.readFileSync(await d.path(), 'utf8');
  expect(text.startsWith('\uFEFF{')).toBe(true); // 「ファイル」で開いたときの文字化けを防ぐ目印
  return text;
}
async function chooseFile(page, button, text) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), button.click()]);
  await fc.setFiles({name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text)});
}

test('2人の記録が分かれ、切り替え・再読み込みをしても残る', async ({page}) => {
  const log = await ready(page);
  await playQuiz(page, [1]);
  await expect(page.locator('.score')).toHaveText('4 / 5');
  expect(await stats(page)).toEqual([1, 5, 4]);
  await switchTo(page, 'テストB');
  expect(await stats(page)).toEqual([0, 0, 0]);
  await page.locator('[data-go=sample]').click();
  await expect(page.locator('[data-u=sample-g5-basic]')).toContainText('練習中 0');
  await switchTo(page, 'テストA');
  expect(await stats(page)).toEqual([1, 5, 4]);
  await page.reload();
  expect(await stats(page)).toEqual([1, 5, 4]);
  await page.locator('[data-go=sample]').click();
  await expect(page.locator('[data-u=sample-g5-basic]')).toContainText('練習中 5');
  const d = await dump(page);
  expect(d.attempts.every(a => a.subjectId === 'sample') && d.mastery.every(m => m.subjectId === 'sample')).toBe(true);
  expect(log).toEqual({errors: [], outside: []});
});

test('アプリを開き直すと、だれが使うか聞く', async ({page, context}) => {
  await ready(page); await page.close();
  const p2 = await context.newPage(); await open(p2);
  await expect(p2.getByText('きょうは だれがやる？')).toBeVisible();
  await expect(p2.locator('#whoBtn')).toBeHidden();
});

test('結果を何度読み込み直しても、連打しても、二重に数えない', async ({page}) => {
  await ready(page); await startQuiz(page);
  await right(page).evaluate(b => { b.click(); b.click(); b.click(); });
  await expect(page.locator('.fb.ok')).toBeVisible();
  expect((await dump(page)).attempts).toHaveLength(1);
  await playQuizRest(page);
  for (let i = 0; i < 3; i++) await page.reload();
  await expect(page.locator('.score')).toHaveText('5 / 5');
  expect((await dump(page)).attempts).toHaveLength(5);
});
async function playQuizRest(page) {
  await page.locator('#fb button').click();
  for (let i = 1; i < 5; i++) { await right(page).click(); await page.locator('#fb button').click(); }
  await expect(page.locator('.score')).toBeVisible();
}

test('間違えたあとに正解しても、はじめの不正解が残る。ヒントも記録される', async ({page}) => {
  await ready(page); await startQuiz(page);
  await wrong(page).click();
  await page.getByRole('button', {name: 'もう一度'}).click();
  await right(page).click(); await page.getByRole('button', {name: 'つぎへ'}).click();
  await page.getByRole('button', {name: 'ヒント'}).click(); await right(page).click();
  await expect(page.locator('.fb.ok')).toBeVisible();
  const d = await dump(page);
  expect(d.attempts.map(a => [a.result, a.first, a.hintUsed]).sort()).toEqual([['correct', false, false], ['correct', true, true], ['incorrect', true, false]]);
  expect(d.mastery.map(m => m.stage)).toEqual([0, 0]);
});

test('学習の途中で切り替えると確認が出て、未回答は記録されない', async ({page}) => {
  await ready(page); await startQuiz(page);
  await right(page).click(); await page.getByRole('button', {name: 'つぎへ'}).click();
  await page.locator('#whoBtn').click(); await pick(page, 'テストB');
  await page.getByRole('button', {name: 'つづける'}).click();
  await expect(page.locator('#whoBtn')).toContainText('テストA');
  await expect(page.locator('#pos')).toHaveText('2 / 5');
  await page.locator('#whoBtn').click(); await pick(page, 'テストB');
  await page.locator('dialog').getByRole('button', {name: 'やめる'}).click();
  await expect(page.locator('#whoBtn')).toContainText('テストB');
  expect(await stats(page)).toEqual([0, 0, 0]);
  const d = await dump(page);
  expect(d.attempts).toHaveLength(1);
  expect(d.sessions.map(s => s.status)).toEqual(['quit']);
});

test('ほかの子の結果のアドレスを開いても見えない', async ({page}) => {
  await ready(page); await playQuiz(page);
  const hash = await page.evaluate(() => location.hash);
  await switchTo(page, 'テストB');
  await page.evaluate(h => { location.hash = h; }, hash);
  await expect(page.locator('#stDays')).toHaveText('0');
});

test('準備中の教科・単元・モードは開かない', async ({page}) => {
  await ready(page);
  for (const s of ['science', 'social']) await expect(page.locator(`div[data-subject=${s}]`)).toBeVisible();
  await page.locator('[data-go=english]').click(); await page.locator('#range').click();
  await expect(page.locator('[data-g="6"]')).toBeEnabled(); await expect(page.locator('[data-u=en-g6-intro]')).toBeVisible(); await expect(page.locator('[data-u^=en-g6-]')).toHaveCount(9); // 英語は全部の単元を公開しているので、準備中の単元は見本（sample）で確かめる
  await expect(page.locator('[data-u]')).toHaveCount(51); await expect(page.locator('.units').last()).toContainText('自分と友だちの紹介');
  expect((await page.locator('.units').allTextContents()).join()).not.toContain('\uFFFD'); // 文字化けがない
  for (const h of ['#/play/english/en-g6-none/spelling', '#/u/english/en-g6-none', '#/u/sample/sample-g6-later', '#/s/science/5', '#/play/sample/sample-g5-cards/choice', '#/play/sample/sample-g5-basic/later', '#/play/sample/sample-g6-later/choice', '#/s/english/9', '#/units/english/9', '#/u/english/g5', '#/play/math/g6/calculation', '#/play/english/g5/choice']) {
    await page.evaluate(x => { location.hash = x; }, h);
    await expect(page.getByText('まだ準備中だよ'), h).toBeVisible();
    await page.getByRole('button', {name: 'ホームへ', exact: true}).last().click();
    await expect(page.locator('#stDays')).toBeVisible();
  }
  expect((await dump(page)).sessions).toHaveLength(0);
});

test('単元によって使えるモードが変わり、練習だけのモードは採点に入らない', async ({page}) => {
  await ready(page);
  await page.locator('[data-go=sample]').click(); await page.locator('[data-u=sample-g5-cards]').click();
  await expect(page.locator('div[data-mode=choice]')).toContainText('この単元には ありません');
  await page.locator('button[data-mode=cards]').click();
  for (let i = 1; i <= 3; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 3`); await page.getByRole('button', {name: '練習した'}).click(); }
  await expect(page.locator('.score')).toHaveText('3');
  expect(await stats(page)).toEqual([1, 0, 0]);
  expect((await dump(page)).mastery).toHaveLength(0);
});

test('書き出して空の端末に読み込むと元どおり。2回読み込んでも増えない', async ({page, browser}, info) => {
  test.setTimeout(120_000); // 2台分の画面を動かすので、長めに待つ
  await ready(page); await playQuiz(page, [0]);
  await switchTo(page, 'テストB'); await playQuiz(page, [0, 1]);
  const before = await dump(page), text = await exportFile(page);
  await expect(page.locator('#lastExport')).not.toHaveText('まだありません');
  const {defaultBrowserType, ...device} = info.project.use;
  const ctx = await browser.newContext(device), p2 = await ctx.newPage();
  await open(p2, 'http://localhost:4174/');
  await chooseFile(p2, p2.locator('#restore'), text);
  await expect(p2.locator('dialog')).toContainText('新しく入る 5件');
  await p2.getByRole('button', {name: '読み込む', exact: true}).click();
  await pick(p2, 'テストB');
  expect(await stats(p2)).toEqual([1, 5, 3]);
  await openParent(p2);
  await chooseFile(p2, p2.locator('#imp'), text.slice(1)); // 目印のない、0.1.0で書き出したファイルも読める
  await expect(p2.locator('dialog')).toContainText('新しく入る 0件');
  await p2.locator('dialog').getByRole('button', {name: '読み込む', exact: true}).click();
  await expect(p2.locator('dialog')).toHaveCount(0);
  const after = await dump(p2);
  for (const s of ['profiles', 'sessions', 'attempts', 'mastery']) expect(after[s], s).toEqual(before[s]);
  await ctx.close();
});

test('こわれたファイル・別のファイルは読み込まず、今の記録も変わらない', async ({page}) => {
  await ready(page); await playQuiz(page);
  const good = JSON.parse((await exportFile(page)).slice(1)), before = await dump(page);
  const edit = f => { const j = structuredClone(good); f(j); return JSON.stringify(j); };
  const bad = ['{', '{"a":1}', edit(j => { j.schemaVersion = 99; }), edit(j => { delete j.attempts; }), edit(j => { j.attempts[0].result = 'x'; }),
    edit(j => { j.attempts.push(j.attempts[0]); }), edit(j => { j.profiles[0].color = 'red;background:url(x)'; }), edit(j => { j.profiles = j.profiles.filter(p => p.profileId !== j.attempts[0].profileId); })];
  for (const text of bad) {
    await chooseFile(page, page.locator('#imp'), text);
    await expect(page.locator('dialog')).toContainText('いまの記録は変わっていません');
    await page.getByRole('button', {name: 'とじる'}).click();
  }
  expect(await dump(page)).toEqual(before);
});

test('iPhone・iPadは、共有メニューで書き出せる。途中でやめたら、書き出した日は変わらない', async ({page}) => {
  await page.addInitScript(() => { if (!/iP(hone|ad)/.test(navigator.userAgent)) { Object.defineProperty(navigator, 'platform', {get: () => 'MacIntel'}); Object.defineProperty(navigator, 'maxTouchPoints', {get: () => 5}); } }); // iPadのSafariは、Macと名乗る
  await ready(page); await openParent(page);
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async () => { throw new DOMException('x', 'AbortError'); }; });
  await page.locator('#exp').click(); await page.locator('#saveFile').click();
  await expect(page.locator('#saveFile')).toBeEnabled();
  await page.locator('dialog').getByRole('button', {name: 'やめる'}).click();
  await expect(page.locator('#lastExport')).toHaveText('まだありません');
  await page.evaluate(() => { navigator.share = async d => { window.shared = [d.files[0].name, JSON.parse(await d.files[0].text()).profiles.length]; }; });
  await page.locator('#exp').click(); await page.locator('#saveFile').click();
  await expect(page.locator('#lastExport')).not.toHaveText('まだありません');
  expect(await page.evaluate(() => window.shared[1])).toBe(2);
});

test('保存に失敗したら成功と表示せず、やり直せる', async ({page}) => {
  await ready(page); await startQuiz(page);
  await page.evaluate(() => { window.realAdd = IDBObjectStore.prototype.add; IDBObjectStore.prototype.add = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await right(page).click();
  await expect(page.locator('.fb')).toContainText('保存できませんでした');
  await expect(page.locator('.fb.ok')).toHaveCount(0);
  expect((await dump(page)).attempts).toHaveLength(0);
  await page.evaluate(() => { IDBObjectStore.prototype.add = window.realAdd; });
  await page.getByRole('button', {name: 'もう一度 保存する'}).click();
  await expect(page.locator('.fb.ok')).toBeVisible();
  expect((await dump(page)).attempts).toHaveLength(1);
});

test('保存場所を開けないときは、案内を出す', async ({page}) => {
  await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException('no', 'SecurityError'); }; });
  await open(page);
  await expect(page.getByText('記録の保存場所を開けませんでした')).toBeVisible();
});

test('かんじ道場の保存データが1文字も変わらない', async ({page}) => {
  await page.addInitScript(k => { if (!localStorage.getItem('kanji-dojo-v1')) for (const [a, b] of Object.entries(k)) localStorage.setItem(a, b); }, KANJI);
  await ready(page); await playQuiz(page, [2]);
  await switchTo(page, 'テストB'); await openParent(page);
  await page.locator('form[data-id]').first().locator('[data-del]').click();
  await page.locator('dialog [data-close=yes]').click();
  await expect(page.locator('form[data-id]')).toHaveCount(1);
  expect(await page.evaluate(() => ({...localStorage}))).toEqual(KANJI);
});

test('子どもの名前・学年の変更と削除。ほかの子の記録は残る', async ({page}) => {
  await ready(page); await playQuiz(page);
  await switchTo(page, 'テストB'); await playQuiz(page);
  await openParent(page);
  const a = page.locator('form[data-id]').first();
  await a.getByLabel('名前').fill('テストB'); await a.getByRole('button', {name: '変更を保存'}).click();
  await expect(a.locator('.msg')).toHaveText('同じ名前の子がもういます');
  await a.getByLabel('名前').fill('<b>テスト</b>'); await a.getByLabel('学年').selectOption('1'); await a.getByRole('button', {name: '変更を保存'}).click();
  await expect(page.locator('form[data-id]').first().getByLabel('名前')).toHaveValue('<b>テスト</b>');
  await switchTo(page, '<b>テスト</b>'); // 記号入りの名前も、そのまま文字として出る
  await page.locator('[data-go=english]').click();
  await expect(page.locator('#range')).toContainText('1年生（8単元）'); // 最初は、その学年までの全部
  await openParent(page);
  await page.locator('form[data-id]').first().locator('[data-del]').click();
  await page.locator('dialog [data-close=yes]').click();
  await expect(page.getByText('きょうは だれがやる？')).toBeVisible();
  await pick(page, 'テストB');
  expect(await stats(page)).toEqual([1, 5, 5]);
  const d = await dump(page);
  expect([d.profiles.length, d.sessions.length, d.attempts.length]).toEqual([1, 1, 5]);
});

test('保護者メニューは長押しで開き、離れるとまた閉まる', async ({page}) => {
  await ready(page);
  await page.locator('#parentBtn').click(); await page.locator('#hold').click();
  await page.waitForTimeout(2300);
  await expect(page.locator('#exp')).toHaveCount(0);
  await openParent(page); await page.locator('#homeBtn').click(); await page.locator('#parentBtn').click();
  await expect(page.locator('#hold')).toBeVisible();
});

test('音声：再生・失敗の表示・画面を移ると止まる（読み上げは仮のもの）', async ({page}) => {
  await page.addInitScript(() => {
    const calls = window.calls = []; let cur = null;
    const voice = {name: 'Samantha', lang: 'en-US', voiceURI: 'v1', default: true};
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    const fake = {mode: 'ok', get speaking() { return !!cur; }, pending: false, getVoices: () => [voice], addEventListener() {},
      speak(u) { calls.push([u.text, u.rate, u.voice.name]); if (this.mode === 'fail') { setTimeout(() => u.onerror({error: 'synthesis-failed'})); return; } cur = u; u.onstart?.(); if (this.mode === 'ok') setTimeout(() => { if (cur === u) { cur = null; u.onend(); } }, 50); },
      cancel() { calls.push('cancel'); const u = cur; cur = null; u?.onerror({error: 'canceled'}); }};
    Object.defineProperty(window, 'speechSynthesis', {value: fake});
  });
  await ready(page); await openParent(page);
  const li = page.locator('.voices li').first(), msg = page.locator('#voice .msg');
  await li.getByRole('button', {name: '聞く'}).click();
  await expect(msg).toContainText('最後まで再生しました');
  await li.getByRole('button', {name: 'ゆっくり'}).click();
  await expect(msg).toContainText('最後まで再生しました');
  const c = await page.evaluate(() => window.calls);
  expect(c[0][0]).toBe('apple'); expect(c.at(-1)[1]).toBeLessThanOrEqual(c[0][1] / 2);
  await page.evaluate(() => { speechSynthesis.mode = 'fail'; });
  await li.getByRole('button', {name: '聞く'}).click();
  await expect(msg).toContainText('再生できませんでした');
  await page.evaluate(() => { speechSynthesis.mode = 'long'; });
  await li.getByRole('button', {name: '聞く'}).click();
  await page.locator('#homeBtn').click();
  await expect(page.locator('#stDays')).toBeVisible();
  expect(await page.evaluate(() => [window.calls.at(-1), speechSynthesis.speaking])).toEqual(['cancel', false]);
});

test('最新にする：新しい版が届くと置きかわり、記録は残る', async ({page}) => {
  await ready(page); await playQuiz(page); await openParent(page);
  await page.route('**/js/version.js', r => r.fulfill({contentType: 'text/javascript', body: "export const VERSION = '9.9.9';"}));
  await page.locator('#update').click();
  await expect(page.locator('.toast')).toContainText('最新の版（9.9.9）です');
  expect(await stats(page)).toEqual([1, 5, 5]);
});

test('画面が横にはみ出さない', async ({page}) => {
  await ready(page);
  const fits = async name => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
  const views = page.viewportSize().width < 500 ? [[320, 568], [568, 320]] : [[810, 1080], [1080, 810], [1280, 800]];
  for (const [width, height] of views) {
    await page.setViewportSize({width, height});
    await page.locator('#homeBtn').click(); await expect(page.locator('#stDays')).toBeVisible(); await fits(`home ${width}`);
    await page.locator('[data-go=english]').click(); await expect(page.locator('button.tile').first()).toBeVisible(); await fits(`english ${width}`); await page.locator('#range').click(); await expect(page.locator('.unit').first()).toBeVisible(); await fits(`range ${width}`);
    await startQuiz(page); await fits(`quiz ${width}`);
    await wrong(page).click(); await expect(page.locator('.fb')).toBeVisible(); await fits(`feedback ${width}`);
    await page.locator('#homeBtn').click(); await page.locator('dialog [data-close=yes]').click();
    await openParent(page); await fits(`parent ${width}`);
  }
});

test('「正解！」と、もらったスタンプが、いちばん大きくふくらんだときも、画面の横にはみ出さない', async ({page}) => {
  await startAt(page); await ready(page);
  // ふくらみが最大（動きの60%）のところで止めて測る
  const peak = sel => page.locator(sel).evaluate(e => {
    e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop');
    const [a] = e.getAnimations(); a.pause(); a.currentTime = a.effect.getTiming().duration * .6;
    const r = e.getBoundingClientRect(), out = {scale: Math.round(r.width / e.offsetWidth * 10) / 10, over: document.documentElement.scrollWidth - innerWidth, inside: r.left >= 0 && r.right <= innerWidth}; a.finish(); return out;
  });
  const own = page.viewportSize(), sizes = [own, {width: 320, height: 568}], good = {scale: 1.2, over: 0, inside: true};
  await startQuiz(page); await right(page).click(); await expect(page.locator('.fb .pop')).toHaveText('◯ 正解！');
  for (const v of sizes) { await page.setViewportSize(v); expect(await peak('.fb .pop'), `正解 ${v.width}`).toEqual(good); }
  await page.setViewportSize(own);
  for (let i = 1; i <= 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 5`); if (i > 1) await right(page).click(); await page.getByRole('button', {name: /つぎへ|けっかを見る/}).click(); }
  await expect(page.locator('i.pop')).toHaveCount(1);
  for (const v of sizes) { await page.setViewportSize(v); expect(await peak('i.pop'), `スタンプ ${v.width}`).toEqual(good); }
});
