// 速さの文章題の問題づくりと答え合わせ（計算だけ。画面は word.js）
// 型（type）… speed：速さを求める / distance：道のりを求める / time：時間を求める / faster：どちらが速いか / change：時速・分速・秒速の言いかえ（60をかけるか、60でわるかの1回だけ）
// 場面は教材ファイルの scenes にある。同じ場面でも、型によって数の範囲がちがうときは、同じ id で2つに分けて書く
// 問題の番号に入れるのは、speed・distance・time が「場面_時間_速さ」、faster が「場面_時間_道のり_時間_道のり」、change が「場面_up か down_もとの速さ」
import {norm} from './ratio.js';
import {pick, fill, pair, rollPair, wants} from './per.js';
export const SPEED = ['speed', 'distance', 'time', 'faster', 'change'];
const NAME = {時間: '時速', 分: '分速', 秒: '秒速'}, UP = {秒: '分', 分: '時間'}, DOWN = {時間: '分', 分: '秒'};

// 問題を組み立てる。条件に合わなければ null
//   B：時間、k：速さ、A：道のり（B×k）。faster では、2つ目が b・j・a。change では、k：もとの速さ、A：直した速さ
//   u・v：時間と 道のりの単位、to：言いかえたあとの時間の単位、ans：答え（faster では、names の何番目か。2は「同じ」）
export function build(type, scenes, key) {
  const [id, ...rest] = String(key).split('_'), dir = type === 'change' ? rest.shift() : undefined, n = rest.map(Number);
  if (!SPEED.includes(type) || n.length !== {faster: 4, change: 1}[type] && !(n.length === 2 && ['speed', 'distance', 'time'].includes(type)) || rest.some(x => !/^\d+$/.test(x))) return null;
  const s = scenes?.find(x => x.id === id && x.dir === dir && x.text[type]);
  if (!s) return null;
  const base = {type, scene: id, key, u: s.u, v: s.v};
  if (type === 'change') {
    const [k] = n, up = dir === 'up', A = up ? k * 60 : k / 60;
    return s.k.includes(k) && Number.isInteger(A) ? {...base, up, to: (up ? UP : DOWN)[s.u], k, A, unit: s.v, ans: String(A), text: fill(s.text[type], {k})} : null;
  }
  if (type === 'faster') {
    const t = pair(s, n);
    return t && {...base, ...t, names: s.names, ans: t.k === t.j ? '2' : t.k > t.j ? '0' : '1', text: fill(s.text[type], t)};
  }
  const [B, k] = n, A = B * k;
  if (!s.B.includes(B) || !s.k.includes(k) || B === k) return null; // 時間と 速さが同じだと、どちらの数か分からなくなる
  return {...base, B, k, A, unit: type === 'time' ? s.u : s.v, ans: String({speed: k, distance: A, time: B}[type]), text: fill(s.text[type], {A, B, k})};
}

// 新しい問題を1つ作る。skip：このごろ出した問題（key の一覧）、used：この回でもう出した場面（なるべく別の場面にする）
// change は、60をかける問題と、60でわる問題が半分ずつ
export function make(type, scenes, skip = [], used = []) {
  const dir = type === 'change' ? pick(['up', 'down']) : undefined, mine = (scenes || []).filter(s => s.text[type] && s.dir === dir), fresh = mine.filter(s => !used.includes(s.id)), want = wants();
  let last = null;
  if (!mine.length) return null;
  for (let i = 0; i < 5000; i++) {
    const s = pick(i < 2500 && fresh.length ? fresh : mine), key = type === 'faster' ? rollPair(s, want) : dir ? `${s.id}_${dir}_${pick(s.k)}` : `${s.id}_${pick(s.B)}_${pick(s.k)}`, p = key && build(type, scenes, key);
    if (p && !skip.includes(p.key)) return p;
    last ||= p;
  }
  return last;
}

export const judge = (p, v) => norm(v) === p.ans ? 'ok' : 'ng';
const way = p => `1${p.u}に 進む 道のり`, same = p => p.up ? `1${p.to}は 60${p.u}` : `1${p.u}は 60${p.to}`, winner = p => p.names[p.ans] || '同じ', count = n => `${n}${n < 10 ? 'つ' : 'こ'}`;
export const hint = p => ({
  speed: `${NAME[p.u]}は、${way(p)}だよ`, distance: `1${p.u}に ${p.k}${p.v} 進むよ。${p.B}${p.u}では、その ${count(p.B)}分だよ`, time: `${p.A}${p.v}は、${p.k}${p.v}の 何こ分かな`,
  faster: `${way(p)}を、それぞれ 出してみよう`, change: `${same(p)}。${way(p)}${p.up ? 'の 60こ分だよ' : 'を、60に 分けよう'}`,
})[p.type];
// 結果の画面に出す、短い言い方
export const label = p => p.names ? `${p.names[0]} ${p.B}${p.u} ${p.A}${p.v}・${p.names[1]} ${p.b}${p.u} ${p.a}${p.v} → ${winner(p)}` : {
  speed: `${p.B}${p.u}で ${p.A}${p.v} → ${NAME[p.u]} ${p.k}${p.v}`, distance: `${NAME[p.u]} ${p.k}${p.v}で ${p.B}${p.u} → ${p.A}${p.v}`, time: `${NAME[p.u]} ${p.k}${p.v}で ${p.A}${p.v} → ${p.B}${p.u}`,
  change: `${NAME[p.u]} ${p.k}${p.v} ＝ ${NAME[p.to]} ${p.A}${p.v}`,
}[p.type];
// 答え合わせのあとの説明 [すること, 式]
export function lines(p) {
  if (p.names) return [[p.names[0], `${p.A}÷${p.B}＝${p.k}（${p.v}）`], [p.names[1], `${p.a}÷${p.b}＝${p.j}（${p.v}）`], p.ans === '2' ? [`${way(p)}が 同じ`, '速さは 同じ'] : [`${way(p)}が 長い`, winner(p)]];
  return [{
    speed: ['道のりを 時間で わる', `${p.A}÷${p.B}＝${p.k}（${p.v}）`], distance: ['速さに 時間を かける', `${p.k}×${p.B}＝${p.A}（${p.v}）`], time: ['道のりを 速さで わる', `${p.A}÷${p.k}＝${p.B}（${p.u}）`],
    change: [same(p), `${p.k}${p.up ? '×' : '÷'}60＝${p.A}（${p.v}）`],
  }[p.type]];
}
// 問題の下に出す表 [見出し, 1つ目, 2つ目]。open：答えが分かったあと（「？」に答えを入れ、faster は1時間あたりの段を足す）
export function table(p, open) {
  const w = (type, v) => p.type === type && !open ? '？' : v;
  if (p.names) return [['', ...p.names], ['時間', `${p.B}${p.u}`, `${p.b}${p.u}`], ['道のり', `${p.A}${p.v}`, `${p.a}${p.v}`], ...(open ? [[`1${p.u}あたり`, `${p.k}${p.v}`, `${p.j}${p.v}`]] : [])];
  if (p.type === 'change') return [['時間', `1${p.up ? p.u : p.to}`, `60${p.up ? p.u : p.to}`], ['道のり', `${p.up ? p.k : w('change', p.A)}${p.v}`, `${p.up ? w('change', p.A) : p.k}${p.v}`]];
  return [['時間', `1${p.u}`, `${w('time', p.B)}${p.u}`], ['道のり', `${w('speed', p.k)}${p.v}`, `${w('distance', p.A)}${p.v}`]];
}
