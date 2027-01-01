// 教科のトップと、単元のトップ。どの教科も同じ画面を使う。
// 教科のトップは2通り：すぐモードが並ぶ（direct。学年と単元は「出すはんい」で選ぶ）か、先に単元をえらぶか（js/subjects/index.js で決める）
import {esc} from '../../core/util.js';
import {current} from '../../core/profiles.js';
import {getMastery} from '../../core/records.js';
import {progress} from '../../core/mastery.js';
import {loadSubject} from '../../subjects/index.js';
import {rangeUnit, saveRange, rangeLabel} from '../../subjects/range.js';
import {go} from '../router.js';
import {toast, busy, saveError} from '../ui.js';

const GRADES = [1, 2, 3, 4, 5, 6];
const progressText = p => p.total ? `練習中 ${p.learning}・できてきた ${p.better}・定着 ${p.solid}（ぜんぶで ${p.total}）` : '';
const notFound = el => { el.innerHTML = '<section class="card center"><h2>ここは まだ準備中だよ</h2><button class="btn">ホームへ</button></section>'; el.querySelector('button').onclick = () => go('#/'); };

// モードのボタン。unit：1つの単元か、出すはんい（parts のあるもの）。all：公開中の全部（復習の数を出すため）
async function modeTiles(el, {subject, subjectId, unit, all, profileId}) {
  // モードの説明の代わりに出すひとこと（きょうの復習の数など）。作れなくても画面は出す
  const notes = await subject.tileNotes?.({subjectId, unit, all, profileId}).catch(e => { console.error(e); }) || {};
  el.innerHTML = Object.entries(subject.modes).map(([id, m]) => {
    const why = !unit.modeIds.includes(id) ? (unit.parts ? 'いまの はんいには ありません' : 'この単元には ありません') : m.status !== 'open' ? '準備中' : '';
    const inner = `<span class="ic" aria-hidden="true">${m.iconHTML || esc(m.icon)}</span><b>${esc(m.title)}</b><small>${why || esc(notes[id] || m.desc)}</small>`;
    return why ? `<div class="tile coming" data-mode="${id}">${inner}</div>` : `<button class="tile" data-mode="${id}" style="--tint:${subject.tint}">${inner}</button>`;
  }).join('');
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(`#/play/${subjectId}/${unit.unitId}/${b.dataset.mode}`); });
}

export async function subjectScreen(el, subjectId, gradeText) {
  const kid = current(), subject = kid && await loadSubject(subjectId), grade = Number(gradeText);
  if (!kid) return go('#/', {replace: true});
  if (!subject || !GRADES.includes(grade)) return notFound(el);
  if (!subject.direct) return unitsScreen(el, subjectId, gradeText);
  const [unit, all, mastery] = await Promise.all([rangeUnit(subject, subjectId, kid), subject.getUnit('all'), getMastery(kid.profileId)]);
  if (!unit) return notFound(el);
  el.innerHTML = `<nav><button class="btn s" id="back">← ホーム</button></nav>
    <h2>${esc(subject.title)}</h2><p><button class="btn s" id="range">出すはんい：<b>${rangeLabel(unit)}</b> ▾</button></p>
    <p class="state">${progressText(progress(subjectId, unit.targets, mastery))}</p><section class="tiles"></section>`;
  await modeTiles(el.querySelector('.tiles'), {subject, subjectId, unit, all, profileId: kid.profileId});
  el.querySelector('#back').onclick = () => go('#/');
  el.querySelector('#range').onclick = () => go(`#/range/${subjectId}`);
}

// 出すはんい：学年も単元も、いくつでも選べる。学年を押すと、その学年の単元をまとめて入れる／外す
export async function rangeScreen(el, subjectId) {
  const kid = current(), subject = kid && await loadSubject(subjectId);
  if (!kid) return go('#/', {replace: true});
  if (!subject?.direct) return notFound(el);
  const [open, now, mastery] = await Promise.all([subject.openUnits(), rangeUnit(subject, subjectId, kid), getMastery(kid.profileId)]);
  const on = new Set(now?.parts.map(u => u.unitId)), of = g => open.filter(u => u.grade === g), menu = `#/s/${subjectId}/${kid.grade}`;
  el.innerHTML = `<nav><button class="btn s" id="back">← ${esc(subject.title)}のメニュー</button></nav><h2>出すはんいを えらぶ</h2><p>${esc(subject.rangeText || 'いくつでも えらべるよ。えらんだ中から、まだ といていない問題が出るよ。')}</p>
    <div class="grades" role="group" aria-label="学年">${GRADES.map(g => `<button data-g="${g}"${of(g).length ? '' : ' disabled'}>${g}年${of(g).length ? '' : '<small>準備中</small>'}</button>`).join('')}</div>
    ${GRADES.filter(g => of(g).length).map(g => `<h3>${g}年生の単元</h3><div class="units pickable">${of(g).map(u => `<button class="unit" data-u="${esc(u.unitId)}" style="--tint:${subject.tint}"><b>${esc(u.title)}</b><small>${esc(u.objective)}</small><small class="state">${progressText(progress(subjectId, u.targets, mastery))}</small></button>`).join('')}</div>`).join('')}
    <div class="center rangeok"><p class="msg ng" role="alert"></p><button class="btn" id="rangeOk">これにする</button></div>`;
  const msg = el.querySelector('.msg');
  const draw = () => {
    for (const b of el.querySelectorAll('[data-u]')) b.setAttribute('aria-pressed', on.has(b.dataset.u));
    for (const b of el.querySelectorAll('[data-g]:enabled')) { const us = of(Number(b.dataset.g)), n = us.filter(u => on.has(u.unitId)).length; b.setAttribute('aria-pressed', n === us.length ? 'true' : n ? 'mixed' : 'false'); }
    msg.textContent = '';
  };
  draw();
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-u],[data-g]');
    if (!b) return;
    if (b.dataset.u) on.has(b.dataset.u) ? on.delete(b.dataset.u) : on.add(b.dataset.u);
    else { const us = of(Number(b.dataset.g)), full = us.every(u => on.has(u.unitId)); for (const u of us) full ? on.delete(u.unitId) : on.add(u.unitId); }
    draw();
  });
  el.querySelector('#back').onclick = () => go(menu);
  const ok = el.querySelector('#rangeOk');
  ok.onclick = () => busy(ok, async () => {
    if (!on.size) { msg.textContent = '1つは えらんでね'; return; }
    try { await saveRange(subject, subjectId, kid, [...on]); } catch (e) { msg.textContent = saveError(e); return; }
    toast('はんいを きめたよ'); go(menu);
  });
}

export async function unitsScreen(el, subjectId, gradeText) {
  const kid = current(), subject = kid && await loadSubject(subjectId), grade = Number(gradeText);
  if (!kid) return go('#/', {replace: true});
  if (!subject || !GRADES.includes(grade)) return notFound(el);
  if (subject.direct) return go(`#/range/${subjectId}`, {replace: true}); // 単元は「出すはんい」で選ぶ
  const [units, mastery] = await Promise.all([subject.listUnits(grade), getMastery(kid.profileId)]);
  el.innerHTML = `<nav><button class="btn s" id="back">← ホーム</button></nav><h2>${esc(subject.title)}</h2>
    <div class="grades" role="group" aria-label="学年">${GRADES.map(g => `<button data-g="${g}" aria-pressed="${g === grade}">${g}年</button>`).join('')}</div>
    <div class="units">${units.map(u => {
      const open = u.status === 'open', inner = `<b>${esc(u.title)}</b><small>${esc(u.objective)}</small><small class="state">${open ? progressText(progress(subjectId, u.targets, mastery)) : '準備中'}</small>`;
      return open ? `<button class="unit" data-u="${esc(u.unitId)}" style="--tint:${subject.tint}">${inner}</button>` : `<div class="unit coming">${inner}</div>`;
    }).join('') || '<div class="unit coming"><b>この学年は 準備中だよ</b></div>'}</div>`;
  el.querySelector('#back').onclick = () => go('#/');
  el.querySelector('.grades').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) go(`#/units/${subjectId}/${b.dataset.g}`, {replace: true}); });
  el.querySelector('.units').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (b) go(`#/u/${subjectId}/${b.dataset.u}`); });
}

export async function unitScreen(el, subjectId, unitId) {
  const kid = current(), subject = kid && await loadSubject(subjectId);
  if (!kid) return go('#/', {replace: true});
  const unit = subject && await subject.getUnit(unitId);
  if (!unit || unit.parts || unit.status !== 'open') return notFound(el);
  if (subject.direct) return go(`#/s/${subjectId}/${kid.grade}`, {replace: true});
  const p = progress(subjectId, unit.targets, await getMastery(kid.profileId));
  el.innerHTML = `<nav><button class="btn s" id="back">← ${unit.grade}年の単元</button></nav><h2>${esc(unit.title)}</h2><p>${esc(unit.objective)}</p><p class="state">${progressText(p)}</p><section class="tiles"></section>`;
  await modeTiles(el.querySelector('.tiles'), {subject, subjectId, unit, profileId: kid.profileId});
  el.querySelector('#back').onclick = () => go(`#/units/${subjectId}/${unit.grade}`);
}
export {notFound};
