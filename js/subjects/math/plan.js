// 算数の「1周」と、出す型のえらび方。計算の問題は数字を変えていくらでも作れるので、1問ずつではなく型（conceptId × skill）で数える
import {isGraded, masteryKey, pickReview} from '../../core/mastery.js';
import {shuffle} from '../../core/util.js';

const typeKey = x => `${x.conceptId}\n${x.skill}`;

// 1周：1つの単元の型を、全部1回ずつ正解すること。単元ごとに数えるので、単元を足しても前の周の数は変わらない。復習での正解も数え、やり直しの正解は数えない。
// 記録から毎回数えるので、どの端末でも同じ数になる
//   types：その単元の型、attempts：回答（古い順）。返すもの：{n: 終わった周の数, clear: この周で正解した型（Set）, ended: 周が終わった学習（sessionId）}
export function laps(types, attempts) {
  const all = new Set(types.map(typeKey)), ended = [];
  let clear = new Set();
  for (const a of attempts) {
    if (!isGraded(a) || a.result !== 'correct' || !all.has(typeKey(a))) continue;
    clear.add(typeKey(a));
    if (clear.size === all.size) { ended.push(a.sessionId); clear = new Set(); }
  }
  return {n: ended.length, clear, ended};
}

// いま進める単元：終わった周がいちばん少ない単元の中で、やりかけの単元 → 並び順。units：[{unit, types}]（はんいの並び順）。返すものには、その単元の周（lap）も付ける
export function currentUnit(units, attempts) {
  const list = units.map(u => ({...u, lap: laps(u.types, attempts)})), min = Math.min(...list.map(u => u.lap.n)), rest = list.filter(u => u.lap.n === min);
  return rest.find(u => u.lap.clear.size) || rest[0];
}

// 1つの単元の中で出す型：復習日が来た型 → この周でまだ正解していない型（並び順） → 苦手な型（最後にまちがえた型、段階の低い型の順）
export function pickTypes(types, subjectId, mastery, attempts, n) {
  const {clear} = laps(types, attempts), stage = new Map(mastery.map(m => [masteryKey(m), m.stage]));
  const last = new Map(attempts.filter(isGraded).map(a => [typeKey(a), a.result]));
  const rank = q => (last.get(typeKey(q)) === 'incorrect' ? 0 : 10) + (stage.get(masteryKey({...q, subjectId})) || 0);
  return [...new Set([...pickReview(types, subjectId, mastery), ...types.filter(q => !clear.has(typeKey(q))), ...shuffle(types).sort((a, b) => rank(a) - rank(b))])].slice(0, n);
}
