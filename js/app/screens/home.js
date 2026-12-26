import {esc} from '../../core/util.js';
import {current} from '../../core/profiles.js';
import {summary, stamps} from '../../core/records.js';
import {getMeta} from '../../core/db.js';
import {SUBJECTS} from '../../subjects/index.js';
import {go} from '../router.js';
import {drawWho, whoScreen} from './profiles.js';

export async function homeScreen(el) {
  const p = current();
  if (!p) return whoScreen(el);
  drawWho();
  const [s, st, showTest, showKanji] = await Promise.all([summary(p.profileId), stamps(p.profileId), getMeta('showTest'), getMeta('showKanji')]);
  const card = x => {
    if (x.href && showKanji !== false) return `<button class="tile" data-href="${x.href}" data-subject="${x.id}" style="--tint:${x.tint}"><span class="ic" aria-hidden="true">${esc(x.icon)}</span><b>${esc(x.title)}</b><small>${esc(x.hrefNote)}</small></button>`;
    const inner = `<span class="ic" aria-hidden="true">${esc(x.icon)}</span><b>${esc(x.title)}</b><small>${x.status === 'coming' ? '準備中' : esc(x.note)}</small>`;
    return x.status === 'open' || x.status === 'test'
      ? `<button class="tile" data-go="${x.id}" style="--tint:${x.tint}">${inner}</button>`
      : `<div class="tile ${x.status}" data-subject="${x.id}" style="--tint:${x.tint}">${inner}</div>`;
  };
  el.innerHTML = `<section class="card hero" style="--kc:${p.color}"><h2>${esc(p.displayName)}さん、きょうは なにをやる？</h2>
    <dl class="stats"><div><dt>べんきょうした日</dt><dd id="stDays">${s.days}</dd></div><div><dt>こたえた問題</dt><dd id="stAnswered">${s.answered}</dd></div><div><dt>正解</dt><dd id="stCorrect">${s.correct}</dd></div><div><dt>スタンプ</dt><dd id="stStamps">${st.length}</dd></div></dl></section>
    <section class="tiles">${SUBJECTS.filter(x => x.status !== 'test' || showTest).map(card).join('')}</section>
    <p class="center"><button class="link" id="parentBtn">保護者メニュー</button></p>`;
  el.querySelector('.tiles').addEventListener('click', e => { const h = e.target.closest('[data-href]'); if (h) { location.href = h.dataset.href; return; } const b = e.target.closest('[data-go]'); if (b) go(`#/s/${b.dataset.go}/${p.grade}`); });
  el.querySelector('#parentBtn').onclick = () => go('#/parent');
}
