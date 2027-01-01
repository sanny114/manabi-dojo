// 文章題の画面（割合・混み具合・速さ）：文章と図（割合はバー、混み具合と速さは表）を見て、答えの数字を入れる。くらべる問題は、ボタンから選ぶ。計算には、画面の中のでんたくが使える（使っても、ヒントを使ったことにはしない）
import {esc} from '../../core/util.js';
import * as ratio from './ratio.js';
import * as per from './per.js';
import * as speed from './speed.js';
import {EMPTY, digit, press, result, screen} from './calculator.js';
import {pad, toggle, calcHTML, drawLcd, PC} from './calcpad.js';

// 型から、その問題の作り方（ratio.js・per.js・speed.js）をえらぶ
export const kind = type => per.PER.includes(type) ? per : speed.SPEED.includes(type) ? speed : ratio;
export const steps = p => `<ul class="steps">${kind(p.type).lines(p).map(([t, e]) => `<li><small>${t}</small><span class="feq">${e}</span></li>`).join('')}</ul>`;

// open：答えが分かったあとは、「？」に答えを入れる
const tableHTML = rows => `<table class="wtab">${rows.map(([h, ...xs]) => `<tr><th scope="row">${h}</th>${xs.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>`;
function figure(q, open) {
  const {type, A, B, p, u} = q, {table} = kind(type);
  if (table) return tableHTML(table(q, open));
  if (type === 'convert') return '';
  const off = type === 'off', at = off ? 100 - p : p, w = (k, v) => type === k && !open ? '？' : v, a = `${w(off ? 'off' : 'part', A)}${u}`, r = `${w('percent', p)}％`;
  return `<div class="wfig" role="img" data-at="${at}" data-mid="${off ? 100 - p / 2 : p}" aria-label="全体の ${w('base', B)}${u}が 100％。${off ? `${p}％引きで ${a}` : `${a}が ${r}`}">
    <div class="lb"><span>0</span><span class="part">${a}</span><span>${w('base', B)}${u}</span></div>
    <div class="band${off ? ' off' : ''}"><i style="width:${at}%"></i>${off ? '<i></i>' : ''}</div>
    <div class="lb"><span>0</span><span class="${off ? 'cut' : 'part'}">${off ? `${p}％引き` : r}</span><span>100％</span></div></div>`;
}
// 目もりの字を、色の境目の上下に置く。はしの字と重なるときは、重ならないところまでよせる
function place(fig) {
  fig?.querySelectorAll('.lb').forEach((row, i) => {
    const [a, b, c] = row.children, W = row.clientWidth, x = (i ? fig.dataset.mid : fig.dataset.at) / 100 * W, gap = 8;
    b.style.left = `${Math.max(a.offsetWidth + gap, Math.min(x - b.offsetWidth / 2, W - c.offsetWidth - gap - b.offsetWidth))}px`;
  });
}

export function renderWord(el, item, {answer, memo = {}}) {
  let v = '', calc = memo.calc || EMPTY, open = false, hintUsed = false, done = false; // memo：やり直しても、でんたくの数は残す
  const two = item.p.names, log = memo.log ||= []; // two：くらべる問題で、選ぶもの。log：でんたくで出した式（わり算を2回するので、前の式を見えるままにする）
  // 文章は、言葉のまとまりごとに折り返す（「時速」は、あとの数とはなさない）
  // でんたくのボタンは、せまい画面では、答えの横（beside）でなく下の段（below）に出す
  el.innerHTML = `<p class="wq">${esc(item.p.text).replace(/(?:[時分秒]速 )?[^ 、。]+[、。]?/g, '<span>$&</span><wbr>')}</p><div class="wfigs">${figure(item.p)}</div>
    <div class="wmain">${two ? `<div class="choices short three">${[...two, '同じ'].map((t, i) => `<button data-pick="${i}">${t}</button>`).join('')}</div>
      <p class="wlog" role="status"></p><p class="hint" role="status"></p><div class="row tools"><button class="btn s" data-hint>ヒント</button>${toggle()}</div></div>` : `<div class="wans"><span class="wbox" role="status"></span>${item.p.unit ? `<span>${item.p.unit}</span>` : ''}${toggle('beside')}</div>${pad()}
      <p class="hint" role="status"></p><div class="row tools"><button class="btn s" data-hint>ヒント</button>${toggle('below')}<button class="btn" data-check>こたえあわせ</button></div></div>`}
    ${calcHTML(two ? null : 'こたえに 入れる')}`;
  if (two) el.querySelector('.lcd').insertAdjacentHTML('beforebegin', '<p class="wlog"></p>');
  const $ = s => el.querySelector(s), msg = $('.hint'), box = $('.wbox'), lcd = $('.lcd');
  const layout = () => place($('.wfig'));
  const filled = () => /\d$/.test(v);
  const draw = () => {
    if (!two) { box.innerHTML = v || '<small>こたえ</small>'; box.setAttribute('aria-label', `こたえ ${v || '空き'}`); }
    if (done) return;
    $('.wmain').hidden = open; $('.calc').hidden = !open;
    drawLcd(lcd, calc);
    if (two) { // えらぶ画面には新しい2つ、でんたくには、いま出ている式の1つ前を出す
      const now = screen(calc), old = log.at(-1) === now ? log.slice(0, -1) : log, show = xs => xs.map(t => `<span>${t}</span>`).join('');
      $('.wmain .wlog').innerHTML = show(log.slice(-2)); $('.calc .wlog').innerHTML = old.length ? `<small>まえの 計算</small>${show(old.slice(-1))}` : '<small>まえの 計算が ここに のこるよ</small>';
    } else { $('[data-check]').disabled = !filled(); $('[data-use]').disabled = !result(calc); }
    $('[data-hint]').disabled = msg.textContent === item.hint;
  };
  const type = k => {
    if (open) { calc = memo.calc = press(calc, k); if (two && k === '＝' && calc.line && log.at(-1) !== screen(calc)) log.push(screen(calc)); }
    else if (!two) v = k === 'del' ? v.slice(0, -1) : digit(v, k);
    draw();
  };
  const show = on => { open = on; draw(); if (on) $('.calc').scrollIntoView({block: 'nearest'}); };
  const reveal = () => { $('.wfigs').innerHTML = figure(item.p, true); layout(); if (two) $(`[data-pick="${item.p.ans}"]`).classList.add('yes'); };
  const choose = b => {
    const ok = kind(item.p.type).judge(item.p, b.dataset.pick) === 'ok';
    done = true; b.classList.add(ok ? 'yes' : 'no');
    for (const s of ['.wmain .wlog', '.hint', '.wmain .tools', '.calc']) $(s).remove();
    answer(ok ? 'correct' : 'incorrect', {hintUsed});
  };
  const check = () => {
    if (done || !filled()) return;
    const r = kind(item.p.type).judge(item.p, v);
    if (r === 'near') { hintUsed = true; msg.textContent = 'おしい！ ％に 直してみよう'; return draw(); } // 記録せずに、そのまま直してもらう。ヒントを使ったのと同じに数える
    done = true; draw();
    $('.wans').classList.add(r === 'ok' ? 'yes' : 'no');
    for (const s of ['.wmain .pad', '.hint', '.wmain .tools', '.calc', '.wans [data-calc]']) $(s).remove(); // 説明がすぐ見えるように、もう使わないものは片付ける
    answer(r === 'ok' ? 'correct' : 'incorrect', {hintUsed});
  };
  item.reveal = reveal; // 答えを出すときに、共通の画面から index.js を通って呼ばれる
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || done) return;
    if (b.dataset.key) type(b.dataset.key);
    else if (b.dataset.pick) choose(b);
    else if ('calc' in b.dataset) show(!open);
    else if ('use' in b.dataset) { v = result(calc); show(false); }
    else if ('hint' in b.dataset) { hintUsed = true; msg.textContent = item.hint; draw(); }
    else if ('check' in b.dataset) check();
  };
  const keys = e => {
    if (done || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    const k = /^[\d.]$/.test(e.key) ? e.key : PC[e.key];
    if (open && e.key === 'Escape') return show(false);
    if (!k || (e.key === 'Enter' && e.target.closest?.('button'))) return;
    if (two && !open) { if (k === 'del') e.preventDefault(); return; } // Backspace で、前のページに もどらないようにする
    if (open || /^[\d.]$|^del$/.test(k)) { e.preventDefault(); type(k); }
    else if (e.key === 'Enter') { e.preventDefault(); check(); }
  };
  document.addEventListener('keydown', keys); addEventListener('resize', layout);
  document.fonts?.ready.then(layout); // 手書きの字がとどくと、字の幅が変わる
  draw(); layout();
  return () => { el.onclick = null; item.reveal = null; document.removeEventListener('keydown', keys); removeEventListener('resize', layout); };
}
