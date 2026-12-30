// 英語などの記録を、端末どうしで共通にする（漢字と同じ保護者のアカウントを使う）。
//   端末の記録が本体で、アカウントには「終わった学習」と「1問ごとの回答」を足すだけ。書きかえと削除はしない。
//   ほかの端末の分は、アカウントから受け取って端末の記録に足す。番号が同じ記録は1つしか入らないので、二重にならない。
//   保護者メニューで始めた子（meta の cloud に書いてある子）だけが対象。ログインと、どの子とつなぐかは「漢字の設定」のものを使う。
// 送った・受け取った記録には cloud: <つないだ子のID> の印を付ける（前の版のアプリは、この印を無視する）
import {tx, wait, getMeta} from './db.js';
import {rebuild} from './mastery.js';
import {cleanRow} from './backup.js';
import {profiles} from './profiles.js';
import {answeredOf} from './kanji-copy.js';
import {SUPABASE_URL, SUPABASE_KEY} from '../../kanji/js/config.js';

const AUTH_KEY = 'manabi-kanji-auth', TABLE = 'study_log'; // 漢字のページと同じログインを使う
const PAGE = 1000, BATCH = 500;
const BACK = 200;           // 同時に書かれた分の取りこぼしを防ぐため、少し前から読み直す
const EVERY = 30000;        // 自動でそろえるのは、これより間をあける
const LEFT = 3600000;       // 開き直したとき、これより前に始めたままの学習は「途中でやめた」とする
const opened = Date.now();
const KIND = {session: ['sessions', 'sessionId'], attempt: ['attempts', 'attemptId']};

/* ---------- 状態 ---------- */
let state = {phase: 'idle', at: 0}; // phase：idle / syncing / offline / login（ログインが切れている） / error
const subs = [];
export const status = () => state;
export const onSync = fn => subs.push(fn); // fn(状態, 新しい記録が入ったか)
const tell = (x, added = false) => { state = {...state, ...x}; for (const f of subs) try { f(state, added); } catch (e) { console.error(e); } };

export const loggedIn = () => { try { return !!localStorage.getItem(AUTH_KEY); } catch (e) { return false; } };
export const cloudLinks = async () => (await getMeta('cloud')) || {}; // {profileId: {kid: つないだ子のID, seq: 受け取った所}}
export const isOn = (p, links) => !!p.kanjiKidId && links[p.profileId]?.kid === p.kanjiKidId; // つなぐ子を変えたら、もう一度始めるまで止まる

/* ---------- 接続 ---------- */
let client = null;
function connect() {
  return client ||= new Promise((res, rej) => {
    const make = () => res(window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: AUTH_KEY}}));
    if (window.supabase) return make();
    const s = document.createElement('script');
    s.src = 'kanji/vendor/supabase.js';
    s.onload = make; s.onerror = () => { s.remove(); rej(new Error('network: 通信の部品を読みこめませんでした')); };
    document.head.append(s);
  }).catch(e => { client = null; throw e; });
}
const q = async p => { const {data, error} = await p; if (error) throw error; return data; };
class NeedLogin extends Error {}
async function signedIn() {
  if (!loggedIn()) throw new NeedLogin();
  const sb = await connect(), {data} = await sb.auth.getSession();
  if (!data?.session) throw new NeedLogin();
  return sb;
}
const phaseOf = e => e instanceof NeedLogin ? 'login' : !navigator.onLine || /fetch|network|load failed|internet/i.test(String(e?.message || e?.name || '')) ? 'offline' : 'error';

/* ---------- 受け取る ---------- */
// 受け取った行を端末に足す。profileId は端末ごとにちがうので、つないだ子のIDで見分けて付け直す
const merge = (p, kid, rows, seq) => tx(['profiles', 'sessions', 'attempts', 'mastery', 'meta'], 'readwrite', async t => {
  const now = await wait(t.objectStore('profiles').get(p.profileId)), ms = t.objectStore('meta'), links = (await wait(ms.get('cloud')))?.value || {};
  if (now?.kanjiKidId !== kid || links[p.profileId]?.kid !== kid) return null; // 通信のあいだに、消したり、つなぐ子を変えたりした
  let added = 0, answers = 0;
  for (const r of rows) {
    const [store, key] = KIND[r.kind] || [];
    if (!store) continue;
    let rec;
    try { rec = cleanRow(store, {...r.data, [key]: r.client_id, profileId: p.profileId}); } catch (e) { console.warn('cloud: 読めない記録をとばしました', r.seq); continue; }
    const os = t.objectStore(store), old = await wait(os.get(r.client_id));
    if (!old) { await wait(os.put({...rec, cloud: kid})); added++; if (r.kind === 'attempt') answers++; }
    else if (old.profileId === p.profileId && old.cloud !== kid) await wait(os.put({...old, cloud: kid}));
  }
  if (answers) for (const m of rebuild(await wait(t.objectStore('attempts').index('profileId').getAll(p.profileId)))) await wait(t.objectStore('mastery').put(m));
  links[p.profileId] = {kid, seq: Math.max(seq, links[p.profileId].seq)};
  await wait(ms.put({key: 'cloud', value: links}));
  return added;
});
async function pull(sb, p, link) {
  let from = Math.max(0, link.seq - BACK), added = 0;
  for (;;) {
    const rows = await q(sb.from(TABLE).select('seq,kind,client_id,data').eq('kid_id', link.kid).gt('seq', from).order('seq').limit(PAGE));
    if (!rows.length) return added;
    from = Number(rows.at(-1).seq);
    const n = await merge(p, link.kid, rows, from);
    if (n === null) return added;
    added += n;
    if (rows.length < PAGE) return added;
  }
}

/* ---------- 送る ---------- */
const mine = p => tx(['sessions', 'attempts'], 'readonly', async t => ({
  sessions: await wait(t.objectStore('sessions').index('profileId').getAll(p.profileId)),
  attempts: await wait(t.objectStore('attempts').index('profileId').getAll(p.profileId)),
}));
// 学習の途中でアプリが閉じられて「途中」のまま残ったものを、「途中でやめた」にする（そうしないと、その回答をいつまでも送れない）
const closed = new Set();
async function closeLeft(p) {
  if (closed.has(p.profileId)) return;
  const {sessions, attempts} = await mine(p), left = sessions.filter(s => s.status === 'active' && Date.parse(s.startedAt) < opened - LEFT);
  if (left.length) await tx(['sessions'], 'readwrite', async t => {
    const st = t.objectStore('sessions');
    for (const {sessionId} of left) {
      const s = await wait(st.get(sessionId));
      if (s?.status === 'active') await wait(st.put({...s, status: 'quit', endedAt: attempts.reduce((x, a) => a.sessionId === sessionId && a.occurredAt > x ? a.occurredAt : x, s.startedAt)}));
    }
  });
  closed.add(p.profileId);
}
const toRow = (kind, kid, r) => {
  const {profileId, cloud, [KIND[kind][1]]: client_id, ...data} = r;
  return {kid_id: kid, kind, client_id, subject: r.subjectId, at: r.occurredAt || r.endedAt || r.startedAt, data};
};
async function push(sb, p, {kid}) {
  const {sessions, attempts} = await mine(p), active = new Set(sessions.filter(s => s.status === 'active').map(s => s.sessionId));
  const rows = [...attempts.filter(a => a.cloud !== kid && !active.has(a.sessionId)).map(a => toRow('attempt', kid, a)), ...sessions.filter(s => s.cloud !== kid && s.status !== 'active').map(s => toRow('session', kid, s))];
  for (let i = 0; i < rows.length; i += BATCH) {
    const part = rows.slice(i, i + BATCH);
    await q(sb.from(TABLE).upsert(part, {onConflict: 'kid_id,client_id', ignoreDuplicates: true}));
    await tx(['sessions', 'attempts'], 'readwrite', async t => {
      for (const r of part) { const os = t.objectStore(KIND[r.kind][0]), old = await wait(os.get(r.client_id)); if (old?.profileId === p.profileId) await wait(os.put({...old, cloud: kid})); }
    });
  }
}

/* ---------- そろえる ---------- */
let running = null, again = false, last = 0;
async function run() {
  let added = 0;
  try {
    do {
      again = false;
      const links = await cloudLinks(), on = profiles().filter(p => isOn(p, links));
      if (!on.length) return;
      last = Date.now();
      tell({phase: 'syncing'});
      const sb = await signedIn();
      for (const p of on) { added += await pull(sb, p, links[p.profileId]); await closeLeft(p); await push(sb, p, links[p.profileId]); }
    } while (again);
    tell({phase: 'idle', at: Date.now()}, added > 0);
  } catch (e) {
    const phase = phaseOf(e);
    if (phase === 'error') console.warn('cloud:', e?.message || e);
    tell({phase}, added > 0);
  }
}
// いま、受け取って送る。動いている最中に呼ばれたら、そのあともう一度行う
export function syncNow() {
  if (running) { again = true; return running; }
  return running = run().finally(() => { running = null; });
}
// アプリを開いた・もどってきた・電波がもどったときに
export const syncAuto = () => { if (Date.now() - last >= EVERY) syncNow(); };

/* ---------- 始める前の確認と、開始 ---------- */
// つなぐ組み合わせと、記録の数 [{profile, kid: {id, name} か null, here: この端末の回答の数, there: アカウントの回答の数}]
export async function checkLinks(list) {
  const sb = await signedIn(), kids = await q(sb.from('kids').select('id,name'));
  return Promise.all(list.map(async profile => {
    const kid = kids.find(k => k.id === profile.kanjiKidId) || null;
    let there = 0;
    if (kid) for (let from = 0; ;) {
      const rows = await q(sb.from(TABLE).select('seq,kind').eq('kid_id', kid.id).gt('seq', from).order('seq').limit(PAGE));
      there += rows.filter(r => r.kind === 'attempt').length;
      if (rows.length < PAGE) break;
      from = Number(rows.at(-1).seq);
    }
    return {profile, kid, here: (await mine(profile)).attempts.length, there};
  }));
}
export async function startCloud(list) {
  await tx(['meta'], 'readwrite', async t => {
    const ms = t.objectStore('meta'), links = (await wait(ms.get('cloud')))?.value || {};
    for (const p of list) links[p.profileId] = {kid: p.kanjiKidId, seq: 0};
    await wait(ms.put({key: 'cloud', value: links}));
  });
  return syncNow();
}
// まだ送っていない回答の数
export async function unsent(list, links) {
  return (await Promise.all(list.map(async p => (await mine(p)).attempts.filter(a => a.cloud !== links[p.profileId].kid).length))).reduce((n, x) => n + x, 0);
}

/* ---------- おうちの人のページ（アカウントの記録を読むだけ。端末にも足さない） ---------- */
export const failed = phaseOf; // 読めなかったわけ：login / offline / error
const reading = () => { if (!navigator.onLine) throw new Error('network: 電波がありません'); return signedIn(); }; // 圏外と分かっていれば、通信の部品のやり直し（約7秒）を待たない
export const accountKids = async () => (await q((await reading()).from('kids').select('id,name,color,sort'))).sort((a, b) => a.sort - b.sort || (a.id < b.id ? -1 : 1));
// 通し番号（key）の順に、分けて全部読む
async function readAll(key, query) {
  const out = [];
  for (let from = 0; ;) {
    const rows = await q(query().gt(key, from).order(key).limit(PAGE));
    out.push(...rows);
    if (rows.length < PAGE) return out;
    from = Number(rows.at(-1)[key]);
  }
}
// kids：子どものID / from・to：この時刻（ISO）の間の分
export async function readRecords(kids, from, to) {
  const sb = await reading(), part = (table, cols) => () => sb.from(table).select(cols).in('kid_id', kids).gte('at', from).lt('at', to);
  const [log, kanji] = await Promise.all([readAll('seq', part(TABLE, 'seq,kid_id,kind,client_id,data')), readAll('id', part('activity_log', 'id,kid_id,at'))]);
  const out = {attempts: [], sessions: [], kanji};
  for (const r of log) {
    const [store, key] = KIND[r.kind] || [];
    if (store) try { out[store].push(cleanRow(store, {...r.data, [key]: r.client_id, profileId: r.kid_id})); } catch (e) { console.warn('cloud: 読めない記録をとばしました', r.seq); }
  }
  return out;
}
// 漢字でスタンプをもらった日（全部）、はじめから今までにこたえた問題の数（ホームと同じ数え方：採点する問題の、最初の回答だけ）、英語などのいちばん古い記録の時刻（なければ null）
export async function readSpan(kids) {
  const sb = await reading();
  const graded = async kid => { const {count, error} = await sb.from(TABLE).select('seq', {count: 'exact', head: true}).eq('kid_id', kid).eq('kind', 'attempt').eq('data->>first', 'true').in('data->>result', ['correct', 'incorrect']); if (error || count === null) throw error || new Error('数を読めませんでした'); return count; };
  const [states, old, counts] = await Promise.all([q(sb.from('kid_state').select('kid_id,days,correct,srs').in('kid_id', kids)), q(sb.from(TABLE).select('at').in('kid_id', kids).order('at').limit(1)), Promise.all(kids.map(graded))]);
  return {kanjiDays: new Map(states.map(r => [r.kid_id, Object.keys(r.days || {})])), totals: new Map(kids.map((id, i) => [id, counts[i] + answeredOf(states.find(r => r.kid_id === id))])), oldest: old[0]?.at || null};
}
