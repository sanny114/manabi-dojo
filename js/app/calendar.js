// 月のカレンダーの部品（スタンプのカレンダーと、おうちの人のページで使う）。date は YYYY-MM-DD、month は YYYY-MM
import {esc, localDate} from '../core/util.js';

const WEEK = '日月火水木金土';
const MARKS = 2; // 1マスに並べる印の数。これより多い日は、1つと「+残りの数」にする
export const mark = s => `<i class="mark" style="--mc:${s.color}">${esc(s.mark)}</i>`;

const ym = month => month.split('-').map(Number);
export const monthDates = month => { const [y, m] = ym(month); return Array.from({length: new Date(y, m, 0).getDate()}, (_, i) => localDate(new Date(y, m - 1, i + 1))); };
export const moveMonth = (month, n) => { const [y, m] = ym(month); return localDate(new Date(y, m - 1 + n, 1)).slice(0, 7); };
export const monthName = (month, today) => { const [y, m] = ym(month); return `${y === Number(today.slice(0, 4)) ? '' : `${y}年 `}${m}月`; };
export const dayName = date => { const [y, m, d] = date.split('-').map(Number); return `${m}月${d}日（${WEEK[new Date(y, m - 1, d).getDay()]}）`; };

export const monthBar = (name, prev, next) => `<div class="mon"><button class="btn s" data-move="-1" aria-label="前の月" ${prev ? '' : 'disabled'}>‹</button><h2>${name}</h2><button class="btn s" data-move="1" aria-label="次の月" ${next ? '' : 'disabled'}>›</button></div>`;
// has(date)：スタンプがあるか / subjectsOf(date)：その日にやった教科 / picked：選んでいる日
export function calendar({month, today, picked, has, subjectsOf}) {
  const cell = date => {
    const d = Number(date.slice(8)), cls = `${date === today ? ' td' : ''}${date > today ? ' fu' : ''}`;
    if (!has(date)) return `<div class="d${cls}"><span>${d}</span></div>`;
    const subs = subjectsOf(date), show = subs.length > MARKS ? subs.slice(0, 1) : subs;
    return `<button class="d on${cls}" data-date="${date}" aria-pressed="${date === picked}" aria-label="${d}日 スタンプあり${subs.length ? `・${subs.map(s => esc(s.title)).join('・')}` : ''}"><span>${d}</span><em>★</em><u>${show.map(mark).join('')}${subs.length > show.length ? `<b>+${subs.length - show.length}</b>` : ''}</u></button>`;
  };
  const [y, m] = ym(month);
  return `<div class="cal">${[...WEEK].map(w => `<b>${w}</b>`).join('')}${'<s></s>'.repeat(new Date(y, m - 1, 1).getDay())}${monthDates(month).map(cell).join('')}</div>`;
}
