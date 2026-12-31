// 割合の文章題の画面：文章とバーの図を見て、答えの数字を入れる。計算には、画面の中のでんたくが使える（使っても、ヒントを使ったことにはしない）
import {esc} from '../../core/util.js';
import {judge, lines} from './ratio.js';
import {EMPTY, digit, press, screen, result} from './calculator.js';

export const steps = p => `<ul class="steps">${lines(p).map(([t, e]) => `<li><small>${t}</small><span class="feq">${e}</span></li>`).join('')}</ul>`;

// open：答えが分かったあとは、「？」に答えを入れる
function figure({type, A, B, p, u}, open) {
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

const KEYS = [1, 2, 3, 4, 5, 'del', 6, 7, 8, 9, 0, '.'];
const pad = (more = '') => `<div class="pad wpad" role="group" aria-label="数字">${KEYS.map(k => k === 'del' ? '<button class="del" data-key="del">けす</button>' : k === '.' ? '<button class="dot" data-key="." aria-label="小数点">.</button>' : `<button data-key="${k}">${k}</button>`).join('')}${more}</div>`;
const PC = {'+': '＋', '-': '−', '*': '×', '/': '÷', '=': '＝', Enter: '＝', Backspace: 'del'}; // パソコンのキーボード

export function renderWord(el, item, {answer, memo = {}}) {
  let v = '', calc = memo.calc || EMPTY, open = false, hintUsed = false, done = false; // memo：やり直しても、でんたくの数は残す
  const toggle = cls => `<button class="btn s ${cls}" data-calc>でんたく</button>`; // せまい画面では、答えの横でなく下の段に出す
  el.innerHTML = `<p class="wq">${esc(item.p.text).replace(/[^ 、。]+[、。]?/g, '<span>$&</span><wbr>')}</p><div class="wfigs">${figure(item.p)}</div>
    <div class="wmain"><div class="wans"><span class="wbox" role="status"></span>${item.p.unit ? `<span>${item.p.unit}</span>` : ''}${toggle('beside')}</div>${pad()}
      <p class="hint" role="status"></p><div class="row tools"><button class="btn s" data-hint>ヒント</button>${toggle('below')}<button class="btn" data-check>こたえあわせ</button></div></div>
    <div class="calc" role="group" aria-label="でんたく" hidden><p class="lcd" role="status"></p>${pad(`${[...'＋−×÷'].map(k => `<button class="op" data-key="${k}">${k}</button>`).join('')}<button class="eq" data-key="＝">＝</button>`)}
      <div class="row tools"><button class="btn s" data-calc>とじる</button><button class="btn" data-use>こたえに 入れる</button></div></div>`;
  const $ = s => el.querySelector(s), msg = $('.hint'), box = $('.wbox'), lcd = $('.lcd');
  const layout = () => place($('.wfig'));
  const filled = () => /\d$/.test(v);
  const draw = () => {
    box.innerHTML = v || '<small>こたえ</small>'; box.setAttribute('aria-label', `こたえ ${v || '空き'}`);
    if (done) return;
    const t = screen(calc);
    $('.wmain').hidden = open; $('.calc').hidden = !open;
    lcd.innerHTML = t || '<small>でんたく</small>'; lcd.className = `lcd${t.length > 26 ? ' l' : t.length > 13 ? ' m' : ''}`;
    $('[data-check]').disabled = !filled(); $('[data-use]').disabled = !result(calc);
    $('[data-hint]').disabled = msg.textContent === item.hint;
  };
  const type = k => {
    if (open) calc = memo.calc = press(calc, k);
    else v = k === 'del' ? v.slice(0, -1) : digit(v, k);
    draw();
  };
  const show = on => { open = on; draw(); if (on) $('.calc').scrollIntoView({block: 'nearest'}); };
  const reveal = () => { $('.wfigs').innerHTML = figure(item.p, true); layout(); };
  const check = () => {
    if (done || !filled()) return;
    const r = judge(item.p, v);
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
    if (open || /^[\d.]$|^del$/.test(k)) { e.preventDefault(); type(k); }
    else if (e.key === 'Enter') { e.preventDefault(); check(); }
  };
  document.addEventListener('keydown', keys); addEventListener('resize', layout);
  document.fonts?.ready.then(layout); // 手書きの字がとどくと、字の幅が変わる
  draw(); layout();
  return () => { el.onclick = null; item.reveal = null; document.removeEventListener('keydown', keys); removeEventListener('resize', layout); };
}
