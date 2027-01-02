// 段のある筆算（かけ算）の画面：とちゅうの段も、一のくらいから1けたずつ入れる。次に入れる段だけを順に出す。でんたくは付けない
import {text, answerText, help, judge} from './multiply.js';

export const label = p => `<span class="feq t">${text(p)}＝${answerText(p)}</span>`;
export const steps = p => `<ul class="steps plain keep">${help(p).lines.map(t => `<li><span class="feq t">${t.replace(/\d+(?:[＋×＝]\d+)+/g, '<span class="eqn">$&</span>')}</span></li>`).join('')}</ul>`;

const PLACE = ['一', '十', '百', '千', '万'], seq = n => Array.from({length: n}, (_, i) => i);
export function renderRows(el, item, {answer}) {
  const {a, b, rows} = item.p, many = rows.length > 1, end = rows.length - 1, C = Math.max(...rows.map(r => r.n + r.sh)); // C：列の数
  const v = rows.map(r => seq(r.n).map(() => '')); // v[段][くらい]：入れた数字。一のくらいから
  let row = 0, at = 0, shown = 1, hintUsed = false, done = null; // shown：出している段の数、done：答え合わせの結果
  item.why = '';
  const given = (x, mark) => `<div class="hr"><b>${mark}</b>${[...String(x).padStart(C)].map(c => `<b>${c.trim()}</b>`).join('')}</div>`;
  el.innerHTML = `<div class="hs${C > 4 ? ' five' : ''}" style="--n:${C}"><div role="img" aria-label="${text(item.p)}">${given(a, '')}${given(b, '×')}</div><hr><div data-rows></div></div>
    <div class="pad${many ? ' two' : ''}" role="group" aria-label="数字">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(k => `<button data-key="${k}">${k}</button>`).join('')}<button class="del" data-key="del">けす</button>${many ? '<button class="nx" data-key="next">つぎ</button>' : ''}</div>
    <p class="hint" role="status"></p><div class="row tools"><button class="btn s" data-hint>ヒント</button><button class="btn" data-check>こたえあわせ</button></div>`;
  const $ = s => el.querySelector(s), msg = $('.hint');
  // うまった段：一のくらいから、すきまなく入っている（左の欄は、空いたままでよい）
  const full = i => { const s = v[i].join(''); return !!s && v[i].findLastIndex(Boolean) === s.length - 1; };
  const ready = () => shown === rows.length && rows.every((_, i) => full(i));
  const name = i => !many ? 'こたえ' : i === end ? 'たし算' : `${i + 1}だん目`;
  const draw = () => {
    const on = el.contains(document.activeElement) && document.activeElement.dataset.box; // 段を作り直しても、えらんでいた欄から外れないようにする
    $('[data-rows]').innerHTML = rows.slice(0, shown).map((r, i) => {
      const bad = done?.bad.includes(i), cls = bad ? 'no' : done?.ok && i === end ? 'yes' : done || i !== row ? 'in' : '';
      const cells = seq(C).map(c => {
        const k = C - 1 - c - r.sh, x = v[i][k], n = PLACE[k + r.sh];
        return k < 0 || k >= r.n ? '<i></i>' : `<button class="fbox${done && !x ? ' none' : ''}" data-box="${i}-${k}" aria-pressed="${!done && i === row && k === at}" aria-label="${name(i)} ${n}のくらい ${x || '空き'}">${x || (i === row && !done ? `<small>${n}</small>` : '')}</button>`;
      });
      return `${i && i === end ? '<hr>' : ''}<div class="hr ${cls}" role="group" aria-label="${name(i)}"><span class="here">${bad ? 'ここ' : ''}</span>${cells.join('')}</div>`;
    }).join('');
    if (on) $(`[data-box="${on}"]`)?.focus({preventScroll: true});
    if (done) return;
    $('[data-check]').disabled = !ready(); $('[data-hint]').disabled = msg.textContent === item.hint;
    if (many) $('.nx').disabled = row === end || !full(row);
  };
  const down = () => { if (row < end && full(row)) { row++; at = 0; shown = Math.max(shown, row + 1); } };
  const press = k => {
    if (k === 'next') down();
    else if (k === 'del') { // 空の欄で押したら、1つ前の欄を消す
      if (!v[row][at]) { if (at) at--; else if (row) { row--; at = Math.max(0, v[row].findLastIndex(Boolean)); } }
      v[row][at] = '';
    } else { v[row][at] = k; if (at < rows[row].n - 1) at++; else down(); } // 左はしまで入れたら、つぎの段にうつる
    draw();
  };
  const check = () => {
    if (done || !ready()) return;
    done = judge(item.p, v.map(r => Number([...r].reverse().join('')))); item.why = done.why; draw();
    for (const s of ['.pad', '.hint', '.tools']) $(s).remove(); // 説明がすぐ見えるように、もう使わないものは片付ける
    answer(done.ok ? 'correct' : 'incorrect', {hintUsed});
  };
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || done) return;
    if (b.dataset.box) { [row, at] = b.dataset.box.split('-').map(Number); draw(); }
    else if (b.dataset.key) press(b.dataset.key);
    else if ('hint' in b.dataset) { hintUsed = true; msg.textContent = item.hint; draw(); }
    else if ('check' in b.dataset) check();
  };
  // パソコンのキーボードでも入れられる
  const keys = e => {
    if (done || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') { e.preventDefault(); press('del'); }
    else if (e.key === 'Enter' && !e.target.closest?.('button:not(.fbox, :disabled)')) { e.preventDefault(); check(); }
  };
  document.addEventListener('keydown', keys);
  draw();
  return () => { el.onclick = null; document.removeEventListener('keydown', keys); };
}
