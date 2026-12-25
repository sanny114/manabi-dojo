// 単語図鑑：1回でも学習で出会ったことばを、絵・音・例文つきでながめる。見るだけなので、記録は付けない
import {esc} from '../../core/util.js';
import {attemptsOf, getMastery} from '../../core/records.js';
import {stop} from '../../core/speech.js';
import {go} from '../../app/router.js';
import {dialog} from '../../app/ui.js';
import {listen} from '../listen.js';
import {picHTML, wirePic} from '../pic.js';

const SKILL = {listen: '聞き取り', spell: 'スペル'};
const level = m => !m ? 'まだ' : m.stage >= 3 ? '定着' : m.stage === 2 ? 'できてきた' : '練習中';
export async function found(words, {profileId, subjectId}) {
  const met = new Set((await attemptsOf(profileId, subjectId)).map(a => a.conceptId));
  return words.filter(w => met.has(w.conceptId));
}

export async function collectionScreen(el, {subject, subjectId, unit, profileId}) {
  const words = await subject.getWords(unit), [have, mastery] = await Promise.all([found(words, {profileId, subjectId}), getMastery(profileId)]);
  const skills = w => unit.targets.filter(t => t.conceptId === w.conceptId && SKILL[t.skill]).map(t => `${SKILL[t.skill]}：${level(mastery.find(m => m.subjectId === subjectId && m.conceptId === w.conceptId && m.skill === t.skill))}`);
  const themes = [...new Set(words.map(w => w.theme).filter(Boolean))];
  let theme = '';
  el.innerHTML = `<nav><button class="btn s" id="back">← ${esc(unit.title)}</button></nav><h2>単語図鑑</h2><p>見つけたことば <b>${have.length}</b> / ${words.length}</p>
    ${themes.length > 1 ? `<div class="row themes" role="group" aria-label="なかま">${['', ...themes].map(t => `<button class="btn s" data-theme="${esc(t)}">${esc(t || 'ぜんぶ')}</button>`).join('')}</div>` : ''}<div class="zukan"></div>`;
  const draw = () => {
    el.querySelectorAll('[data-theme]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.theme === theme); });
    el.querySelector('.zukan').innerHTML = words.map((w, i) => theme && w.theme !== theme ? '' : have.includes(w)
      ? `<button data-w="${i}">${picHTML(w)}<b lang="en">${esc(w.en)}</b><span>${esc(w.ja)}</span>${skills(w).map(x => `<small>${x}</small>`).join('')}</button>`
      : '<div class="yet"><b aria-hidden="true">？</b><small>まだ 出会っていないよ</small></div>').join('');
    wirePic(el);
  };
  draw();
  el.querySelector('#back').onclick = () => go(`#/u/${subjectId}/${unit.unitId}`);
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-theme],[data-w]');
    if (!b) return;
    if ('theme' in b.dataset) { theme = b.dataset.theme; return draw(); }
    const w = words[b.dataset.w];
    await dialog(`${picHTML(w)}<p class="word" lang="en">${esc(w.en)}</p><p class="ask">${esc(w.ja)}</p><div data-a></div>
      ${w.ex ? `<div class="bubble"><p class="line" lang="en">${esc(w.ex)}</p><p>${esc(w.exJa)}</p><div data-b></div></div>` : ''}<p class="note">${skills(w).join('・')}</p><button class="btn" data-close="">とじる</button>`, d => {
      d.querySelector('[data-a]').replaceWith(listen(w.en));
      d.querySelector('[data-b]')?.replaceWith(listen(w.ex));
      wirePic(d);
    });
    stop();
  });
}
