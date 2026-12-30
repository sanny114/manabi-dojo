// スタンプのカレンダー：いつスタンプをもらって、何の教科をやったか
import {esc, localDate} from '../../core/util.js';
import {current} from '../../core/profiles.js';
import {allStamps, studyDays} from '../../core/records.js';
import {SUBJECTS, loadSubject} from '../../subjects/index.js';
import {go} from '../router.js';

const WEEK = '日月火水木金土';
const MARKS = 2; // 1マスに並べる印の数。これより多い日は、1つと「+残りの数」にする
const mark = s => `<i class="mark" style="--mc:${s.color}">${esc(s.mark)}</i>`;

export async function stampsScreen(el) {
  const p = current();
  if (!p) return go('#/', {replace: true});
  const [all, days] = await Promise.all([allStamps(p), studyDays(p)]);
  const got = new Set(all.map(s => s.date)), today = localDate(), last = today.slice(0, 7), first = all.length && all[0].date.slice(0, 7) < last ? all[0].date.slice(0, 7) : last;
  const subjectsOf = date => SUBJECTS.filter(s => days.get(date)?.has(s.id)); // 登録表の順に並べる
  let month = last, picked = got.has(today) ? today : null;
  el.innerHTML = '<nav><button class="btn s" id="back">← ホーム</button></nav><section class="card calbox"></section><section class="card day" aria-live="polite"></section>';
  const box = el.querySelector('.calbox'), detail = el.querySelector('.day');

  const cell = date => {
    const d = Number(date.slice(8)), cls = `${date === today ? ' td' : ''}${date > today ? ' fu' : ''}`;
    if (!got.has(date)) return `<div class="d${cls}"><span>${d}</span></div>`;
    const subs = subjectsOf(date), show = subs.length > MARKS ? subs.slice(0, 1) : subs;
    return `<button class="d on${cls}" data-date="${date}" aria-pressed="${date === picked}" aria-label="${d}日 スタンプあり${subs.length ? `・${subs.map(s => esc(s.title)).join('・')}` : ''}"><span>${d}</span><em>★</em><u>${show.map(mark).join('')}${subs.length > show.length ? `<b>+${subs.length - show.length}</b>` : ''}</u></button>`;
  };
  const draw = () => {
    const [y, m] = month.split('-').map(Number), dates = Array.from({length: new Date(y, m, 0).getDate()}, (_, i) => localDate(new Date(y, m - 1, i + 1)));
    box.innerHTML = `<div class="mon"><button class="btn s" data-move="-1" aria-label="前の月" ${month <= first ? 'disabled' : ''}>‹</button><h2>${y === Number(today.slice(0, 4)) ? '' : `${y}年 `}${m}月</h2><button class="btn s" data-move="1" aria-label="次の月" ${month >= last ? 'disabled' : ''}>›</button></div>
      <p class="center">この月の スタンプ <b id="monthCount">${dates.filter(d => got.has(d)).length}こ</b><br><span class="note">ぜんぶで ${all.length}こ</span></p>
      <div class="cal">${[...WEEK].map(w => `<b>${w}</b>`).join('')}${'<s></s>'.repeat(new Date(y, m - 1, 1).getDay())}${dates.map(cell).join('')}</div>`;
  };
  const tell = async () => {
    const date = picked;
    if (!date) { detail.innerHTML = `<p>${all.length ? '★の日を おすと、その日に やったことが 出るよ。' : 'どの教科でも、1問 こたえると スタンプが もらえるよ。'}</p>`; return; }
    const rows = await Promise.all(subjectsOf(date).map(async s => {
      const modes = (await loadSubject(s.id).catch(e => { console.error(e); return null; }))?.modes || {}; // 読めなくても、教科の名前は出す
      const names = Object.keys(modes).filter(id => days.get(date).get(s.id).has(id)).map(id => modes[id].title);
      return `<li>${mark(s)}<span><b>${esc(s.title)}</b>を やったよ${names.length ? `<small>${esc(names.join('・'))}</small>` : ''}</span></li>`;
    }));
    if (date !== picked) return; // 読みこみ中に、別の日を押した
    const [y, m, d] = date.split('-').map(Number);
    detail.innerHTML = `<h3>${m}月${d}日（${WEEK[new Date(y, m - 1, d).getDay()]}）</h3><ul>${rows.join('')}</ul>`;
  };
  box.addEventListener('click', e => {
    const move = e.target.closest('[data-move]'), day = e.target.closest('[data-date]');
    if (move) {
      const [y, m] = month.split('-').map(Number);
      month = localDate(new Date(y, m - 1 + Number(move.dataset.move), 1)).slice(0, 7); picked = null;
      draw(); tell();
      (box.querySelector(`[data-move="${move.dataset.move}"]:enabled`) || box.querySelector('[data-move]:enabled'))?.focus({preventScroll: true});
    } else if (day) {
      picked = day.dataset.date;
      for (const b of box.querySelectorAll('[data-date]')) b.setAttribute('aria-pressed', b === day);
      tell().then(() => detail.scrollIntoView({block: 'nearest'}));
    }
  });
  el.querySelector('#back').onclick = () => go('#/');
  draw(); await tell();
}
