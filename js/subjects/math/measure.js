// 長さ・かさ・重さの問題づくりと答え合わせ（計算だけ。絵は measureview.js、入れる画面は clockview.js）。数が少ないので、作れる問題の番号を先に全部ならべて、その中から選ぶ
const R = (a, b, s = 1) => Array.from({length: Math.floor((b - a) / s) + 1}, (_, i) => a + i * s), D = R(1, 9);
const cross = (...xs) => xs.reduce((list, x) => list.flatMap(a => x.map(b => [...a, b])), [[]]), keys = (list, ok = () => true) => list.filter(x => ok(...x)).map(x => x.join('_'));
const WAY = ['a', 'b'], THOUSAND = () => keys(cross(WAY, R(1, 3), [...R(10, 90, 10), ...R(100, 950, 50)]));

// 型 → 作れる問題の番号の全部。公開したあとは、型の名前と番号の形を変えない（記録とつながらなくなるため）
//   ruler：mm。water：r（読む）か p（入れる）と dL。scale：はかりの大きさ（1か 2kg）と g。weight：add か sub と、たす数・ひく数
//   言いかえ：a（大きい単位から）か b（小さい単位から）と、2つの単位の数。litre は、そのあいだに単位の組（ld・dm・lm）を書く
const LIST = {
  ruler: () => R(11, 59).filter(n => n % 10).map(String), cmmm: () => keys(cross(WAY, D, D)), mcm: () => keys(cross(WAY, R(1, 3), [...D, ...R(10, 95, 5)])),
  water: () => [...keys(cross(['r'], R(11, 39)), (_, n) => n % 10), ...keys(cross(['p'], R(11, 29)), (_, n) => n % 10)],
  litre: () => [...keys(cross(WAY, ['ld'], R(1, 5), D)), ...keys(cross(WAY, ['dm'], D)), ...keys(cross(WAY, ['lm'], R(1, 3)))],
  scale: () => [...keys(cross([1], R(10, 990, 10)), (_, g) => g % 100), ...keys(cross([2], R(1020, 1980, 20)), (_, g) => g % 100)],
  kgg: THOUSAND, kmm: THOUSAND, tkg: () => [...keys(cross(WAY, D, [0])), ...keys(cross(WAY, R(1, 3), R(100, 900, 100)))],
  weight: () => [...keys(cross(['add'], R(100, 900, 100), R(100, 900, 100)), (_, a, b) => a + b > 1000), ...keys(cross(['sub'], R(100, 900, 100), R(100, 900, 100)), (_, a, b) => b > a)],
};
// 同じ型の中の、問題の組。どの組も同じ割合で出す（1m5cm のように0が入る数や、水を入れる問題が、数の少なさのせいで出にくくならないように）
const way = (k, small) => k[0] + small, GROUP = {
  cmmm: k => k[0], mcm: k => way(k, k.split('_')[2] < 10), water: k => k[0], litre: k => way(k, k.includes('ld')), scale: k => k[0],
  kgg: k => way(k, k.split('_')[2] < 100), kmm: k => way(k, k.split('_')[2] < 100), tkg: k => way(k, k.endsWith('_0')), weight: k => k[0],
};
export const MEASURE = Object.keys(LIST);
const made = {}, listOf = type => made[type] ||= LIST[type]();

// 大きい単位と小さい単位の言いかえ。k：大きい単位1つは、小さい単位のいくつ分か、b・s：それぞれの数、than：大きい単位1つより小さいときの言葉
//   one：「1dLは 何mL？」のときのヒント（いつものヒントだと、答えになってしまう）、join：2つの数字をそのままつなげたまちがい（1m5cm を 15cm）
const swapQ = (big, small, k, {than, one: first} = {}) => (dir, b, s = 0) => {
  const n = b * k + s, mix = `${b}${big}${s ? `${s}${small}` : ''}`, one = `${n}${small}`, back = dir === 'b', hint = first && b === 1 && !s ? first : `1${big}は ${k}${small}だよ`, q = {text: back ? `${one}は 何${big}${s ? `何${small}` : ''}？` : `${mix}は 何${small}？`, label: back ? `${one}＝${mix}` : `${mix}＝${one}`, hint};
  if (!s) return {...q, ans: [back ? [b, big] : [n, small]], lines: back ? [`${one}は、${k}${small}が ${b}つ分`, `答えは ${mix}`] : [`${k}${small}が ${b}つ分`, `答えは ${one}`]};
  return back ? {...q, ans: [[b, big], [s, small]], k, near: `${k}${small}で 1${big}に なるよ`, lines: [`${b * k}${small}は ${b}${big}`, `のこりは ${s}${small}`, `答えは ${mix}`]}
    : {...q, ans: [[n, small]], ...(than && {join: Number(`${b}${s}`), than: `1${big}より ${than}よ`}), lines: [`${b}${big}は ${b * k}${small}`, `${b * k}＋${s}＝${n}`, `答えは ${one}`]};
};
const LITRE = {ld: swapQ('L', 'dL', 10), dm: swapQ('dL', 'mL', 100, {one: '1Lは 1000mL。1dLが 10こで 1Lだよ'}), lm: swapQ('L', 'mL', 1000, {one: '1dLは 100mL。1Lは 10dLだよ'})}, KILO = {k: 1000, near: '1000gで 1kgに なるよ'};
// 番号の数字から、1問を組み立てる
//   text：問題文、ans：[入れる数, うしろの言葉] の並び、ruler・water・scale：絵に出す量、set：入れる水（dL）と from：はじめの水
//   near：「おしい！」のあとの言葉と k：そのときに使う、大きい単位1つ分、tens：1めもりを 10g と考えたときの答え
const MAKE = {
  ruler: n => { const c = Math.floor(n / 10), m = n % 10; return {text: 'テープの 長さは 何cm何mm？', label: `${c}cm${m}mmの テープ`, ruler: n, ans: [[c, 'cm'], [m, 'mm']], k: 10, near: '10mmで 1cmに なるよ', hint: 'まず 大きい めもりで 何cmかを 読もう。のこりは 1めもりが 1mmだよ', lines: [`大きい めもりは ${c} → ${c}cm`, `あと ${m}めもりで ${m}mm`]}; },
  cmmm: swapQ('cm', 'mm', 10), mcm: swapQ('m', 'cm', 100, {than: 'みじかい'}),
  water: (mode, n) => {
    const l = Math.floor(n / 10), d = n % 10, mix = `${l}L${d}dL`, lines = [`いっぱいの いれものが ${l}こで ${l}L`, `あと ${d}めもりで ${d}dL`];
    return mode === 'p' ? {text: `${mix}に しよう`, label: `${mix}に する`, set: n, from: 0, hint: 'まず「1L」の ボタンで 入れよう', lines}
      : {text: '水の かさは 何L何dL？', label: `水 ${mix}`, water: n, ans: [[l, 'L'], [d, 'dL']], k: 10, near: '10dLで 1Lに なるよ', hint: 'いっぱいの いれものは 1L。1めもりは 1dLだよ', lines};
  },
  litre: (dir, pair, b, s) => LITRE[pair](dir, b, s),
  scale: (max, n) => {
    if (max === 1) { const h = n - n % 100; return {text: 'はりは 何g？', label: `はかり ${n}g`, scale: [n, 1000], ans: [[n, 'g']], hint: '100gを 10に 分けているから、1めもりは 10gだよ', lines: [`${h ? `${h}g` : '0'}から ${n % 100 / 10}めもりで ${n % 100}g`, `答えは ${n}g`]}; }
    const g = n - 1000, h = g - g % 200; // 大きい めもりは 200gごと
    return {text: 'はりは 何kg何g？', label: `はかり 1kg${g}g`, scale: [n, 2000], ans: [[1, 'kg'], [g, 'g']], ...KILO, tens: g - g % 100 / 2, hint: '200gを 10に 分けているから、1めもりは 20gだよ', lines: [`1kg${h ? `${h}g` : ''}から ${g % 200 / 20}めもりで ${g % 200}g`, `答えは 1kg${g}g`]};
  },
  kgg: swapQ('kg', 'g', 1000, {than: '軽い'}), kmm: swapQ('km', 'm', 1000, {than: '短い'}), tkg: swapQ('t', 'kg', 1000, {one: '1kgは 1000g。1tと 1kgの あいだも 同じだよ'}),
  weight: (op, a, b) => {
    if (op === 'add') { const s = a + b; return {text: `${a}gと ${b}gを 合わせると 何kg何g？`, label: `${a}g＋${b}g＝1kg${s - 1000}g`, ans: [[1, 'kg'], [s - 1000, 'g']], ...KILO, hint: KILO.near, lines: [`${a}＋${b}＝${s}`, `${s}−1000＝${s - 1000}`, `答えは 1kg${s - 1000}g`]}; }
    const x = 1000 + a - b; return {text: `1kg${a}gから ${b}gを とると 何g？`, label: `1kg${a}g−${b}g＝${x}g`, ans: [[x, 'g']], hint: `1kg${a}gを gだけで 表すと、何gかな`, lines: [`1kg${a}gは ${1000 + a}g`, `${1000 + a}−${b}＝${x}`, `答えは ${x}g`]};
  },
};
export function build(type, key) {
  return MEASURE.includes(type) && listOf(type).includes(key) ? {type, key, ...MAKE[type](...key.split('_').map(x => /^\d/.test(x) ? Number(x) : x))} : null;
}
export const all = type => listOf(type).map(k => build(type, k));
// 新しい問題を1つ作る。skip：このごろ出した問題（古い順）。使い切っていたら、いちばん前に出したものにする
export function make(type, skip = []) {
  let list = listOf(type);
  if (GROUP[type]) { const names = [...new Set(list.map(GROUP[type]))], name = names[Math.floor(Math.random() * names.length)]; list = list.filter(k => GROUP[type](k) === name); }
  const last = k => skip.lastIndexOf(k), low = Math.min(...list.map(last)), rest = list.filter(k => last(k) === low);
  return build(type, rest[Math.floor(Math.random() * rest.length)]);
}

// 答え合わせ。v：入れた数の並び（水を入れる問題では、入っている dL）
//   返すもの：r … ok 正解 / near おしい（記録せずに直してもらう） / ng ちがう、why … よくあるまちがいと「おしい！」の言葉
export function judge(p, v) {
  if (p.set !== undefined) return {r: v === p.set ? 'ok' : 'ng'};
  const want = p.ans.map(a => a[0]);
  if (want.every((x, i) => x === v[i])) return {r: 'ok'};
  if (p.near && v[0] * p.k + v[1] === want[0] * p.k + want[1]) return {r: 'near', why: `おしい！ ${p.near}`};
  if (p.ruler && v[0] === want[0] + 1 && v[1] === want[1]) return {r: 'ng', why: `テープは、まだ ${v[0]}cmに とどいて いないよ`};
  if (p.join && v[0] === p.join) return {r: 'ng', why: `${v[0]}${p.ans[0][1]}だと、${p.than}`};
  if (p.tens && v[0] === 1 && v[1] === p.tens) return {r: 'ng', why: 'この はかりは、1めもり 20gだよ'};
  return {r: 'ng'};
}
