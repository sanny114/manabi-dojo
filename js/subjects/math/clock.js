// とけいと時間の問題づくりと答え合わせ（計算だけ。画面は clockview.js）。数が少ないので、作れる問題の番号を先に全部ならべて、その中から選ぶ
// 時刻は 0時からの分で表す（8時20分は 500）。とけいは12時間で1周する
const R = (a, b, s = 1) => Array.from({length: Math.floor((b - a) / s) + 1}, (_, i) => a + i * s), H = R(1, 12), M5 = R(5, 55, 5), D = R(10, 55, 5);
const at = (h, m) => h * 60 + m, hour = t => Math.floor((t + 720) / 60) % 12 || 12, min = t => t % 60;
export const sameTime = (a, b) => (a - b) % 720 === 0;
export const say = t => `${hour(t)}時${min(t)}分`;
const kana = m => `${m}${[0, 1, 3, 4, 6, 8].includes(m % 10) ? 'ぷん' : 'ふん'}`, kanaTime = (h, m) => `${h}じ${m ? ` ${kana(m)}` : ''}`; // 10ぷん・15ふん

// 型 → 作れる問題の番号の全部。公開したあとは、型の名前と番号の形を変えない（記録とつながらなくなるため）
//   1年：時_分。set は 時_分_はじめの時（はじめの時計は、答えから1〜3時間ずれた「ちょうど」）
//   2・3年：時_分_動かす分。hm・ms は a か b（言いかえの向き）と 小さいほうの単位にした数。noon は 午前の時_午後の時。sum は 分_分
const cross = (...xs) => xs.reduce((list, x) => list.flatMap(a => x.map(b => [...a, b])), [[]]), keys = (list, ok = () => true) => list.filter(x => ok(...x)).map(x => x.join('_'));
const LIST = {
  hour: () => keys(cross(H, [0])), half: () => keys(cross(H, [30])),
  by5: () => keys(cross(H, M5), (h, m) => m !== 30), by1: () => keys(cross(H, R(1, 59)), (h, m) => m % 5),
  set: () => keys(cross(H, R(1, 59), [-3, -2, -1, 1, 2, 3])).map(k => { const [h, m, d] = k.split('_').map(Number); return `${h}_${m}_${hour(at(h + d, 0))}`; }),
  after: () => keys(cross(H, M5, D), (h, m, d) => m + d < 60), before: () => keys(cross(H, M5, D), (h, m, d) => m - d > 0), span: () => keys(cross(H, M5, D), (h, m, d) => m + d < 60),
  hm: () => keys(cross(['a', 'b'], R(65, 115, 5))), noon: () => keys(cross(R(7, 11), R(1, 6)), (a, b) => 12 - a + b <= 10),
  after2: () => keys(cross(R(1, 11), M5, D), (h, m, d) => m + d > 60), before2: () => keys(cross(R(2, 12), M5, D), (h, m, d) => d > m),
  span2: () => keys(cross(R(1, 10), M5, R(65, 175, 5)), (h, m, d) => d % 60 && m + d % 60 > 60 && h + 1 + Math.floor(d / 60) <= 12),
  sum: () => keys(cross(D, D), (a, b) => a + b > 60), ms: () => keys(cross(['a', 'b'], R(65, 175, 5)), (_, s) => s !== 120),
};
export const CLOCK = Object.keys(LIST);
const made = {}, listOf = type => made[type] ||= LIST[type]();

const longHand = m => { const n = Math.floor(m / 5), r = m % 5; return !r ? `ながい はりは ${n} → ${kana(m)}` : n ? `ながい はりは、${n}で ${kana(n * 5)}。あと ${r}めもりで ${kana(m)}` : `ながい はりは、12から ${r}めもり → ${kana(m)}`; };
const passed = h => `みじかい はりは、${h}を とおりすぎた ところ`;
const readQ = (h, m, hint) => ({read: true, text: 'なんじ なんぷん ですか。', label: kanaTime(h, m), clocks: [at(h, m)], ans: [[h, 'じ'], [m, 'ふん']], hint, lines: [`${passed(h)} → ${h}じ`, longHand(m)]});
const moveQ = (t, to, text, label, hint, lines) => ({text, label: `${label} → ${say(to)}`, clocks: [t], show: to, time: true, ans: [[hour(to), '時'], [min(to), '分']], hint, lines});
const SIXTY = '60分で 1時間に なるよ';
// 大きい単位と小さい単位の言いかえ（1時間20分と 80分、1分30秒と 90秒）。n：小さい単位にした数
const swapQ = (dir, n, big, small, from, near) => {
  const k = Math.floor(n / 60), r = n % 60, mix = `${k}${big}${r}${small}`, hint = `1${big}は 60${small}だよ`, first = k > 1 ? [`${k}${big}は ${k * 60}${small}`] : [];
  return dir === 'a' ? {text: `${mix}は 何${small}？`, label: `${mix}＝${n}${small}`, ans: [[n, small]], hint, lines: [...first, `${k * 60}＋${r}＝${n}`, `答えは ${n}${small}`]}
    : {text: `${n}${small}は ${from}？`, label: `${n}${small}＝${mix}`, ans: [[k, big], [r, small]], near, hint, lines: [...first, `${n}−${k * 60}＝${r}`, `答えは ${mix}`]};
};
// 番号の数字から、1問を組み立てる
//   text：問題文、clocks：はじめに出す時計、ans：[入れる数, うしろの言葉] の並び、show：答え合わせのあとに出す時計、near：「おしい！」のあとの言葉
//   set：合わせる時刻と from：はじめの時刻（はりを動かす問題）、day：午前と午後の線、read：時計をよむ問題
const MAKE = {
  hour: h => ({read: true, text: 'なんじ ですか。', label: `${h}じ`, clocks: [at(h, 0)], ans: [[h, 'じ']], hint: 'みじかい はりが さしている すうじを よもう', lines: [`みじかい はりは ${h}、ながい はりは 12 → ${h}じ`]}),
  half: h => ({read: true, text: 'なんじはん ですか。', label: `${h}じはん`, clocks: [at(h, 30)], ans: [[h, 'じはん']], hint: 'みじかい はりが とおりすぎた ほうの すうじを よもう', lines: [`${passed(h)} → ${h}じ`, 'ながい はりは 6 → はん']}),
  by5: (h, m) => readQ(h, m, 'ながい はりは、すうじ 1つで 5ふん すすむよ'),
  by1: (h, m) => readQ(h, m, 'ながい はりが とおりすぎた すうじまで、5とびで かぞえよう。のこりは 1めもりが 1ぷんだよ'),
  set: (h, m, s) => ({text: `${kanaTime(h, m)}に しよう`, label: `${kanaTime(h, m)}に あわせる`, set: at(h, m), from: at(s, 0), hint: 'まず「1じかん」の ボタンで、みじかい はりを あわせよう', lines: [passed(h), longHand(m)]}),
  after: (h, m, d) => moveQ(at(h, m), at(h, m + d), `${h}時${m}分の ${d}分あとの 時こくは？`, `${h}時${m}分の ${d}分あと`, `長い はりが ${d}分 すすむと、どこに くるかな`, [`${m}＋${d}＝${m + d}`, `答えは ${h}時${m + d}分`]),
  before: (h, m, d) => moveQ(at(h, m), at(h, m - d), `${h}時${m}分の ${d}分前の 時こくは？`, `${h}時${m}分の ${d}分前`, `長い はりを ${d}分 もどすと、どこに くるかな`, [`${m}−${d}＝${m - d}`, `答えは ${h}時${m - d}分`]),
  span: (h, m, d) => ({text: `${h}時${m}分から ${h}時${m + d}分までは 何分間？`, label: `${h}時${m}分から ${h}時${m + d}分 → ${d}分間`, clocks: [at(h, m), at(h, m + d)], ans: [[d, '分間']], hint: '長い はりは、何分 すすんだかな', lines: [`${m + d}−${m}＝${d}`, `答えは ${d}分間`]}),
  hm: (dir, n) => swapQ(dir, n, '時間', '分', '何時間何分', SIXTY),
  noon: (a, b) => ({text: `午前${a}時から 午後${b}時までは 何時間？`, label: `午前${a}時から 午後${b}時 → ${12 - a + b}時間`, day: [a, b], ans: [[12 - a + b, '時間']], hint: '正午で 分けて 考えよう', lines: [`午前${a}時から 正午までは ${12 - a}時間`, `正午から 午後${b}時までは ${b}時間`, `${12 - a}＋${b}＝${12 - a + b}`, `答えは ${12 - a + b}時間`]}),
  after2: (h, m, d) => moveQ(at(h, m), at(h, m + d), `${h}時${m}分の ${d}分後の 時こくは？`, `${h}時${m}分の ${d}分後`, `${h + 1}時まで、あと 何分かな`, [`${h + 1}時までは ${60 - m}分`, `${d}−${60 - m}＝${m + d - 60}`, `${h + 1}時の ${m + d - 60}分後 → ${h + 1}時${m + d - 60}分`]),
  before2: (h, m, d) => moveQ(at(h, m), at(h, m - d), `${h}時${m}分の ${d}分前の 時こくは？`, `${h}時${m}分の ${d}分前`, `まず ${h}時まで もどそう。あと 何分 もどるかな`, [`${h}時まで もどすと ${m}分`, `${d}−${m}＝${d - m}`, `${h}時の ${d - m}分前 → ${h - 1}時${60 + m - d}分`]),
  span2: (h, m, d) => { const t = at(h, m), k = Math.floor(d / 60), r = d % 60, a = `${say(t)}から ${say(t + d)}`; return {text: `${a}までは 何時間何分？`, label: `${a} → ${k}時間${r}分`, clocks: [t, t + d], ans: [[k, '時間'], [r, '分']], near: SIXTY, hint: 'まず、1時間ずつ すすめてみよう', lines: [`${say(t)}から ${say(t + k * 60)}までは ${k}時間`, `${say(t + k * 60)}から ${say(t + d)}までは ${r}分`, `答えは ${k}時間${r}分`]}; },
  sum: (a, b) => { const r = a + b - 60; return {text: `${a}分と ${b}分を 合わせると 何時間何分？`, label: `${a}分と ${b}分 → 1時間${r}分`, ans: [[1, '時間'], [r, '分']], near: SIXTY, hint: SIXTY, lines: [`${a}＋${b}＝${a + b}`, `${a + b}−60＝${r}`, `答えは 1時間${r}分`]}; },
  ms: (dir, n) => swapQ(dir, n, '分', '秒', '何分何秒', '60秒で 1分に なるよ'),
};
export function build(type, key) {
  return CLOCK.includes(type) && listOf(type).includes(key) ? {type, key, ...MAKE[type](...key.split('_').map(x => /\d/.test(x) ? Number(x) : x))} : null;
}
export const all = type => listOf(type).map(k => build(type, k));
// 新しい問題を1つ作る。skip：このごろ出した問題（古い順）。使い切っていたら、いちばん前に出したものにする
export function make(type, skip = []) {
  let list = listOf(type);
  if (type === 'set') { const tidy = Math.random() < .5; list = list.filter(k => (k.split('_')[1] % 5 === 0) === tidy); } // 5分きざみと 1分きざみを、半分ずつ出す
  const last = k => skip.lastIndexOf(k), low = Math.min(...list.map(last)), rest = list.filter(k => last(k) === low);
  return build(type, rest[Math.floor(Math.random() * rest.length)]);
}

// 答え合わせ。v：入れた数の並び（はりを動かす問題では、時計の時刻）
//   返すもの：r … ok 正解 / near おしい（記録せずに直してもらう） / ng ちがう、why … よくある読みちがいと「おしい！」の言葉
export function judge(p, v) {
  if (p.set !== undefined) return {r: sameTime(v, p.set) ? 'ok' : 'ng'};
  const want = p.ans.map(a => a[0]), got = (p.read || p.time) && want[0] === 12 && v[0] === 0 ? [12, ...v.slice(1)] : v; // 12時台は「0じ」でも正解
  if (want.every((x, i) => x === got[i])) return {r: 'ok'};
  if (p.near && got[0] * 60 + got[1] === want[0] * 60 + want[1]) return {r: 'near', why: `おしい！ ${p.near}`};
  if (!p.read) return {r: 'ng'};
  const [h, m] = want;
  if (min(p.clocks[0]) && got[0] === h % 12 + 1 && got[1] === m) return {r: 'ng', why: `みじかい はりは、まだ ${got[0]}に とどいていないよ`};
  if (got[0] === h && m % 5 === 0 && got[1] === m / 5) return {r: 'ng', why: `ながい はりの ${got[1]}は、${kana(m)}だよ`};
  return {r: 'ng'};
}
