// 2けたのたし算・ひき算、あまりのあるわり算、小数のたし算・ひき算の問題づくりと答え合わせ（計算だけ。画面は boxes.js）
// 1問は記号と2つの数で表す。小数は100倍した整数（2.4 は 240）のまま計算し、小数にはしない
const int = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1)), one = x => x % 10, ten = x => Math.floor(x / 10), any = list => list[int(0, list.length - 1)];
const places = x => x % 100 === 0 ? 0 : x % 10 === 0 ? 1 : 2; // 小数点より下の桁の数
const num = (x, n = places(x)) => `${Math.floor(x / 100)}${n ? `.${String(x % 100).padStart(2, '0').slice(0, n)}` : ''}`;
const two = (...xs) => xs.every(x => x >= 10 && x <= 99), some = (a, b) => one(a) + one(b) > 0; // some：一のくらいが両方 0 ではない
const down = (a, d) => one(a) < one(a - a % d); // あまりを出すひき算に、くり下がりがある
const rem = (a, d, ds, borrow) => ds.includes(d) && a > d && a < d * 10 && a % d > 0 && down(a, d) === borrow;
const dec = (a, b, n) => places(a) === n && places(b) === n && (n === 1 || a > 100 && b > 100);
const of = n => n === 0 ? int(1, 9) * 100 : n === 1 ? int(1, 9) * 100 + int(1, 9) * 10 : int(1, 9) * 100 + int(0, 9) * 10 + int(1, 9);
const pair = () => [int(10, 99), int(10, 99)], share = (ds, borrow) => ['÷', () => { const d = any(ds); return [int(d + 1, d * 10 - 1), d]; }, (a, d) => rem(a, d, ds, borrow)];
// 型 → [記号, 数のえらび方, 条件]。条件に合うまでえらび直す。公開したあとは、型の名前と条件を変えない（記録とつながらなくなるため）
const RULE = {
  'add2-plain': ['＋', pair, (a, b) => two(a, b) && some(a, b) && one(a) + one(b) < 10 && a + b < 100],
  'add2-carry': ['＋', pair, (a, b) => two(a, b) && one(a) + one(b) >= 10 && a + b < 100],
  'add2-hundred': ['＋', pair, (a, b) => two(a, b) && some(a, b) && a + b >= 100],
  'sub2-plain': ['−', pair, (a, b) => two(a, b) && some(a, b) && one(a) >= one(b) && a - b >= 10],
  'sub2-borrow': ['−', pair, (a, b) => two(a, b) && one(a) < one(b) && a - b >= 10],
  'rem-2-5': share([2, 5], false), 'rem-3-4': share([3, 4], false), 'rem-6-7': share([6, 7], false), 'rem-8-9': share([8, 9], false), 'rem-borrow': share([2, 3, 4, 5, 6, 7, 8, 9], true),
  'dec-add-1': ['＋', () => [int(1, 99) * 10, int(1, 99) * 10], (a, b) => dec(a, b, 1) && a + b < 1000],
  'dec-sub-1': ['−', () => [int(1, 99) * 10, int(1, 99) * 10], (a, b) => dec(a, b, 1) && a > b && a < 1000],
  'dec-add-2': ['＋', () => [of(2), of(2)], (a, b) => dec(a, b, 2) && a + b < 1000],
  'dec-sub-2': ['−', () => [of(2), of(2)], (a, b) => dec(a, b, 2) && a > b && a < 1000],
  'dec-uneven': ['＋−', () => { const [x, y] = any([[0, 1], [0, 2], [1, 2]]); return [of(x), of(y)]; }, (a, b, op) => a >= 100 && b >= 100 && (op === '＋' ? places(a) !== places(b) && a + b < 1000 : places(a) < places(b) && a > b && a < 1000)],
};
export const MIDDLE = Object.keys(RULE);
const MARK = {'＋': 'a', '−': 's', '÷': 'd'}, isDec = type => type.startsWith('dec');

function toP(type, op, a, b) {
  if (!Number.isInteger(a) || !Number.isInteger(b) || !RULE[type][0].includes(op) || !RULE[type][2](a, b, op)) return null;
  const p = {type, op, a, b, key: `${isDec(type) ? 'h' : ''}${MARK[op]}${a}_${b}`}; // key：問題の番号に入れる数字（記録から同じ問題を作り直せる）
  return op === '÷' ? {...p, ans: Math.floor(a / b), rest: a % b} : {...p, ans: op === '＋' ? a + b : a - b};
}
export function build(type, key) {
  const m = RULE[type] && /^(h?)([asd])(\d+)_(\d+)$/.exec(key);
  return m && !!m[1] === isDec(type) ? toP(type, Object.keys(MARK).find(k => MARK[k] === m[2]), Number(m[3]), Number(m[4])) : null;
}
// 新しい問題を1つ作る。skip：このごろ出した問題
export function make(type, skip = []) {
  const [ops, pick] = RULE[type], op = any([...ops]);
  let p = null;
  for (let i = 0; i < 3000; i++) { const q = toP(type, op, ...pick()); if (q) { p = q; if (!skip.includes(q.key)) break; } }
  return p;
}
const show = (p, x) => isDec(p.type) ? num(x) : String(x);
export const text = p => `${show(p, p.a)}${p.op}${show(p, p.b)}`;
export const answerText = p => show(p, p.ans) + (p.op === '÷' ? ` あまり ${p.rest}` : '');

// 答え合わせ。v：欄の名前 → 入れた数字（筆算は h 百・t 十・o 一のくらい、わり算は q 答え・r あまり、小数は v）
//   返すもの：ok 正解 / ng ちがう / そのほかは「おしい！」の言葉（記録せずに直してもらう）
export function judge(p, v) {
  if (p.op === '÷') {
    const q = Number(v.q), r = Number(v.r);
    return q === p.ans && r === p.rest ? 'ok' : q * p.b + r === p.a && r > p.b ? `おしい！ あまりが ${p.b}より 大きいよ。まだ わけられるよ` : 'ng';
  }
  if (!isDec(p.type)) return Number(`${v.h || ''}${v.t}${v.o}`) === p.ans ? 'ok' : 'ng';
  const [w, f = ''] = v.v.split('.');
  if (Number(w + f.padEnd(6, '0')) !== p.ans * 10000) return 'ng';
  return f.endsWith('0') ? 'おしい！ さいごの 0は いらないよ' : 'ok';
}

// ヒントと、答え合わせのあとの説明（1行ずつ）
export function help(p) {
  const {type, op, a, b, ans, rest} = p, last = `${text(p)}＝${answerText(p)}`;
  if (op === '÷') return {hint: `${b}の だんで、${a}を こえない いちばん 大きい数は？`, lines: [`${b}×${ans}＝${b * ans}`, `${a}−${b * ans}＝${rest}`, last, `たしかめ ${b}×${ans}＋${rest}＝${a}`]};
  if (type === 'dec-uneven') {
    const n = Math.max(places(a), places(b)), short = places(a) < places(b) ? a : b;
    return {hint: `${num(short)}は ${num(short, n)}と 同じだよ`, lines: [`${num(a, n)}${op}${num(b, n)} と 考える`, last]};
  }
  if (isDec(type)) {
    const unit = type.endsWith('1') ? 10 : 1, n = x => `${x / unit}こ`;
    return {hint: `0.${unit === 10 ? '' : '0'}1が 何こ分かで 考えよう`, lines: [`0.${unit === 10 ? '' : '0'}1が ${n(a)}${op === '＋' ? `と ${n(b)}で` : `から ${n(b)} ひいて`} ${n(ans)}`, last]};
  }
  const x = one(a), y = one(b), X = ten(a), Y = ten(b), up = x + y > 9 ? 1 : 0;
  if (op === '＋') return {
    hint: type === 'add2-hundred' ? '一のくらいから じゅんに たそう。百のくらいに 1 くり上がるよ' : up ? `${x}＋${y}＝${x + y}だよ。十のくらいに 1 くり上がるよ` : '一のくらいから じゅんに たそう',
    lines: [`一のくらい ${x}＋${y}＝${x + y}`, ...(up ? ['十のくらいに 1 くり上がる'] : []), `十のくらい ${up ? '1＋' : ''}${X}＋${Y}＝${up + X + Y}`, last],
  };
  return type === 'sub2-borrow' ? {hint: `${x}から ${y}は ひけないね。十のくらいから 1 かりよう`, lines: [`一のくらい ${x + 10}−${y}＝${x + 10 - y}`, `十のくらいは 1 かしたので ${X - 1}`, `十のくらい ${X - 1}−${Y}＝${X - 1 - Y}`, last]}
    : {hint: '一のくらいから じゅんに ひこう', lines: [`一のくらい ${x}−${y}＝${x - y}`, `十のくらい ${X}−${Y}＝${X - Y}`, last]};
}
