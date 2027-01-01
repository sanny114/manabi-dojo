// 5年生の小数のかけ算・小数のわり算の問題づくりと答え合わせ（計算だけ。画面は boxes.js）
// 2つの数は、小数点をとった整数（2.4 は 24、3.14 は 314）で持つ。小数点より下の桁の数は、型ごとに決まっている
const range = (lo, hi, ok = () => true) => Array.from({length: hi - lo + 1}, (_, i) => lo + i).filter(ok), any = list => list[Math.floor(Math.random() * list.length)];
const nz = x => x % 10 > 0, ONE = range(2, 9), TWO = range(11, 99, nz), THREE = range(101, 999, nz);
// 整数 x の、うしろから n桁目に小数点を打つ。終わりの0は消す
export const num = (x, n) => { const s = String(x).padStart(n + 1, '0'), f = s.slice(s.length - n).replace(/0+$/, ''); return n ? s.slice(0, -n) + (f && `.${f}`) : s; };
const lazy = f => { let v; return () => v ||= f(); }, pairs = (A, B, ok) => lazy(() => A().flatMap(a => B.filter(b => ok(a, b)).map(b => [a, b])));
const times = (A, B) => [() => A, B, (a, b) => A.includes(a) && B.includes(b) && nz(a * b)];
const zero = (a, b) => TWO.includes(a) && TWO.includes(b) && !nz(a * b), full = pairs(() => TWO, TWO, (a, b) => zero(a, b) && a * b % 100 === 0), part = pairs(() => TWO, TWO, (a, b) => zero(a, b) && a * b % 100 > 0);
const share = (B, ok) => pairs(() => range(1, 98), B, ok), upTo9 = (a, b) => a % b === 0 && a / b >= 2 && a / b <= 9;
const whole = (a, b) => ONE.includes(b) && a >= 1 && a <= 81 && a * 10 % b === 0 && (a * 10 / b <= 9 && a * 10 / b >= 2 || !nz(a * 10 / b) && a * 10 / b <= 90);
const kuku = (a, b) => ONE.includes(b) && nz(a) && upTo9(a, b), over = (a, b) => TWO.includes(b) && a < 100 && nz(a) && upTo9(a, b), rest = (a, b) => ONE.includes(b) && nz(a) && a > b && a < b * 10 && a % b > 0;
const from = (list, ok) => [() => any(list()), ok], mul = ([A, B, ok]) => [() => [any(A()), any(B)], ok];
// 型 → [記号, 前の数の小数点より下の桁, うしろの数の桁, 数のえらび方, 条件]。公開したあとは、型の名前と条件を変えない（記録とつながらなくなるため）
const RULE = {
  'decmul-whole': ['×', 0, 1, ...mul(times(ONE, ONE))], 'decmul-tenths': ['×', 1, 1, ...mul(times(ONE, ONE))],
  'decmul-two': ['×', 1, 1, ...mul(times(TWO, TWO))], 'decmul-hundredths': ['×', 2, 1, ...mul(times(THREE, TWO))],
  'decmul-zero': ['×', 1, 1, () => any(Math.random() < .5 ? full() : part()), zero], // 答えが整数になる問題を、半分にする
  'decdiv-whole': ['÷', 0, 1, ...from(share(ONE, whole), whole)], 'decdiv-tenths': ['÷', 1, 1, ...from(share(ONE, kuku), kuku)],
  'decdiv-over': ['÷', 1, 1, ...from(share(TWO, over), over)], 'decdiv-small': ['÷', 2, 1, ...from(share(ONE, kuku), kuku)],
  'decdiv-rest': ['÷', 1, 1, ...from(share(ONE, rest), rest)],
};
export const DECIMAL = Object.keys(RULE);
const GIVEN = ['decmul-two', 'decmul-hundredths', 'decmul-zero'];

function toP(type, a, b) {
  const [op, pa, pb, , ok] = RULE[type];
  if (!ok(a, b)) return null;
  const p = {type, op, a, b, pa, pb, key: `${op === '×' ? 'x' : 'w'}${pa}_${a}_${b}`, x: num(a, pa), y: num(b, pb)}; // key：問題の番号に入れる数字。x・y：画面に出す数
  if (op === '×') return {...p, ans: num(a * b, pa + pb), given: GIVEN.includes(type) ? `${a}×${b}＝${a * b}` : ''}; // given：問題に出しておく、整数の計算
  if (type === 'decdiv-rest') return {...p, ans: String(Math.floor(a / b)), rest: num(a % b, 1)};
  return {...p, ans: type === 'decdiv-whole' ? String(a * 10 / b) : num(a / b, pa - pb)};
}
export function build(type, key) {
  const m = RULE[type] && /^([xw])(\d)_(\d+)_(\d+)$/.exec(key);
  const p = m && toP(type, Number(m[3]), Number(m[4]));
  return p && p.key === key ? p : null;
}
// 新しい問題を1つ作る。skip：このごろ出した問題
export function make(type, skip = []) {
  let p = null;
  for (let i = 0; i < 3000; i++) { p = toP(type, ...RULE[type][3]()) || p; if (p && !skip.includes(p.key)) break; }
  return p;
}
export const text = p => `${p.x}${p.op}${p.y}`;
export const answerText = p => p.ans + (p.rest ? ` あまり ${p.rest}` : '');

// 答え合わせ。v：欄の名前 → 入れた数字（あまりを出す型は q 答え・r あまり、ほかは v）
//   返すもの：ok 正解 / ng ちがう / そのほかは「おしい！」の言葉（記録せずに直してもらう）
const val = s => { const [w, f = ''] = s.split('.'); return Number(w + f.padEnd(6, '0')); }, tail = s => /\.\d*0$/.test(s), ZERO = 'おしい！ さいごの 0は いらないよ'; // 小数のまま比べずに、整数に直して比べる
export function judge(p, v) {
  if (!p.rest) return val(v.v) !== val(p.ans) ? 'ng' : tail(v.v) ? ZERO : 'ok';
  const q = Number(v.q), r = val(v.r);
  if (q === Number(p.ans) && r === val(p.rest)) return tail(v.r) ? ZERO : 'ok';
  return q * val(p.y) + r === val(p.x) && r > val(p.y) ? `おしい！ あまりが ${p.y}より 大きいよ。まだ わけられるよ` : 'ng';
}
// よくあるまちがいに出す言葉（まちがいとして記録する）。もう一度考えられるように、答えは書かない
export const why = (p, v) => p.rest && v.q === p.ans && val(v.r) === val(p.rest) * 10 ? `あまりの ${p.a % p.b}は、10倍した 数の あまりだよ。もとの 大きさに もどそう` : '';

// ヒントと、答え合わせのあとの説明（1行ずつ）
export function help(p) {
  const {type, a, b, pa, x, y, ans} = p, last = `${text(p)}＝${answerText(p)}`, small = '1より 小さい数を かけると、答えは もとの数より 小さくなるよ', big = '1より 小さい数で わると、答えは もとの数より 大きくなるよ';
  if (type === 'decmul-whole') return {hint: `${y}は 0.1が ${b}こ分。${a}×${b}を 使って 考えよう`, lines: [`${a}×${b}＝${a * b}`, `0.1が ${a * b}こで ${ans}`, last, small]};
  if (p.op === '×') {
    const up = [10 ** pa, 10], all = up[0] * up[1], move = [`${up[0]}倍と ${up[1]}倍で、${all}倍に なっている`, `${a * b}÷${all}＝${ans}`, last];
    if (!p.given) return {hint: `どちらも 10倍すると ${a}×${b}。答えは 何倍に なるかな`, lines: [`${a}×${b}＝${a * b}`, ...move, small]};
    return {hint: `${pa === 2 ? `${a}は ${x}の 100倍、${b}は ${y}の 10倍だよ` : `${a}×${b}は、どちらも 10倍した 式だよ`}。答えは 何倍に なっているかな`, lines: move};
  }
  if (p.rest) return {hint: `どちらも 10倍すると ${a}÷${b}。あまりは、もとの 大きさに もどそう`, lines: [`${a}÷${b}＝${ans} あまり ${a % b}`, `あまりも 10倍に なっているので ${a % b}÷10＝${p.rest}`, last, `たしかめ ${y}×${ans}＋${p.rest}＝${x}`]};
  const ten = pa ? num(a, pa - 1) : String(a * 10), same = `${text(p)}と ${ten}÷${b}は、答えが 同じ`;
  if (type === 'decdiv-small') return {hint: 'どちらも 10倍して、わる数を 整数に しよう', lines: [same, `${ten}は 0.1が ${a}こ`, `${a}÷${b}＝${a / b}だから、0.1が ${a / b}こ`, last, big]};
  const lines = [same, `${ten}÷${b}＝${ans}`, last];
  return type === 'decdiv-over' ? {hint: `どちらも 10倍して、整数の わり算に しよう。${b}の 何こ分かな`, lines: [...lines, `たしかめ ${y}×${ans}＝${x}`]} : {hint: 'どちらも 10倍して、整数の わり算に しよう', lines: [...lines, big]};
}
