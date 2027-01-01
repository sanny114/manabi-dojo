// 割合の文章題の問題づくりと答え合わせ（計算だけ。画面は word.js）。％は整数のまま計算し、小数は文字で作る
// 型（type）… convert：小数と％の言いかえ / percent：何％か / part：〜％にあたる量 / base：もとの量 / off：〜％引きの代金
// 場面（文章・単位・もとの量の一覧）は教材ファイルの scenes にある。問題の番号に入れるのは「場面_もとの量_％」（convert は toP か toD、もとの量は 0）
export const RATIO = ['convert', 'percent', 'part', 'base', 'off'];
export const dec = p => p % 10 ? `0.${String(p).padStart(2, '0')}` : `0.${p / 10}`; // 45 → 0.45、30 → 0.3、7 → 0.07
const range = (a, b, s) => Array.from({length: Math.floor((b - a) / s) + 1}, (_, i) => a + i * s);
const pick = a => a[Math.floor(Math.random() * a.length)];
const RATES = range(5, 95, 5), OFF = range(10, 40, 5), TENS = range(10, 90, 10), ONES = range(1, 9, 1), REST = range(11, 99, 1);

// 問題を組み立てる。条件に合わなければ null
//   B：もとの量、p：％、A：Bの p％（off では、引いたあとの代金）、u：量の単位、unit：答えの欄の単位、ans：答え
export function build(type, scenes, key) {
  const [id, b, r, more] = String(key).split('_'), B = Number(b), p = Number(r);
  if (!RATIO.includes(type) || more !== undefined || !Number.isInteger(B) || !Number.isInteger(p)) return null;
  if (type === 'convert') {
    const toP = id === 'toP';
    if ((!toP && id !== 'toD') || B || p < 1 || p > 99) return null;
    return {type, scene: id, key, toP, p, unit: toP ? '％' : '', ans: toP ? String(p) : dec(p), text: toP ? `${dec(p)}を ％で 表すと、何％ですか。` : `${p}％を 小数で 表すと、いくつですか。`};
  }
  const s = scenes?.find(x => x.id === id && x.text[type]), off = type === 'off', cut = B * p / 100, A = off ? B - cut : cut;
  if (!s || !s.base.includes(B) || !(off ? OFF : RATES).includes(p) || !Number.isInteger(cut)) return null;
  if (B === 100 || (!off && (A === p || A < 2))) return null; // 計算しなくても答えが分かるものは出さない
  return {type, scene: id, key, B, p, A, u: s.unit, unit: type === 'percent' ? '％' : s.unit, ans: String({percent: p, base: B}[type] ?? A), text: s.text[type].replace('{B}', B).replace('{A}', A).replace('{p}', p)};
}

// 新しい問題を1つ作る。skip：このごろ出した問題（key の一覧）、used：この回でもう出した場面（なるべく別の場面にする）
export function make(type, scenes, skip = [], used = []) {
  const mine = (scenes || []).filter(s => s.text[type]), fresh = mine.filter(s => !used.includes(s.id));
  let last = null;
  for (let i = 0; i < 3000; i++) {
    const s = type === 'convert' ? null : pick(i < 1000 && fresh.length ? fresh : mine);
    if (type !== 'convert' && !s) return null;
    const p = build(type, scenes, s ? `${s.id}_${pick(s.base)}_${pick(type === 'off' ? OFF : RATES)}` : `${pick(['toP', 'toD'])}_0_${pick(pick([TENS, ONES, REST]))}`); // 0.3 や 0.07 のような、まちがえやすい数を多めにする
    if (p && !skip.includes(p.key)) return p;
    last ||= p;
  }
  return last;
}

// 答え合わせ。小数のおわりの 0 はあってもよい（0.30 と 0.3 は同じ）
//   ok：正解 / near：％の答えを、小数のまま入れた / ng：ちがう
export const norm = v => (v = v.replace(/^0+(?=\d)/, ''), v.includes('.') ? v.replace(/\.?0+$/, '') : v);
export const judge = (p, v) => norm(v) === p.ans ? 'ok' : p.type === 'percent' && norm(v) === dec(p.p) ? 'near' : 'ng';

export const hint = ({type, A, B, p}) => ({
  convert: '0.01が 1％だよ', percent: `${A}が ${B}の 何倍か、小数で 出してみよう`, part: '％を 小数に 直してみよう',
  base: `もとの 量に ${dec(p)}を かけると ${A}だよ`, off: 'はらうのは、100％から 引いた のこりだよ',
})[type];
// 結果の画面に出す、短い言い方
export const label = ({type, A, B, p, u}) => ({
  convert: `${dec(p)} ＝ ${p}％`, percent: `${A}${u}は ${B}${u}の ${p}％`, part: `${B}${u}の ${p}％は ${A}${u}`,
  base: `${p}％が ${A}${u} → 全体は ${B}${u}`, off: `${B}円の ${p}％引きは ${A}円`,
})[type];
// 答え合わせのあとの説明 [すること, 式]
export function lines({type, toP, A, B, p, u}) {
  const d = dec(p), down = ['％を 小数に 直す', `${p}％ → ${d}`];
  return {
    convert: toP ? [['0.01が 1％', `${d}は 0.01が ${p}こ`], ['％で 書くと', `${p}％`]] : [['1％は 0.01', `${p}％は 0.01が ${p}こ`], ['小数で 書くと', d]],
    percent: [['全体の 量で わる', `${A}÷${B}＝${d}`], ['％に 直す', `${p}％`]],
    part: [down, ['もとの 量に かける', `${B}×${d}＝${A}（${u}）`]],
    base: [down, ['もとの 量を □と する', `□×${d}＝${A}`], ['□を 求める', `${A}÷${d}＝${B}（${u}）`]],
    off: [['のこりの ％', `100−${p}＝${100 - p}（％）`], ['小数に 直す', `${100 - p}％ → ${dec(100 - p)}`], ['もとの ねだんに かける', `${B}×${dec(100 - p)}＝${A}（円）`]],
  }[type];
}
