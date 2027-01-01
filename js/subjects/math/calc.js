// 分数の計算の画面：式を見て、整数・分子・分母の欄に数字を入れる。端末のキーボードは問題をかくすので、数字のボタンを画面の中に置く。でんたくも使える（使っても、ヒントを使ったことにはしない）
import {judge} from './fraction.js';
import {EMPTY, press as push, result} from './calculator.js';
import {toggle, calcHTML, drawLcd, PC} from './calcpad.js';

const MINUS = '<span class="minus" role="img" aria-label="ひく"></span>', op = p => p.sign > 0 ? '＋' : MINUS;
export const fr = (n, d, w = 0) => `<span class="mx" role="img" aria-label="${w ? `${w}と` : ''}${d}分の${n}">${w || ''}<span class="fr"><i>${n}</i><i>${d}</i></span></span>`;
const sum = p => `${fr(p.a, p.b, p.w1)}${op(p)}${fr(p.c, p.d, p.w2)}`;
// 結果の画面に出す、答えまでの式。帯分数の問題は帯分数で、そのほかは仮分数で出し、1より大きければ帯分数もそえる
export function whole(p) {
  const w = Math.floor(p.n / p.m), mixed = fr(p.n % p.m, p.m, w);
  return `<span class="feq">${sum(p)}＝${p.w1 && w ? mixed : fr(p.n, p.m) + (w ? `（${mixed}）` : '')}</span>`;
}
// 答え合わせのあとの説明。通分した式から、1行ずつ
export function steps(p) {
  const {A, C, l, w1, w2, sign, same} = p, out = same ? [] : [[`分母を ${l}に そろえる`, `${fr(A, l, w1)}${op(p)}${fr(C, l, w2)}`]];
  if (!w1) {
    out.push([`${same ? '分母は そのまま、' : ''}分子を ${sign > 0 ? 'たす' : 'ひく'}`, fr(A + sign * C, l)]);
    if (p.g > 1) out.push([`${p.g}で 約分する`, fr(p.n, p.m)]);
    if (p.n > p.m) out.push(['帯分数で 書くと', fr(p.n % p.m, p.m, Math.floor(p.n / p.m))]);
  } else {
    const down = sign < 0 && A < C, x = down ? A + l : A, v = down ? w1 - 1 : w1;
    if (down) out.push(['1を くり下げる', `${fr(x, l, v)}${MINUS}${fr(C, l, w2)}`]);
    out.push([`整数どうし、分子どうしを ${sign > 0 ? 'たす' : 'ひく'}`, fr(x + sign * C, l, v + sign * w2)]);
    if (x + sign * C > l) out.push(['1を くり上げる', fr(x + C - l, l, v + w2 + 1)]);
  }
  return `<ul class="steps">${out.map(([t, e]) => `<li><small>${t}</small><span class="feq">＝${e}</span></li>`).join('')}</ul>`;
}

const NAMES = {w: '整数', n: '分子', d: '分母'}, MAX = {w: 2, n: 3, d: 3}; // MAX：入れられる桁の数
export function renderCalc(el, item, {answer, memo = {}}) {
  const inp = {w: '', n: '', d: ''}, box = k => `<button class="fbox" data-box="${k}"></button>`;
  let at = 'd', calc = memo.calc || EMPTY, open = false, hintUsed = false, done = false; // 学校では分母から書くので、最初は分母の欄
  el.innerHTML = `<div class="fx"><span class="fsum">${sum(item.p)}＝</span><span class="fin" role="group" aria-label="こたえ">${box('w')}<span>${box('n')}${box('d')}</span></span></div>
    <div class="fmain"><div class="pad" role="group" aria-label="数字">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(k => `<button data-key="${k}">${k}</button>`).join('')}<button class="del" data-key="del">けす</button></div>
    <p class="hint" role="status"></p><div class="row tools"><button class="btn s" data-hint>ヒント</button>${toggle()}<button class="btn" data-check>こたえあわせ</button></div></div>
    ${calcHTML('')}`;
  const $ = s => el.querySelector(s), hint = $('.hint');
  const filled = () => inp.n || inp.d ? !!(inp.n && inp.d) : !!inp.w;
  // でんたくの答えを、えらんでいる欄に入れられるか（分数の欄なので、整数だけ）
  const usable = () => { const r = result(calc); return /^[1-9]\d*$/.test(r) && r.length <= MAX[at] ? r : ''; };
  const draw = () => {
    for (const b of el.querySelectorAll('[data-box]')) {
      const k = b.dataset.box, v = inp[k];
      b.innerHTML = v || (done ? '' : `<small>${NAMES[k]}</small>`);
      b.setAttribute('aria-label', `${NAMES[k]} ${v || '空き'}`); b.setAttribute('aria-pressed', !done && k === at);
      b.classList.toggle('none', done && !v);
    }
    if (done) return;
    $('.fmain').hidden = open; $('.calc').hidden = !open; drawLcd($('.lcd'), calc);
    $('[data-check]').disabled = !filled(); $('[data-use]').disabled = !usable(); $('[data-use]').textContent = `${NAMES[at]}に 入れる`;
  };
  const press = k => {
    if (open) calc = memo.calc = push(calc, k);
    else if (k === 'del') inp[at] = inp[at].slice(0, -1);
    else if (inp[at].length < MAX[at] && (inp[at] || k !== '0')) inp[at] += k;
    draw();
  };
  const show = on => { open = on; draw(); if (on) $('.calc').scrollIntoView({block: 'nearest'}); };
  const check = () => {
    if (done || !filled()) return;
    const r = judge(item.p, inp);
    if (r === 'reduce' || r === 'form') { // おしい：記録せずに、そのまま直してもらう。ヒントを使ったのと同じに数える
      hintUsed = true; at = r === 'reduce' ? 'd' : 'w';
      hint.textContent = r === 'reduce' ? 'おしい！ まだ 約分できるよ' : 'おしい！ 分数のところを 1より小さく できるよ';
      return draw();
    }
    done = true; draw();
    $('.fx').classList.add(r === 'ok' ? 'yes' : 'no');
    for (const s of ['.fmain', '.calc']) $(s).remove(); // 説明がすぐ見えるように、もう使わないものは片付ける
    answer(r === 'ok' ? 'correct' : 'incorrect', {hintUsed});
  };
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || done) return;
    if (b.dataset.box) { at = b.dataset.box; draw(); }
    else if (b.dataset.key) press(b.dataset.key);
    else if ('calc' in b.dataset) show(!open);
    else if ('use' in b.dataset) { inp[at] = usable(); show(false); }
    else if ('hint' in b.dataset) { hintUsed = true; b.disabled = true; hint.textContent = item.hint; }
    else if ('check' in b.dataset) check();
  };
  // パソコンのキーボードでも入れられる
  const keys = e => {
    if (done || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (open) {
      const k = /^[\d.]$/.test(e.key) ? e.key : PC[e.key];
      if (e.key === 'Escape') show(false);
      else if (k && !(e.key === 'Enter' && e.target.closest?.('button:not(.fbox)'))) { e.preventDefault(); press(k); }
    } else if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') { e.preventDefault(); press('del'); }
    else if (e.key === 'Enter' && !e.target.closest?.('button:not(.fbox)')) { e.preventDefault(); check(); }
  };
  document.addEventListener('keydown', keys);
  draw();
  return () => { el.onclick = null; document.removeEventListener('keydown', keys); };
}
