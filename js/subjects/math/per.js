// 混み具合（1つ分でくらべる）の文章題の問題づくりと答え合わせ（計算だけ。画面は word.js）
// 型（type）… one：1つ分を求める / crowd：どちらが混んでいるか / price：どちらが安いか / rate：1Lあたり・1mあたり / whole：1つ分から全体
// 場面は教材ファイルの scenes にある。同じ場面でも、型によって数の範囲がちがうときは、同じ id で2つに分けて書く
// 問題の番号に入れるのは、数字を入れる型が「場面_何こ分_1つ分」、くらべる型が「場面_何こ分_全体_何こ分_全体」
import {norm} from './ratio.js';
export const PER = ['one', 'crowd', 'price', 'rate', 'whole'];
const TWO = ['crowd', 'price'];
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k]);

// くらべる問題の、2つの組。s：場面、[B, A, b, a]：何こ分・全体・何こ分・全体。k・j は1つ分。条件に合わなければ null（速さの speed.js でも使う）
export function pair(s, [B, A, b, a]) {
  const k = A / B, j = a / b;
  if (![A, a].every(Number.isInteger) || ![B, b].every(x => s.B.includes(x)) || ![k, j].every(x => s.k.includes(x)) || Math.abs(k - j) > s.gap) return null;
  if (B === b || A === a || B > b !== A > a) return null; // どちらかの数が同じだったり、片方だけ多かったりすると、計算しなくても分かる
  return {B, A, k, b, a, j};
}
// くらべる問題の数字をえらぶ。5回に1回くらいが「同じ」。残りは、1つ分の大きいほうが、数の大きいほうと小さいほうで半分ずつになるようにする
export const wants = () => { const r = Math.random(); return r < .2 ? 'same' : r < .6 ? 'big' : 'small'; };
export function rollPair(s, want) {
  const B = pick(s.B), k = pick(s.k), b = pick(s.B), j = want === 'same' ? k : pick(s.k);
  return want !== 'same' && (k === j || (k > j === B > b) !== (want === 'big')) ? null : `${s.id}_${B}_${B * k}_${b}_${b * j}`;
}

// 問題を組み立てる。条件に合わなければ null
//   B：何こ分、k：1つ分、A：全体（B×k）。くらべる型では、2つ目が b・j・a
//   u・v：Bと Aの単位、rows：表の見出し、what：1つ分の よび方、ans：答え（くらべる型では、names の何番目か。2は「同じ」）
export function build(type, scenes, key) {
  const [id, ...rest] = String(key).split('_'), n = rest.map(Number), two = TWO.includes(type);
  if (!PER.includes(type) || n.length !== (two ? 4 : 2) || rest.some(x => !/^[\d.]+$/.test(x))) return null;
  const s = scenes?.find(x => x.id === id && x.text[type]);
  if (!s) return null;
  const base = {type, scene: id, key, u: s.u, v: s.v, rows: s.rows, what: s.what};
  if (!two) {
    const [B, k] = n, A = B * k;
    if (!s.B.includes(B) || !s.k.includes(k) || B === k) return null; // B と 1つ分が同じだと、どちらの数か分からなくなる
    return {...base, B, k, A, unit: s.v, ans: String(type === 'whole' ? A : k), text: fill(s.text[type], {A, B, k})};
  }
  const t = pair(s, n);
  return t && {...base, ...t, names: s.names, ans: t.k === t.j ? '2' : (type === 'crowd') === t.k > t.j ? '0' : '1', text: fill(s.text[type], t)};
}

// 新しい問題を1つ作る。skip：このごろ出した問題（key の一覧）、used：この回でもう出した場面（なるべく別の場面にする）
export function make(type, scenes, skip = [], used = []) {
  const mine = (scenes || []).filter(s => s.text[type]), fresh = mine.filter(s => !used.includes(s.id)), two = TWO.includes(type), want = wants();
  let last = null;
  if (!mine.length) return null;
  for (let i = 0; i < 5000; i++) {
    const s = pick(i < 2500 && fresh.length ? fresh : mine), key = two ? rollPair(s, want) : `${s.id}_${pick(s.B)}_${pick(s.k)}`, p = key && build(type, scenes, key);
    if (p && !skip.includes(p.key)) return p;
    last ||= p;
  }
  return last;
}

export const judge = (p, v) => norm(v) === p.ans ? 'ok' : 'ng';
const each = p => `1${p.u}あたり`, winner = p => p.names[p.ans] || '同じ';
export const hint = p => ({
  one: `${p.A}${p.v}を ${p.B}${p.u}に 同じ ${p.v === 'kg' ? '量' : '数'}ずつ 分けると 考えよう`, rate: `1${p.u}あたりだから、${p.u}の 数で わるよ`,
  whole: `${p.k}${p.v}の ${p.B}${p.B < 10 ? 'つ' : 'こ'}分だよ`,
})[p.type] || `${each(p)}の ${p.what}を、それぞれ 出してみよう`;
// 結果の画面に出す、短い言い方
export const label = p => p.names ? `${p.names[0]} ${p.B}${p.u} ${p.A}${p.v}・${p.names[1]} ${p.b}${p.u} ${p.a}${p.v} → ${winner(p)}`
  : p.type === 'whole' ? `${each(p)} ${p.k}${p.v} → ${p.B}${p.u}で ${p.A}${p.v}` : `${p.B}${p.u}で ${p.A}${p.v} → ${each(p)} ${p.k}${p.v}`;
// 答え合わせのあとの説明 [すること, 式]
export function lines(p) {
  if (p.type === 'whole') return [['1つ分の 量に かける', `${p.k}×${p.B}＝${p.A}（${p.v}）`]];
  if (!p.names) return [[`${each(p)}を 求める`, `${p.A}÷${p.B}＝${p.k}（${p.v}）`]];
  return [[p.names[0], `${p.A}÷${p.B}＝${p.k}（${p.v}）`], [p.names[1], `${p.a}÷${p.b}＝${p.j}（${p.v}）`], [p.ans === '2' ? `${each(p)}が 同じ` : p.type === 'crowd' ? `${each(p)}が 多い` : `${each(p)}が 安い`, p.ans === '2' ? `${p.type === 'crowd' ? '混み具合' : 'ねだん'}は 同じ` : winner(p)]];
}
// 問題の下に出す表 [見出し, 1つ目, 2つ目]。open：答えが分かったあと（「？」に答えを入れ、くらべる型は1つ分の段を足す）
export function table(p, open) {
  const w = (hide, v) => hide && !open ? '？' : v;
  if (!p.names) return [[p.rows[0], `1${p.u}`, `${p.B}${p.u}`], [p.rows[1], `${w(p.type !== 'whole', p.k)}${p.v}`, `${w(p.type === 'whole', p.A)}${p.v}`]];
  return [['', ...p.names], [p.rows[0], `${p.B}${p.u}`, `${p.b}${p.u}`], [p.rows[1], `${p.A}${p.v}`, `${p.a}${p.v}`], ...(open ? [[each(p), `${p.k}${p.v}`, `${p.j}${p.v}`]] : [])];
}
