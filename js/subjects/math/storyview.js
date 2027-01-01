// 1〜3年の文章題の画面：文章を読んで、答えの数字を入れる。1年は丸の絵（ヒントと、答え合わせのあと）、2・3年はテープの図（はじめから。分からないところは「？」）。でんたくは付けない
import {judge, lines, label as short} from './story.js';

const MAX = 3; // 入れられる桁の数
const MINUS = '<span class="minus" role="img" aria-label="ひく"></span>', feq = t => t.replace(/−/g, MINUS);
export const label = p => `<span class="feq t">${feq(short(p))}</span>`;
export const steps = p => `<ul class="steps plain csteps">${lines(p).map(t => `<li><span class="feq t">${feq(t)}</span></li>`).join('')}</ul>`;

/* ---------- 1年：丸の絵 ---------- */
// 丸は5こずつ すき間をあける。a・b：ある分 / x：へった分（×つき） / o：たりない分（点線）。per：1段にならべる数
const fillN = (n, k) => Array(n).fill(k), X = (i, per) => i % per * 24 + Math.floor(i % per / 5) * 9 + 12;
const circles = (kinds, per) => kinds.map((k, i) => { const x = X(i, per), y = Math.floor(i / per) * 27 + 13; return `<circle class="${k}" cx="${x}" cy="${y}" r="10"/>${k === 'x' ? `<path d="M${x - 6} ${y - 6}l12 12m0-12l-12 12"/>` : ''}`; }).join('');
function dots({type, a, b, unit, au, rows: [A, B]}) {
  const first = `${A} <b>${a}${au}</b>`, second = `${B} <b>${b}${unit}</b>`, per = type === 'left' ? 10 : 20;
  const rows = {
    join: () => [[first, fillN(a, 'a')], [second, fillN(b, 'b')]], left: () => [[first, [...fillN(a - b, 'a'), ...fillN(b, 'x')]]], diff: () => [[first, fillN(a, 'a')], [second, fillN(b, 'b')]],
    more: () => [[first, fillN(a, 'a')], [B, [...fillN(a, 'a'), ...fillN(b, 'b')]]], less: () => [[first, fillN(a, 'a')], [B, [...fillN(a - b, 'b'), ...fillN(b, 'o')]]],
  }[type]();
  const W = Math.max(260, ...rows.map(([, ks]) => X(Math.min(ks.length, per) - 1, per) + 12));
  return `<div class="sfig" role="img" aria-label="まるの え">${rows.map(([name, ks]) => `<p>${name}</p><svg viewBox="0 0 ${W} ${Math.ceil(ks.length / per) * 27}" style="max-width:${Math.round(W * 1.1)}px">${circles(ks, per)}</svg>`).join('')}</div>`;
}

/* ---------- 2・3年：テープの図。open：答えが分かったあと ---------- */
const part = (cls, flex, t = '') => `<i class="${cls}" style="flex:${flex}">${t}</i>`, total = t => `<div class="tot"><span>${t}</span></div>`, ends = (l, r = '') => `<div class="ends"><span>${l}</span><span>${r}</span></div>`;
function tape(p, open) {
  const {type, a, b, ans, unit, au, q, m, pair, bar} = p, w = k => k === 'ans' && !open ? '？' : `${p[k]}${unit}`;
  if (bar) { // bar：左と右の部分が、a・b・ans のどれか。のこりの1つが全体。pair：2本のテープをくらべるときの名前 [長いほう, 短いほう]
    const [l, r] = bar, whole = ['a', 'b', 'ans'].find(k => !bar.includes(k)), at = Math.max(26, Math.min(74, p[l] / p[whole] * 100));
    return pair ? `<p>${pair[0]}</p><div class="tp">${part('A', 1, w(whole))}</div><p>${pair[1]}</p><div class="tp gap">${part('B', `0 0 ${at}%`, w(l))}${part('D', 1, w(r))}</div>`
      : `${total(w(whole))}<div class="tp">${part('A', `0 0 ${at}%`, w(l))}${part('B', 1, w(r))}</div>`;
  }
  if (type === 'mul') return `${total(w('ans'))}<div class="tp">${part('A', 1).repeat(b)}</div>${ends(`1つ分 <b>${a}${unit}</b>`, `${b}つ分`)}`;
  if (type === 'share') return `${total(`${a}${unit}`)}<div class="tp">${part('A', 1).repeat(b)}</div>${ends(`1つ分 <b>${w('ans')}</b>`, `${b}つ分`)}`;
  if (type === 'fold') return `<p>${pair[1]} <b>${b}${au}</b></p><div class="tp" style="width:${100 / ans}%">${part('B', 1)}</div>${ends(`${pair[0]} <b>${a}${au}</b>`, `${open ? ans : '？'}倍`)}<div class="tp">${part('A', 1).repeat(open ? ans : 1)}</div>`;
  // group・up・down：答えが分かる前は、いくつに分けられるかも、あまりがあるかも、図から分からないようにする
  return open ? `${total(`${a}${au}`)}<div class="tp">${part('A', b).repeat(q)}${m ? part('R', m) : ''}</div>${ends(`${b}${au}が ${q}つ分`, m ? `あまり ${m}${au}` : '')}`
    : `${total(`${a}${au}`)}<div class="tp">${part('A', '0 0 17%').repeat(2)}${part('Q', 1, '？')}</div>${ends(`1つ分 <b>${b}${au}</b>`)}`;
}
const figure = (p, open) => p.young ? dots(p) : `<div class="sfig" role="img" aria-label="テープの 図">${tape(p, open)}</div>`;

export function renderStory(el, item, {answer}) {
  const {p} = item;
  let v = '', hintUsed = false, done = false;
  item.why = '';
  // 文章は、言葉のまとまりごとに折り返す
  el.innerHTML = `<p class="wq">${p.text.replace(/[^ 、。]+[、。]?/g, '<span>$&</span><wbr>')}</p><div class="wfigs">${p.young ? '' : figure(p)}</div>
    <div class="wmain"><div class="wans"><span class="wbox" role="status"></span><span>${p.unit}</span></div>
    <div class="pad" role="group" aria-label="数字">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(k => `<button data-key="${k}">${k}</button>`).join('')}<button class="del" data-key="del">けす</button></div>
    <p class="hint" role="status"></p><div class="row tools"><button class="btn s" data-hint>ヒント</button><button class="btn" data-check>こたえあわせ</button></div></div>`;
  const $ = s => el.querySelector(s), box = $('.wbox'), draw = () => {
    box.innerHTML = v || '<small>こたえ</small>'; box.setAttribute('aria-label', `こたえ ${v || '空き'}`);
    if (!done) $('[data-check]').disabled = !v;
  };
  const press = k => { v = k === 'del' ? v.slice(0, -1) : v === '0' ? k : v.length < MAX ? v + k : v; draw(); };
  const check = () => {
    if (done || !v) return;
    const {ok, why} = judge(p, Number(v));
    done = true; item.why = why; $('.wans').classList.add(ok ? 'yes' : 'no');
    for (const s of ['.pad', '.hint', '.tools']) $(s).remove(); // 説明がすぐ見えるように、もう使わないものは片付ける
    if (p.young) $('.wfigs').innerHTML = figure(p);
    answer(ok ? 'correct' : 'incorrect', {hintUsed});
  };
  item.reveal = () => { $('.wfigs').innerHTML = figure(p, true); }; // 答えを出すときに、共通の画面から index.js を通って呼ばれる
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || done) return;
    if (b.dataset.key) press(b.dataset.key);
    else if ('hint' in b.dataset) { hintUsed = true; b.disabled = true; $('.hint').textContent = item.hint; if (p.young) $('.wfigs').innerHTML = figure(p); }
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
  return () => { el.onclick = null; item.reveal = null; document.removeEventListener('keydown', keys); };
}
