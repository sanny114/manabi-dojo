// 計算だけの部分（習熟度のルール・教材チェック）
import {test, expect} from '@playwright/test';
import {applyAttempt, rebuild, progress} from '../js/core/mastery.js';
import {addDays} from '../js/core/util.js';
import {checkSubject} from '../tools/check-content.mjs';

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
