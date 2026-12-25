// 教科のトップと、単元のトップ。どの教科も同じ画面を使う。
// 教科のトップは2通り：すぐモードが並ぶ（direct）か、先に単元をえらぶか（js/subjects/index.js で決める）
import {esc} from '../../core/util.js';
import {current} from '../../core/profiles.js';
import {getMastery} from '../../core/records.js';
import {progress} from '../../core/mastery.js';
import {loadSubject} from '../../subjects/index.js';
import {go} from '../router.js';

const GRADES = [1, 2, 3, 4, 5, 6];
const progressText = p => p.total ? `練習中 ${p.learning}・できてきた ${p.better}・定着 ${p.solid}（ぜんぶで ${p.total}）` : '';
const notFound = el => { el.innerHTML = '<section class="card center"><h2>ここは まだ準備中だよ</h2><button class="btn">ホームへ</button></section>'; el.querySelector('button').onclick = () => go('#/'); };

// モードのボタン。unit：1つの単元か、学年ぜんぶ（parts のあるもの）
async function modeTiles(el, {subject, subjectId, unit, profileId}) {
  // モードの説明の代わりに出すひとこと（きょうの復習の数など）。作れなくても画面は出す
  const notes = await subject.tileNotes?.({subjectId, unit, profileId}).catch(e => { console.error(e); }) || {};
  el.innerHTML = Object.entries(subject.modes).map(([id, m]) => {
    const why = !unit.modeIds.includes(id) && !unit.parts ? 'この単元には ありません' : m.status !== 'open' || !unit.modeIds.includes(id) ? '準備中' : '';
    const inner = `<span class="ic" aria-hidden="true">${esc(m.icon)}</span><b>${esc(m.title)}</b><small>${why || esc(notes[id] || m.desc)}</small>`;
    return why ? `<div class="tile coming" data-mode="${id}">${inner}</div>` : `<button class="tile" data-mode="${id}" style="--tint:${subject.tint}">${inner}</button>`;
  }).join('');
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(`#/play/${subjectId}/${unit.unitId}/${b.dataset.mode}`); });
}

export async function subjectScreen(el, subjectId, gradeText) {
  const kid = current(), subject = kid && await loadSubject(subjectId), grade = Number(gradeText);
  if (!kid) return go('#/', {replace: true});
  if (!subject || !GRADES.includes(grade)) return notFound(el);
  if (!subject.direct) return unitsScreen(el, subjectId, gradeText);
  const unit = await subject.getUnit(`g${grade}`); // その学年の、公開中の単元ぜんぶ
  el.innerHTML = `<nav><button class="btn s" id="back">← ホーム</button></nav>
    <div class="shead"><h2>${esc(subject.title)}</h2><select id="grade" aria-label="学年">${GRADES.map(g => `<option value="${g}"${g === grade ? ' selected' : ''}>${g}年生</option>`).join('')}</select></div>
    ${unit ? `<p class="state">${progressText(progress(subjectId, unit.targets, await getMastery(kid.profileId)))}</p><section class="tiles"></section>` : '<section class="card center"><p>この学年は まだ準備中だよ</p></section>'}
    <p class="center"><button class="link" id="toUnits">単元をえらぶ</button></p>`;
  if (unit) await modeTiles(el.querySelector('.tiles'), {subject, subjectId, unit, profileId: kid.profileId});
  el.querySelector('#back').onclick = () => go('#/');
  el.querySelector('#toUnits').onclick = () => go(`#/units/${subjectId}/${grade}`);
  el.querySelector('#grade').onchange = e => go(`#/s/${subjectId}/${e.target.value}`, {replace: true});
}

export async function unitsScreen(el, subjectId, gradeText) {
  const kid = current(), subject = kid && await loadSubject(subjectId), grade = Number(gradeText);
  if (!kid) return go('#/', {replace: true});
  if (!subject || !GRADES.includes(grade)) return notFound(el);
  const [units, mastery] = await Promise.all([subject.listUnits(grade), getMastery(kid.profileId)]);
  el.innerHTML = `<nav><button class="btn s" id="back">← ${subject.direct ? `${esc(subject.title)}のメニュー` : 'ホーム'}</button></nav><h2>${subject.direct ? '単元をえらぶ' : esc(subject.title)}</h2>
    <div class="grades" role="group" aria-label="学年">${GRADES.map(g => `<button data-g="${g}" aria-pressed="${g === grade}">${g}年</button>`).join('')}</div>
    <div class="units">${units.map(u => {
      const open = u.status === 'open', inner = `<b>${esc(u.title)}</b><small>${esc(u.objective)}</small><small class="state">${open ? progressText(progress(subjectId, u.targets, mastery)) : '準備中'}</small>`;
      return open ? `<button class="unit" data-u="${esc(u.unitId)}" style="--tint:${subject.tint}">${inner}</button>` : `<div class="unit coming">${inner}</div>`;
    }).join('') || '<div class="unit coming"><b>この学年は 準備中だよ</b></div>'}</div>`;
  el.querySelector('#back').onclick = () => go(subject.direct ? `#/s/${subjectId}/${grade}` : '#/');
  el.querySelector('.grades').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) go(`#/units/${subjectId}/${b.dataset.g}`, {replace: true}); });
  el.querySelector('.units').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (b) go(`#/u/${subjectId}/${b.dataset.u}`); });
}

export async function unitScreen(el, subjectId, unitId) {
  const kid = current(), subject = kid && await loadSubject(subjectId);
  if (!kid) return go('#/', {replace: true});
  const unit = subject && await subject.getUnit(unitId);
  if (!unit || unit.parts || unit.status !== 'open') return notFound(el);
  const p = progress(subjectId, unit.targets, await getMastery(kid.profileId));
  el.innerHTML = `<nav><button class="btn s" id="back">← ${unit.grade}年の単元</button></nav><h2>${esc(unit.title)}</h2><p>${esc(unit.objective)}</p><p class="state">${progressText(p)}</p><section class="tiles"></section>`;
  await modeTiles(el.querySelector('.tiles'), {subject, subjectId, unit, profileId: kid.profileId});
  el.querySelector('#back').onclick = () => go(`#/units/${subjectId}/${unit.grade}`);
}
export {notFound};
