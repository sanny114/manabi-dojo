// 記録の書き出しと読み込み（JSONファイル）。習熟度は回答から計算できるので、ファイルには入れない
import {tx, wait} from './db.js';
import {rebuild} from './mastery.js';
import {VERSION} from '../version.js';

const FORMAT = 'manabi-dojo-backup', SCHEMA = 1;

export async function buildBackup() {
  const data = await tx(['profiles', 'sessions', 'attempts'], 'readonly', async t => ({
    profiles: await wait(t.objectStore('profiles').getAll()),
    sessions: await wait(t.objectStore('sessions').getAll()),
    attempts: await wait(t.objectStore('attempts').getAll()),
  }));
  return {format: FORMAT, schemaVersion: SCHEMA, appVersion: VERSION, exportedAt: new Date().toISOString(), ...data};
}

/* ---------- 読み込むファイルのチェック ---------- */
const str = max => v => typeof v === 'string' && v.length > 0 && v.length <= max;
const id = str(200);
const time = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v) && !Number.isNaN(Date.parse(v));
const date = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
const oneOf = (...xs) => v => xs.includes(v);
const orNull = f => v => v === null || f(v);
const bool = v => typeof v === 'boolean';
const SHAPE = {
  profiles: {
    profileId: id, kanjiKidId: orNull(id), displayName: str(80), grade: oneOf(1, 2, 3, 4, 5, 6),
    color: v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v), order: Number.isInteger, createdAt: time, updatedAt: time,
  },
  sessions: {
    sessionId: id, profileId: id, subjectId: id, unitId: id, modeId: id, contentVersion: id,
    startedAt: time, endedAt: orNull(time), status: oneOf('active', 'done', 'quit'),
  },
  attempts: {
    attemptId: id, sessionId: id, profileId: id, subjectId: id, unitId: id, modeId: id, questionId: id, conceptId: id, skill: id,
    result: oneOf('correct', 'incorrect', 'practiced', 'skipped'), first: bool, hintUsed: bool, occurredAt: time, localDate: date, contentVersion: id,
  },
};
// 1件を確かめて、決まった項目だけにして返す。おかしければエラー
export function cleanRow(name, row) {
  const clean = {};
  for (const [k, ok] of Object.entries(SHAPE[name])) {
    if (!row || !ok(row[k])) throw new Error(`ファイルがこわれています（${name}・${k}）`);
    clean[k] = row[k];
  }
  return clean;
}
const KEY = {profiles: 'profileId', sessions: 'sessionId', attempts: 'attemptId'};

export function parseBackup(text) {
  let j;
  try { j = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { throw new Error('ファイルの中身を読み取れませんでした'); }
  if (!j || j.format !== FORMAT) throw new Error('まなび道場の記録ファイルではありません');
  if (!Number.isInteger(j.schemaVersion) || j.schemaVersion < 1) throw new Error('ファイルがこわれています');
  if (j.schemaVersion > SCHEMA) throw new Error('新しい版で書き出したファイルです。先にアプリを最新にしてください');
  const out = {exportedAt: time(j.exportedAt) ? j.exportedAt : null};
  for (const name of Object.keys(SHAPE)) {
    if (!Array.isArray(j[name])) throw new Error('ファイルがこわれています');
    const seen = new Set();
    out[name] = j[name].map(row => {
      const clean = cleanRow(name, row);
      if (seen.has(clean[KEY[name]])) throw new Error('ファイルがこわれています（同じ記録が2つあります）');
      seen.add(clean[KEY[name]]);
      return clean;
    });
  }
  const kids = new Set(out.profiles.map(p => p.profileId)), owner = new Map(out.sessions.map(s => [s.sessionId, s.profileId]));
  if (out.sessions.some(s => !kids.has(s.profileId)) || out.attempts.some(a => !kids.has(a.profileId) || owner.get(a.sessionId) !== a.profileId))
    throw new Error('ファイルがこわれています（だれの記録か分からないものがあります）');
  return out;
}

// 読み込む前の確認用：子どもごとに、新しく入る回答の数を数える
export const previewImport = data => tx(['profiles', 'attempts'], 'readonly', async t => {
  const have = new Set(await wait(t.objectStore('attempts').getAllKeys()));
  const mine = await wait(t.objectStore('profiles').getAll());
  return data.profiles.map(p => {
    const own = data.attempts.filter(a => a.profileId === p.profileId), same = mine.find(x => x.profileId === p.profileId);
    return {
      name: p.displayName, total: own.length, added: own.filter(a => !have.has(a.attemptId)).length,
      exists: !!same, sameNameOther: !same && mine.some(x => x.displayName === p.displayName),
    };
  });
});

// いまの記録に足し合わせる。同じ記録は増えない。今ある記録は消さない。途中で失敗したら全部取り消す
export const importBackup = data => tx(['profiles', 'sessions', 'attempts', 'mastery'], 'readwrite', async t => {
  const pr = t.objectStore('profiles'), se = t.objectStore('sessions'), at = t.objectStore('attempts'), ms = t.objectStore('mastery');
  for (const p of data.profiles) {
    const old = await wait(pr.get(p.profileId));
    if (!old || old.updatedAt < p.updatedAt) await wait(pr.put(p));
  }
  for (const s of data.sessions) {
    const old = await wait(se.get(s.sessionId));
    if (!old) await wait(se.put(s));
    else if (old.profileId !== s.profileId) throw new Error('この端末の記録と食いちがっています');
    else if (old.status === 'active' && s.status !== 'active') await wait(se.put(s));
  }
  for (const a of data.attempts) if (!(await wait(at.get(a.attemptId)))) await wait(at.put(a));
  for (const p of data.profiles) {
    for (const m of rebuild(await wait(at.index('profileId').getAll(p.profileId)))) await wait(ms.put(m));
  }
});
