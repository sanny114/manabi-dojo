// 漢字の記録の、この端末での置き場所（localStorage）。記録の本体は保護者のアカウント（Supabase）にあり、ここはその写し。
// かんじ道場の保存データ（kanji-dojo- で始まるもの）とは別の名前を使い、そちらにはいっさい触れない。
//
// この端末で遊んだ分は「やったこと」（ops）として1つずつ覚えておく。
// 送るときは、アカウントの最新の記録の上に「やったこと」をやり直してから送るので、
// ほかの端末（かんじ道場）で進んだ分を、古い内容で上書きしてしまうことがない。
const KEY = 'manabi-kanji-v1';
const IV = [0, 1, 3, 7, 14, 30, 60]; // 復習の間隔（日）。かんじ道場と同じ

export const blankState = () => ({srs: {}, days: {}, correct: 0, passed: {}, chars: ['fude'], settings: {}, u: 0});
const fmt = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return fmt(new Date(y, m - 1, d + n)); };

// data.kids: アカウントの子ども [{id, name, color, sort}]（この端末では足さない・変えない）
// data.state: {kidId: いまの記録}  data.base: {kidId: もとにしたアカウントの記録の時刻}
// data.ops: {kidId: まだ送っていない「やったこと」}  data.sent: {kidId: {ts, n}}（送ったが、届いたか分からないもの）
const blank = () => ({kids: [], state: {}, base: {}, ops: {}, sent: {}});
let data = blank();
try {
  const j = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (j && Array.isArray(j.kids)) data = {...blank(), ...j};
} catch (e) {}

let cur = null;
const listeners = [];
export const onChange = fn => listeners.push(fn);
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
}

export const kids = () => [...data.kids].sort((a, b) => a.sort - b.sort);
export const kidInfo = id => data.kids.find(k => k.id === id) || null;
export const curId = () => cur;
export const setCur = id => { cur = kidInfo(id) ? id : null; };
export const kid = () => data.state[cur];
export const stateOf = id => data.state[id];
export const opsOf = id => data.ops[id] || [];
export const pendingCount = () => Object.values(data.ops).reduce((n, a) => n + a.length, 0);
export const pendingKids = () => Object.keys(data.ops).filter(id => data.ops[id].length && kidInfo(id));

// 「やったこと」1つを、記録に反映する
//   mark：1問答えた（d：日付、good：正解）  srs：復習の予定を進める／戻す  pass：書けた字  w：その日に書いた字の数
//   char：なかまが増えた  ny：「習ってない」にした／戻した  grades：学年を選んだ
export function apply(st, op) {
  switch (op.o) {
    case 'mark': { const day = st.days[op.d] = st.days[op.d] || {c: 0, w: 0}; if (op.good) { st.correct++; day.c++; } break; }
    case 'srs': {
      const s = st.srs[op.k] || {b: 0, ok: 0, ng: 0};
      if (op.good) { s.b = Math.min(s.b + 1, 6); s.ok++; s.due = addDays(op.d, IV[s.b]); } else { s.b = 0; s.ng++; s.due = op.d; }
      st.srs[op.k] = s; break;
    }
    case 'pass': st.passed[op.k] = 1; break;
    case 'w': { const day = st.days[op.d] = st.days[op.d] || {c: 0, w: 0}; day.w = (day.w || 0) + 1; break; }
    case 'char': if (!st.chars.includes(op.id)) st.chars.push(op.id); break;
    case 'ny': { const n = {...(st.settings.notyet || {})}; for (const k of op.ks) { if (op.on) n[k] = op.at; else delete n[k]; } st.settings.notyet = n; break; }
    case 'grades': st.settings.grades = op.g; st.settings.gu = op.at; break;
  }
  return st;
}

// いま選んでいる子が何かをした
export function act(op) {
  if (!data.state[cur]) return;
  apply(data.state[cur], op);
  (data.ops[cur] = data.ops[cur] || []).push(op);
  persist();
  for (const fn of listeners) try { fn(cur); } catch (e) {}
}

/* ---------- 同期用（sync.js から使う） ---------- */
// 子どもの名簿を、アカウントのとおりにする
export function putKids(list) {
  const ids = new Set(list.map(k => k.id));
  data.kids = list.map(k => ({id: k.id, name: k.name, color: k.color, sort: k.sort}));
  for (const box of [data.state, data.base, data.ops, data.sent]) for (const id of Object.keys(box)) if (!ids.has(id)) delete box[id];
  if (cur && !ids.has(cur)) cur = null;
  persist();
}
// アカウントの最新の記録（server。まだなければ null）を受け取り、その上に、まだ送っていない「やったこと」をやり直す
export function adopt(id, server, ts) {
  const ops = data.ops[id] = data.ops[id] || [], fl = data.sent[id];
  if (fl && ts === fl.ts) ops.splice(0, fl.n); // 前に送った分は届いていた
  delete data.sent[id];
  const st = {...blankState(), ...JSON.parse(JSON.stringify(server || {}))};
  for (const op of ops) apply(st, op);
  data.state[id] = st;
  data.base[id] = ts;
  persist();
}
export const baseOf = id => data.base[id];
// 送る直前：いまの「やったこと」の数を覚えて、送る中身を返す
export function beginSend(id, ts) {
  data.sent[id] = {ts, n: opsOf(id).length};
  persist();
  return data.state[id];
}
// 送ったあと。ok：届いた / false：届かなかったと分かった（通信が切れて分からないときは呼ばない）
export function endSend(id, ok) {
  const fl = data.sent[id];
  if (!fl) return;
  if (ok) { data.ops[id].splice(0, fl.n); data.base[id] = fl.ts; }
  delete data.sent[id];
  persist();
}
// まだ送っていない「やったこと」を捨てる（バックアップから戻すとき）
export function dropOps(id) {
  delete data.ops[id]; delete data.sent[id];
  persist();
}
export function clearAll() {
  data = blank();
  cur = null;
  persist();
}
