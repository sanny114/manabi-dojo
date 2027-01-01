// たしざん・ひきざん・九九・わり算の画面：式を見て、答えの数字を1つ入れる。押すだけで答えが出てしまうので、でんたくは付けない
import {text, help} from './basic.js';

const MAX = 3; // 入れられる桁の数
const MINUS = '<span class="minus" role="img" aria-label="ひく"></span>', feq = t => t.replace(/−/g, MINUS);
const sum = p => p.nums.join(p.op === '−' ? MINUS : `<span>${p.op}</span>`) + '<span>＝</span>'; // 数と記号を分けて、どの記号でも同じ間をあける
export const label = p => `<span class="feq t">${feq(text(p))}＝${p.ans}</span>`;
export const steps = p => `<ul class="steps plain">${help(p).lines.map(t => `<li><span class="feq t">${feq(t)}</span></li>`).join('')}</ul>`;

export function renderSingle(el, item, {answer}) {
  let v = '', hintUsed = false, done = false;
  el.innerHTML = `<div class="fx one"><span class="fsum">${sum(item.p)}</span><span class="fbox" role="status"></span></div>
    <div class="pad" role="group" aria-label="数字">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(k => `<button data-key="${k}">${k}</button>`).join('')}<button class="del" data-key="del">けす</button></div>
    <p class="hint" role="status"></p><div class="row tools"><button class="btn s" data-hint>ヒント</button><button class="btn" data-check>こたえあわせ</button></div>`;
  const $ = s => el.querySelector(s), box = $('.fbox');
  const draw = () => {
    box.innerHTML = v || '<small>こたえ</small>'; box.setAttribute('aria-label', `こたえ ${v || '空き'}`);
    if (!done) $('[data-check]').disabled = !v;
  };
  const press = k => { v = k === 'del' ? v.slice(0, -1) : v === '0' ? k : v.length < MAX ? v + k : v; draw(); };
  const check = () => {
    if (done || !v) return;
    const ok = Number(v) === item.p.ans;
    done = true; $('.fx').classList.add(ok ? 'yes' : 'no');
    for (const s of ['.pad', '.hint', '.tools']) $(s).remove(); // 説明がすぐ見えるように、もう使わないものは片付ける
    answer(ok ? 'correct' : 'incorrect', {hintUsed});
  };
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || done) return;
    if (b.dataset.key) press(b.dataset.key);
    else if ('hint' in b.dataset) { hintUsed = true; b.disabled = true; $('.hint').textContent = item.hint; }
    else if ('check' in b.dataset) check();
  };
  // パソコンのキーボードでも入れられる
  const keys = e => {
    if (done || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') { e.preventDefault(); press('del'); }
    else if (e.key === 'Enter' && !e.target.closest?.('button')) { e.preventDefault(); check(); }
  };
  document.addEventListener('keydown', keys);
  draw();
  return () => { el.onclick = null; document.removeEventListener('keydown', keys); };
}
