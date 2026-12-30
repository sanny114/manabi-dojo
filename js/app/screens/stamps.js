// スタンプのカレンダー：いつスタンプをもらって、何の教科をやったか
import {esc, localDate} from '../../core/util.js';
import {current} from '../../core/profiles.js';
import {allStamps, studyDays} from '../../core/records.js';
import {SUBJECTS, loadSubject} from '../../subjects/index.js';
import {go} from '../router.js';
import {mark, monthDates, moveMonth, monthName, dayName, monthBar, calendar} from '../calendar.js';

export async function stampsScreen(el) {
  const p = current();
  if (!p) return go('#/', {replace: true});
  const [all, days] = await Promise.all([allStamps(p), studyDays(p)]);
  const got = new Set(all.map(s => s.date)), today = localDate(), last = today.slice(0, 7), first = all.length && all[0].date.slice(0, 7) < last ? all[0].date.slice(0, 7) : last;
  const subjectsOf = date => SUBJECTS.filter(s => days.get(date)?.has(s.id)); // 登録表の順に並べる
  let month = last, picked = got.has(today) ? today : null;
  el.innerHTML = '<nav><button class="btn s" id="back">← ホーム</button></nav><section class="card calbox"></section><section class="card day" aria-live="polite"></section>';
  const box = el.querySelector('.calbox'), detail = el.querySelector('.day');

  const draw = () => {
    box.innerHTML = `${monthBar(monthName(month, today), month > first, month < last)}
      <p class="center">この月の スタンプ <b id="monthCount">${monthDates(month).filter(d => got.has(d)).length}こ</b><br><span class="note">ぜんぶで ${all.length}こ</span></p>
      ${calendar({month, today, picked, has: d => got.has(d), subjectsOf})}`;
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
    detail.innerHTML = `<h3>${dayName(date)}</h3><ul>${rows.join('')}</ul>`;
  };
  box.addEventListener('click', e => {
    const move = e.target.closest('[data-move]'), day = e.target.closest('[data-date]');
    if (move) {
      month = moveMonth(month, Number(move.dataset.move)); picked = null;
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
