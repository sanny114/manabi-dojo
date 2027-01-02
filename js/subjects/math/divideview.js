// わり算の筆算の画面：「たてる・かける・ひく」を1けたずつ入れる。「おろす」は画面がする。直すときは「けす」で1つずつもどる。でんたくは付けない
import {text, answerText, lines, replay, judge, hint} from './divide.js';

const MINUS = '<span class="minus" role="img" aria-label="ひく"></span>';
export const label = p => `<span class="feq t">${text(p)}＝${answerText(p)}</span>`;
export const steps = p => `<ul class="steps plain keep">${lines(p).map(t => `<li><span class="feq t">${t.replace(/\d+(?:[＋−×÷＝]\d+)+/g, '<span class="eqn">$&</span>').replace(/−/g, MINUS)}</span></li>`).join('')}</ul>`;

const CURVE = '<svg viewBox="0 0 20 45" preserveAspectRatio="none" aria-hidden="true"><path d="M5 2H20M5 2C14 14 14 31 5 44" vector-effect="non-scaling-stroke"/></svg>';
export function renderDivide(el, item, {answer}) {
  const {p} = item, L = p.D.length, cols = Array.from({length: L}, (_, i) => i);
  let log = [], s = replay(p, log), say = '', at = '', hintUsed = false, done = null; // log：押したキー、say：出している言葉、at：言葉を出したところ（先に進んだら消す）、done：答え合わせの結果
  item.why = '';
  el.innerHTML = `<div class="dv" style="--n:${L};--bn:${Math.max(1.3, String(p.b).length)}" role="group" aria-label="${text(p)}"></div>
    <div class="pad two" role="group" aria-label="数字">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(k => `<button data-key="${k}">${k}</button>`).join('')}<button class="del" data-key="del">けす</button><button class="nx" data-key="next">つぎ</button></div>
    <p class="hint" role="status"></p><div class="row tools"><button class="btn s" data-hint>ヒント</button><button class="btn" data-check>こたえあわせ</button></div>`;
  const $ = q => el.querySelector(q), where = () => `${s.phase}${s.i}`;
  const almost = () => s.phase === 'r' && s.i === L - 1 && s.buf.length > 0; // さいごのひき算は、左の欄が空いていても答え合わせできる
  const ready = () => s.phase === 'end' || almost();
  const canNext = () => s.phase === 'q' ? !s.on && s.i < L - 1 : s.phase !== 'end' && s.buf.length > 0 && !almost();
  // 数字を、右はしのくらい（end）にそろえて並べる
  const cells = ({s: str, end, line = 0}) => cols.map(c => { const x = c <= end ? str[str.length - 1 - end + c] ?? '' : ''; return `<i class="${x && 'v'}${c <= end && c > end - line ? ' u' : ''}">${x}</i>`; }).join('');
  const boxes = name => `<div class="dr"><span class="dn">${name}</span>${cols.map(c => { const k = s.i - c; return k < 0 || k >= s.n ? '<i></i>' : `<i class="dx${k === s.buf.length ? ' on' : ''}">${s.buf[k] ?? ''}</i>`; }).join('')}</div>`;
  const draw = () => {
    const top = s.phase === 'q';
    $('.dv').innerHTML = `<div class="dr dq${done?.ok ? ' good' : ''}"><span class="dn">${top ? 'たてる' : ''}</span>${cols.map(c => top && c >= s.i ? `<i class="dx${c === s.i ? ' on' : ''}"></i>` : `<i class="${String(s.q[c] ?? '') && 'v'}">${s.q[c] ?? ''}</i>`).join('')}</div>
      <div class="dr da"><span>${[...String(p.b)].map(x => `<b>${x}</b>`).join('')}${CURVE}</span>${cells({s: String(p.a), end: L - 1})}</div>
      ${s.rows.map((r, i) => { const bad = done?.row === i; return `<div class="dr${r.line ? ' dl' : ''}${bad ? ' bad' : done?.ok && i === s.rows.length - 1 ? ' good' : ''}"><span class="dn">${bad ? 'ここ' : ''}</span>${cells(r)}</div>`; }).join('')}
      ${done ? '' : s.phase === 'p' ? boxes('かける') : s.phase === 'r' ? boxes('ひく') : ''}`;
    if (done) return;
    if (at !== where()) say = '';
    $('.hint').textContent = say.replace('1 ', '1\u00a0'); // 「1」だけが行の終わりに残らないようにする
    $('[data-check]').disabled = !ready(); $('[data-hint]').disabled = s.phase === 'end'; $('.nx').disabled = !canNext(); $('.del').disabled = !log.length;
  };
  // キーをやり直して、先に進めないところなら、言葉を出してもどす（記録はしない。ヒントを使ったことにもしない）
  const go = keys => {
    s = replay(p, log = keys);
    const {stop} = s;
    if (stop) { s = replay(p, log = log.slice(0, stop.back)); say = stop.say; at = where(); }
    draw();
    return !stop;
  };
  const press = k => { if (k === 'del') go(log.slice(0, -1)); else if (k === 'next' ? canNext() : s.phase !== 'end') go([...log, k]); };
  const check = () => {
    if (done || !ready() || s.phase !== 'end' && !go([...log, 'next'])) return;
    done = judge(p, s); item.why = done.why; draw();
    for (const q of ['.pad', '.hint', '.tools']) $(q).remove(); // 説明がすぐ見えるように、もう使わないものは片付ける
    answer(done.ok ? 'correct' : 'incorrect', {hintUsed});
  };
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || done) return;
    if (b.dataset.key) press(b.dataset.key);
    else if ('hint' in b.dataset) { hintUsed = true; say = hint(p, s); at = where(); draw(); }
    else if ('check' in b.dataset) check();
  };
  // パソコンのキーボードでも入れられる
  const keys = e => {
    if (done || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') { e.preventDefault(); press('del'); }
    else if (e.key === 'Enter' && !e.target.closest?.('button:not(:disabled)')) { e.preventDefault(); check(); }
  };
  document.addEventListener('keydown', keys);
  draw();
  return () => { el.onclick = null; document.removeEventListener('keydown', keys); };
}
