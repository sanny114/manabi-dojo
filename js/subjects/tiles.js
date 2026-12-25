// ならべる問題の画面（どの教科からも使える）。タップだけで最後までできる。
// item：{kind: 'letters'（文字）|'words'（ことば）, acceptedOrders: [正しい並び, ほかの正しい並び…], end: 文の終わりの記号, lang: 言語, hint}
import {shuffle, esc} from '../core/util.js';

const norm = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase();
const key = list => list.map(norm).join('\n');
export const isRight = (item, list) => item.acceptedOrders.some(o => key(o) === key(list));
// 最初から正解の並びにならないように混ぜる（全部同じ文字のときは、そのまま）
export function jumble(item) {
  let out = [...item.acceptedOrders[0]];
  for (let i = 0; i < 100 && isRight(item, out); i++) out = shuffle(out);
  return out;
}

export function renderTiles(el, item, {answer}, top = '') {
  const tiles = jumble(item), slots = tiles.map(() => null), unit = item.kind === 'letters' ? '文字' : 'ことば';
  const lang = item.lang ? ` lang="${item.lang}"` : '';
  let order = [], hintUsed = false; // order：置いた順（ひとつもどす に使う）
  el.innerHTML = `${top}<div class="slots ${item.kind}" role="group" aria-label="こたえ"></div>
    <div class="tray ${item.kind}" role="group" aria-label="えらぶ${unit}">${tiles.map((t, i) => `<button data-tile="${i}"${lang}>${esc(t)}</button>`).join('')}</div>
    <p class="sr" role="status"></p><p class="hint" role="status"></p>
    <div class="row tools"><button class="btn s" data-undo>ひとつもどす</button><button class="btn s" data-reset>さいしょから</button><button class="btn s" data-hint>ヒント</button></div>
    <button class="btn wide" data-check>こたえあわせ</button>`;
  const $ = s => el.querySelector(s), tray = [...el.querySelectorAll('[data-tile]')];
  const draw = () => {
    $('.slots').innerHTML = slots.map((t, i) => t === null ? '<span class="slot"></span>' : `<button class="slot" data-slot="${i}"${lang} aria-label="${esc(tiles[t])} をもどす">${esc(tiles[t])}</button>`).join('') + (item.end ? `<span class="end">${esc(item.end)}</span>` : '');
    tray.forEach((b, i) => { b.disabled = slots.includes(i); });
    $('[data-check]').disabled = slots.includes(null);
    $('[data-undo]').disabled = $('[data-reset]').disabled = !order.length;
    $('.sr').textContent = order.length ? `いまの答え ${slots.map(t => t === null ? '空き' : tiles[t]).join(' ')}` : '';
  };
  const free = i => { slots[i] = null; order = order.filter(x => x !== i); draw(); };
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || !el.contains(b)) return;
    const keyboard = e.detail === 0; // キーボードで操作しているときは、次に押すところへ移す
    if (b.dataset.tile) {
      const i = slots.indexOf(null);
      if (i < 0) return;
      slots[i] = Number(b.dataset.tile); order.push(i); draw();
      if (keyboard) (tray.find(x => !x.disabled) || $('[data-check]')).focus({preventScroll: true});
    } else if (b.dataset.slot) {
      const t = slots[b.dataset.slot]; free(Number(b.dataset.slot));
      if (keyboard) tray[t].focus({preventScroll: true});
    } else if ('undo' in b.dataset) free(order.at(-1));
    else if ('reset' in b.dataset) { slots.fill(null); order = []; draw(); }
    else if ('hint' in b.dataset) { hintUsed = true; b.disabled = true; $('.hint').textContent = item.hint; }
    else if ('check' in b.dataset) {
      const ok = isRight(item, slots.map(t => tiles[t]));
      $('.slots').classList.add(ok ? 'yes' : 'no');
      answer(ok ? 'correct' : 'incorrect', {hintUsed});
    }
  };
  draw();
  return () => { el.onclick = null; };
}
