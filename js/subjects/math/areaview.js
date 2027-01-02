// 図形こうぼうの画面：図を見て、面積（または辺の長さ）の数字を入れる。図は、書いてある長さのとおりに、ここで線をひいて作る
// ヒントのボタンと、答え合わせのあとに、図が動く。引っぱる操作はない
import {judge, run} from './area.js';

const MINUS = '<span class="minus" role="img" aria-label="ひく"></span>', feq = t => t.replace(/−/g, MINUS);
const MAX = 3, TIME = 1800; // 入れられる桁の数、図が動く時間（ミリ秒）
export const ICON = '<svg class="shapes" viewBox="0 0 52 38"><path d="M3 34h22L17 6z"/><path d="M27 34h15l7-18H34z"/></svg>';

/* ---------- 図の形（長さは cm、上がプラス）。t：0＝はじめ、1＝ヒントや答えのあと ---------- */
const turn = (pts, [cx, cy], t) => { const c = Math.cos(Math.PI * t), s = Math.sin(Math.PI * t); return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); };
const mid = ([a, b], [c, d]) => [(a + c) / 2, (b + d) / 2], rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], R = n => Array.from({length: n}, (_, i) => i);
const square4 = (w, h) => [[[0, 0], 1, 1], [[w, 0], -1, 1], [[w, h], -1, -1], [[0, h], 1, -1]];
// polys：[クラス, 点]、lines：[クラス, 点, 点]、ra：直角のしるし [角, 横の向き, たての向き]、dims：はばの線 [点, 点, 右へのずれ, 下へのずれ]
// labels：[字, 場所, 右へのずれ, 下へのずれ, 濃さ]。ずれは画面の上の大きさ
const FIG = {
  grid: ({rows, halves}, t) => ({
    polys: [...rows.flatMap((w, i) => R(w).map(x => ['base', rect(x, rows.length - 1 - i, 1, 1)])), ...halves.map(i => { const y = rows.length - 1 - i; return [t ? 'move' : 'base', [[rows[i], y], [rows[i] + 1, y], [rows[i], y + 1]]]; })],
    labels: [['1ますは 1cm²', [Math.max(...rows) / 2, 0], 0, 19]],
  }),
  rect: ({a, b}, t) => ({polys: [['base', rect(0, 0, b, a)]], lines: t ? [...R(b - 1).map(i => ['cell', [i + 1, 0], [i + 1, a]]), ...R(a - 1).map(i => ['cell', [0, i + 1], [b, i + 1]])] : [], ra: square4(b, a), labels: [[`${a}cm`, [0, a / 2], -28, 0], [`${b}cm`, [b / 2, 0], 0, 19]]}),
  side: ({a, b, wide, eq}, t) => ({polys: [['base', rect(0, 0, b, a)]], ra: square4(b, a), labels: [[wide ? `${a}cm` : '□cm', [0, a / 2], -28, 0], [wide ? '□cm' : `${b}cm`, [b / 2, 0], 0, 19], ...(t ? [[eq, [b / 2, a], 0, -15]] : [])]}),
  dent({H, W, h, w, corner}, t) { // もとは右上がかけた形で、corner で左右・上下を入れかえる
    const left = corner % 2, low = corner > 1, f = ([x, y]) => [left ? W - x : x, low ? H - y : y], sx = left ? -1 : 1, sy = low ? -1 : 1;
    return {polys: [['base', [[0, 0], [W, 0], [W, H - h], [W - w, H - h], [W - w, H], [0, H]].map(f)], ...(t ? [['ghost', rect(W - w, H - h, w, h).map(f)]] : [])],
      labels: [[`${H}cm`, f([0, H / 2]), -28 * sx, 0], [`${W}cm`, f([W / 2, 0]), 0, low ? -15 : 19], [`${h}cm`, f([W - w, H - h / 2]), 25 * sx, 0], [`${w}cm`, f([W - w / 2, H - h]), 0, 15 * sy]]};
  },
  para({b, h, s}, t) {
    const d = run(h, s), end = [[0, 0], [d, 0], [d, h]];
    return {polys: t ? [['ghost', end], ['base', [[d, 0], [b, 0], [b + d, h], [d, h]]], ['move', end.map(([x, y]) => [x + b * t, y])]] : [['base', [[0, 0], [b, 0], [b + d, h], [d, h]]]],
      lines: [['h', [d, 0], [d, h]]], ra: [[[d, 0], 1, 1]], labels: [[`${b}cm`, [b / 2 + d * t, 0], 0, 19], [`${h}cm`, [d, h / 2], 25, 0], [`${s}cm`, [d / 2, h / 2], -25, -8, 1 - t]]};
  },
  tri({b, h, s}, t) {
    const d = run(h, s), P = [[0, 0], [b, 0], [d, h]];
    return {polys: [...(t ? [['move', turn(P, mid(P[1], P[2]), t)]] : []), ['base', P]], lines: [['h', [d, 0], [d, h]]], ra: [[[d, 0], 1, 1]], labels: [[`${b}cm`, [b / 2, 0], 0, 19], [`${h}cm`, [d, h * .38], 25, 0], [`${s}cm`, [d / 2, h / 2], -25, -8, 1 - t]]};
  },
  triout({b, h, s}, t) {
    const e = run(h, s), P = [[0, 0], [b, 0], [b + e, h]], foot = [b + e, 0];
    return {polys: [...(t ? [['move', turn(P, mid(P[0], P[2]), t)]] : []), ['base', P]], lines: [[t ? 'ext on' : 'ext', P[1], foot], ['h', foot, P[2]]], ra: [[foot, -1, 1]], labels: [[`${b}cm`, [b / 2, 0], 0, 19], [`${h}cm`, [b + e, h * .76], 28, 0], [`${s}cm`, [b + e * .28, h * .28], 25, 0, 1 - t]]};
  },
  trap({a, b, h}, t) {
    const o = (b - a) * .4, P = [[0, 0], [b, 0], [o + a, h], [o, h]];
    return {polys: [...(t ? [['move', turn(P, mid(P[1], P[2]), t)]] : []), ['base', P]], lines: [['h', [o, 0], [o, h]]], ra: [[[o, 0], 1, 1]], labels: [[`${b}cm`, [b / 2, 0], -7 * t, 19], [`${a}cm`, [o + a / 2, h], 0, -14], [`${h}cm`, [o, h / 2], 25, 0], [`${a}cm`, [b + a / 2, 0], 7, 19, Math.max(0, t * 4 - 3)]]};
  },
  rhomb({p, q}, t) {
    const x = p / 2, y = q / 2, V = [[x, 0], [0, y], [-x, 0], [0, -y]];
    return {polys: [...(t ? V.map((v, i) => { const w = V[(i + 1) % 4]; return ['move', turn([[0, 0], v, w], mid(v, w), t)]; }) : []), ['base', V]], lines: [['h', [-x, 0], [x, 0]], ['h', [0, -y], [0, y]]], ra: [[[0, 0], 1, 1]],
      dims: [[[-x, -y], [x, -y], 0, 11], [[x, -y], [x, y], 11, 0]], labels: [[`${p}cm`, [0, -y], 0, 25], [`${q}cm`, [x, 0], 39, 0]]};
  },
};
FIG.square = FIG.rect;
export const shape = (p, t) => FIG[p.type](p, t);

// 図を、画面の大きさ（W×H）に合わせた線と字にする。はみ出さないように、動いているあいだも大きさを合わせる
const SIDE = 62, TOP = 24, LOW = 35, n1 = x => x.toFixed(1);
export function draw(p, t, W, H) {
  const {polys, lines = [], labels, ra = [], dims = []} = shape(p, t), all = [...polys.flatMap(x => x[1]), ...lines.flatMap(x => x.slice(1))], xs = all.map(q => q[0]), ys = all.map(q => q[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, k = Math.min((W - SIDE * 2) / w, (H - TOP - LOW) / h, 42), r = Math.min(10, k * .8);
  const ox = (W - w * k) / 2, oy = (H + TOP - LOW + h * k) / 2, at = ([x, y]) => [ox + (x - x0) * k, oy - (y - y0) * k], line = (c, [a, b], [d, e]) => `<line class="${c}" x1="${n1(a)}" y1="${n1(b)}" x2="${n1(d)}" y2="${n1(e)}"/>`;
  return polys.map(([c, pts]) => `<polygon class="${c}" points="${pts.map(q => at(q).map(n1).join(' ')).join(' ')}"/>`).join('')
    + lines.map(([c, a, b]) => line(c, at(a), at(b))).join('')
    + ra.map(([q, sx, sy]) => { const [x, y] = at(q); return `<path class="ra" d="M${n1(x + r * sx)} ${n1(y)}v${n1(-r * sy)}h${n1(-r * sx)}"/>`; }).join('')
    + dims.map(([a, b, dx, dy]) => { const [u, v] = [a, b].map(q => { const [x, y] = at(q); return [x + dx, y + dy]; }), end = ([x, y]) => dx ? line('dim', [x - 5, y], [x + 5, y]) : line('dim', [x, y - 5], [x, y + 5]); return line('dim', u, v) + end(u) + end(v); }).join('')
    + labels.filter(l => l[4] !== 0).map(([s, q, dx, dy, o = 1]) => { const [x, y] = at(q); return `<text x="${n1(x + dx)}" y="${n1(y + dy)}" opacity="${o.toFixed(2)}">${s}</text>`; }).join('');
}
const aria = p => `図。長さは ${[...new Set(shape(p, 0).labels.map(l => l[0]))].join('、')}`;
const MOVE = '図を 動かす', BACK = '図を もどす';

export const label = p => `<span class="feq t">${p.label}</span>`;
// 式は、とちゅうで折り返さない。図が動く型には、もう一度見るボタンを付ける（押したときの動きは renderArea にある）
export const steps = p => `<ul class="steps plain csteps asteps">${p.lines.map(t => `<li><span class="feq t">${feq(t.replace(/^(.+の面積)(＝.+)$/, '$1<wbr><span class="eqn">$2</span>').replace(/^[（\d][^ 　]*$/, '<span class="eqn">$&</span>'))}</span></li>`).join('')}${p.one ? `<li><span class="one">${p.one}</span></li>` : ''}</ul>${p.moved ? `<p><button class="btn s" data-move>${BACK}</button></p>` : ''}`;

export function renderArea(el, item, {answer}) {
  const {p} = item, still = matchMedia('(prefers-reduced-motion: reduce)');
  let v = '', t = 0, to = 0, frame = 0, hintUsed = false, done = false; // t：今の図、to：動いていく先
  item.why = '';
  el.innerHTML = `<div class="cmain amain"><p class="wq${p.text.length > 12 ? ' long' : ''}">${p.text.replace(/[^ ]+/g, '<span>$&</span><wbr>')}</p><svg class="afig" role="img" aria-label="${aria(p)}"></svg>
    <div class="ahint" role="status" hidden><p></p>${p.moved ? `<button class="btn s" data-move>${MOVE}</button><p data-moved hidden>${p.moved.map(w => `<span>${w}</span><wbr>`).join('')}</p>` : ''}</div>
    <div class="tans one" role="group" aria-label="こたえ"><span class="fbox" role="status"></span><span>${p.unit}</span></div>
    <div class="pad" role="group" aria-label="数字">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(k => `<button data-key="${k}">${k}</button>`).join('')}<button class="del" data-key="del">けす</button></div>
    <div class="row tools"><button class="btn s" data-hint>ヒント</button><button class="btn" data-check>こたえあわせ</button></div></div>`;
  const $ = s => el.querySelector(s), fig = $('.afig'), box = $('.fbox');
  const paint = () => {
    const W = fig.clientWidth, H = fig.clientHeight; if (!W) return;
    fig.setAttribute('viewBox', `0 0 ${W} ${H}`); fig.innerHTML = draw(p, t, W, H);
    const said = $('[data-moved]'); if (said) said.hidden = t !== 1;
  };
  // 図を動かす。「動きを減らす」の設定の端末では、動かさずに形だけ変える
  const move = goal => {
    cancelAnimationFrame(frame); to = goal;
    document.querySelectorAll('[data-move]').forEach(b => { b.textContent = to ? BACK : MOVE; });
    if (!p.moved || still.matches) { t = to; return paint(); }
    const from = t, time = TIME * Math.abs(to - from); let start;
    const tick = now => { start ??= now; const x = time ? Math.min(1, (now - start) / time) : 1, e = x < .5 ? 2 * x * x : 1 - 2 * (1 - x) ** 2; t = x === 1 ? to : from + (to - from) * e; paint(); if (x < 1) frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
  };
  const show = () => { box.innerHTML = v || '<small>こたえ</small>'; box.setAttribute('aria-label', `こたえ ${v || '空き'}`); if (!done) $('[data-check]').disabled = !v; };
  const press = k => { v = k === 'del' ? v.slice(0, -1) : v === '0' ? k : v.length < MAX ? v + k : v; show(); };
  const check = () => {
    if (done || !v) return;
    const {ok, why} = judge(p, Number(v));
    done = true; item.why = why; $('.tans').classList.add(ok ? 'yes' : 'no');
    for (const s of ['.pad', '.ahint', '.tools']) $(s).remove(); // 説明がすぐ見えるように、もう使わないものは片付ける
    answer(ok ? 'correct' : 'incorrect', {hintUsed});
  };
  item.reveal = () => move(1); // 答えを出すときに、共通の画面から index.js を通って呼ばれる
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || done) return;
    if (b.dataset.key) press(b.dataset.key);
    else if ('hint' in b.dataset) { hintUsed = true; b.disabled = true; $('.ahint p').textContent = item.hint; $('.ahint').hidden = false; if (!p.moved) move(1); }
    else if ('check' in b.dataset) check();
  };
  // 図を動かすボタンは、ヒントの中と、答え合わせの説明の中（この画面の外）にある
  const onMove = e => { if (e.target.closest?.('[data-move]')) move(to ? 0 : 1); };
  // パソコンのキーボードでも入れられる
  const keys = e => {
    if (done || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') { e.preventDefault(); press('del'); }
    else if (e.key === 'Enter' && !e.target.closest?.('button')) { e.preventDefault(); check(); }
  };
  document.addEventListener('click', onMove); document.addEventListener('keydown', keys);
  const size = new ResizeObserver(paint); size.observe(fig); // 画面の向きを変えたときに、描き直す
  show(); paint();
  return () => { cancelAnimationFrame(frame); size.disconnect(); el.onclick = null; item.reveal = null; document.removeEventListener('click', onMove); document.removeEventListener('keydown', keys); };
}
