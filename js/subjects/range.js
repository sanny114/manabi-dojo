// 出すはんい（学年・単元をいくつでも選べる教科。登録表で direct のもの）。子どもごとに、この端末に覚える
import {getMeta, setMeta} from '../core/db.js';
import {bundle} from './catalog.js';

// 選んだ単元だけを1つにまとめたもの（unitId は range）。まだ選んでいなければ、その子の学年の全部（問題がない学年なら、公開中の全部）。
// 全部を選んだときは「選んでいない」のと同じに覚えるので、あとから足した単元も自動で入る
export async function rangeUnit(subject, subjectId, kid) {
  const open = await subject.openUnits(), ids = (await getMeta('range'))?.[kid.profileId]?.[subjectId] || [];
  const mine = open.filter(u => ids.includes(u.unitId));
  return bundle('range', 'はんい', mine.length ? mine : standard(open, kid));
}
const standard = (open, kid) => { const own = open.filter(u => u.grade === kid.grade); return own.length ? own : open; };
export async function saveRange(subject, subjectId, kid, ids) {
  const base = standard(await subject.openUnits(), kid), all = (await getMeta('range')) || {};
  const same = base.length === ids.length && base.every(u => ids.includes(u.unitId));
  await setMeta('range', {...all, [kid.profileId]: {...all[kid.profileId], [subjectId]: same ? [] : ids}});
}
export const rangeLabel = unit => {
  const grades = [...new Set(unit.parts.map(u => u.grade))];
  return `${grades.join('・')}年生（${unit.parts.length}単元）`;
};

// 「もう1周する」を押したしるし：{n: 何回ずつ解いたあとの周か, units: そのときの単元}。はんいに新しい単元が入ったら、しるしは使わない
const lapKey = (kid, subjectId, modeId) => `${kid.profileId}/${subjectId}/${modeId}`;
export async function lapOf(kid, subjectId, modeId, unit) {
  const x = (await getMeta('laps'))?.[lapKey(kid, subjectId, modeId)];
  return x && unit.parts.every(u => x.units.includes(u.unitId)) ? x.n : 0;
}
export async function startLap(kid, subjectId, modeId, unit, n) {
  await setMeta('laps', {...(await getMeta('laps')), [lapKey(kid, subjectId, modeId)]: {n, units: unit.parts.map(u => u.unitId)}});
}
