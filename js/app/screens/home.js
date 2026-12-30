import {esc} from '../../core/util.js';
import {current} from '../../core/profiles.js';
import {totals, allStamps} from '../../core/records.js';
import {getMeta} from '../../core/db.js';
import {SUBJECTS} from '../../subjects/index.js';
import {go} from '../router.js';
import {drawWho, whoScreen} from './profiles.js';
import {nakama} from '../../core/nakama.js';
import {localDate} from '../../core/util.js';
import {CH} from '../../../kanji/js/characters.js';
import {face} from './nakama.js';

export async function homeScreen(el) {
  const p = current();
  if (!p) return whoScreen(el);
  drawWho();
  const [s, st, showTest, showKanji, {friends, order, last}] = await Promise.all([totals(p), allStamps(p), getMeta('showTest'), getMeta('showKanji'), nakama(p)]);
  // 吹き出し：きょう仲間がふえていたら、そのお知らせ。なければスタンプのこと
  const today = localDate(new Date()), joined = friends.filter(c => order.some(x => x.id === c.id && x.date === today));
  const say = joined.length ? `<b>なかまが ふえたよ！</b> ${joined.length > 1 ? joined.map(c => c.name).join('・') : `「${last.say}」`}` : st.at(-1)?.date === today ? 'きょうも よく がんばってるね！' : 'きょうの スタンプを もらおう！';
  const card = x => {
    if (x.href && showKanji !== false) return `<button class="tile" data-href="${x.href}" data-subject="${x.id}" style="--tint:${x.tint}"><span class="ic" aria-hidden="true">${esc(x.icon)}</span><b>${esc(x.title)}</b><small>${esc(x.hrefNote)}</small></button>`;
    const inner = `<span class="ic" aria-hidden="true">${esc(x.icon)}</span><b>${esc(x.title)}</b><small>${x.status === 'coming' ? '準備中' : esc(x.note)}</small>`;
    return x.status === 'open' || x.status === 'test'
      ? `<button class="tile" data-go="${x.id}" style="--tint:${x.tint}">${inner}</button>`
      : `<div class="tile ${x.status}" data-subject="${x.id}" style="--tint:${x.tint}">${inner}</div>`;
  };
  el.innerHTML = `<section class="card hero" style="--kc:${p.color}"><div class="mas"><button id="nakamaBtn">${face(last)}<b>${last.name}</b><small>なかま ${friends.length} / ${CH.length} ▸</small></button><div class="bubble"><h2>${esc(p.displayName)}さん、きょうは なにをやる？</h2><p>${say}</p></div></div>
    <dl class="stats"><div><dt>べんきょうした日</dt><dd id="stDays">${s.days}</dd></div><div><dt>こたえた問題</dt><dd id="stAnswered">${s.answered}</dd></div><div><dt>正解</dt><dd id="stCorrect">${s.correct}</dd></div><div><dt>スタンプ</dt><dd><button id="stampBtn" aria-label="スタンプ ${st.length}こ。カレンダーを見る"><span id="stStamps">${st.length}</span><small>カレンダー ▸</small></button></dd></div></dl></section>
    <section class="tiles">${SUBJECTS.filter(x => x.status !== 'test' || showTest).map(card).join('')}</section>
    <p class="center"><button class="link" id="parentBtn">保護者メニュー</button></p>`;
  el.querySelector('.tiles').addEventListener('click', e => { const h = e.target.closest('[data-href]'); if (h) { location.href = h.dataset.href; return; } const b = e.target.closest('[data-go]'); if (b) go(`#/s/${b.dataset.go}/${p.grade}`); });
  el.querySelector('#nakamaBtn').onclick = () => go('#/nakama');
  el.querySelector('#stampBtn').onclick = () => go('#/stamps');
  el.querySelector('#parentBtn').onclick = () => go('#/parent');
}
