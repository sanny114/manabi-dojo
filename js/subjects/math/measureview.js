// 長さ・かさ・重さの絵：ものさし・1Lのいれもの・はかり。絵は、ここで線をひいて作る。数字を入れる画面とボタンは、とけいと同じ（clockview.js）
import {judge} from './measure.js';
import {renderClock, feq} from './clockview.js';

const line = (x1, y1, x2, y2, c = '') => `<line class="${c}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`, seq = n => Array.from({length: n}, (_, i) => i);
// ものさし：1mmを 10 とした図。テープの右はしが、そのまま めもりに当たる
const ruler = n => `<svg class="ruler" viewBox="-20 0 640 150" role="img" aria-label="ものさしと テープ"><rect class="r" x="-17" y="52" width="634" height="95" rx="6"/>${seq(61).map(i => line(i * 10, 52, i * 10, i % 10 ? i % 5 ? 74 : 86 : 98, i % 5 ? '' : 'b')).join('')}${seq(7).map(i => `<text x="${i * 100}" y="134">${i}</text>`).join('')}<rect class="tp" x="0" y="12" width="${n * 10}" height="38"/></svg>`;
// 1Lの いれもの：1dLを 12 とした図。i こ目に入っている水は、全体から i L を引いた分（0〜10dL）
const CUPS = 3, level = (n, i) => `transform:scaleY(${Math.max(0, Math.min(10, n - i * 10)) / 10})`;
const MARKS = seq(10).map(k => { const y = 132 - k * 12, big = k === 4 || k === 9; return line(big ? 54 : 68, y, 92, y, big ? 'b' : ''); }).join('');
const cups = (n, many) => seq(many).map(i => `<svg class="cup" viewBox="0 0 100 148" role="img" aria-label="1Lの いれもの"><path class="g" d="M8 6V144H92V6Z"/><rect class="w" x="8" y="24" width="84" height="120" style="${level(n, i)}"/>${MARKS}<text x="15" y="20">1L</text><path class="o" d="M8 6V144H92V6"/></svg>`).join('');
// はかり：ひとまわり100めもり。はりは数字の下を通すので、数字がかくれない
const pos = (i, r) => { const a = i * Math.PI / 50; return [Math.sin(a) * r, -Math.cos(a) * r].map(x => Number(x.toFixed(1))); };
const RING = seq(100).map(i => line(...pos(i, i % 10 ? i % 5 ? 99 : 95 : 91), ...pos(i, 106), i % 10 ? i % 5 ? '' : 'm' : 'b')).join('');
const dial = ([n, max]) => `<svg class="dial" viewBox="-114 -114 228 228" role="img" aria-label="${max / 1000}kgまで はかれる はかり"><circle class="f" r="111"/>${RING}${line(0, 0, ...pos(n / max * 100, 104), 'n')}<circle class="c" r="6"/>${seq(10).map(i => {
  const g = i * max / 10, x = pos(i * 10, 67)[0], y = pos(i * 10, 75)[1], at = (t, d = 0) => `<text x="${x}" y="${y + d}">${t}</text>`;
  return g > 1000 ? at('1kg', -7) + at(`${g - 1000}g`, 7) : at(g === 1000 ? '1kg' : g ? `${g}g` : 0);
}).join('')}<text class="k" y="32">${max / 1000}kgまで</text></svg>`;

const KIT = {
  judge, digits: () => 4, turns: [[10, '1L'], [1, '1dL']], go: '入れる',
  figure: p => p.ruler ? ruler(p.ruler) : p.water ? cups(p.water, Math.ceil(p.water / 10)) : p.scale ? dial(p.scale) : p.set ? cups(p.from, CUPS) : '',
  move: (el, t) => el.querySelectorAll('.cup .w').forEach((w, i) => w.style = level(t, i)),
  can: t => t >= 0 && t <= CUPS * 10, ready: t => t > 0, goal: p => p.set,
};
export const renderMeasure = (el, item, x) => renderClock(el, item, x, KIT);
export const label = p => `<span class="feq t">${feq(p.label)}</span>`;
