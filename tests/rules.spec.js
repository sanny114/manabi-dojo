// 計算だけの部分（習熟度のルール・教材チェック）
import {test, expect} from '@playwright/test';
import {applyAttempt, rebuild, progress, pickItems, pickReview, pickUnit, leftQuestions, masteryKey} from '../js/core/mastery.js';
import {addDays, localDate} from '../js/core/util.js';
import {checkSubject} from '../tools/check-content.mjs';
import {chunks} from '../js/core/speech.js';
import {jumble, isRight, nextSlot} from '../js/subjects/tiles.js';
import {expand} from '../js/subjects/english/content.js';
import {choose} from '../js/subjects/english/listening.js';

let n = 0;
const at = (localDate, result, x = {}) => ({attemptId: `t${++n}`, profileId: 'p', subjectId: 's', conceptId: 'c', skill: 'k', first: true, hintUsed: false, result, localDate, occurredAt: `${localDate}T0${Math.min(9, n % 10)}:00:00.000Z`, ...x});
const run = list => list.reduce((m, a) => applyAttempt(m, a), null);

test('復習日ごとに正解すると 1・3・7・14日後と段階が進む', () => {
  let d = '2026-12-25', m = null;
  for (const [stage, gap] of [[1, 1], [2, 3], [3, 7], [4, 14], [4, 14]]) {
    m = applyAttempt(m, at(d, 'correct'));
    expect([m.stage, m.dueDate]).toEqual([stage, addDays(d, gap)]);
    d = m.dueDate;
  }
});
test('同じ日に何度正解しても1段階だけ。復習日より前の正解では進まない', () => {
  expect(run([at('2026-01-01', 'correct'), at('2026-01-01', 'correct')]).stage).toBe(1);
  const m = run([at('2026-01-01', 'correct'), at('2026-01-02', 'correct'), at('2026-01-03', 'correct')]);
  expect([m.stage, m.dueDate]).toEqual([2, '2026-01-05']);
});
test('間違えると1段階下がって翌日に復習。ヒントを使った正解では進まない', () => {
  const two = [at('2026-01-01', 'correct'), at('2026-01-02', 'correct')];
  expect(run([...two, at('2026-01-05', 'incorrect')])).toMatchObject({stage: 1, dueDate: '2026-01-06'});
  expect(run([...two, at('2026-01-05', 'correct', {hintUsed: true})])).toMatchObject({stage: 2, dueDate: '2026-01-05'});
  expect(run([at('2026-01-01', 'incorrect')])).toMatchObject({stage: 0, dueDate: '2026-01-02'});
  expect(run([...two, at('2026-01-02', 'incorrect')])).toMatchObject({stage: 2, dueDate: '2026-01-03'});
});
test('やり直しと練習は習熟度に入らない', () => {
  expect(run([at('2026-01-01', 'practiced'), at('2026-01-01', 'correct', {first: false})])).toBe(null);
});
test('年末をまたぐ日付', () => expect(addDays('2026-12-31', 1)).toBe('2027-01-01'));
test('1問ずつ計算しても、まとめて計算し直しても同じになる', () => {
  const list = []; let d = '2026-01-01';
  for (let i = 0; i < 200; i++) { if (i % 3 === 0) d = addDays(d, 1 + i % 4); list.push(at(d, i % 5 === 0 ? 'incorrect' : 'correct', {hintUsed: i % 7 === 0, occurredAt: `${d}T10:00:00.${String(i).padStart(3, '0')}Z`})); }
  expect(rebuild([...list].reverse())).toEqual([run(list)]);
});
test('最初に間違えたものは「練習中」に数える', () => {
  const m = run([at('2026-01-01', 'incorrect')]);
  expect(progress('s', [{conceptId: 'c', skill: 'k'}, {conceptId: 'z', skill: 'k'}], [m])).toEqual({total: 2, learning: 1, better: 0, solid: 0});
  expect(progress('other', [{conceptId: 'c', skill: 'k'}], [m]).learning).toBe(0); // 別の教科とは混ざらない
});
test('教材のまちがいを見つける', () => {
  const unit = {unitId: 'u1', grade: 5, order: 1, title: 'a', objective: 'b', status: 'open', modeIds: ['m'], contentVersion: '1', targets: [{conceptId: 'c', skill: 'k'}]};
  const q = {questionId: 'q1', conceptId: 'c', skill: 'k', modeId: 'm', prompt: 'p', options: [{optionId: 'a', label: '1'}, {optionId: 'b', label: '2'}], acceptedAnswers: ['a'], answerText: '1', explanationJa: 'x'};
  const check = (u, qs) => checkSubject({units: [{...unit, ...u}], modeIds: ['m'], questionsOf: () => qs}).join('\n');
  expect(check({}, [q])).toBe('');
  expect(check({}, null)).toContain('問題がありません');
  expect(check({}, [q, q])).toContain('問題IDが重複');
  expect(check({}, [{...q, acceptedAnswers: ['z']}])).toContain('選択肢にありません');
  expect(check({}, [{...q, acceptedAnswers: []}])).toContain('正解がありません');
  expect(check({}, [{...q, options: [{optionId: 'a', label: '1'}, {optionId: 'b', label: '1'}]}])).toContain('同じ選択肢');
  expect(check({modeIds: ['m', 'x']}, [q])).toContain('この教科にありません');
  expect(check({grade: 7}, [q])).toContain('学年');
});
test('教材のまちがいを見つける（ならべる問題・絵・必ず書く項目）', () => {
  const unit = {unitId: 'u1', grade: 5, order: 1, title: 'a', objective: 'b', status: 'open', modeIds: ['m'], contentVersion: '1', targets: [{conceptId: 'c', skill: 'k'}]};
  const q = {questionId: 'q1', conceptId: 'c', skill: 'k', modeId: 'm', prompt: 'p', acceptedOrders: [['I', 'like', 'it']], answerText: '1', explanationJa: 'x', line: 'l'};
  const check = (x, u) => checkSubject({units: [{...unit, ...u}], modeIds: ['m'], required: {m: ['line']}, exists: f => f === 'ok.png', questionsOf: () => [{...q, ...x}]}).join('\n');
  expect(check({image: 'ok.png', acceptedOrders: [['I', 'like', 'it'], ['it', 'I', 'like']]})).toBe('');
  expect(check({acceptedOrders: [['I', 'like', 'it'], ['I', 'like']]})).toContain('使うタイルがちがいます');
  expect(check({acceptedOrders: [['I']]})).toContain('ならべるものが足りません');
  expect(check({acceptedOrders: [['I', ' ']]})).toContain('空のタイル');
  expect(check({image: 'no.png'})).toContain('絵 no.png がありません');
  expect(check({line: ''})).toContain('line がありません');
  expect(check({}, {targets: []})).toContain('targets に');
});
test('文字のタイル：同じ文字の順番は問わず、最初から正解の並びにはならない', () => {
  const b = {acceptedOrders: [[...'banana']]};
  for (let i = 0; i < 300; i++) { const t = jumble(b); expect([...t].sort().join('')).toBe('aaabnn'); expect(isRight(b, t)).toBe(false); }
  expect(isRight(b, [...'BANANA'])).toBe(true); expect(isRight(b, [...'bananna'])).toBe(false);
  expect(jumble({acceptedOrders: [['a', 'a']]})).toEqual(['a', 'a']); // 混ぜようがない語でも止まらない
  expect(jumble({acceptedOrders: [['a', 'b'], ['b', 'a']]})).toHaveLength(2);
});
test('うっすら出す文字は、次に入れるところ。最初の文字は出さない', () => {
  const _ = null;
  expect(nextSlot([_, _, _])).toBe(1); expect(nextSlot([0, _, _])).toBe(1); expect(nextSlot([0, 1, _])).toBe(2);
  expect(nextSlot([0, _, 1])).toBe(1); expect(nextSlot([_, 0, 1])).toBe(-1); expect(nextSlot([0, 1, 2])).toBe(-1);
});
test('ことばの一覧からカードとスペルパズルを作る。空白のある語は綴りに出さない。単元にないモードは作らない', () => {
  const words = [{conceptId: 'c1', en: 'apple', ja: 'りんご'}, {conceptId: 'c2', en: 'ice cream', ja: 'アイス'}];
  expect(expand({unitId: 'u', modeIds: ['flashcards', 'spelling']}, {words}).map(q => q.questionId)).toEqual(['u.c1.card', 'u.c1.spell', 'u.c2.card']);
  expect(expand({unitId: 'u', modeIds: ['spelling']}, {words}).map(q => q.modeId)).toEqual(['spelling']);
});
test('出す問題は、復習日が来たもの → まだのもの → そのほか の順にえらぶ', () => {
  const q = ['a', 'b', 'c', 'd'].map(conceptId => ({conceptId, skill: 'k'})), today = localDate();
  const m = (conceptId, dueDate) => ({subjectId: 's', conceptId, skill: 'k', dueDate});
  for (let i = 0; i < 20; i++) expect(pickItems(q, 's', [m('a', addDays(today, 3)), m('c', today), m('d', addDays(today, 1))], 2).map(x => x.conceptId)).toEqual(['c', 'b']);
});
test('同じ順位の中では、まだ出していない問題を先に出す', () => {
  const q = ['a', 'b', 'c', 'd'].map(x => ({questionId: x, conceptId: 'k', skill: 'k'}));
  for (let i = 0; i < 20; i++) expect(pickItems(q, 's', [], 2, undefined, new Set(['a', 'c'])).map(x => x.questionId).sort()).toEqual(['b', 'd']);
});
test('単元のおまかせ：やりかけ → まだの単元（並び順）。解いた問題は、まちがえていても出さない', () => {
  const list = ['u1', 'u2', 'u3'].map(unitId => ({unit: {unitId}, questions: [1, 2].map(n => ({questionId: `${unitId}.${n}`}))})), all = list.flatMap(u => u.questions);
  const pick = (...xs) => { const r = leftQuestions(all, xs.map(([questionId, result = 'correct'], i) => ({questionId, result, modeId: 'm', sessionId: `s${i}`, occurredAt: `2026-01-0${i + 1}T00:00:00.000Z`})), 'm'); return [pickUnit(list, r)?.unitId, r.left.length]; };
  expect(pick()).toEqual(['u1', 6]);
  expect(pick(['u1.1'])).toEqual(['u1', 5]);
  expect(pick(['u1.1'], ['u1.2', 'incorrect'])).toEqual(['u2', 4]); // まちがえた問題は、復習で出る
  expect(pick(['u2.1'])).toEqual(['u2', 5]);
  expect(pick(['u2.1'], ['u1.1'])).toEqual(['u1', 4]);
  expect(pick(['u1.1', 'skipped'], ['u1.2', 'practiced'])).toEqual(['u1', 5]); // 「覚えてない」が残っている
  expect(pick(['u1.1', 'skipped'], ['u1.2', 'practiced'], ['u1.1', 'practiced'])).toEqual(['u2', 4]);
  expect(pick(['u2.1'], ['u2.2'], ['u3.1'], ['u3.2'], ['u1.1'], ['u1.2'])).toEqual([undefined, 0]);
  list.forEach(({unit}, i) => { unit.grade = i ? 5 : 3; }); // u1 だけ3年生：やさしい学年が、やりかけより先
  expect(pick(['u3.1'])).toEqual(['u1', 5]);
  expect(pick(['u3.1'], ['u1.1'], ['u1.2'])).toEqual(['u3', 3]);
});
test('まだ解いていない問題：もう1周は、しるしがあるときだけ、解いた回数の少ないものから', () => {
  const qs = ['a', 'b', 'c'].map(questionId => ({questionId})), t = n => `2026-01-0${n}T00:00:00.000Z`;
  const did = (questionId, sessionId, modeId = 'm', result = 'correct') => ({questionId, sessionId, modeId, result, occurredAt: t(1)});
  const left = (as, lap) => leftQuestions(qs, as, 'm', lap).left.map(q => q.questionId);
  const once = [did('a', 's1'), did('b', 's1'), did('c', 's1')];
  expect(left(once)).toEqual([]); expect(leftQuestions(qs, once, 'm').min).toBe(1);
  expect(left(once, 1)).toEqual(['a', 'b', 'c']);
  expect(left([...once, did('a', 's2')], 1)).toEqual(['b', 'c']);
  expect(left([...once, did('a', 's2')])).toEqual([]);
  expect(left([...once, ...once.map(x => ({...x, sessionId: 's2'}))], 1)).toEqual([]); // 2周目も終わったら、また聞く
  expect(left([did('a', 's1'), did('a', 's1'), did('b', 's1')])).toEqual(['c']); // やり直しは、同じ1回
  expect(left([did('a', 'r1', 'review'), did('b', 's1')])).toEqual(['c']); // 復習ではじめて解いた問題も「解いた」
  expect(left([...once, did('a', 'r1', 'review')], 1)).toEqual(['a', 'b', 'c']); // 復習で解いても、もう1周からは抜けない
});
test('「ゆっくり」は、ことばごとに区切る', () => {
  expect(chunks('I like soccer.')).toEqual(['i', 'like', 'soccer.']);
  expect(chunks("It's a cat.")).toEqual(["It's", 'a cat.']);
  expect(chunks('I play the piano every day.')).toEqual(['i', 'play', 'the piano', 'every', 'day.']);
  expect(chunks('banana')).toEqual(['banana']);
});
test('復習は、復習日が来たものを古い順に1つずつ。今日確かめたもの・ほかの教科・練習だけのものは出さない', () => {
  const today = localDate(), m = (conceptId, skill, dueDate, x = {}) => ({subjectId: 's', conceptId, skill, dueDate, lastGradedDate: addDays(today, -5), ...x});
  const q = (questionId, conceptId, skill, x = {options: []}) => ({questionId, conceptId, skill, ...x});
  const items = [q('a1', 'a', 'spell'), q('a2', 'a', 'spell'), q('al', 'a', 'listen'), q('b1', 'b', 'spell'), q('c1', 'c', 'spell'), q('d1', 'd', 'look', {})];
  const ids = (ms, n, asked) => pickReview(items, 's', ms, n, asked).map(x => x.questionId);
  expect(ids([m('b', 'spell', today), m('c', 'spell', addDays(today, 1)), m('d', 'look', today)])).toEqual(['b1']);
  expect(ids([m('b', 'spell', addDays(today, -1), {lastGradedDate: today}), m('c', 'spell', today, {subjectId: 'x'})])).toEqual([]);
  expect(ids([m('b', 'spell', today), m('c', 'spell', addDays(today, -3))], 1)).toEqual(['c1']);
  for (let i = 0; i < 20; i++) {
    expect(ids([m('a', 'spell', today)], 5, new Map([[masteryKey({subjectId: 's', conceptId: 'a', skill: 'spell'}), 'a1']]))).toEqual(['a2']); // 前とちがう問題を先に
    const list = pickReview(items, 's', [m('a', 'spell', addDays(today, -2)), m('a', 'listen', addDays(today, -1)), m('b', 'spell', today)]);
    expect(list.map(x => x.conceptId)).toEqual(['a', 'b', 'a']); // 同じことばは続けない
  }
});
test('聞き取りの選択肢は4つ。正解が必ず入り、同じ仲間を先に使う', () => {
  const options = [...['a1', 'a2', 'a3'].map(x => ({optionId: x, theme: 'A'})), ...['b1', 'b2', 'b3', 'b4', 'b5'].map(x => ({optionId: x, theme: 'B'}))];
  for (let i = 0; i < 30; i++) {
    const a = choose({pick: true, options, acceptedAnswers: ['a2']}).map(o => o.optionId), b = choose({pick: true, options, acceptedAnswers: ['b1']}).map(o => o.optionId);
    expect(new Set(a).size).toBe(4); expect(a).toEqual(expect.arrayContaining(['a1', 'a2', 'a3'])); expect(b).toContain('b1'); expect(b.every(x => x[0] === 'b')).toBe(true);
  }
  expect(choose({options: options.slice(0, 3), acceptedAnswers: ['a1']})).toHaveLength(3);
});
