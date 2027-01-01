// 1〜3年の文章題の問題づくりと答え合わせ（計算だけ。画面と図は storyview.js）
// 型（type）… 1年 join：あわせて・ふえると / left：のこり / diff：ちがい / more：〜より おおい / less：〜より すくない
//   2年 plus：たし算 / minus：ひき算 / mul：かけ算 / start：はじめの 数 / moved：ふえた 数・へった 数
//   3年 share：同じ 数ずつ 分ける / group：いくつ 分 / fold：何倍か / up：あまりの 分で 1つ ふえる / down：あまりを 数えない
// 場面（文章・数の範囲・ヒント・図の言葉）は教材ファイルの scenes にある。どの問題も「a 記号 b」で答えが出る。問題の番号に入れるのは「場面_a_b」
const OP = {join: '＋', left: '−', diff: '−', more: '＋', less: '−', plus: '＋', minus: '−', mul: '×', start: '＋', moved: '−', share: '÷', group: '÷', fold: '÷', up: '÷', down: '÷'};
export const STORY = Object.keys(OP);
const YOUNG = ['join', 'left', 'diff', 'more', 'less'], REST = ['up', 'down']; // YOUNG：1年（図は丸、言葉はひらがな）、REST：あまりが出る型
const R = ([lo, hi]) => Array.from({length: hi - lo + 1}, (_, i) => lo + i), inside = (x, r) => !r || x >= r[0] && x <= r[1], pick = a => a[Math.floor(Math.random() * a.length)];
const fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k]);

// 答え。条件に合わない数なら 0。s の a・b・ans・q は、数の範囲（q はわり算の、あまりをのぞいた答え）
function solve(s, a, b) {
  const op = s.op || OP[s.type];
  if (!inside(a, s.a) || !inside(b, s.b)) return 0;
  if (op === '÷') {
    const q = Math.floor(a / b), ans = q + (s.type === 'up' ? 1 : 0);
    return inside(q, s.q) && a % b > 0 === REST.includes(s.type) && ans !== b ? ans : 0;
  }
  if (op === '×') return a === b ? 0 : a * b;
  const ans = op === '＋' ? a + b : a - b, x = a % 10, y = b % 10;
  if (b >= 10 && (op === '＋' ? x + y > 9 || ans > 99 : x < y)) return 0; // 2けたどうしは、紙がなくても解けるように、くり上がり・くり下がりなし
  return ans > 0 && inside(ans, s.ans) && ans !== b && x + y > 0 ? ans : 0;
}
// その場面で作れる数の全部 [[a, b], …]
const pairs = s => R(s.b).flatMap(b => (s.a ? R(s.a) : R([b * s.q[0], b * s.q[1] + b - 1])).filter(a => solve(s, a, b)).map(a => [a, b]));

// 問題を組み立てる。条件に合わなければ null
//   ans：答え、unit：答えの単位、au：a の単位、q・m：わり算の答えとあまり、note：あまりのまちがいに出す言葉、rows・pair・bar：図の言葉（storyview.js）
export function build(type, scenes, key) {
  const m = /^([a-z]+)_(\d+)_(\d+)$/.exec(key), s = m && scenes?.find(x => x.type === type && x.id === m[1]), a = Number(m?.[2]), b = Number(m?.[3]), ans = s ? solve(s, a, b) : 0;
  if (!ans) return null;
  const p = {type, scene: s.id, key, a, b, op: s.op || OP[type], ans, unit: s.unit, au: s.au || s.unit, q: Math.floor(a / b), m: a % b, name: s.name, young: YOUNG.includes(type), rows: s.rows, pair: s.pair, bar: s.bar};
  return {...p, text: fill(s.text, p), hint: fill(s.hint, p), note: s.note ? fill(s.note, p) : ''};
}
export const all = (type, scenes) => scenes.filter(s => s.type === type).flatMap(s => pairs(s).map(([a, b]) => build(type, scenes, `${s.id}_${a}_${b}`)));

// 新しい問題を1つ作る。skip：このごろ出した問題（key の一覧）、used：この回でもう出した場面（なるべく別の場面にする）
export function make(type, scenes, skip = [], used = []) {
  const mine = (scenes || []).filter(s => s.type === type), fresh = mine.filter(s => !used.includes(s.id));
  for (const [list, old] of [[fresh, skip], [mine, skip], [mine, []]]) {
    const rest = [...list];
    while (rest.length) {
      const [s] = rest.splice(Math.floor(Math.random() * rest.length), 1), keys = pairs(s).map(([a, b]) => `${s.id}_${a}_${b}`).filter(k => !old.includes(k));
      if (keys.length) return build(type, scenes, pick(keys));
    }
  }
  return null;
}

// 答え合わせ。why：あまりの分を足しわすれた・足してしまったときの言葉（まちがいとして記録する）
export const judge = (p, v) => v === p.ans ? {ok: true, why: ''} : {ok: false, why: p.type === 'up' && v === p.ans - 1 || p.type === 'down' && v === p.ans + 1 ? p.note : ''};
// 答え合わせのあとの説明（1行ずつ）
export function lines(p) {
  const last = `${p.young ? 'こたえ' : '答え'}は ${p.ans}${p.unit}`, sum = `${p.a}${p.op}${p.b}＝`;
  if (!REST.includes(p.type)) return [`${sum}${p.ans}`, last];
  return [`${sum}${p.q} あまり ${p.m}`, p.type === 'up' ? `あまった ${p.m}${p.au}の 分で 1${p.unit} いるから、${p.q}＋1＝${p.ans}` : p.note, last];
}
// 結果の画面に出す、短い言い方
export const label = p => `${p.name} ${p.a}${p.op}${p.b} → ${p.ans}${p.unit}`;
