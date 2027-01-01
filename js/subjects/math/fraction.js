// 分数のたし算・ひき算の問題づくりと答え合わせ（計算だけ。画面は calc.js）。分子と分母の整数のまま計算し、小数にはしない
// 型（type）… add：たし算 / sub：ひき算 と、one：片方の分母にそろえる / both：両方の分母を変える / reduce：答えを約分する / mixed：帯分数（約分はない）
//   same：分母が同じで、答えは1より小さい / sameover：分母が同じで、答えが1より大きい / samemixed：分母が同じ帯分数。この3つは、答えが約分できる問題と、答えがちょうど整数になる問題は作らない（約分は5年生で習うため）
// 6つの数 [整数, 分子, 分母, 整数, 分子, 分母] で1問を表す。真分数の整数は 0

// 条件に合う問題を作れなかったときに出す、確かめ済みの問題
export const SAFE = {
  'add-one': [0, 1, 2, 0, 1, 4], 'sub-one': [0, 3, 4, 0, 1, 2], 'add-both': [0, 1, 2, 0, 1, 3], 'sub-both': [0, 2, 3, 0, 1, 4],
  'add-reduce': [0, 1, 2, 0, 1, 6], 'sub-reduce': [0, 5, 6, 0, 1, 2], 'add-mixed': [1, 1, 2, 2, 2, 3], 'sub-mixed': [3, 1, 4, 1, 2, 3],
  'add-same': [0, 2, 7, 0, 3, 7], 'sub-same': [0, 6, 7, 0, 2, 7], 'add-sameover': [0, 4, 5, 0, 3, 5], 'add-samemixed': [1, 3, 5, 2, 4, 5], 'sub-samemixed': [3, 1, 5, 1, 3, 5],
};
const gcd = (a, b) => b ? gcd(b, a % b) : a;
const int = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

// 6つの数から問題を組み立てる。その型の条件に合わなければ null
//   l：そろえた分母、A・C：そろえた分子、g：約分できる数、n/m：答え（仮分数）
export function build(type, nums) {
  if (!SAFE[type] || nums.length !== 6 || !nums.every(x => Number.isInteger(x) && x >= 0)) return null;
  const [w1, a, b, w2, c, d] = nums, [op, kind] = type.split('-'), sign = op === 'add' ? 1 : -1, mixed = kind.endsWith('mixed'), same = kind.startsWith('same');
  if (!a || !c || a >= b || c >= d || same !== (b === d) || (!same && (gcd(a, b) > 1 || gcd(c, d) > 1))) return null;
  if (mixed ? !w1 || !w2 || (sign < 0 && w1 <= w2) : w1 || w2) return null;
  const l = b * d / gcd(b, d), A = a * l / b, C = c * l / d, N = w1 * l + A + sign * (w2 * l + C), g = gcd(N, l);
  if (N <= 0 || l > (mixed ? 24 : 40)) return null;
  if (same) { if (g > 1 || b < 3 || b > 10 || (!mixed && (N > l) !== (kind === 'sameover'))) return null; } // 答えが整数のときも、g が 2以上になる
  else if (mixed ? g > 1 : kind !== (g > 1 ? 'reduce' : l === b || l === d ? 'one' : 'both')) return null;
  return {type, nums, sign, same, w1, a, b, w2, c, d, l, A, C, g, n: N / g, m: l / g};
}
export const key = p => `${p.w1}_${p.a}_${p.b}:${p.w2}_${p.c}_${p.d}`; // 問題の番号に入れる数字（記録から同じ問題を作り直せる）
export const parse = text => text.split(/[_:]/).map(Number);

// 新しい問題を1つ作る。skip：このごろ出した問題（key の一覧）
export function make(type, skip = []) {
  const mixed = type.endsWith('mixed'), max = mixed ? 10 : 12, same = type.includes('-same'), step = Math.random() < (same ? .5 : .6); // step：くり上がり・くり下がりのある問題を多めにする
  for (let i = 0; i < 3000; i++) {
    const b = int(2, max), d = same ? b : int(2, max), p = build(type, [mixed ? int(1, 4) : 0, int(1, b - 1), b, mixed ? int(1, 3) : 0, int(1, d - 1), d]);
    if (p && !skip.includes(key(p)) && (!mixed || step === (p.sign > 0 ? p.A + p.C > p.l : p.A < p.C))) return p;
  }
  return build(type, SAFE[type]);
}

export const hint = p => !p.same ? `分母を ${p.l}に そろえてみよう` : p.w1 && p.sign < 0 && p.a < p.c ? `${p.l}分の${p.a}から ${p.l}分の${p.c}は ひけないね。${p.w1}の 1つ分を ${p.l}分の${p.l}に かえよう`
  : p.w1 ? `整数どうし、分数どうしを ${p.sign > 0 ? 'たそう' : 'ひこう'}` : `分母は そのまま。分子だけ ${p.sign > 0 ? 'たそう' : 'ひこう'}`;

// 答え合わせ（w：整数、n：分子、d：分母。空の欄は ''）。仮分数でも帯分数でもよい
//   ok：正解 / reduce：約分がまだ / form：分数のところが1より大きい（1と5/4 など）/ ng：ちがう
export function judge(p, {w, n, d}) {
  const W = Number(w || 0), T = Number(n || 0), B = Number(d || 1);
  if ((W * B + T) * p.m !== p.n * B) return 'ng';
  return gcd(T, B) > 1 ? 'reduce' : W && T >= B ? 'form' : 'ok';
}
