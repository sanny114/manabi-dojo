// 子どもの登録と、いま使っている子
import {tx, wait} from './db.js';

export const COLORS = ['#ff5d73', '#3a9bff', '#16a38a', '#ff9f1c', '#7a5cff', '#e0468b'];
export const NAME_MAX = 20;
const CUR = 'manabi-dojo-current'; // アプリを閉じるまでのあいだ覚えておく（次に開いたときは、だれが使うか聞く）

let list = [], cur = null;

export async function loadProfiles() {
  list = await tx(['profiles'], 'readonly', t => wait(t.objectStore('profiles').getAll()));
  list.sort((a, b) => a.order - b.order || (a.createdAt < b.createdAt ? -1 : 1));
  if (cur === null) try { cur = sessionStorage.getItem(CUR); } catch (e) {}
  if (!list.some(p => p.profileId === cur)) cur = null;
  return list;
}
export const profiles = () => list;
export const current = () => list.find(p => p.profileId === cur) || null;
export function setCurrent(id) {
  cur = id;
  try { sessionStorage.setItem(CUR, id); } catch (e) {}
}

function checkName(name, exceptId) {
  const n = String(name || '').trim();
  if (!n) throw new Error('名前を入れてください');
  if ([...n].length > NAME_MAX) throw new Error(`名前は${NAME_MAX}文字までです`);
  if (list.some(p => p.profileId !== exceptId && p.displayName === n)) throw new Error('同じ名前の子がもういます');
  return n;
}
export async function addProfile(name, grade) {
  const displayName = checkName(name), now = new Date().toISOString();
  const used = new Set(list.map(p => p.color));
  const p = {
    profileId: crypto.randomUUID(),
    kanjiKidId: null, // かんじ道場のどの子の記録を使うか。保護者が「漢字の設定」で選ぶ
    displayName, grade,
    color: COLORS.find(c => !used.has(c)) || COLORS[list.length % COLORS.length],
    order: list.reduce((m, x) => Math.max(m, x.order + 1), 0),
    createdAt: now, updatedAt: now,
  };
  await tx(['profiles'], 'readwrite', t => wait(t.objectStore('profiles').add(p)));
  await loadProfiles();
  return p;
}
export async function updateProfile(id, {name, grade}) {
  const displayName = checkName(name, id);
  await tx(['profiles'], 'readwrite', async t => {
    const st = t.objectStore('profiles'), p = await wait(st.get(id));
    if (!p) throw new Error('この子は見つかりませんでした');
    await wait(st.put({...p, displayName, grade, updatedAt: new Date().toISOString()}));
  });
  await loadProfiles();
}
// かんじ道場のどの子の記録を使うかを覚える。map：{profileId: かんじ道場の子どものID（つながないときは null）}
export async function setKanjiKids(map) {
  await tx(['profiles'], 'readwrite', async t => {
    const st = t.objectStore('profiles'), now = new Date().toISOString();
    for (const [id, kanjiKidId] of Object.entries(map)) {
      const p = await wait(st.get(id));
      if (p && p.kanjiKidId !== kanjiKidId) await wait(st.put({...p, kanjiKidId, updatedAt: now}));
    }
  });
  await loadProfiles();
}
// 子どもと、その子の記録をすべて消す
export async function removeProfile(id) {
  await tx(['profiles', 'sessions', 'attempts', 'mastery', 'meta'], 'readwrite', async t => {
    await wait(t.objectStore('profiles').delete(id));
    const meta = t.objectStore('meta'), cloud = await wait(meta.get('cloud')); // 端末どうしでそろえる設定も消す（残すと、同じ子を読み込み直したときに、受け取りもれが出る）
    if (cloud?.value[id]) { delete cloud.value[id]; await wait(meta.put(cloud)); }
    for (const s of ['sessions', 'attempts', 'mastery']) {
      const st = t.objectStore(s);
      for (const key of await wait(st.index('profileId').getAllKeys(id))) await wait(st.delete(key));
    }
  });
  await loadProfiles();
}
