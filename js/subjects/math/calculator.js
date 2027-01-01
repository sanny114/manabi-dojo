// 計算道場と文章題で使う、小さなでんたく（計算だけ。見た目は calcpad.js）。小数も整数に直して計算するので、0.1＋0.2 は 0.3 になる。％のボタンはない（押すだけで答えが出るため）
// a：左の数、op：＋−×÷、b：入力中の数、line：＝を押したあとの式（a に答えが入る）、more：わり切れなかった、err：計算できないときの言葉
export const EMPTY = {a: '', op: '', b: '', line: '', more: false, err: ''};
const DIGITS = 8, MAX = 10; // 小数点より下と、上の、出せる桁の数

export function compute(a, op, b) {
  const places = v => (v.split('.')[1] || '').length, k = Math.max(places(a), places(b)), big = v => BigInt(v.replace('.', '') + '0'.repeat(k - places(v))), x = big(a), y = big(b);
  if (op === '÷' && !y) return {err: '0では われないよ'};
  let n, d = k, more = false; // 答えは n ÷（10の d乗）
  if (op === '＋') n = x + y;
  else if (op === '−') n = x - y;
  else if (op === '×') { n = x * y; d = 2 * k; }
  else { const t = x * 10n ** BigInt(DIGITS); n = t / y; more = t % y !== 0n; d = DIGITS; }
  const t = String(n < 0n ? -n : n).padStart(d + 1, '0'), whole = t.slice(0, t.length - d);
  let f = d ? t.slice(-d) : '';
  if (whole.length > MAX) return {err: '数が 大きすぎるよ'};
  if (f.length > DIGITS) { more ||= /[1-9]/.test(f.slice(DIGITS)); f = f.slice(0, DIGITS); }
  if (!more) f = f.replace(/0+$/, '');
  return {v: (n < 0n ? '-' : '') + whole + (f ? `.${f}` : ''), more};
}
// 数字と小数点の入れ方。こたえの欄も同じ
export const digit = (v, k) => k === '.' ? (v.includes('.') ? v : `${v || '0'}.`) : v === '0' ? k : v.length < 6 ? v + k : v;

export function press(c, k) {
  if (c.err) c = EMPTY;
  if (/^[\d.]$/.test(k)) return c.line ? {...EMPTY, b: digit('', k)} : {...c, b: digit(c.b, k)};
  if (k === 'del') return c.line ? EMPTY : c.b ? {...c, b: c.b.slice(0, -1)} : c.op ? {...EMPTY, b: c.a} : c;
  const b = c.b.replace(/\.$/, '');
  if (c.a && c.op && b) {
    const r = compute(c.a, c.op, b);
    if (r.err) return {...EMPTY, err: r.err};
    return k === '＝' ? {...EMPTY, a: r.v, more: r.more, line: `${c.a}${c.op}${b}＝`} : {...EMPTY, a: r.v, op: k};
  }
  if (k === '＝') return c;
  return c.a ? {...EMPTY, a: c.a, op: k} : b ? {...EMPTY, a: b, op: k} : c; // ＝のあとの ＋−×÷ は、出た数からつづける
}
export const screen = c => c.err || (c.line ? c.line + c.a + (c.more ? '…' : '') : c.a + c.op + c.b).replace(/-/g, '−');
export const result = c => c.line && !c.more && !c.a.startsWith('-') && c.a.length <= 6 ? c.a : ''; // こたえの欄に入れられる数。なければ ''
