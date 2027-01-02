// とけい・たんいの画面：時計をよんで数字を入れる問題と、ボタンではりを動かす問題。長さ・かさ・重さ（measureview.js）も、絵とボタンを差しかえて、この画面を使う。時計の絵は、ここで線をひいて作る
import {say, judge} from './clock.js';

const MINUS = '<span class="minus" role="img" aria-label="ひく"></span>';
export const feq = t => t.replace(/−/g, MINUS);
// 数字は目もりの外に置く（はりで数字がかくれないように）。t：0時からの分
const pos = (i, r) => { const a = i * Math.PI / 30; return [Math.sin(a) * r, -Math.cos(a) * r].map(x => x.toFixed(1)); };
const FACE = Array.from({length: 60}, (_, i) => { const [a, b] = pos(i, i % 5 ? 71 : 66), [c, d] = pos(i, 77); return `<line class="t${i % 5 ? '' : ' b'}" x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`; }).join('')
  + Array.from({length: 12}, (_, i) => { const [x, y] = pos(i * 5, 94); return `<text x="${x}" y="${y}">${i || 12}</text>`; }).join('');
const turn = (t, k) => `transform:rotate(${k === 'h' ? t / 2 : t * 6}deg)`; // 短いはりは1分に0.5度、長いはりは1分に6度
const hands = t => `<g data-hand="h" style="${turn(t, 'h')}"><line y2="-42"/></g><g data-hand="m" style="${turn(t, 'm')}"><line y2="-70"/></g>`;
const clock = (t, cap = '') => `<figure><svg class="clock" viewBox="-112 -112 224 224" role="img" aria-label="とけい"><circle class="f" r="109"/>${FACE}${hands(t)}<circle class="c" r="6"/></svg>${cap && `<figcaption>${cap}</figcaption>`}</figure>`;
export const ICON = `<svg class="clock" viewBox="-112 -112 224 224"><circle class="f" r="104"/>${hands(610)}<circle class="c" r="8"/></svg>`;
// 正午を さかいにした1本の線。open：答えが分かったあとは、それぞれの時間を書く
const day = ([a, b], open) => { const x = 12 - a, at = x / (x + b) * 100; return `<div class="day" role="img" aria-label="午前${a}時から、正午を すぎて、午後${b}時まで"><div class="lb"><span class="n" style="left:${at}%">正午</span></div><div class="bd"><i style="width:${at}%">${open ? `${x}時間` : ''}</i><i>${open ? `${b}時間` : ''}</i></div><div class="lb"><span>午前${a}時</span><span>午後${b}時</span></div></div>`; };
const figure = (p, open) => p.day ? day(p.day, open) : p.set !== undefined ? clock(p.from) : (p.clocks || []).map(t => clock(t, p.read ? '' : say(t))).join('');

export const label = p => `<span class="feq t">${p.label}</span>`;
export const steps = p => `${p.show === undefined ? '' : `<div class="clocks after">${clock(p.show, `答え ${say(p.show)}`)}</div>`}<ul class="steps plain csteps">${p.lines.map(t => `<li><span class="feq t">${feq(t)}</span></li>`).join('')}</ul>`;

// とけいのときの、絵・ボタン・答え合わせ
//   digits：1つの欄に入れられる数字の数、turns：[1回で動かす量, 言葉] の並び、move：動かした絵にする、can：そこまで動かせるか、ready：答え合わせができるか、goal：正しい答えの位置
const KIT = {
  judge, figure, digits: two => two ? 2 : 3, turns: [[60, '1じかん'], [5, '5ふん'], [1, '1ぷん']], go: 'すすめる',
  move: (el, t) => { for (const k of ['h', 'm']) el.querySelector(`[data-hand=${k}]`).style = turn(t, k); },
  can: () => true, ready: () => true, goal: (p, t) => p.set + Math.round((t - p.set) / 720) * 720,
};
export function renderClock(el, item, {answer}, kit = KIT) {
  const {p} = item, moving = p.set !== undefined, two = !moving && p.ans.length > 1, v = moving ? [] : p.ans.map(() => '');
  let at = 0, fresh = true, t = p.from, hintUsed = false, done = false; // at：入れている欄、fresh：欄をうつったばかり（つぎの数字で、前の数字を消して入れ直す）、t：動かしている時計の時刻
  item.why = '';
  // 文章は、言葉のまとまりごとに折り返す
  el.innerHTML = `<div class="cmain"><p class="wq">${p.text.replace(/[^ ]+/g, '<span>$&</span><wbr>')}</p><div class="clocks${p.clocks?.length > 1 ? ' two' : ''}">${kit.figure(p)}</div>
    ${moving ? `<div class="turn">${kit.turns.map(([d, w]) => `<button data-turn="${-d}" aria-label="${w} もどす">もどす</button><b>${w}</b><button data-turn="${d}" aria-label="${w} ${kit.go}">${kit.go}</button>`).join('')}</div>`
      : `<div class="tans" role="group" aria-label="こたえ">${p.ans.map(([, w], i) => `<button class="fbox" data-box="${i}"></button><span>${w}</span>`).join('')}</div>
    <div class="pad${two ? ' two' : ''}" role="group" aria-label="数字">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(k => `<button data-key="${k}">${k}</button>`).join('')}<button class="del" data-key="del">けす</button>${two ? '<button class="nx" data-key="next">つぎ</button>' : ''}</div>`}
    <p class="hint" role="status"></p><div class="row tools"><button class="btn s" data-hint>ヒント</button><button class="btn" data-check>こたえあわせ</button></div></div>`;
  const $ = s => el.querySelector(s), msg = $('.hint');
  const filled = () => moving ? kit.ready(t) : v.every(Boolean);
  const draw = () => {
    if (moving) { kit.move(el, t); for (const b of el.querySelectorAll('[data-turn]')) b.disabled = !kit.can(t + Number(b.dataset.turn)); }
    else v.forEach((x, i) => {
      const b = $(`[data-box="${i}"]`);
      b.textContent = x; b.classList.toggle('long', x.length > 3); b.setAttribute('aria-label', `${p.ans[i][1]}の らん ${x || '空き'}`); b.setAttribute('aria-pressed', !done && i === at);
    });
    if (!done) { $('[data-check]').disabled = !filled(); $('[data-hint]').disabled = msg.textContent === item.hint; }
  };
  const go = i => { at = i; fresh = true; draw(); };
  const press = k => {
    if (k === 'next') return go((at + 1) % v.length);
    if (k === 'del') { if (!v[at] && at) at--; v[at] = v[at].slice(0, -1); } // 空の欄で「けす」を押したら、1つ前の欄を消す
    else v[at] = fresh || v[at] === '0' ? k : v[at].length < kit.digits(two) ? v[at] + k : v[at];
    fresh = false; draw();
  };
  const check = () => {
    if (done || !filled()) return;
    const {r, why = ''} = kit.judge(p, moving ? t : v.map(Number));
    if (r === 'near') { hintUsed = true; msg.textContent = why; return go(0); } // おしい：記録せずに、そのまま直してもらう。ヒントを使ったのと同じに数える
    done = true; item.why = why; draw();
    $('.tans')?.classList.add(r === 'ok' ? 'yes' : 'no');
    for (const s of ['.pad', '.turn', '.hint', '.tools']) $(s)?.remove(); // 説明がすぐ見えるように、もう使わないものは片付ける
    answer(r === 'ok' ? 'correct' : 'incorrect', {hintUsed});
  };
  // 答えを出すときに、共通の画面から index.js を通って呼ばれる。ボタンで動かす問題は、正しいところまで動かす
  item.reveal = () => { if (moving) { t = kit.goal(p, t); draw(); } else if (p.day) $('.clocks').innerHTML = kit.figure(p, true); };
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || done) return;
    if (b.dataset.box) go(Number(b.dataset.box));
    else if (b.dataset.key) press(b.dataset.key);
    else if (b.dataset.turn) { t += Number(b.dataset.turn); draw(); }
    else if ('hint' in b.dataset) { hintUsed = true; msg.textContent = item.hint; draw(); }
    else if ('check' in b.dataset) check();
  };
  // パソコンのキーボードでも入れられる。Enter は、まだ空いている欄があれば、つぎの欄にうつる
  const keys = e => {
    if (done || moving || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') { e.preventDefault(); press('del'); }
    else if (e.key === 'Enter' && !e.target.closest?.('button:not(.fbox)')) { e.preventDefault(); if (filled()) check(); else if (v[at]) go(v.indexOf('')); }
  };
  document.addEventListener('keydown', keys);
  draw();
  return () => { el.onclick = null; item.reveal = null; document.removeEventListener('keydown', keys); };
}
