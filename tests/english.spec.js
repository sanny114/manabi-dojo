// 英語の最初の4モード（単語カード・スペルパズル・英文パズル・英会話）とスタンプ・結果の画面。仮の問題で確かめる
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {chunks} from '../js/core/speech.js';
import {pick, switchTo, startQuiz, playQuiz, right, wrong, stats, dump, ready, start, fb, next, put, check, fits, openUnit, UNITS} from './helpers.js';

const WORDS = {'りんご': 'apple', 'バナナ': 'banana', 'サッカー': 'soccer', 'バスケットボール': 'basketball', '音楽': 'music'};
const ORDERS = {'わたしは サッカーが 好きです。': ['I', 'like', 'soccer'], 'あなたは 音楽が 好きですか？': ['Do', 'you', 'like', 'music'], 'わたしは 毎日 ピアノを ひきます。': ['every day', 'I', 'play', 'the piano'],
  'なんの スポーツが 好きですか？': ['What sport', 'do', 'you', 'like'], 'わたしは りんごが 1つ ほしいです。': ['I', 'want', 'an apple']};

const answerOf = async page => { const t = await page.locator('#q .big').textContent(); return WORDS[t] ? [...WORDS[t]] : ORDERS[t]; };

test('スペルパズル：同じ文字・もどす・さいしょから・答え合わせ', async ({page}) => {
  const log = await ready(page); await start(page, 'spelling');
  const seen = new Set();
  for (let i = 0; i < 5; i++) {
    await expect(page.locator('#pos')).toHaveText(`${i + 1} / 5`);
    const w = await answerOf(page); seen.add(w.join(''));
    await expect(page.locator('.slot')).toHaveCount(w.length);
    await expect(page.locator('[data-check]')).toBeDisabled();
    await fits(page);
    await put(page, w);
    await expect(page.locator('.tray button:enabled')).toHaveCount(0);
    await fits(page);
    // 途中の1文字を外して戻すと、空いたところに入る
    await page.locator('[data-slot="1"]').click(); await expect(page.locator('[data-check]')).toBeDisabled();
    await expect(page.locator('.tray button:enabled')).toHaveText([w[1]]); await put(page, [w[1]]);
    await page.locator('[data-undo]').click(); await expect(page.locator('.tray button:enabled')).toHaveText([w[1]]); // 最後に置いたものが戻る
    await page.locator('[data-reset]').click(); await expect(page.locator('.tray button:enabled')).toHaveCount(w.length);
    await put(page, w); await check(page);
    await expect(fb(page)).toContainText('正解'); await expect(fb(page).locator('.ans')).toHaveText(w.join(''));
    await fits(page); await next(page);
  }
  expect([...seen].sort()).toEqual(Object.values(WORDS).sort()); // 同じ語をくり返さない。ice cream は出ない
  await expect(page.locator('.score')).toHaveText('5 / 5');
  await expect(page.locator('.words').first()).toContainText('banana（バナナ）');
  const d = await dump(page);
  expect(d.attempts.map(a => [a.skill, a.result, a.modeId]).every(x => x.join() === 'spell,correct,spelling')).toBe(true);
  expect(log).toEqual({errors: [], outside: []});
});

test('スペルパズル：間違い → やり直し、ヒント、答えを見る。最初の結果が残る', async ({page}) => {
  await ready(page); await start(page, 'spelling');
  let w = await answerOf(page); const first = w.join('');
  await put(page, [...w].reverse()); await page.locator('[data-check]').evaluate(b => { b.click(); b.click(); });
  await expect(fb(page)).toContainText('もう一度 考えてみよう'); await expect(fb(page)).not.toContainText(first);
  expect((await dump(page)).attempts).toHaveLength(1);
  await fb(page).getByRole('button', {name: 'もう一度'}).click();
  await expect(page.locator('.tray button:enabled')).toHaveCount(w.length);
  await put(page, w); await check(page); await next(page);
  w = await answerOf(page); await page.locator('[data-hint]').click();
  await expect(page.locator('.ghost')).toHaveCount(1); await fits(page);
  await put(page, w); await check(page); await next(page);
  w = await answerOf(page); await put(page, [...w].reverse()); await check(page);
  await fb(page).getByRole('button', {name: 'こたえを見る'}).click();
  await expect(fb(page).locator('.ans')).toHaveText(w.join('')); await next(page);
  for (let i = 0; i < 2; i++) { await put(page, await answerOf(page)); await check(page); await next(page); }
  await expect(page.locator('.score')).toHaveText('3 / 5'); await expect(page.locator('.card')).toContainText('ヒントを使った問題 1');
  await expect(page.locator('h3', {hasText: 'もう一度 やってみよう'}).locator('+ ul li')).toHaveCount(3);
  await fits(page);
  const d = await dump(page);
  expect(d.attempts.filter(a => a.first).map(a => `${a.result}${a.hintUsed}`).sort()).toEqual(['correctfalse', 'correctfalse', 'correcttrue', 'incorrectfalse', 'incorrectfalse']);
  expect(d.mastery.filter(m => m.stage === 1)).toHaveLength(2);
});

test('スペルパズル：手が止まると、次に入れる文字がうっすら出る。入れるたびにまた使え、やり直しても残り、ヒントありになる', async ({page}) => {
  await page.clock.install(); await ready(page); await start(page, 'spelling');
  const w = await answerOf(page), hint = page.locator('[data-hint]');
  // 空いているところに出ている文字を、場所ごとに見る
  const shown = want => expect.poll(() => page.locator('.slot').evaluateAll(xs => xs.map((x, i) => x.classList.contains('ghost') ? `${i}${x.textContent}` : '').join(''))).toBe(want);
  await page.clock.runFor(2500); await shown('');
  await page.locator('#q .big').click(); await page.clock.runFor(2500); await shown(''); // さわったら数え直し
  await page.clock.runFor(3000); await shown(`1${w[1]}`); await expect(hint).toBeDisabled(); await fits(page); // 何も入れていないときは2文字目
  await page.clock.runFor(30000); await shown(`1${w[1]}`); // 待ち続けても、その先は出ない
  await put(page, [w[0]]); await shown(`1${w[1]}`); await put(page, [w[1]]); await shown('');
  for (let i = 2; i < w.length; i++) { // 1文字入れるたびに、最後の文字までまた使える
    await expect(hint).toBeEnabled();
    if (i % 2) await hint.click(); else await page.clock.runFor(5500);
    await shown(`${i}${w[i]}`); await expect(hint).toBeDisabled(); await put(page, [w[i]]);
  }
  await expect(hint).toBeDisabled(); // 全部入れたあとは出すところがない
  const all = w.slice(1).map((t, i) => `${i + 1}${t}`).join('');
  await page.locator('[data-reset]').click(); await shown(all); await put(page, [...w].reverse()); await check(page);
  await expect(fb(page)).toContainText('うっすら'); await fb(page).getByRole('button', {name: 'もう一度'}).click(); await shown(all);
  await put(page, w); await check(page); await next(page);
  await shown(''); // 次の問題には残らない
  const v = await answerOf(page); await put(page, v); await page.clock.runFor(30000); await page.locator('[data-reset]').click(); await shown('');
  await put(page, v); await check(page); await next(page);
  const d = await dump(page); expect(d.attempts.map(a => `${a.first}${a.result}${a.hintUsed}`).sort()).toEqual(['falsecorrecttrue', 'truecorrectfalse', 'trueincorrecttrue']);
});

test('英文パズル：語順の判定、別の正しい並び、完成した文とお手本', async ({page}) => {
  await ready(page); await start(page, 'sentence-order');
  await expect(page.locator('.listen')).toHaveCount(0); // 答えになる音声は、先に出さない
  for (let i = 0; i < 5; i++) {
    const w = await answerOf(page), wrong = [...w.slice(1), w[0]];
    await fits(page);
    if (i === 0 && w[0] !== 'every day') { await put(page, wrong); await check(page); await expect(fb(page)).toContainText('もう一度'); await fb(page).getByRole('button', {name: 'もう一度'}).click(); }
    await put(page, w); await fits(page); await check(page);
    await expect(fb(page)).toContainText('正解');
    if (w[0] === 'every day') await expect(fb(page).locator('.ans')).toHaveText('I play the piano every day.');
    await expect(fb(page).locator('.ans')).toHaveText(/^[A-Z].*[.?]$/);
    await fb(page).getByRole('button', {name: '聞く'}).click();
    expect(await page.evaluate(() => window.spoken.at(-1))).toBe(await fb(page).locator('.ans').textContent());
    await next(page);
  }
  await expect(page.locator('.score')).toContainText('/ 5');
});

test('英会話：相手の声、ヒント、返事をえらぶ。音が出なくても進める', async ({page}) => {
  await ready(page); await start(page, 'dialogue');
  const places = new Set();
  for (let i = 0; i < 5; i++) {
    await expect(page.locator('.choices [data-id]')).toHaveCount(3); await expect(page.locator('.choices .say')).toHaveCount(3); await fits(page);
    places.add(await page.locator('.choices [data-id]').evaluateAll(bs => bs.findIndex(b => b.dataset.id === 'a')));
    if (i === 0) {
      await page.locator('.bubble').getByRole('button', {name: '聞く'}).click();
      expect(await page.evaluate(() => window.spoken.at(-1))).toBe(await page.locator('.line').textContent());
      await page.locator('[data-hint]').click(); await expect(page.locator('.hint')).toContainText('という意味');
    }
    if (i === 1) {
      await page.evaluate(() => { speechSynthesis.fail = true; });
      await page.locator('.bubble').getByRole('button', {name: 'ゆっくり'}).click();
      await expect(page.locator('.bubble')).toContainText('音を出せませんでした');
    }
    await page.locator('.choices [data-id=a]').evaluate(b => { b.click(); b.click(); });
    await expect(fb(page).locator('.ans')).toBeVisible(); await fits(page); await next(page);
  }
  await expect(page.locator('.score')).toHaveText('5 / 5');
  expect((await dump(page)).attempts).toHaveLength(5);
});

test('単語カード：めくる・かくすほう・前のカード。採点に入らず、「覚えてない」が次の最初に出る', async ({page}) => {
  await ready(page); await start(page, 'flashcards');
  await expect(page.locator('#pos')).toHaveText('1 / 6');
  await expect(page.locator('.word')).toBeVisible(); await expect(page.locator('.fcard .big')).toHaveCount(0); await expect(page.locator('#prev')).toBeHidden();
  await page.getByRole('button', {name: '英語をかくす'}).click();
  await expect(page.locator('.word')).toHaveCount(0); await expect(page.locator('.fcard .big')).toBeVisible(); await fits(page);
  await page.getByRole('button', {name: 'めくる'}).click();
  const w = await page.locator('.word').textContent(), ja = await page.locator('.fcard .big').textContent();
  expect(WORDS[ja] || 'ice cream').toBe(w);
  await page.locator('.fcard').getByRole('button', {name: '聞く'}).click();
  expect(await page.evaluate(() => window.spoken.at(-1))).toBe(w); await fits(page);
  await page.getByRole('button', {name: '覚えた'}).click();
  await expect(page.locator('#pos')).toHaveText('2 / 6');
  await page.getByRole('button', {name: '前のカード'}).click();
  await expect(page.locator('#pos')).toHaveText('1 / 6'); await expect(page.locator('.fcard .big')).toHaveText(ja);
  await page.locator('.fcard').click(); await page.getByRole('button', {name: '覚えてない'}).click(); // カードを押してもめくれる。言い直したほうが残る
  for (let i = 2; i <= 6; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 6`); await page.getByRole('button', {name: 'めくる'}).click(); await page.getByRole('button', {name: '覚えた'}).click(); }
  await expect(page.locator('h3', {hasText: '覚えてない'}).locator('+ ul')).toHaveText(`${w}（${ja}）`);
  await expect(page.locator('h3', {hasText: '覚えた'}).locator('+ ul li')).toHaveCount(5);
  expect((await dump(page)).mastery).toHaveLength(0);
  expect(await stats(page)).toEqual([1, 0, 0]);
  await start(page, 'flashcards'); await expect(page.locator('.word')).toHaveText(w);
});

test('スタンプは1日1こ。答えずにやめたとき・読み込み直し・2回目では増えない。2人は別々', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00')); await ready(page);
  const count = async () => { await stats(page); return Number(await page.locator('#stStamps').textContent()); };
  await start(page, 'spelling'); await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click();
  expect(await count()).toBe(0);
  await playQuiz(page); await expect(page.locator('.sheet')).toContainText('スタンプ +1');
  await page.reload(); await expect(page.locator('.sheet')).toContainText('ぜんぶで 1こ'); await expect(page.locator('.sheet .on')).toHaveCount(1);
  await page.clock.setFixedTime(new Date('2026-12-30T10:05:00'));
  await playQuiz(page); await expect(page.locator('.sheet')).toContainText('もうもらったよ（ぜんぶで 1こ）'); await expect(page.locator('.sheet i')).toHaveCount(0); // もうもらった日は、台紙を出さない
  expect(await count()).toBe(1);
  await switchTo(page, 'テストB'); expect(await count()).toBe(0);
  await switchTo(page, 'テストA'); await page.clock.setFixedTime(new Date('2026-12-31T10:00:00'));
  await playQuiz(page); await expect(page.locator('.sheet')).toContainText('スタンプ +1'); expect(await count()).toBe(2);
});

test('1問答えたら、そこでやめてもスタンプがもらえる。お知らせは1日1回。単語カードでももらえる', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00')); await ready(page);
  await page.evaluate(() => { window.toasts = []; new MutationObserver(ms => { for (const m of ms) for (const x of m.addedNodes) if (x.classList?.contains('toast')) window.toasts.push(x.textContent); }).observe(document.body, {childList: true}); });
  const got = () => page.evaluate(() => window.toasts.filter(t => t === 'きょうのスタンプをゲット！').length), quit = async () => { await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); };
  const count = async () => { await stats(page); return Number(await page.locator('#stStamps').textContent()); };
  await startQuiz(page); await wrong(page).click(); await expect.poll(got).toBe(1); // まちがえても、答えたらもらえる
  await page.getByRole('button', {name: 'こたえを見る'}).click(); await next(page); await right(page).click(); await expect(fb(page)).toContainText('正解'); await quit();
  expect(await count()).toBe(1); await expect(page.locator('.bubble')).toContainText('きょうも よく がんばってるね！');
  await page.clock.setFixedTime(new Date('2026-12-30T10:05:00'));
  await playQuiz(page); await expect(page.locator('.sheet')).toContainText('もうもらったよ'); expect(await got()).toBe(1);
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00')); await start(page, 'flashcards'); await page.locator('.fcard').click(); await page.getByRole('button', {name: '覚えてない'}).click();
  await expect.poll(got).toBe(2); await quit(); expect(await count()).toBe(2);
});

test('英会話：返事の英文も聞ける。聞いただけでは回答にも、ヒントを使ったことにもならない', async ({page}) => {
  await ready(page); await start(page, 'dialogue');
  for (const i of [0, 1, 2]) {
    await page.locator('.choices .say').nth(i).click();
    expect(await page.evaluate(() => window.spoken.at(-1))).toBe(await page.locator('.choices [data-id]').nth(i).textContent());
    await expect(page.locator('#q .on')).toHaveCount(1); await expect(page.locator('.choices .say').nth(i)).toHaveClass(/on/); // 鳴っているのは1つだけ
  }
  await page.locator('.bubble').getByRole('button', {name: '聞く'}).click(); await expect(page.locator('.choices .on')).toHaveCount(0);
  await expect(fb(page)).toBeEmpty(); expect((await dump(page)).attempts).toHaveLength(0);
  await page.evaluate(() => { speechSynthesis.fail = true; });
  await page.locator('.choices .say').first().click(); await expect(page.locator('[data-failed]')).toContainText('音を出せませんでした'); await fits(page);
  await page.locator('.choices [data-id=a]').click(); await expect(fb(page)).toContainText('正解');
  expect((await dump(page)).attempts).toMatchObject([{result: 'correct', hintUsed: false}]);
});

test('終わりの保存に失敗したら、やり直せる', async ({page}) => {
  await ready(page); await start(page, 'dialogue');
  for (let i = 0; i < 5; i++) { await page.locator('.choices [data-id=a]').click(); if (i < 4) await next(page); }
  await expect(fb(page).locator('.ans')).toBeVisible();
  await page.evaluate(() => { window.realPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await next(page); await expect(fb(page)).toContainText('保存できませんでした');
  await page.evaluate(() => { IDBObjectStore.prototype.put = window.realPut; });
  await page.getByRole('button', {name: 'もう一度 保存する'}).click();
  await expect(page.locator('.sheet')).toContainText('スタンプ +1');
});

test('「ゆっくり」は、ことばごとに間をあけて最後まで読む。途中で「聞く」を押すと、前の読み上げは続かない', async ({page}) => {
  await ready(page); await start(page, 'dialogue'); await page.evaluate(() => { speechSynthesis.auto = true; });
  const line = await page.locator('.line').textContent(), words = chunks(line), b = page.locator('.bubble');
  expect(words.length).toBeGreaterThan(2);
  await b.getByRole('button', {name: 'ゆっくり'}).click();
  await expect.poll(() => page.evaluate(() => window.spoken)).toEqual(words);
  await expect(b.locator('.on')).toHaveCount(0); // 終わると、ボタンの色が戻る
  await b.getByRole('button', {name: 'ゆっくり'}).click(); await b.getByRole('button', {name: '聞く'}).click();
  await page.waitForTimeout(1200);
  const after = (await page.evaluate(() => window.spoken)).slice(words.length);
  expect(after.at(-1)).toBe(line); expect(after.length).toBeLessThanOrEqual(words.length);
  await b.getByRole('button', {name: 'ゆっくり'}).click(); await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click();
  await expect(page.locator('.tiles')).toBeVisible(); const n = await page.evaluate(() => window.spoken.length);
  await page.waitForTimeout(900); expect(await page.evaluate(() => window.spoken.length)).toBe(n); // 画面を離れたら続きは鳴らない
});

test('子どもを切り替えると音が止まる', async ({page}) => {
  await ready(page); await start(page, 'dialogue');
  await page.locator('.bubble').getByRole('button', {name: '聞く'}).click();
  expect(await page.evaluate(() => speechSynthesis.speaking)).toBe(true);
  await page.locator('#whoBtn').click(); await pick(page, 'テストB'); await page.locator('dialog [data-close=yes]').click();
  await expect(page.locator('#whoBtn')).toContainText('テストB');
  expect(await page.evaluate(() => speechSynthesis.speaking)).toBe(false);
});

test('英語の本番の単元も、教材ファイルを足すだけで動く。絵が読めないときは文字だけで進める', async ({page}) => {
  const unit = {unitId: 'en-test', grade: 5, order: 1, title: 'テスト単元', objective: 'x', status: 'open', modeIds: ['flashcards', 'spelling'], contentVersion: '1', targets: [{conceptId: 'w1', skill: 'spell'}, {conceptId: 'w2', skill: 'spell'}]};
  await page.route('**/content/english/units.json', r => r.fulfill({json: {units: [unit]}}));
  await page.route('**/content/english/en-test.json', r => r.fulfill({json: {words: [{conceptId: 'w1', en: 'book', ja: '本', image: 'assets/icons/icon-192.png'}, {conceptId: 'w2', en: 'pen', ja: 'ペン', image: 'assets/none.png'}]}}));
  await ready(page); await openUnit(page, 'en-test');
  await expect(page.locator('div[data-mode=dialogue]')).toContainText('いまの はんいには ありません');
  await page.locator('button[data-mode=spelling]').click();
  for (let i = 1; i <= 2; i++) { // 2問しかない単元は、2問で終わる
    await expect(page.locator('#pos')).toHaveText(`${i} / 2`);
    const book = (await page.locator('#q .big').textContent()) === '本';
    await expect(page.locator('#q .pic')).toHaveCount(book ? 1 : 0); await fits(page);
    await put(page, book ? [...'book'] : [...'pen']); await check(page); await next(page);
  }
  await expect(page.locator('.score')).toHaveText('2 / 2');
  await page.getByRole('button', {name: 'メニューへ'}).click(); await expect(page.locator('.state').first()).toContainText('練習中 2');
  expect((await dump(page)).mastery.map(m => m.subjectId)).toEqual(['english', 'english']);
});

for (const [name, id] of UNITS) test(`「${name}」の単元：絵が出て、4モードとも最後までできる`, async ({page}) => {
  const log = await ready(page), data = JSON.parse(fs.readFileSync(`content/english/${id}.json`, 'utf8'));
  const begin = async mode => { await openUnit(page, id); await page.locator(`button[data-mode="${mode}"]`).click(); };
  const pics = async n => { await expect(page.locator('#q .pic')).toHaveCount(n); if (n) await expect.poll(() => page.locator('#q .pic').evaluate(i => i.complete && i.naturalWidth)).toBeGreaterThan(300); };
  await begin('flashcards');
  for (let i = 1; i <= 10; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 10`); await page.locator('[data-flip]').click(); await pics(1); await fits(page); await page.getByRole('button', {name: '覚えた'}).click(); }
  const n = Math.min(5, data.words.filter(w => w.spell !== false && /^[a-z]+$/i.test(w.en)).length); // 短いことばが5つより少ない単元は、その数で終わる
  if (n) await begin('spelling'); else { await openUnit(page, id); await expect(page.locator('.tile.coming[data-mode=spelling]')).toBeVisible(); } // 1つもない単元では、えらべない
  for (let i = 1; i <= n; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / ${n}`); await pics(1); const ja = await page.locator('#q .big').textContent(); await put(page, [...data.words.find(w => w.ja === ja).en]); await fits(page); await check(page); await next(page); }
  if (n) await expect(page.locator('.score')).toHaveText(`${n} / ${n}`);
  await begin('sentence-order');
  for (let i = 1; i <= 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 5`); const ja = await page.locator('#q .big').textContent(), q = data.questions.find(x => x.prompt === ja); await pics(q.image ? 1 : 0); await put(page, q.acceptedOrders.at(-1)); await fits(page); await check(page); await next(page); }
  await expect(page.locator('.score')).toHaveText('5 / 5'); await begin('dialogue');
  for (let i = 1; i <= 5; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / 5`); await fits(page); await page.locator('.choices [data-id=a]').click(); await next(page); }
  await expect(page.locator('.score')).toHaveText('5 / 5');
  expect(log).toEqual({errors: [], outside: []});
});

test('キーボードだけで、ならべて答え合わせまでできる', async ({page}, info) => {
  test.skip(info.project.name !== 'chromium', 'パソコンだけの操作');
  await ready(page); await start(page, 'spelling');
  const w = await answerOf(page);
  await page.locator('.tray button').first().focus();
  for (let i = 0; i < w.length; i++) await page.keyboard.press('Enter');
  await expect(page.locator('[data-check]')).toBeFocused(); await page.keyboard.press('Enter');
  await expect(fb(page).locator('.btn').first()).toBeFocused();
});
