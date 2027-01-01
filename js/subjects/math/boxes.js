// 2けたのたし算・ひき算（筆算の形）、あまりのあるわり算、小数のたし算・ひき算の画面：欄に数字を入れる。押すだけで答えが出てしまうので、でんたくは付けない
import {text, answerText, judge, help} from './middle.js';
import {digit} from './calculator.js';
import {pad} from './calcpad.js';

const MINUS = '<span class="minus" role="img" aria-label="ひく"></span>', feq = t => t.replace(/−/g, MINUS);
export const label = p => `<span class="feq t">${feq(`${text(p)}＝${answerText(p)}`)}</span>`;
export const steps = p => `<ul class="steps plain">${help(p).lines.map(t => `<li><span class="feq t">${feq(t)}</span></li>`).join('')}</ul>`;

// 欄の一覧。入れる順にならべる（筆算は、一のくらいから）。[名前, 読み上げる名前, 空のときに出す字, 入れられる桁の数]
const ONES = ['o', '一のくらい', '一', 1], TENS = ['t', '十のくらい', '十', 1], HUNDREDS = ['h', '百のくらい', '百', 1];
const fieldsOf = p => p.op === '÷' ? [['q', 'こたえ', 'こたえ', 1], ['r', 'あまり', 'あまり', 2]] : p.type.startsWith('dec') ? [['v', 'こたえ', 'こたえ', 6]] : p.op === '＋' ? [ONES, TENS, HUNDREDS] : [ONES, TENS];
const box = k => `<button class="fbox" data-box="${k}"></button>`;
function layout(p) {
  const op = p.op === '−' ? MINUS : `<span>${p.op}</span>`;
  if (p.op === '÷' || p.type.startsWith('dec')) { const [a, b] = text(p).split(p.op); return `<div class="fx ${p.op === '÷' ? 'rem' : 'dec'}"><span class="fsum">${a}${op}${b}<span>＝</span></span><span class="fin2" role="group" aria-label="こたえ">${p.op === '÷' ? `${box('q')}<span>あまり</span>${box('r')}` : box('v')}</span></div>`; }
  // たし算は、いつも百のくらいの欄まで出す（欄の数で、答えの桁が分からないように）
  const n = p.op === '＋' ? 3 : 2, row = (x, mark) => `<b>${mark}</b>${n > 2 ? '<b></b>' : ''}${[...String(x)].map(c => `<b>${c}</b>`).join('')}`;
  return `<div class="fx col" style="--n:${n}"><div class="csum" role="img" aria-label="${text(p)}">${row(p.a, '')}${row(p.b, op)}</div><div class="cans" role="group" aria-label="こたえ"><b></b>${['h', 't', 'o'].slice(-n).map(box).join('')}</div></div>`;
}

export function renderBoxes(el, item, {answer}) {
  const fields = fieldsOf(item.p), names = fields.map(f => f[0]), v = Object.fromEntries(names.map(k => [k, ''])), isDec = names[0] === 'v';
  let at = 0, fresh = true, hintUsed = false, done = false; // at：入れている欄、fresh：欄をうつったばかり（つぎの数字で、前の数字を消して入れ直す）
  el.innerHTML = `${layout(item.p)}${isDec ? pad() : `<div class="pad" role="group" aria-label="数字">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(k => `<button data-key="${k}">${k}</button>`).join('')}<button class="del" data-key="del">けす</button></div>`}
    <p class="hint" role="status"></p><div class="row tools"><button class="btn s" data-hint>ヒント</button><button class="btn" data-check>こたえあわせ</button></div>`;
  const $ = s => el.querySelector(s), msg = $('.hint');
  const filled = () => isDec ? /\d$/.test(v.v) : names.every(k => v[k] || k === 'h'); // 百のくらいは、空いたままでもよい
  const draw = () => {
    fields.forEach(([k, name, small], i) => {
      const b = $(`[data-box=${k}]`);
      b.innerHTML = v[k] || (done ? '' : `<small>${small}</small>`);
      b.setAttribute('aria-label', `${name} ${v[k] || '空き'}`); b.setAttribute('aria-pressed', !done && i === at); b.classList.toggle('none', done && !v[k]);
    });
    if (!done) { $('[data-check]').disabled = !filled(); $('[data-hint]').disabled = msg.textContent === item.hint; }
  };
  const press = k => {
    const [name, , , max] = fields[at];
    if (k === 'del') {
      if (!v[name] && at) at--; // 空の欄で「けす」を押したら、1つ前の欄を消す
      const now = names[at]; v[now] = v[now].slice(0, -1); fresh = false;
    } else if (isDec) v.v = digit(v.v, k);
    else if (k !== '.') {
      v[name] = fresh || max === 1 || v[name] === '0' ? k : v[name].length < max ? v[name] + k : v[name]; fresh = false;
      if (max === 1 && at < fields.length - 1) { at++; fresh = true; } // 1けたの欄は、入れたらつぎの欄にうつる
    }
    draw();
  };
  const check = () => {
    if (done || !filled()) return;
    const r = judge(item.p, v);
    if (r !== 'ok' && r !== 'ng') { hintUsed = true; at = 0; fresh = true; msg.textContent = r; return draw(); } // おしい：記録せずに、そのまま直してもらう。ヒントを使ったのと同じに数える
    done = true; draw();
    $('.fx').classList.add(r === 'ok' ? 'yes' : 'no');
    for (const s of ['.pad', '.hint', '.tools']) $(s).remove(); // 説明がすぐ見えるように、もう使わないものは片付ける
    answer(r === 'ok' ? 'correct' : 'incorrect', {hintUsed});
  };
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || done) return;
    if (b.dataset.box) { at = names.indexOf(b.dataset.box); fresh = true; draw(); }
    else if (b.dataset.key) press(b.dataset.key);
    else if ('hint' in b.dataset) { hintUsed = true; msg.textContent = item.hint; draw(); }
    else if ('check' in b.dataset) check();
  };
  // パソコンのキーボードでも入れられる
  const keys = e => {
    if (done || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (/^[\d.]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') { e.preventDefault(); press('del'); }
    else if (e.key === 'Enter' && !e.target.closest?.('button:not(.fbox)')) { e.preventDefault(); check(); }
  };
  document.addEventListener('keydown', keys);
  draw();
  return () => { el.onclick = null; document.removeEventListener('keydown', keys); };
}
