// わり算の筆算（1けた・2けたでわる）の問題づくり・すすみ方・答え合わせ（計算だけ。画面は divideview.js）
const int = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1)), len = x => String(x).length, quo = (a, b) => Math.floor(a / b);
// 見当：2けたでわるときは、一のくらいを 0とみて わる。この形なら、見当は「ちょうど」か「大きすぎる」のどちらかになる
const guess = (cur, b) => b < 10 ? quo(cur, b) : quo(quo(cur, 10), quo(b, 10));
// 正しいすすみ方。くらいごとに {d おろす数, cur 今の数, t たてる数, e 見当, r のこり, wait まだたたない}
export function walk(a, b) {
  let cur = 0, on = false;
  return [...String(a)].map(Number).map(d => {
    cur = cur * 10 + d; const t = quo(cur, b), s = {d, cur, t, e: guess(cur, b), r: cur - t * b, wait: !on && !t};
    if (t) on = true;
    cur = s.r; return s;
  });
}
const over = (a, b) => walk(a, b).filter(s => s.t).map(s => s.e > 9 ? 99 : s.e - s.t); // 見当を直す回数
const no0 = (a, b) => !String(quo(a, b)).includes('0'), exact = (a, b) => a % b === 0, size = (a, b, n) => len(quo(a, b)) === n && quo(a, b) > 0;
const A2 = () => int(10, 99), A3 = () => int(100, 999), B1 = () => int(2, 9), B2 = () => int(11, 99);
const is = (a, b, n, m) => len(a) === n && len(b) === m && (m === 1 ? b > 1 : b % 10 > 0);
// 型 → [わられる数, わる数, 条件, 半分ずつ出す形（なければ書かない）]。条件に合うまでえらび直す。公開したあとは、型の名前と条件を変えない（記録とつながらなくなるため）
const RULE = {
  'div1-exact': [A2, B1, (a, b) => is(a, b, 2, 1) && size(a, b, 2) && no0(a, b) && exact(a, b)],
  'div1-rest': [A2, B1, (a, b) => is(a, b, 2, 1) && size(a, b, 2) && no0(a, b) && !exact(a, b)],
  'div1-three': [A3, B1, (a, b) => is(a, b, 3, 1) && size(a, b, 3) && no0(a, b), exact],
  'div1-short': [A3, B1, (a, b) => is(a, b, 3, 1) && size(a, b, 2) && no0(a, b), exact],
  'div1-zero': [A3, B1, (a, b) => is(a, b, 3, 1) && size(a, b, 3) && String(quo(a, b)).split('0').length === 2, (a, b) => quo(a, b) % 10 === 0],
  'div2-exact': [A2, B2, (a, b) => is(a, b, 2, 2) && quo(a, b) > 1 && exact(a, b) && over(a, b)[0] === 0],
  'div2-rest': [A2, B2, (a, b) => is(a, b, 2, 2) && quo(a, b) > 1 && !exact(a, b) && over(a, b)[0] === 0],
  'div2-fix': [A2, B2, (a, b) => is(a, b, 2, 2) && quo(a, b) > 1 && [1, 2].includes(over(a, b)[0])],
  'div2-three': [A3, B2, (a, b) => is(a, b, 3, 2) && quo(a, b) > 1 && quo(a, b) < 10 && over(a, b)[0] <= 2, (a, b) => over(a, b)[0] > 0],
  'div2-two': [A3, B2, (a, b) => is(a, b, 3, 2) && size(a, b, 2) && no0(a, b) && over(a, b).every(n => n < 2), exact],
};
export const DIVIDE = Object.keys(RULE);

// key：問題の番号に入れる数字（記録から同じ問題を作り直せる）。D：わられる数の数字（左から）
const toP = (type, a, b) => RULE[type][2](a, b) ? {type, a, b, D: [...String(a)].map(Number), key: `d${a}_${b}`} : null;
export function build(type, key) {
  const m = RULE[type] && /^d([1-9]\d*)_([1-9]\d*)$/.exec(key);
  return m ? toP(type, Number(m[1]), Number(m[2])) : null;
}
// 新しい問題を1つ作る。skip：このごろ出した問題
export function make(type, skip = []) {
  const [A, B, , half] = RULE[type], want = Math.random() < .5;
  let p = null;
  for (let i = 0; i < 9000; i++) { const q = toP(type, A(), B()); if (q && (!half || half(q.a, q.b) === want)) { p = q; if (!skip.includes(q.key)) break; } }
  return p;
}
export const text = p => `${p.a}÷${p.b}`;
export const answerText = p => `${quo(p.a, p.b)}${p.a % p.b ? ` あまり ${p.a % p.b}` : ''}`;

// 押したキー（数字と next）のならびから、画面のようすを作り直す。「けす」は、さいごのキーを取るだけですむ
//   返すもの：phase q たてる・p かける・r ひく・end おわり、i 今のくらい（左から）、cur 今の数、q たてた数、n 欄の数、buf 欄に入れた数字（一のくらいから）、
//   rows 段 {s 数字, end 右はしのくらい, line 下に線をひく長さ}、steps くらいごとの計算、rest あまり、stop 先に進めないとき {say 言葉, back 何番目のキーまで もどすか}
export function replay({a, b, D}, log) {
  const s = {phase: 'q', i: 0, cur: D[0], on: false, q: [], n: 0, buf: [], rows: [], steps: [], stop: null}, last = D.length - 1;
  let from = 0, qAt = 0; // from：今の段を入れはじめたキー、qAt：数をたてたキー
  const down = (rest, k) => { // つぎの数をおろす。おろす数がなければ、おわり
    if (s.i === last) { s.phase = 'end'; s.rest = rest; return; }
    s.i++; s.cur = rest * 10 + D[s.i]; s.phase = 'q'; from = k + 1;
    Object.assign(s.rows.at(-1), {s: String(s.cur), end: s.i});
  };
  for (const [k, key] of log.entries()) {
    const halt = (say, back) => { s.stop = {say, back}; return s; }, {cur} = s;
    if (s.phase === 'q') {
      if (key === 'next') {
        if (cur >= b) return halt(`${cur}の 中に ${b}は あるよ。ここに たてよう`, k);
        s.q[s.i] = ''; s.i++; s.cur = cur * 10 + D[s.i]; from = k + 1; continue;
      }
      const d = Number(key);
      if (cur < b) {
        if (!s.on) return halt(`${cur}は ${b}より 小さいから、ここには たたないよ。「つぎ」を 押そう`, k);
        if (d) return halt(`${cur}は ${b}より 小さいね。ここには 何を 書くかな`, k);
        s.q[s.i] = 0; down(cur, k); continue; // 0をたてたら、かける・ひくは とばす
      }
      if (!d) return halt(`${cur}の 中に ${b}は あるよ。0では ないよ`, k);
      if (len(b * d) > len(cur)) return halt(`${cur}から ${b * d}は ひけないね。1 小さくして みよう`, k); // かけた答えが、欄に入らない
      Object.assign(s, {on: true, phase: 'p', buf: [], n: len(cur)}); s.q[s.i] = d; qAt = k; from = k + 1; continue;
    }
    if (key !== 'next') s.buf.push(key);
    if (s.buf.length < s.n && key !== 'next') continue;
    const v = Number([...s.buf].reverse().join('')), d = s.q[s.i], right = b * d;
    if (s.phase === 'p') {
      if (v > cur) return right > cur ? halt(`${cur}から ${v}は ひけないね。1 小さくして みよう`, qAt) : halt(`${b}×${d}を 見直そう`, from);
      if (cur - v >= b) return v === right ? halt(`ひいた のこりが ${b}と 同じか、${b}より 大きく なるよ。1 大きくして みよう`, qAt) : halt(`${b}×${d}を 見直そう`, from);
      s.steps.push({cur, d, p: v, row: s.rows.length}); s.rows.push({s: String(v), end: s.i, line: len(cur)});
      Object.assign(s, {phase: 'r', buf: [], n: len(b)}); from = k + 1;
    } else {
      const st = s.steps.at(-1);
      if (v >= b) return halt(`${st.cur}−${st.p}を 見直そう`, from);
      st.r = v; s.rows.push({s: String(v), end: s.i}); s.buf = []; down(v, k);
    }
  }
  return s;
}
// 答え合わせ。s：おわりまで入れたようす。正しいかは、さいごの答えとあまりで決める。row：はじめにずれた段、why：出す言葉
export function judge({a, b}, s) {
  if (Number(s.q.join('')) === quo(a, b) && s.rest === a % b) return {ok: true, row: -1, why: ''};
  for (const t of s.steps) {
    if (t.p !== b * t.d) return {ok: false, row: t.row, why: `${b}×${t.d}を 見直そう`};
    if (t.r !== t.cur - t.p) return {ok: false, row: t.row + 1, why: `${t.cur}−${t.p}を 見直そう`};
  }
  return {ok: false, row: -1, why: ''};
}

// いま入れているところに合わせたヒント
export function hint({b}, {phase, cur, q, i, steps}) {
  if (phase === 'end') return '';
  if (phase === 'p') return `${b}×${q[i]}の 答えを 書こう`;
  if (phase === 'r') return `${steps.at(-1).cur}−${steps.at(-1).p}の 答えを 書こう`;
  if (cur < b) return `${cur}と ${b}は どちらが 大きいかな`;
  if (b < 10) return `${cur}の 中に ${b}は いくつ あるかな`;
  const c = quo(cur, 10), t = quo(b, 10);
  return `${cur % 10 ? `${cur}を ${c * 10}、` : ''}${b}を ${t * 10}と みて、${c}÷${t}で 見当を つけよう${guess(cur, b) > 9 ? '。9より 大きいときは 9から ためそう' : ''}`;
}
// 答え合わせのあとの説明（1行ずつ）
export function lines(p) {
  const {a, b} = p, out = [], w = walk(a, b), big = b > 9, one = quo(a, b) < 10;
  w.forEach((s, i) => {
    const place = `${'一十百'[w.length - 1 - i]}のくらい`, {cur, t, e, r} = s;
    if (s.wait) { if (!big) out.push(`${place}には たたない`); return; }
    if (w.slice(0, i).some(x => x.t)) out.push(`${s.d}を おろして ${cur}`);
    if (!t) { out.push(`${cur}は ${b}より 小さいので、0を たてる`); return; }
    if (big && e > t) out.push(`${quo(cur, 10) * 10}÷${quo(b, 10) * 10}と みると ${e}`, `${Array.from({length: e - t}, (_, j) => `${b}×${e - j}＝${b * (e - j)}`).join('、')}で ひけないので、${t}に する`);
    if (big && one) out.push(`${b}×${t}＝${b * t}`, `${cur}−${b * t}＝${r}`);
    else out.push(`${big ? '' : `${place} `}${cur}÷${b}は ${t}${r ? ` あまり ${r}` : ''}`);
  });
  return [...out, `${text(p)}＝${answerText(p)}`, `たしかめ ${b}×${quo(a, b)}${a % b ? `＋${a % b}` : ''}＝${a}`];
}
