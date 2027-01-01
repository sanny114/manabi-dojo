// たしざん・ひきざん・九九・わり算の問題づくり（計算だけ。画面は single.js）。数が少ないので、作れる問題を先に全部ならべて、その中から選ぶ
// 1問は数の並び（8＋7 なら [8, 7]）と記号で表す。答えはどれも1以上の整数
const R = (a, b) => Array.from({length: b - a + 1}, (_, i) => a + i), N = R(1, 9);
const pairs = (as, bs, ok) => as.flatMap(a => bs.filter(b => ok(a, b)).map(b => [a, b]));
const divide = (...ds) => ds.flatMap(d => N.map(n => [d * n, d]));
export const DANS = [5, 2, 3, 4, 6, 7, 8, 9, 1]; // 学校で習う順
// 型 → [記号, 作れる問題の全部]。公開したあとは、型の名前を変えない（記録とつながらなくなるため）
const LIST = {
  'add-to10': ['＋', pairs(N, N, (a, b) => a + b <= 10)],
  'add-teen': ['＋', pairs(R(10, 18), N, (a, b) => a % 10 + b <= 9)],
  'add-carry': ['＋', pairs(N, N, (a, b) => a + b > 10 && a >= b)],
  'add-carry-back': ['＋', pairs(N, N, (a, b) => a + b > 10 && a < b)],
  'add-three': ['＋', N.flatMap(a => N.map(c => [a, 10 - a, c]))],
  'sub-to10': ['−', pairs(R(2, 10), N, (a, b) => a > b)],
  'sub-teen': ['−', pairs(R(11, 19), N, (a, b) => b <= a - 10)],
  'sub-borrow': ['−', pairs(R(11, 18), R(7, 9), (a, b) => b > a - 10)],
  'sub-borrow-small': ['−', pairs(R(11, 18), R(2, 6), (a, b) => b > a - 10)],
  'sub-three': ['−', R(11, 18).flatMap(a => N.map(c => [a, a - 10, c]))],
  ...Object.fromEntries(DANS.map(d => [`kuku-${d}`, ['×', N.map(n => [d, n])]])),
  'div-2-5': ['÷', divide(2, 5)], 'div-3-4': ['÷', divide(3, 4)], 'div-6-7': ['÷', divide(6, 7)], 'div-8-9': ['÷', divide(8, 9)],
  'div-tens': ['÷', R(2, 9).flatMap(d => N.flatMap(x => R(0, 9).filter(y => x % d === 0 && y % d === 0).map(y => [x * 10 + y, d])))],
};
export const BASIC = Object.keys(LIST);
const CALC = {'＋': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => a / b}, MARK = {'＋': 'a', '−': 's', '×': 'm', '÷': 'd'};
const keyOf = (op, nums) => MARK[op] + nums.join('_'); // 問題の番号に入れる数字（記録から同じ問題を作り直せる）
const toP = (type, op, nums) => ({type, op, nums, key: keyOf(op, nums), ans: nums.reduce(CALC[op])});

export function build(type, key) {
  const [op, list] = LIST[type] || [], nums = list?.find(n => keyOf(op, n) === key);
  return nums ? toP(type, op, nums) : null;
}
export const all = type => LIST[type][1].map(n => toP(type, LIST[type][0], n));
// 新しい問題を1つ作る。skip：このごろ出した問題（古い順）。使い切っていたら、いちばん前に出したものにする
export function make(type, skip = []) {
  const list = all(type), last = p => skip.lastIndexOf(p.key), min = Math.min(...list.map(last)), rest = list.filter(p => last(p) === min);
  return rest[Math.floor(Math.random() * rest.length)];
}
export const text = p => p.nums.join(p.op);

// 九九の となえ方（答えの前まで）
const SAY = {
  1: 'いんいち いんに いんさん いんし いんご いんろく いんしち いんはち いんく', 2: 'にいち ににん にさん にし にご にろく にしち にはち にく',
  3: 'さんいち さんに さざん さんし さんご さぶろく さんしち さんぱ さんく', 4: 'しいち しに しさん しし しご しろく ししち しは しく',
  5: 'ごいち ごに ごさん ごし ごご ごろく ごしち ごは ごっく', 6: 'ろくいち ろくに ろくさん ろくし ろくご ろくろく ろくしち ろくは ろっく',
  7: 'しちいち しちに しちさん しちし しちご しちろく しちしち しちは しちく', 8: 'はちいち はちに はちさん はちし はちご はちろく はちしち はっぱ はっく',
  9: 'くいち くに くさん くし くご くろく くしち くは くく',
};
export const say = (d, n) => `${SAY[d].split(' ')[n - 1]}${d * n < 10 ? 'が' : ''} ${d * n}`;

// ヒントと、答え合わせのあとの説明（1行ずつ）
export function help({type, nums: [a, b, c], ans}) {
  const one = a % 10, big = Math.max(a, b), small = Math.min(a, b), need = 10 - big, rest = small - need, [kind] = type.split('-');
  if (kind === 'kuku') return {hint: b === 1 ? `${a}が 1つ分だよ` : `${a}×${b - 1}＝${a * (b - 1)}だよ。あと ${a} ふえるよ`, lines: [say(a, b)]};
  switch (type) {
    case 'add-to10': return {hint: `${big}の つぎから、${small}つ かぞえよう`, lines: [`${a}と ${b}で ${ans}`]};
    case 'add-teen': return one ? {hint: `${a}は 10と ${one}だよ`, lines: [`${one}＋${b}＝${one + b}`, `10と ${one + b}で ${ans}`]} : {hint: `10と ${b}で いくつかな`, lines: [`10と ${b}で ${ans}`]};
    case 'add-carry': case 'add-carry-back': return {hint: `${big}に ${need}を たすと 10だよ`, lines: [`${small}を ${need}と ${rest}に わける`, `${big}＋${need}＝10`, `10＋${rest}＝${ans}`]};
    case 'add-three': return {hint: 'まえから じゅんに たそう', lines: [`${a}＋${b}＝10`, `10＋${c}＝${ans}`]};
    case 'sub-to10': return {hint: `${b}と いくつで ${a}に なるかな`, lines: [`${b}と ${ans}で ${a}`, `${a}−${b}＝${ans}`]};
    case 'sub-teen': return {hint: `${a}は 10と ${one}だよ`, lines: [`${one}−${b}＝${one - b}`, one > b ? `10と ${one - b}で ${ans}` : 'のこりは 10']};
    case 'sub-borrow': return {hint: `${a}を 10と ${one}に わけよう`, lines: [`10−${b}＝${10 - b}`, `${10 - b}＋${one}＝${ans}`]};
    case 'sub-borrow-small': return {hint: `さきに ${one}を ひくと 10だよ`, lines: [`${b}を ${one}と ${b - one}に わける`, `${a}−${one}＝10`, `10−${b - one}＝${ans}`]};
    case 'sub-three': return {hint: 'まえから じゅんに ひこう', lines: [`${a}−${b}＝10`, `10−${c}＝${ans}`]};
    case 'div-tens': return one ? {hint: `${a - one}÷${b}と ${one}÷${b}に わけてみよう`, lines: [`${a - one}÷${b}＝${(a - one) / b}`, `${one}÷${b}＝${one / b}`, `${(a - one) / b}＋${one / b}＝${ans}`]} : {hint: `${a}は、10が ${a / 10}こだよ`, lines: [`${a / 10}÷${b}＝${ans / 10}`, `10が ${ans / 10}こで ${ans}`]};
    default: return {hint: `${b}の だんで、${a}に なるのは？`, lines: [`${b}×${ans}＝${a}`, `${a}÷${b}＝${ans}`]};
  }
}
