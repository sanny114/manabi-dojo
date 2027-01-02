// 英語のメニューと「出すはんい」。本物の教材で確かめる
import {test, expect} from '@playwright/test';
import fs from 'node:fs';
import {parseBackup} from '../js/core/backup.js';
import {switchTo, dump, ready, next, put, check, fits, setRange, openUnit, UNITS, YOUNG} from './helpers.js';

const wordsOf = ids => ids.flatMap(id => JSON.parse(fs.readFileSync(`content/english/${id}.json`, 'utf8')).words).filter((w, i, all) => all.findIndex(x => x.conceptId === w.conceptId) === i); // 同じことばは1つに数える
const WORDS = wordsOf(UNITS.map(u => u[1])), OWN = wordsOf([...UNITS.map(u => u[1]).filter(id => !id.startsWith('en-g6-')), ...YOUNG.map(u => u[0])]); // WORDS：3〜6年生のことば、OWN：5年生の最初のはんい（1〜5年生）のことば
const TITLES = ['あいさつと世界の言葉', '名前・気持ち', '数をたずねる', '好きなもの', '何が好き？', '色と形のカード', '何かな？', '天気と服', '遊びにさそおう', '曜日・好きな曜日', '時刻', '学校の場所と文房具', '食べ物を選ぼう', '町のお気に入りの場所', '一日の生活', '自己紹介', '好きなものを伝えよう', '誕生日・月日', 'できること・人の紹介', '学校生活・時間割', '道案内と行きたい場所', '食べ物と注文', '一日の生活と時刻', '季節と行事', '自分と友だちの紹介', 'ふだんの生活', '世界の国と文化', '思い出を話そう', '食べ物と味', '町のよさを伝えよう', '生き物のくらし', 'なりたい職業', '中学校でしたいこと'];
const NO_SPELL = {'en-g4-actions': '遊びにさそおう', 'en-g4-day': '一日の生活'}, SPELL = UNITS.map(u => u[1]).filter(id => !NO_SPELL[id]); // スペルパズルのある単元（NO_SPELL の2つは、2語以上のことばだけなので、ない）
const menu = async page => { await page.locator('#homeBtn').click(); await page.locator('[data-go=english]').click(); await expect(page.locator('#range')).toBeVisible(); };
const big = page => page.locator('#q .big').textContent();
const solve = async (page, miss = false) => { // スペルパズルを1問。miss：間違えてから答えを見る
  const ja = await big(page), w = [...WORDS.find(x => x.ja === ja).en];
  await put(page, miss ? w.reverse() : w); await check(page);
  if (miss) await page.locator('#fb').getByRole('button', {name: 'こたえを見る'}).click();
  await next(page);
};
const leave = async page => { await page.locator('#quit').click(); await page.locator('dialog [data-close=yes]').click(); await expect(page.locator('#back')).toBeVisible(); };

// スペルパズルを1回分やる。出た問題の日本語を返す
const round = async (page, n) => {
  const seen = [];
  for (let i = 1; i <= n; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / ${n}`); seen.push(await big(page)); await solve(page); }
  await expect(page.locator('.score')).toHaveText(`${n} / ${n}`);
  return seen;
};
// 解いたことにする（画面を通さずに記録する）。ids：問題のID。返すもの：数
const mark = (page, ids, modeId = 'spelling') => page.evaluate(async ([ids, modeId]) => {
  const R = await import('/js/core/records.js'), {current} = await import('/js/core/profiles.js'), {loadSubject} = await import('/js/subjects/index.js');
  const subject = await loadSubject('english'), qs = (await subject.getQuestions(await subject.getUnit('all'))).filter(q => q.modeId === modeId && (!ids || ids.includes(q.unitId)));
  const s = await R.startSession({profileId: current().profileId, subjectId: 'english', unitId: 'all', modeId, contentVersion: 'mix'});
  for (const [index, item] of qs.entries()) await R.saveAttempt(s, {index, attemptNo: 0, item, result: 'correct', hintUsed: false});
  await R.endSession(s.sessionId, 'done');
  return qs.length;
}, [ids, modeId]);

test('英語をえらぶと、すぐモードが並ぶ。解いた問題は出ず、残りが少なければその数で終わり、次の単元へ進む', async ({page}) => {
  const log = await ready(page); await menu(page);
  await expect(page.locator('button.tile')).toHaveCount(9); await expect(page.locator('.tile.coming')).toHaveCount(0); await expect(page.locator('#range')).toContainText('1・2・3・4・5年生（42単元）');
  await expect(page.locator('[data-mode=collection]')).toContainText(`0 / ${OWN.length}`); await expect(page.locator('[data-mode=review]')).toContainText('おやすみ');
  await page.locator('[data-mode=spelling]').click();
  const seen = [];
  for (const [n, title, to] of [[4, TITLES[0], TITLES[1]], [4, TITLES[1], TITLES[2]], [5, TITLES[2]], [2, TITLES[2], TITLES[3]]]) { // 1つ目と2つ目の単元は4問ずつ、3つ目は7問なので、5問と2問。to：単元が終わったときに、ボタンに出るつぎの単元
    await expect(page.locator('#unit')).toHaveText(title); await fits(page);
    seen.push(...await round(page, n)); await expect(page.locator('.note')).toContainText(title);
    await page.reload(); await expect(page.locator('.score')).toHaveText(`${n} / ${n}`); // 結果を読み込み直しても同じ
    await expect(page.locator('.lap')).toHaveText(to ? [`「${title}」の スペルパズルぜんぶ といたよ！`] : []); await fits(page);
    await page.getByRole('button', {name: to ? `つぎの「${to}」へ` : 'つづきを やる', exact: true}).click();
  }
  expect(new Set(seen).size).toBe(15); // 同じ問題は1つもない
  await leave(page); await expect(page.locator('#range')).toBeVisible(); // メニューにもどる
  await page.locator('[data-mode=dialogue]').click(); await expect(page.locator('#unit')).toHaveText(TITLES[0]); // 進み方はモードごと
  expect(log).toEqual({errors: [], outside: []});
});

test('自分の学年までの単元が、やさしい学年から出る。5年生がやりかけでも、3・4年生が先。自分で選んだはんいは、そのまま', async ({page}) => {
  await ready(page); await openUnit(page, 'en-g5-likes'); await page.locator('[data-mode=spelling]').click(); await solve(page); await leave(page); // 5年生をやりかけにする
  await expect(page.locator('#range')).toContainText('5年生（1単元）'); await setRange(page, UNITS.map(u => u[1])); await expect(page.locator('#range')).toContainText('3・4・5・6年生（33単元）');
  const unit = async title => { await page.locator('[data-mode=spelling]').click(); await expect(page.locator('#unit')).toHaveText(title); await leave(page); };
  await unit(TITLES[0]); expect(await mark(page, ['en-g3-greetings'])).toBe(4); await unit(TITLES[1]); expect(await mark(page, ['en-g3-name-feelings'])).toBe(4); await unit(TITLES[2]);
  expect(await mark(page, ['en-g3-numbers'])).toBe(7); await unit(TITLES[3]);
  expect(await mark(page, ['en-g3-likes'])).toBe(5); await unit(TITLES[4]);
  expect(await mark(page, ['en-g3-food-sports'])).toBe(5); await unit(TITLES[5]); expect(await mark(page, ['en-g3-colors-shapes'])).toBe(2); await unit(TITLES[6]); expect(await mark(page, ['en-g3-who-what'])).toBe(8);
  await unit(TITLES[7]); expect(await mark(page, ['en-g4-weather-clothes'])).toBe(2); expect(await mark(page, ['en-g4-actions'])).toBe(0); await unit(TITLES[9]); expect(await mark(page, ['en-g4-days'])).toBe(1); await unit(TITLES[10]); expect(await mark(page, ['en-g4-times'])).toBe(2); await unit(TITLES[11]); expect(await mark(page, ['en-g4-school'])).toBe(2); await unit(TITLES[12]); expect(await mark(page, ['en-g4-food-order'])).toBe(1); await unit(TITLES[13]); expect(await mark(page, ['en-g4-place'])).toBe(2); expect(await mark(page, ['en-g4-day'])).toBe(0); await unit('好きなものを伝えよう'); // 3・4年生が終わったら、やりかけの5年生
  const label = grade => page.evaluate(async grade => { // 学年ごとの、最初のはんい
    const {rangeUnit, rangeLabel} = await import('/js/subjects/range.js'), {loadSubject} = await import('/js/subjects/index.js');
    return rangeLabel(await rangeUnit(await loadSubject('english'), 'english', {profileId: 'x', grade}));
  }, grade);
  expect(await label(1)).toBe('1年生（8単元）'); expect(await label(2)).toBe('1・2年生（16単元）'); expect(await label(3)).toBe('1・2・3年生（24単元）'); expect(await label(4)).toBe('1・2・3・4年生（33単元）'); expect(await label(5)).toBe('1・2・3・4・5年生（42単元）'); expect(await label(6)).toBe('1・2・3・4・5・6年生（51単元）'); // 6年生の単元は、5年生の最初のはんいには入らない
});

test('日が変わっても、解いた問題はふつうのモードに出ない。まちがえた問題も、復習だけに出る', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00')); await ready(page); await openUnit(page, 'en-g5-likes');
  await page.locator('[data-mode=spelling]').click(); const first = await big(page); await solve(page, true);
  const day1 = [first]; for (let i = 0; i < 4; i++) { day1.push(await big(page)); await solve(page); }
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00')); await menu(page); await expect(page.locator('[data-mode=review]')).toContainText('5もん');
  await page.locator('[data-mode=spelling]').click(); const day2 = await round(page, 3);
  expect(day2.filter(x => day1.includes(x))).toEqual([]);
});

test('出すはんい：学年も単元もいくつでも選べる。1つは選ぶ。子どもごとに覚え、復習ははんいに関係なく出る', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00')); await ready(page); await menu(page);
  await page.locator('[data-mode=spelling]').click(); await solve(page, true); await leave(page); // 1つ目の単元で1問まちがえる
  await page.locator('#range').click(); const g3 = page.locator('[data-g="3"]'), g5 = page.locator('[data-g="5"]'), unit = id => page.locator(`[data-u=${id}]`);
  await expect(g5).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('[data-u][aria-pressed=true]')).toHaveCount(42);
  await g3.click(); await expect(page.locator('[data-u][aria-pressed=true]')).toHaveCount(34); for (const g of [1, 2, 4]) await page.locator(`[data-g="${g}"]`).click(); await expect(page.locator('[data-u][aria-pressed=true]')).toHaveCount(9); await g5.click(); await expect(page.locator('[data-u][aria-pressed=true]')).toHaveCount(0); await expect(g5).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#rangeOk').click(); await expect(page.locator('.msg')).toHaveText('1つは えらんでね');
  await unit('en-g5-order').click(); await unit('en-g5-routine').click(); await expect(g5).toHaveAttribute('aria-pressed', 'mixed');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await page.locator('#rangeOk').click(); await expect(page.locator('#range')).toContainText('5年生（2単元）');
  await page.locator('[data-mode=spelling]').click(); await expect(page.locator('#unit')).toHaveText(TITLES[21]); await leave(page);
  await page.reload(); await expect(page.locator('#range')).toContainText('5年生（2単元）');
  // 「これにする」を押さずにもどると、変わらない
  await page.locator('#range').click(); await unit('en-g5-order').click(); await page.locator('#back').click(); await expect(page.locator('#range')).toContainText('5年生（2単元）');
  await page.locator('#homeBtn').click(); await switchTo(page, 'テストB'); await menu(page); await expect(page.locator('#range')).toContainText('1・2・3・4・5年生（42単元）');
  await switchTo(page, 'テストA'); await page.clock.setFixedTime(new Date('2026-12-31T10:00:00')); await menu(page);
  await page.locator('[data-mode=review]').click(); await expect(page.locator('#unit')).toHaveText(TITLES[0]);
  await expect(page.locator('#pos')).toHaveText('1 / 1');
});

test('全部解くと知らせて、もう1周するか、はんいをふやせる。新しい単元を足すと、そちらが先に出る', async ({page}) => {
  await ready(page); await openUnit(page, 'en-g5-routine'); const n = await mark(page, ['en-g5-routine']); expect(n).toBe(7);
  const spelling = page.locator('[data-mode=spelling]'), done = page.getByRole('heading', {name: 'ぜんぶ といたよ！'});
  await spelling.click(); await expect(done).toBeVisible(); expect((await dump(page)).sessions).toHaveLength(1); // 出す問題がないときは、記録を付けない
  await page.locator('#lap').click(); const lap = await round(page, 5);
  await page.getByRole('button', {name: 'つづきを やる'}).click(); lap.push(...await round(page, 2)); expect(new Set(lap).size).toBe(7);
  await page.getByRole('button', {name: 'つづきを やる'}).click(); await expect(done).toBeVisible(); // 2周目が終わったら、また聞く
  await page.locator('#more').click(); await page.locator('[data-u=en-g5-order]').click(); await page.locator('#rangeOk').click();
  await spelling.click(); await expect(page.locator('#unit')).toHaveText(TITLES[21]); await leave(page);
  await mark(page, ['en-g5-order']); await spelling.click(); await expect(done).toBeVisible(); // だまって前の問題にもどらない
  await page.locator('#menu').click(); await expect(page.locator('#range')).toContainText('5年生（2単元）');
});

test('復習と図鑑は、全部の単元をまとめる。記録には、問題ごとの本当の単元が残る', async ({page}) => {
  test.setTimeout(120_000); // 全部の単元を回るので、長めに待つ
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00')); await ready(page);
  await page.evaluate(async ids => { // スペルパズルのあるどの単元でも、1問ずつ間違える（ほかの単元にもあることばは、復習でどちらが出るか決まらないので使わない）
    const R = await import('/js/core/records.js'), {current} = await import('/js/core/profiles.js'), {loadSubject} = await import('/js/subjects/index.js');
    const subject = await loadSubject('english'), qs = (await subject.getQuestions(await subject.getUnit('all'))).filter(q => q.modeId === 'spelling');
    for (const unitId of ids) {
      const item = qs.find(q => q.unitId === unitId && !qs.some(x => x.conceptId === q.conceptId && x.unitId !== unitId));
      const s = await R.startSession({profileId: current().profileId, subjectId: 'english', unitId, modeId: 'spelling', contentVersion: '1'});
      await R.saveAttempt(s, {index: 0, attemptNo: 0, item, result: 'incorrect', hintUsed: false}); await R.endSession(s.sessionId, 'quit');
    }
  }, SPELL);
  await setRange(page, UNITS.map(u => u[1])); await page.clock.setFixedTime(new Date('2026-12-31T10:00:00')); await menu(page);
  await expect(page.locator('[data-mode=review]')).toContainText('31もん'); await expect(page.locator('[data-mode=collection]')).toContainText(`31 / ${WORDS.length}`);
  await page.locator('[data-mode=review]').click(); const titles = [];
  const lap = async n => { for (let i = 1; i <= n; i++) { await expect(page.locator('#pos')).toHaveText(`${i} / ${n}`); titles.push(await page.locator('#unit').textContent()); await fits(page); await solve(page); } await expect(page.locator('.score')).toHaveText(`${n} / ${n}`); await expect(page.locator('.words').first().locator('li')).toHaveCount(n); };
  await lap(5); await page.getByRole('button', {name: 'メニューへ'}).click(); await expect(page.locator('[data-mode=review]')).toContainText('26もん'); // 1回に出るのは5問まで。残りは次の回に出る
  for (const n of [5, 5, 5, 5, 5, 1]) { await page.locator('[data-mode=review]').click(); await lap(n); if (n === 5) await page.getByRole('button', {name: 'メニューへ'}).click(); }
  expect(titles.sort()).toEqual(TITLES.filter(t => !Object.values(NO_SPELL).includes(t)).sort());
  const d = await dump(page), done = d.attempts.filter(a => a.modeId === 'review');
  expect(done.map(a => a.unitId).sort()).toEqual([...SPELL].sort()); expect(done.every(a => a.questionId.startsWith(a.unitId))).toBe(true);
  expect(parseBackup(JSON.stringify({format: 'manabi-dojo-backup', schemaVersion: 1, ...d})).sessions).toHaveLength(38); // 書き出したファイルとしても読める
  await page.getByRole('button', {name: 'メニューへ'}).click(); await expect(page.locator('[data-mode=review]')).toContainText('おやすみ');
  await page.locator('[data-mode=review]').click(); await page.getByRole('button', {name: 'メニューへ'}).click();
  await page.locator('[data-mode=collection]').click(); await expect(page.locator('.zukan button')).toHaveCount(31); await expect(page.locator('.zukan > *')).toHaveCount(WORDS.length);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await page.locator('#back').click(); await expect(page.locator('#range')).toBeVisible();
});
