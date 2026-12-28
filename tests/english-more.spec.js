// 英語のあとの4モード（リスニング・発音チャレンジ・復習・単語図鑑）
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {pick, switchTo, stats, dump, ready, start, fb, next, put, check, fits, openUnit, UNITS} from './helpers.js';

const JA = {apple: 'りんご', banana: 'バナナ', soccer: 'サッカー', basketball: 'バスケットボール', music: '音楽', 'ice cream': 'アイスクリーム'};
const EN = Object.fromEntries(Object.entries(JA).map(([a, b]) => [b, a]));
const hear = async page => { await page.locator('#q').getByRole('button', {name: '聞く', exact: true}).click(); return page.evaluate(() => window.spoken.at(-1)); };
const choice = (page, label) => page.locator('.choices button').getByText(label, {exact: true});
const unit = async (page, id = 'sample-g5-english') => { if (id.startsWith('en-')) await openUnit(page, id); else { await page.locator('#homeBtn').click(); await page.locator('[data-go=sample]').click(); await page.locator(`[data-u=${id}]`).click(); } await expect(page.locator('button[data-mode=review]')).toBeVisible(); };
// 仮のマイク。live：使っている数、made・freed：作った音と捨てた音の数、played：再生した回数
const fakeMic = (page, kind = 'ok') => page.addInitScript(kind => {
  const mic = window.mic = {live: 0, asked: 0, made: 0, freed: 0, played: 0};
  if (kind === 'none') { delete window.MediaRecorder; Object.defineProperty(window, 'MediaRecorder', {value: undefined}); return; }
  Object.defineProperty(navigator, 'mediaDevices', {value: {getUserMedia: async () => {
    mic.asked++;
    if (kind === 'denied') throw new DOMException('no', 'NotAllowedError');
    if (kind === 'slow') await new Promise(r => { mic.allow = r; });
    mic.live++; let on = true;
    return {getTracks: () => [{stop() { if (on) { on = false; mic.live--; } }}]};
  }}});
  window.MediaRecorder = class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/mp4'; } static isTypeSupported() { return true; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; setTimeout(() => { this.ondataavailable({data: new Blob(['x'])}); this.onstop(); }); } };
  const make = URL.createObjectURL, free = URL.revokeObjectURL;
  URL.createObjectURL = b => { mic.made++; return make.call(URL, b); }; URL.revokeObjectURL = u => { mic.freed++; free.call(URL, u); };
  window.Audio = class { play() { mic.played++; mic.audio = this; return Promise.resolve(); } pause() { mic.paused = (mic.paused || 0) + 1; } };
}, kind);
const mic = page => page.evaluate(() => ({...window.mic, audio: undefined}));

test('リスニング：聞くまでえらべず、英語の文字は出ない。ヒントで文字が出る。聞き取りとして記録する', async ({page}) => {
  const log = await ready(page); await start(page, 'listening');
  for (let i = 0; i < 5; i++) {
    await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`);
    await expect(page.locator('.choices button')).toHaveCount(4); await expect(page.locator('.choices button:enabled')).toHaveCount(0); await fits(page);
    const en = await hear(page); await expect(page.locator('.choices button:enabled')).toHaveCount(4);
    await expect(page.locator('#q')).not.toContainText(en); await fits(page);
    if (i === 0) { await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toHaveText(en); }
    if (i === 1) {
      const labels = await page.locator('.choices button').allTextContents();
      await choice(page, labels.find(x => x !== JA[en])).click(); await expect(fb(page)).toContainText('もう一度 考えてみよう'); await expect(fb(page)).not.toContainText(en);
      await fb(page).getByRole('button', {name: 'もう一度'}).click();
      expect((await page.locator('.choices button').allTextContents()).sort()).toEqual(labels.sort()); await hear(page); // やり直しても、えらぶものは同じ
    }
    await choice(page, JA[en]).evaluate(b => { b.click(); b.click(); });
    await expect(fb(page)).toContainText('正解'); await expect(fb(page).locator('.ans')).toHaveText(en); await next(page);
  }
  await expect(page.locator('.score')).toHaveText('4 / 5'); await expect(page.locator('.card')).toContainText('ヒントを使った問題 1');
  const d = await dump(page); expect(d.attempts).toHaveLength(6); expect(d.mastery).toHaveLength(5); expect(d.mastery.every(m => m.skill === 'listen')).toBe(true); expect(d.mastery.filter(m => m.stage === 1)).toHaveLength(3);
  expect(log).toEqual({errors: [], outside: []});
});

test('リスニング：音が出ないときは、文字を見る練習に切りかえられ、点数に入らない', async ({page}) => {
  await ready(page); await start(page, 'listening'); await page.evaluate(() => { speechSynthesis.fail = true; });
  for (let i = 0; i < 5; i++) {
    await page.locator('#q').getByRole('button', {name: '聞く'}).click();
    await expect(page.locator('#q')).toContainText('音を出せませんでした'); await expect(page.locator('.choices button:enabled')).toHaveCount(0); await fits(page);
    await page.locator('[data-read]').click(); const en = await page.locator('.line').textContent(); await expect(page.locator('[data-hint]')).toHaveCount(0); await fits(page);
    if (i === 0) {
      const wrong = (await page.locator('.choices button').allTextContents()).find(x => x !== JA[en]);
      await choice(page, wrong).click(); await expect(fb(page)).toContainText('もう一度 考えてみよう'); await fb(page).getByRole('button', {name: 'もう一度'}).click();
      await expect(page.locator('.line')).toHaveText(en);
    }
    await choice(page, JA[en]).click(); await expect(fb(page)).toContainText('正解'); await next(page);
  }
  await expect(page.locator('.score')).toHaveText('5'); await expect(page.locator('.card')).toContainText('練習した数');
  const d = await dump(page); expect(d.mastery).toHaveLength(0); expect(d.attempts.every(a => a.result === 'practiced')).toBe(true); expect(await stats(page)).toEqual([1, 0, 0]);
});

test('発音：録音・止める・聞き返す・とり直し。つぎへ進むと声を捨て、採点しない', async ({page}) => {
  await fakeMic(page); const log = await ready(page); await start(page, 'pronunciation');
  const rec = page.locator('[data-rec]'), state = page.locator('[data-state]'), model = page.locator('#q .listen button');
  expect((await mic(page)).asked).toBe(0); // 押すまでマイクは使わない
  await fits(page); await model.first().click(); expect(await page.evaluate(() => speechSynthesis.speaking)).toBe(true);
  await rec.click(); await expect(state).toContainText('録音中'); expect(await page.evaluate(() => speechSynthesis.speaking)).toBe(false); // お手本と重ねない
  await expect(model.first()).toBeDisabled(); await expect(state).toContainText('録音中 1秒'); await fits(page);
  await rec.click(); await expect(state).toContainText('とれたよ'); expect(await mic(page)).toMatchObject({live: 0, made: 1, freed: 0}); await fits(page);
  await page.locator('[data-play]').click(); await expect(state).toContainText('じぶんの声'); await page.evaluate(() => window.mic.audio.onended()); await expect(state).toContainText('とれたよ');
  await page.locator('[data-play]').click(); await model.first().click(); await expect(state).toContainText('とれたよ'); // お手本を押すと、自分の声は止まる
  await rec.click(); await expect(state).toContainText('録音中'); expect(await mic(page)).toMatchObject({live: 1, freed: 1});
  await page.locator('[data-done]').click(); await expect(page.locator('#pos')).toHaveText('2 / 5'); await expect.poll(async () => (await mic(page)).live).toBe(0); // 録音中に進んでもマイクを放す
  await rec.click(); await rec.click(); await expect(state).toContainText('とれたよ');
  for (let i = 2; i <= 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 5`); await page.locator('[data-done]').click(); }
  await expect(page.locator('.score')).toHaveText('5'); const m = await mic(page); expect(m.freed).toBe(m.made);
  const d = await dump(page); expect(d.mastery).toHaveLength(0); expect(d.attempts.every(a => a.result === 'practiced')).toBe(true); expect(JSON.stringify(d)).not.toContain('blob:');
  expect(log).toEqual({errors: [], outside: []});
});

test('発音：10秒で自動で止まる。録音中や許可待ちに子どもを切り替えると、マイクを放す', async ({page}) => {
  await fakeMic(page); await page.clock.install(); await ready(page); await start(page, 'pronunciation');
  await page.locator('[data-rec]').click(); await expect(page.locator('[data-state]')).toContainText('録音中'); await page.clock.runFor(10500);
  await expect(page.locator('[data-state]')).toContainText('とれたよ'); expect((await mic(page)).live).toBe(0);
  await page.locator('[data-rec]').click(); await expect(page.locator('[data-state]')).toContainText('録音中'); expect((await mic(page)).live).toBe(1);
  await page.locator('#whoBtn').click(); await pick(page, 'テストB'); await page.locator('dialog [data-close=yes]').click();
  await expect(page.locator('#whoBtn')).toContainText('テストB'); const m = await mic(page); expect(m.live).toBe(0); expect(m.freed).toBe(m.made);
});
test('発音：許可を待つあいだに画面を離れたら、あとで許可されても録音しない', async ({page}) => {
  await fakeMic(page, 'slow'); await ready(page); await start(page, 'pronunciation');
  await page.locator('[data-rec]').click(); await expect(page.locator('[data-state]')).toContainText('じゅんび');
  await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); await expect(page.locator('.tiles')).toBeVisible();
  await page.evaluate(() => window.mic.allow()); await page.waitForTimeout(100); expect(await mic(page)).toMatchObject({asked: 1, live: 0, made: 0});
});
for (const kind of ['denied', 'none']) test(`発音：マイクが使えなくても最後まで進める（${kind}）`, async ({page}) => {
  await fakeMic(page, kind); await ready(page); await start(page, 'pronunciation');
  if (kind === 'denied') await page.locator('[data-rec]').click(); else await expect(page.locator('[data-rec]')).toHaveCount(0);
  await expect(page.locator('.rec')).toContainText('だいじょうぶ'); await fits(page);
  for (let i = 1; i <= 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 5`); await page.locator('[data-done]').click(); }
  await expect(page.locator('.score')).toHaveText('5');
});

test('復習：翌日に出て、終わると消える。何もない日は記録を付けない。2人は別々', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00')); await ready(page);
  const tile = page.locator('[data-mode=review]'), wordOf = async () => [...EN[await page.locator('#q .big').textContent()]];
  await unit(page); await expect(tile).toContainText('おやすみ'); await tile.click(); await expect(page.locator('.card')).toContainText('きょうの復習は おやすみ');
  await page.getByRole('button', {name: '単元へ'}).click(); expect((await dump(page)).sessions).toHaveLength(0);
  await start(page, 'spelling'); const w = await wordOf(); await put(page, [...w].reverse()); await check(page); await fb(page).getByRole('button', {name: 'こたえを見る'}).click(); await next(page);
  for (let i = 0; i < 4; i++) { await put(page, await wordOf()); await check(page); await next(page); }
  await unit(page); await expect(tile).toContainText('おやすみ'); // その日のうちは出ない
  await start(page, 'listening'); await choice(page, JA[await hear(page)]).click(); await next(page); await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click();
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00'));
  await unit(page); await expect(tile).toContainText('6もん'); await switchTo(page, 'テストB'); await unit(page); await expect(tile).toContainText('おやすみ');
  await switchTo(page, 'テストA'); await unit(page); await tile.click();
  const once = async (hint) => { // 復習を1問。ならべる問題と聞く問題がまざって出る
    if (await page.locator('.tray').count()) { if (hint) await page.locator('[data-hint]').click(); await put(page, await wordOf()); await check(page); }
    else await choice(page, JA[await hear(page)]).click();
    await expect(fb(page)).toContainText('正解'); await fits(page); await next(page);
  };
  for (let i = 1; i <= 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 5`); await once(i === 1); }
  await expect(page.locator('.score')).toHaveText('5 / 5'); await expect(page.locator('.words').first()).toContainText('・スペルパズル'); await expect(page.locator('.sheet')).toContainText('スタンプ +1');
  await page.getByRole('button', {name: 'もう一度', exact: true}).click(); await expect(page.locator('#pos')).toHaveText('1 / 1'); await once();
  await expect(page.locator('.score')).toHaveText('1 / 1'); await unit(page); await expect(tile).toContainText('おやすみ'); // ヒントを使ったものも、同じ日に何度も出ない
  const d = await dump(page); expect(d.attempts.filter(a => a.modeId === 'review')).toHaveLength(6); expect(d.mastery).toHaveLength(6);
});

test('図鑑：出会ったことばだけ見られる。見ても記録は増えない。2人は別々', async ({page}) => {
  await ready(page); await unit(page); const tile = page.locator('[data-mode=collection]');
  await expect(tile).toContainText('0 / 6'); await tile.click(); await expect(page.locator('.yet')).toHaveCount(6);
  await start(page, 'flashcards'); const w = await page.locator('.word').textContent(); await page.locator('[data-flip]').click(); await page.getByRole('button', {name: '覚えてない'}).click();
  await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); await expect(tile).toContainText('1 / 6');
  const before = JSON.stringify(await dump(page)); await tile.click();
  const card = page.locator('.zukan button'); await expect(card).toHaveCount(1); await expect(card).toContainText(w); await expect(card).toContainText('聞き取り：まだ');
  await card.click(); await expect(page.locator('dialog .word')).toHaveText(w); await page.locator('dialog').getByRole('button', {name: '聞く'}).click();
  expect(await page.evaluate(() => window.spoken.at(-1))).toBe(w); await page.locator('dialog').getByRole('button', {name: 'とじる'}).click();
  await expect(page.locator('dialog')).toHaveCount(0); expect(await page.evaluate(() => speechSynthesis.speaking)).toBe(false);
  expect(JSON.stringify(await dump(page))).toBe(before);
  await switchTo(page, 'テストB'); await unit(page); await expect(tile).toContainText('0 / 6');
});

for (const [name, id, theme, count] of UNITS) test(`「${name}」の単元：リスニング・発音・図鑑に絵と例文が出る`, async ({page}) => {
  test.setTimeout(90_000); await fakeMic(page); const log = await ready(page), data = JSON.parse(fs.readFileSync(`content/english/${id}.json`, 'utf8'));
  const begin = async mode => { await unit(page, id); await page.locator(`button[data-mode="${mode}"]`).click(); };
  const loaded = sel => expect.poll(() => page.locator(sel).evaluateAll(xs => xs.every(i => i.complete && i.naturalWidth > 300))).toBe(true);
  for (let n = 0; n < 2; n++) {
    await begin('listening');
    for (let i = 1; i <= 5; i++) {
      await expect(page.locator('#pos')).toHaveText(`${i} / 5`); await loaded('.choices .pic'); const en = await hear(page); await fits(page);
      const word = data.words.find(w => w.en === en), q = data.questions.find(x => x.sayText === en);
      if (word) { await expect(page.locator('.choices .pic')).toHaveCount(4); await choice(page, word.ja).click(); } else await page.locator('.choices [data-id=a]').click();
      await expect(fb(page)).toContainText(word ? word.ja : q.explanationJa); await next(page);
    }
    await expect(page.locator('.score')).toHaveText('5 / 5');
  }
  await begin('pronunciation'); for (let i = 1; i <= 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 5`); await fits(page); await page.locator('[data-done]').click(); }
  for (let seen = 0; seen < data.words.length; seen += 10) { await begin('flashcards'); for (let i = 1, n = Math.min(10, data.words.length - seen); i <= n; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / ${n}`); await page.locator('[data-flip]').click(); await page.getByRole('button', {name: '覚えた'}).click(); } } // 2回で全部のことばに出会う
  await begin('collection'); await expect(page.locator('.zukan')).toBeVisible(); await expect(page.locator('.zukan button')).toHaveCount(data.words.length); await loaded('.zukan .pic');
  if (new Set(data.words.map(w => w.theme)).size > 1) await page.locator(`[data-theme="${theme}"]`).click(); // 仲間が1つだけの単元には、しぼるボタンがない
  await expect(page.locator('.zukan > *')).toHaveCount(count);
  await page.locator('.zukan button').first().click(); const w = data.words.find(x => x.theme === theme); await expect(page.locator('dialog .word')).toHaveText(w.en); await expect(page.locator('dialog .line')).toHaveText(w.ex); await loaded('dialog .pic');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  expect(log).toEqual({errors: [], outside: []});
});
