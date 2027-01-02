// かけ算の筆算（1けた・2けたをかける）の問題づくりと答え合わせ（計算だけ。画面は rowsview.js）
const int = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1)), one = x => x % 10, ten = x => Math.floor(x / 10) % 10;
const digits = x => [...String(x)].map(Number).reverse(); // 一のくらいから
const flat = (a, m) => digits(a).every(d => d * m < 10); // 1けたをかけて、どのくらいも くり上がらない
const sumUp = (x, y) => { const Y = digits(y); let c = 0; return [...digits(x), 0].some((d, i) => (c = d + (Y[i] || 0) + c > 9 ? 1 : 0)); }; // たし算に くり上がりがある
const flat2 = (a, b) => flat(a, one(b)) && flat(a, ten(b)) && !sumUp(a * one(b), a * ten(b) * 10);
const two = () => int(11, 99), three = () => int(101, 999), dan = () => int(2, 9), in2 = x => x > 10 && x < 100, in3 = x => x > 100 && x < 1000, dans = x => x > 1 && x < 10;
// 型 → [かけられる数, かける数, 条件]。条件に合うまでえらび直す。どの型も、かけられる数の一のくらいは 0にしない。公開したあとは、型の名前と条件を変えない（記録とつながらなくなるため）
const RULE = {
  'mul1-plain': [two, dan, (a, b) => in2(a) && dans(b) && flat(a, b)],
  'mul1-carry': [two, dan, (a, b) => in2(a) && dans(b) && one(a) * b > 9 && a * b < 100],
  'mul1-hundred': [two, dan, (a, b) => in2(a) && dans(b) && a * b >= 100],
  'mul1-three': [three, dan, (a, b) => in3(a) && dans(b) && ten(a) > 0 && !flat(a, b)],
  'mul1-zero': [three, dan, (a, b) => in3(a) && dans(b) && ten(a) === 0 && !flat(a, b)],
  'mul2-tens': [two, () => dan() * 10, (a, b) => in2(a) && in2(b) && b > 10 && one(b) === 0],
  'mul2-plain': [two, two, (a, b) => in2(a) && in2(b) && one(b) > 0 && flat2(a, b)],
  'mul2-carry': [two, two, (a, b) => in2(a) && in2(b) && one(b) > 0 && !flat2(a, b) && a * b < 1000],
  'mul2-big': [two, two, (a, b) => in2(a) && in2(b) && one(b) > 0 && a * b >= 1000],
  'mul2-three': [three, two, (a, b) => in3(a) && in2(b) && ten(a) > 0 && one(b) > 0],
};
export const MULTIPLY = Object.keys(RULE);

// rows：入れる段。n 欄の数（答えの桁が分からないように、いつも同じ）、sh 右に空ける数、want 正しい数
function toP(type, a, b) {
  if (one(a) === 0 || !RULE[type][2](a, b)) return null;
  const n = String(a).length, rows = b < 10 ? [{n: n + 1, sh: 0, want: a * b}] : one(b) === 0 ? [{n: n + 2, sh: 0, want: a * b}]
    : [{n: n + 1, sh: 0, want: a * one(b)}, {n: n + 1, sh: 1, want: a * ten(b)}, {n: n + 2, sh: 0, want: a * b}];
  return {type, a, b, rows, key: `m${a}_${b}`}; // key：問題の番号に入れる数字（記録から同じ問題を作り直せる）
}
export function build(type, key) {
  const m = RULE[type] && /^m([1-9]\d*)_([1-9]\d*)$/.exec(key);
  return m ? toP(type, Number(m[1]), Number(m[2])) : null;
}
// 新しい問題を1つ作る。skip：このごろ出した問題
export function make(type, skip = []) {
  const [A, B] = RULE[type];
  let p = null;
  for (let i = 0; i < 5000; i++) { const q = toP(type, A(), B()); if (q) { p = q; if (!skip.includes(q.key)) break; } }
  return p;
}
export const text = p => `${p.a}×${p.b}`;
export const answerText = p => String(p.a * p.b);

// くり上がりを、どれか（ぜんぶでも）たしわすれたときの答え
function forgot(a, m) {
  const ds = digits(a), out = new Set();
  const go = (i, c, tail) => {
    const s = ds[i] * m + c, up = Math.floor(s / 10), rest = `${s % 10}${tail}`;
    if (i === ds.length - 1) return out.add(Number(`${s}${tail}`));
    go(i + 1, up, rest); if (up) go(i + 1, 0, rest);
  };
  go(0, 0, ''); out.delete(a * m);
  return out;
}
// 答え合わせ。got：段ごとに入れた数。正しいかは最後の答えで決める。bad：ずれた段、why：まちがいに合わせて出す言葉（なければヒントが出る）
export function judge(p, got) {
  const {a, b, rows} = p, last = rows.length - 1, v = got[last];
  if (v === a * b) return {ok: true, bad: [], why: ''};
  if (last) {
    const bad = [0, 1].filter(i => got[i] !== rows[i].want);
    return bad.length ? {ok: false, bad, why: `${bad[0] + 1}だん目の ${a}×${bad[0] ? ten(b) : one(b)}を 見直そう`} : {ok: false, bad: [last], why: '1だん目と 2だん目は 合っているよ。たし算を 見直そう'};
  }
  const why = b > 9 ? v === a * ten(b) && `${v}は ${a}×${ten(b)}の 答えだよ。${b}は ${ten(b)}の 10倍だよ`
    : forgot(a, b).has(v) ? 'くり上がった 数を たしわすれて いないかな'
    : p.type === 'mul1-zero' && v === (Math.floor(a / 100) * 10 + one(a)) * b && `十のくらいの 0にも ${b}を かけよう`;
  return {ok: false, bad: [0], why: why || ''};
}

// ヒントと、答え合わせのあとの説明（1行ずつ）
export function help(p) {
  const {type, a, b} = p, u = one(b), t = ten(b), end = `${text(p)}＝${a * b}`;
  if (b > 9 && !u) return {hint: `${b}は ${t}の 10倍だよ。一のくらいに 0を 書いて、${a}×${t}を しよう`, lines: [`${a}×${t}＝${a * t}`, `10倍して ${a * b}`, end]};
  if (b > 9) return {hint: `1だん目は ${a}×${u}、2だん目は ${a}×${t}だよ`, lines: [`1だん目 ${a}×${u}＝${a * u}`, `2だん目 ${a}×${t}＝${a * t}`, `十のくらいから 書いたので、2だん目は ${a * t * 10}`, `${a * u}＋${a * t * 10}＝${a * b}`, end]};
  let c = 0;
  const lines = digits(a).map((d, i) => { const x = d * b, s = x + c, line = `${'一十百'[i]}のくらい ${d}×${b}＝${x}${c ? `、${c} くり上がって ${x}＋${c}＝${s}` : ''}`; c = Math.floor(s / 10); return line; });
  const x = one(a) * b, up = Math.floor(x / 10);
  const hint = type === 'mul1-carry' ? `${one(a)}×${b}＝${x}だよ。十のくらいに ${up} くり上がるよ` : type === 'mul1-three' ? '一のくらい、十のくらい、百のくらいの じゅんに かけよう' : type === 'mul1-zero' ? `十のくらいの 0にも ${b}を かけよう`
    : `一のくらいから じゅんに かけよう${type === 'mul1-hundred' && up ? '。くり上がった 数も たそう' : ''}`;
  return {hint, lines: [...lines, end]};
}
