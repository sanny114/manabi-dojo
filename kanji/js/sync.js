// ログインと同期。かんじ道場と同じ保護者のアカウント（Supabase）を、「もう1台の端末」として使う。
// まなび道場から書くのは次の2つだけ：
//   activity_log … 1問ごとの記録を足す（同じ client_id は2回入らない）
//   kid_state    … 対応づけた子のまとめ。送る直前に最新を取り直し、その上にこの端末で遊んだ分だけを足して送る
// 子どもの名簿（kids）には書かない。子どもの追加・名前の変更・アカウントの作成は、かんじ道場で行う。
import {SUPABASE_URL, SUPABASE_KEY} from './config.js';
import * as S from './store.js';

const MKEY = 'manabi-kanji-sync';   // {owner}
const QKEY = 'manabi-kanji-queue';  // まだ送っていない activity_log の行
const AUTH_KEY = 'manabi-kanji-auth';
const QMAX = 20000, BATCH = 500, SEND_EVERY = 5, TRIES = 4;

const sb = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: AUTH_KEY},
    })
  : null;

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
let meta = {owner: null, ...load(MKEY, {})};
let queue = load(QKEY, []);
const saveMeta = () => { try { localStorage.setItem(MKEY, JSON.stringify(meta)); } catch (e) {} };
const saveQueue = () => { try { localStorage.setItem(QKEY, JSON.stringify(queue)); } catch (e) {} };

let user = null, phase = 'idle', lastPull = 0;
const subs = [];
export const onStatus = fn => subs.push(fn);
const tell = () => { for (const f of subs) try { f(status()); } catch (e) { console.error(e); } };

const linked = () => !!user && meta.owner === user.id;
export function status() {
  return {
    available: !!sb,
    user: user && {id: user.id, email: user.email},
    linked: linked(),
    pending: queue.length + S.pendingCount(),
    phase, // idle | syncing | offline | error
  };
}

S.onChange(() => { tell(); schedule(); });

// 1問答えるたびに呼ぶ
export function logAnswer(kidId, mode, kanji, correct) {
  if (!kidId) return;
  queue.push({client_id: crypto.randomUUID(), kid_id: kidId, at: new Date().toISOString(), mode, kanji: kanji || null, correct: !!correct});
  if (queue.length > QMAX) queue.splice(0, queue.length - QMAX);
  saveQueue();
}

/* ---------- 送受信 ---------- */
const isNet = e => !navigator.onLine || /fetch|network|load failed|internet/i.test(String(e && (e.message || e.name) || ''));
async function q(p) { const {data, error} = await p; if (error) throw error; return data; }

const STATE_COLS = 'kid_id,srs,passed,chars,days,correct,settings,client_ts';
const fromRow = r => ({srs: r.srs || {}, passed: r.passed || {}, chars: r.chars || ['fude'], days: r.days || {}, correct: r.correct || 0, settings: r.settings || {}, u: Number(r.client_ts) || 0});
const toRow = (id, st, ts) => ({kid_id: id, srs: st.srs, passed: st.passed, chars: st.chars, days: st.days, correct: st.correct, settings: st.settings || {}, client_ts: ts, updated_at: new Date().toISOString()});
const tsOf = r => r ? Number(r.client_ts) || 0 : null;

// アカウントの子どもと記録を読む（読むだけ。何も書かない）
async function pull() {
  const [kids, states] = await Promise.all([
    q(sb.from('kids').select('id,name,color,sort')),
    q(sb.from('kid_state').select(STATE_COLS)),
  ]);
  const by = new Map(states.map(r => [r.kid_id, r]));
  S.putKids(kids);
  for (const k of kids) { const r = by.get(k.id); S.adopt(k.id, r ? fromRow(r) : null, tsOf(r)); }
  lastPull = Date.now();
}

// まとめを送る。直前に最新を取り直し、そのあいだにほかの端末が書いていたら、送らずにやり直す
async function writeState(id, make) {
  for (let i = 0; i < TRIES; i++) {
    const r = (await q(sb.from('kid_state').select(STATE_COLS).eq('kid_id', id)))[0];
    const ts0 = tsOf(r), ts = Math.max(Date.now(), (ts0 || 0) + 1);
    const st = make(r, ts0, ts);
    if (!st) return true;
    const row = toRow(id, st, ts);
    let ok;
    if (r) ok = (await q(sb.from('kid_state').update(row).eq('kid_id', id).eq('client_ts', ts0).select('kid_id'))).length > 0;
    else { const {error} = await sb.from('kid_state').insert(row); if (error && error.code !== '23505') throw error; ok = !error; }
    S.endSend(id, ok);
    if (ok) return true;
  }
  throw new Error('ほかの端末と重なって、送れませんでした');
}
const pushState = id => writeState(id, (r, ts0, ts) => {
  S.adopt(id, r ? fromRow(r) : null, ts0);
  return S.opsOf(id).length ? S.beginSend(id, ts) : null; // 前に送った分がもう届いていたら、送るものはない
});
async function pushStates() { for (const id of S.pendingKids()) await pushState(id); }

async function flushQueue() {
  for (;;) {
    const batch = queue.slice(0, BATCH);
    if (!batch.length) return;
    const rows = batch.filter(r => S.kidInfo(r.kid_id)); // アカウントにいない子の行は送れないので捨てる
    if (rows.length) await q(sb.from('activity_log').upsert(rows, {onConflict: 'client_id', ignoreDuplicates: true}));
    const sent = new Set(batch.map(r => r.client_id));
    queue = queue.filter(r => !sent.has(r.client_id));
    saveQueue();
    tell();
  }
}

// 同期の作業は1つずつ順番に行う
let chain = Promise.resolve();
function run(job) {
  const p = chain.then(async () => {
    if (!linked()) return;
    if (!navigator.onLine) { phase = 'offline'; tell(); return; }
    phase = 'syncing'; tell();
    try { await job(); phase = 'idle'; }
    catch (e) { phase = isNet(e) ? 'offline' : 'error'; console.warn('sync:', e && e.message || e); }
    tell();
  });
  chain = p.catch(() => {});
  return p;
}
// 最新を受け取ってから、この端末で遊んだ分を送る
export const syncAll = () => run(async () => { await pull(); await pushStates(); await flushQueue(); });
// 記録が変わったとき（1秒待ってまとめて送る）。1問ごとの記録は数件たまってから送る。操作が20秒ないときは残りを送る
let timer = null, idle = null;
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(() => run(async () => { await pushStates(); if (queue.length >= SEND_EVERY) await flushQueue(); }), 1000);
  clearTimeout(idle);
  idle = setTimeout(flushAll, 20000);
}
// 残りをすぐ全部送る
export const flushAll = () => run(async () => { await pushStates(); await flushQueue(); });

// アカウントの最新の記録を、いま確かめられているか。maxAge ミリ秒より前なら読み直す。読めなければ false
export async function ensureFresh(maxAge = 30000) {
  if (!linked()) return false;
  if (Date.now() - lastPull < maxAge && phase !== 'offline') return true;
  const before = lastPull;
  await syncAll();
  return lastPull > before;
}

/* ---------- バックアップ（読むだけ）と、まとめを戻す ---------- */
export async function fetchBackup() {
  const kids = await q(sb.from('kids').select('id,name,color,sort'));
  const states = await q(sb.from('kid_state').select(STATE_COLS));
  const log = [];
  for (let from = 0; ; from += 1000) {
    const part = await q(sb.from('activity_log').select('client_id,kid_id,at,mode,kanji,correct').order('id').range(from, from + 999));
    log.push(...part);
    if (part.length < 1000) break;
  }
  return {format: 'manabi-kanji-backup', schemaVersion: 1, exportedAt: new Date().toISOString(), kids, kid_state: states, activity_log: log};
}
// 1人のまとめを、バックアップの中身に戻す（1問ごとの記録と名簿は変えない）
export async function restoreState(id, saved) {
  if (!linked() || !S.kidInfo(id)) throw new Error('この子は、いまのアカウントにいません');
  S.dropOps(id);
  await writeState(id, () => fromRow(saved));
  await run(pull);
}

/* ---------- ログイン・ログアウト ---------- */
const AUTH_MSG = {
  invalid_credentials: 'メールアドレスかパスワードがちがいます',
  email_not_confirmed: '確認メールのリンクを押してから、ログインしてください',
  over_request_rate_limit: 'しばらく待ってから、もう一度ためしてください',
};
const authMsg = e => AUTH_MSG[e.code] || (isNet(e) || e.name === 'AuthRetryableFetchError' ? 'インターネットにつながっていません' : `うまくいきませんでした（${e.message}）`);

// この端末に別のアカウントの写しが残っていたら消してから、いまのアカウントにつなぐ
function link() {
  if (!user || meta.owner === user.id) return;
  if (meta.owner) { S.clearAll(); queue = []; saveQueue(); }
  meta.owner = user.id; saveMeta();
}
export async function login(email, password) {
  if (!sb) return {ok: false, msg: 'ログイン機能を読みこめませんでした'};
  const {data, error} = await sb.auth.signInWithPassword({email, password});
  if (error) return {ok: false, msg: authMsg(error)};
  user = data.user; link(); tell();
  return {ok: true};
}
// ログアウト：この端末から、漢字の記録の写しを消す（アカウントには残る。かんじ道場のログインはそのまま）
export async function logout() {
  try { if (sb) await sb.auth.signOut({scope: 'local'}); } catch (e) {}
  try { localStorage.removeItem(AUTH_KEY); } catch (e) {} // ネットにつながっていなくても確実にログアウトする
  user = null;
  queue = []; saveQueue();
  meta = {owner: null}; saveMeta();
  S.clearAll();
}

/* ---------- 起動 ---------- */
export async function init() {
  if (!sb) return status();
  try {
    const {data} = await Promise.race([sb.auth.getSession(), new Promise(r => setTimeout(() => r({data: {}}), 4000))]);
    user = data && data.session ? data.session.user : null;
  } catch (e) { user = null; }
  link();
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'SIGNED_OUT') { user = null; tell(); return; }
    if (session && session.user) { user = session.user; tell(); }
  });
  window.addEventListener('online', () => syncAll());
  window.addEventListener('offline', () => { phase = 'offline'; tell(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
  tell();
  return status();
}
