// 画面の切り替え（アドレスの # から後ろで決める）
import {stop} from '../core/speech.js';

const routes = [];
let leave = null, guard = null, seq = 0, view = null;

// screen(el, 引数) は el に中身を作る。画面を離れるときの後片付けがあれば関数を返す
export const route = (pattern, screen) => routes.push([pattern.split('/'), screen]);
// 学習の途中など、離れる前に確認したいときに使う。fn が false を返したら移動しない
export const setGuard = fn => { guard = fn; };

export async function go(hash, {replace = false, force = false} = {}) {
  if (guard && !force && !(await guard())) return false;
  guard = null;
  // 同じ画面への移動は、履歴を増やさずに作り直すだけ
  if (replace || location.hash === hash || (hash === '#/' && !location.hash)) history.replaceState(null, '', hash);
  else history.pushState(null, '', hash);
  await render();
  return true;
}

function match(hash) {
  const parts = (hash || '#/').slice(1).split('/').map(s => { try { return decodeURIComponent(s); } catch (e) { return ''; } });
  for (const [pat, screen] of routes) {
    if (pat.length !== parts.length) continue;
    if (pat.every((p, i) => p[0] === ':' || p === parts[i])) return [screen, parts.filter((_, i) => pat[i][0] === ':')];
  }
  return null;
}

export async function render() {
  const my = ++seq;
  guard = null;
  stop();
  document.querySelectorAll('dialog').forEach(d => d.close());
  if (leave) { const f = leave; leave = null; f(); }
  const m = match(location.hash);
  if (!m) { history.replaceState(null, '', '#/'); return render(); }
  const el = document.createElement('div');
  let clean = null;
  try { clean = await m[0](el, ...m[1]); }
  catch (e) {
    console.error(e);
    el.innerHTML = `<section class="card"><h2>うまく開けませんでした</h2><p>もう一度ためしてください。なおらないときは、アプリを閉じて開き直してください。</p><button class="btn">もう一度</button></section>`;
    el.querySelector('button').onclick = render;
  }
  if (my !== seq) { if (typeof clean === 'function') clean(); return; } // 準備中に別の画面へ移った
  leave = typeof clean === 'function' ? clean : null;
  view.replaceChildren(el);
  window.scrollTo(0, 0);
  view.focus({preventScroll: true});
}
export function startRouter(el) {
  view = el;
  window.addEventListener('hashchange', render);
  return render();
}
