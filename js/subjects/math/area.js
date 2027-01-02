// 図形の面積の問題づくりと答え合わせ（計算だけ。図と画面は areaview.js）。作れる問題の番号を先に全部ならべて、その中から選ぶ。長さは cm
const R = (a, b) => Array.from({length: b - a + 1}, (_, i) => a + i), sum = xs => xs.reduce((a, b) => a + b, 0);
const cross = (...xs) => xs.reduce((list, x) => list.flatMap(a => x.map(b => [...a, b])), [[]]), keys = (list, ok = () => true) => list.filter(x => ok(...x)).map(x => x.join('_'));
// ななめの辺（s）の、横の長さ。h：高さ
export const run = (h, s) => Math.sqrt(s * s - h * h);

// 型 → 作れる問題の番号の全部。公開したあとは、型の名前と番号の形を変えない（記録とつながらなくなるため）
//   grid：上の段からのますの数（-のあとは、半分のますが付く段）。rect：たて_横、square：1辺
//   side：a（横を求める）か b（たてを求める）と 分かっている辺_答え。dent：全体のたて_横_かけたところのたて_横
//   para・tri・triout：底辺_高さ_ななめの辺。trap：上底_下底_高さ。rhomb：対角線（横_たて）
// まわりの長さと面積が同じ数になる形は、まちがえても正解になるので出さない
const rows = [3, 4].flatMap(n => cross(...Array(n).fill(R(2, 5)))).filter(r => new Set(r).size > 1), fit = n => n >= 6 && n <= 16;
const slant = (B, ok) => cross(B, R(3, 10), [1, 2]).map(([b, h, d]) => [b, h, h + d]).filter(([b, h, s]) => b !== h && b !== s && ok(b, h, s)), inside = (b, h, s) => run(h, s) <= b - 1;
const LIST = {
  grid: () => rows.flatMap(r => [...(fit(sum(r)) ? [r.join('')] : []), ...(fit(sum(r) + 1) ? cross(R(0, r.length - 1), R(0, r.length - 1)).filter(([i, j]) => i < j).map(x => `${r.join('')}-${x.join('')}`) : [])]),
  rect: () => keys(cross(R(2, 15), R(2, 15)), (a, b) => a !== b && Math.min(a, b) <= 9 && a * b !== 2 * (a + b)),
  square: () => keys(R(2, 15).filter(a => a !== 4).map(a => [a])),
  side: () => keys(cross(['a', 'b'], R(2, 9), R(2, 15)), (_, k, x) => k !== x),
  dent: () => keys(cross(R(4, 10), R(5, 12), R(2, 8), R(2, 10)), (H, W, h, w) => H !== W && h <= H - 2 && w <= W - 2),
  para: () => keys(slant(R(4, 12), inside)),
  tri: () => keys(slant(R(4, 12), (b, h, s) => inside(b, h, s) && b * h % 2 === 0)),
  triout: () => keys(slant(R(3, 10), (b, h) => b * h % 2 === 0)),
  trap: () => keys(cross(R(2, 8), R(4, 12), R(3, 10)), (a, b, h) => b - a >= 2 && (a + b) * h % 2 === 0),
  rhomb: () => keys(cross(R(4, 14), R(4, 14)), (p, q) => p !== q && p * q % 2 === 0),
};
export const AREA = Object.keys(LIST);
const made = {}, listOf = type => made[type] ||= LIST[type]();

const AROUND = 'それは まわりの 長さだよ。中の 広さを もとめよう', SLANT = 'ななめの 辺を 使って いるよ。高さは、底辺と 直角に なる 長さだよ', TWICE = 'それは、同じ 形を 2つ 合わせた 面積だよ', NOSLANT = 'ななめの 辺の 長さは 使わないよ';
const triangle = (b, h, s, hint, first) => ({b, h, s, ans: b * h / 2, near: {[b * s / 2]: SLANT, [b * s]: SLANT, [b * h]: TWICE}, label: `底辺${b}cm・高さ${h}cmの 三角形`, hint, moved: ['平行四辺形に なったね。', '三角形 2つ分だよ'], lines: [first, `${b}×${h}÷2＝${b * h / 2}`], one: NOSLANT});
// 番号の数字から、1問を組み立てる
//   ans：答え、unit：答えの単位（書かなければ cm²）、near：よくあるまちがいの答え → 出す言葉、lines：説明、one：説明の最後の一言
//   moved：図が動いたあとの言葉（書いてある型だけ、図が動く。ほかの型は、線や色が出る）
const MAKE = {
  grid: (r, h) => { const rows = [...r].map(Number), halves = [...(h || '')].map(Number), n = sum(rows); return {rows, halves, ans: n + halves.length / 2, label: 'ますの 数を 数える', hint: h ? '半分の ますは、2つで 1cm²だよ' : '1つの ますは 1cm²だよ', lines: h ? [`ますが ${n}こで ${n}cm²`, '半分が 2こで 1cm²', `${n}＋1＝${n + 1}`] : [`1cm²の ますが ${n}こ → ${n}cm²`]}; },
  rect: (a, b) => ({a, b, ans: a * b, near: {[2 * (a + b)]: AROUND}, label: `たて${a}cm・横${b}cmの 長方形`, hint: '1cm²の ますが、たてと 横に 何こずつ ならぶかな', lines: ['長方形の面積＝たて×横', `${a}×${b}＝${a * b}`]}),
  square: a => ({a, b: a, ans: a * a, near: {[4 * a]: AROUND}, label: `1辺${a}cmの 正方形`, hint: '正方形は、たても 横も 同じ 長さだよ', lines: ['正方形の面積＝1辺×1辺', `${a}×${a}＝${a * a}`]}),
  side: (dir, k, x) => { const wide = dir === 'a', area = k * x, eq = wide ? `${k}×□＝${area}` : `□×${k}＝${area}`; return {a: wide ? k : x, b: wide ? x : k, wide, area, eq, ans: x, unit: 'cm', text: `面積が ${area}cm²の 長方形だよ。 ${wide ? '横' : 'たて'}は\u00a0何cmかな`, label: `面積${area}cm²で ${wide ? 'たて' : '横'}${k}cmの 長方形の ${wide ? '横' : 'たて'}`, hint: 'たて×横＝面積に、分かっている 数を 入れて みよう', lines: [eq, `${area}÷${k}＝${x}`]}; },
  dent: (H, W, h, w) => ({H, W, h, w, corner: (H + W + h + w) % 4, ans: H * W - h * w, near: {[H * W]: 'かけた ところも 入って いるよ'}, label: `${H}cmと ${W}cmの 長方形から ${h}cmと ${w}cmが かけた 形`, hint: 'かけた ところを うめると、大きな 長方形に なるよ', lines: [`大きな 長方形は ${H}×${W}＝${H * W}`, `かけた ところは ${h}×${w}＝${h * w}`, `${H * W}−${h * w}＝${H * W - h * w}`], one: '2つの 長方形に 分けて、たしても もとめられるよ'}),
  para: (b, h, s) => ({b, h, s, ans: b * h, near: {[b * s]: SLANT}, label: `底辺${b}cm・高さ${h}cmの 平行四辺形`, hint: 'はしを 切って 動かすと、どんな 形に なるかな', moved: ['長方形に なったね'], lines: ['平行四辺形の面積＝底辺×高さ', `${b}×${h}＝${b * h}`], one: NOSLANT}),
  tri: (b, h, s) => triangle(b, h, s, '同じ 三角形を もう1つ 合わせると、どんな 形に なるかな', '三角形の面積＝底辺×高さ÷2'),
  triout: (b, h, s) => triangle(b, h, s, '底辺を のばして、高さを さがそう', '高さが 外に あっても、式は 同じ'),
  trap: (a, b, h) => ({a, b, h, ans: (a + b) * h / 2, near: {[(a + b) * h]: TWICE}, label: `上底${a}cm・下底${b}cm・高さ${h}cmの 台形`, hint: '同じ 台形を さかさに して 合わせると、どんな 形に なるかな', moved: ['平行四辺形に なったね。', '台形 2つ分だよ'], lines: ['台形の面積＝（上底＋下底）×高さ÷2', `（${a}＋${b}）×${h}÷2＝${(a + b) * h / 2}`]}),
  rhomb: (p, q) => ({p, q, ans: p * q / 2, near: {[p * q]: 'それは、まわりの 長方形の 面積だよ'}, label: `対角線${p}cmと ${q}cmの ひし形`, hint: 'まわりを 長方形で かこむと、ひし形は その どれだけかな', moved: ['長方形に なったね。', 'ひし形 2つ分だよ'], lines: ['ひし形の面積＝対角線×対角線÷2', `${p}×${q}÷2＝${p * q / 2}`]}),
};
export function build(type, key) {
  if (!AREA.includes(type) || !listOf(type).includes(key)) return null;
  const p = MAKE[type](...(type === 'grid' ? key.split('-') : key.split('_').map(x => /\d/.test(x) ? Number(x) : x)));
  return {type, key, unit: 'cm²', text: '面積を もとめよう', ...p, label: `${p.label} → ${p.ans}${p.unit || 'cm²'}`};
}
export const all = type => listOf(type).map(k => build(type, k));
// 新しい問題を1つ作る。skip：このごろ出した問題（古い順）。使い切っていたら、いちばん前に出したものにする
export function make(type, skip = []) {
  let list = listOf(type);
  if (type === 'grid') { const half = Math.random() < .5; list = list.filter(k => k.includes('-') === half); } // 半分のますがある問題と ない問題を、半分ずつ出す
  const last = k => skip.lastIndexOf(k), low = Math.min(...list.map(last)), rest = list.filter(k => last(k) === low);
  return build(type, rest[Math.floor(Math.random() * rest.length)]);
}
// 答え合わせ。v：入れた数。why：よくあるまちがいに出す言葉（どれも、まちがいとして記録する）
export const judge = (p, v) => v === p.ans ? {ok: true, why: ''} : {ok: false, why: p.near?.[v] || ''};
