// 教科のトップ（学年と単元をえらぶ）と、単元のトップ（モードをえらぶ）。どの教科も同じ画面を使う
import {esc} from '../../core/util.js';
import {current} from '../../core/profiles.js';
import {getMastery} from '../../core/records.js';
import {progress} from '../../core/mastery.js';
import {loadSubject} from '../../subjects/index.js';
import {go} from '../router.js';

const progressText = p => p.total ? `練習中 ${p.learning}・できてきた ${p.better}・定着 ${p.solid}（ぜんぶで ${p.total}）` : '';
const notFound = el => { el.innerHTML = '<section class="card center"><h2>ここは まだ準備中だよ</h2><button class="btn">ホームへ</button></section>'; el.querySelector('button').onclick = () => go('#/'); };

export async function subjectScreen(el, subjectId, gradeText) {
  const kid = current(), subject = kid && await loadSubject(subjectId), grade = Number(gradeText);
  if (!kid) return go('#/', {replace: true});
  if (!subject || ![1, 2, 3, 4, 5, 6].includes(grade)) return notFound(el);
  const [units, mastery] = await Promise.all([subject.listUnits(grade), getMastery(kid.profileId)]);
  el.innerHTML = `<nav><button class="btn s" id="back">← ホーム</button></nav><h2>${esc(subject.title)}</h2>
    <div class="grades" role="group" aria-label="学年">${[1, 2, 3, 4, 5, 6].map(g => `<button data-g="${g}" aria-pressed="${g === grade}">${g}年</button>`).join('')}</div>
    <div class="units">${units.map(u => {
      const open = u.status === 'open', inner = `<b>${esc(u.title)}</b><small>${esc(u.objective)}</small><small class="state">${open ? progressText(progress(subjectId, u.targets, mastery)) : '準備中'}</small>`;
      return open ? `<button class="unit" data-u="${esc(u.unitId)}" style="--tint:${subject.tint}">${inner}</button>` : `<div class="unit coming">${inner}</div>`;
    }).join('') || '<div class="unit coming"><b>この学年は 準備中だよ</b></div>'}</div>`;
  el.querySelector('#back').onclick = () => go('#/');
  el.querySelector('.grades').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) go(`#/s/${subjectId}/${b.dataset.g}`, {replace: true}); });
  el.querySelector('.units').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (b) go(`#/u/${subjectId}/${b.dataset.u}`); });
}

export async function unitScreen(el, subjectId, unitId) {
  const kid = current(), subject = kid && await loadSubject(subjectId);
  if (!kid) return go('#/', {replace: true});
  const unit = subject && await subject.getUnit(unitId);
  if (!unit || unit.status !== 'open') return notFound(el);
  const p = progress(subjectId, unit.targets, await getMastery(kid.profileId));
  // モードの説明の代わりに出すひとこと（きょうの復習の数など）。作れなくても画面は出す
  const notes = await subject.tileNotes?.({subjectId, unit, profileId: kid.profileId}).catch(e => { console.error(e); }) || {};
  el.innerHTML = `<nav><button class="btn s" id="back">← ${unit.grade}年の単元</button></nav><h2>${esc(unit.title)}</h2><p>${esc(unit.objective)}</p><p class="state">${progressText(p)}</p>
    <section class="tiles">${Object.entries(subject.modes).map(([id, m]) => {
      const why = !unit.modeIds.includes(id) ? 'この単元には ありません' : m.status !== 'open' ? '準備中' : '';
      const inner = `<span class="ic" aria-hidden="true">${esc(m.icon)}</span><b>${esc(m.title)}</b><small>${why || esc(notes[id] || m.desc)}</small>`;
      return why ? `<div class="tile coming" data-mode="${id}">${inner}</div>` : `<button class="tile" data-mode="${id}" style="--tint:${subject.tint}">${inner}</button>`;
    }).join('')}</section>`;
  el.querySelector('#back').onclick = () => go(`#/s/${subjectId}/${unit.grade}`);
  el.querySelector('.tiles').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(`#/play/${subjectId}/${unitId}/${b.dataset.mode}`); });
}
export {notFound};
