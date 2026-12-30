// 学習の記録（1回分の学習・1問ごとの回答・習熟度）の読み書き
import {tx, wait} from './db.js';
import {applyAttempt, isGraded} from './mastery.js';
import {localDate} from './util.js';
import {kanjiCounts} from './kanji-copy.js';

export async function startSession({profileId, subjectId, unitId, modeId, contentVersion}) {
  const s = {sessionId: crypto.randomUUID(), profileId, subjectId, unitId, modeId, contentVersion, startedAt: new Date().toISOString(), endedAt: null, status: 'active'};
  await tx(['sessions'], 'readwrite', t => wait(t.objectStore('sessions').add(s)));
  return s;
}
// status：done（最後までやった）/ quit（途中でやめた）
export const endSession = (sessionId, status) => tx(['sessions'], 'readwrite', async t => {
  const st = t.objectStore('sessions'), s = await wait(st.get(sessionId));
  if (s && s.status === 'active') await wait(st.put({...s, status, endedAt: new Date().toISOString()}));
});

// 回答を1つ保存する。index：何問目か、attemptNo：その問題の何回目の回答か（0が最初）。
// 同じ問題・同じ回数の回答は1つしか入らないので、連打や再送でも二重に数えない
export async function saveAttempt(session, {index, attemptNo, item, result, hintUsed}) {
  const now = new Date();
  const a = {
    attemptId: `${session.sessionId}:${index}:${attemptNo}`,
    sessionId: session.sessionId, profileId: session.profileId,
    subjectId: session.subjectId, unitId: item.unitId || session.unitId, modeId: session.modeId, // 学年ぜんぶの復習では、問題ごとに単元がちがう
    questionId: item.questionId, conceptId: item.conceptId, skill: item.skill,
    result, first: attemptNo === 0, hintUsed: !!hintUsed,
    occurredAt: now.toISOString(), localDate: localDate(now), contentVersion: item.contentVersion || session.contentVersion,
  };
  await tx(['attempts', 'mastery'], 'readwrite', async t => {
    const at = t.objectStore('attempts'), ms = t.objectStore('mastery');
    if (await wait(at.get(a.attemptId))) return;
    await wait(at.add(a));
    if (!isGraded(a)) return;
    const prev = await wait(ms.get([a.profileId, a.subjectId, a.conceptId, a.skill]));
    await wait(ms.put(applyAttempt(prev, a)));
  });
}

export const getSession = id => tx(['sessions', 'attempts'], 'readonly', async t => {
  const session = await wait(t.objectStore('sessions').get(id));
  return session && {session, attempts: await wait(t.objectStore('attempts').index('sessionId').getAll(id))};
});
export const getMastery = profileId => tx(['mastery'], 'readonly', t => wait(t.objectStore('mastery').index('profileId').getAll(profileId)));

// 正答率などのもと。やり直しと、採点しない練習は「正解・回答」に入れない
export function tally(attempts) {
  const graded = attempts.filter(isGraded);
  return {
    answered: graded.length,
    correct: graded.filter(a => a.result === 'correct').length,
    hinted: graded.filter(a => a.hintUsed).length,
    practiced: new Set(attempts.filter(a => a.result === 'practiced').map(a => `${a.sessionId}\n${a.questionId}`)).size, // 1回の学習で同じカードを何度見ても1つ
    days: new Set(attempts.map(a => a.localDate)).size,
  };
}
export const summary = async profileId => tally(await tx(['attempts'], 'readonly', t => wait(t.objectStore('attempts').index('profileId').getAll(profileId))));

// ホームに出す、漢字も合わせた数（p：プロフィール）。同じ日に両方やっても、べんきょうした日は1日
export async function totals(p) {
  const all = await tx(['attempts'], 'readonly', t => wait(t.objectStore('attempts').index('profileId').getAll(p.profileId)));
  const t = tally(all), k = kanjiCounts(p.kanjiKidId);
  return {answered: t.answered + k.answered, correct: t.correct + k.correct, days: new Set([...all.map(a => a.localDate), ...k.dates]).size};
}

// その教科の回答を、古い順に全部
export async function attemptsOf(profileId, subjectId) {
  const all = await tx(['attempts'], 'readonly', t => wait(t.objectStore('attempts').index('profileId').getAll(profileId)));
  return all.filter(a => a.subjectId === subjectId).sort((a, b) => a.occurredAt < b.occurredAt ? -1 : 1);
}
// 覚えることごとの、そのモードでの最後の結果（Map：conceptId → result）
export async function lastResults(profileId, subjectId, modeId) {
  return new Map((await attemptsOf(profileId, subjectId)).filter(a => a.modeId === modeId).map(a => [a.conceptId, a.result]));
}
// スタンプのもと：[回答（古い順）, 最後までやった学習（終わった順）]
const study = profileId => tx(['attempts', 'sessions'], 'readonly', async t => {
  const of = name => wait(t.objectStore(name).index('profileId').getAll(profileId)), attempts = await of('attempts'), sessions = (await of('sessions')).filter(s => s.status === 'done' && s.endedAt);
  return [attempts.sort((x, y) => x.occurredAt < y.occurredAt ? -1 : 1), sessions.sort((x, y) => x.endedAt < y.endedAt ? -1 : 1)];
});
const doneDate = s => localDate(new Date(s.endedAt));
// スタンプ：1日1こ。その日に最初に答えた学習でもらえる（1問でやめても、カードや発音の練習でもよい）。
// 記録から毎回数えるので、読み込み直しやファイルの読み込みで増えることがない
export async function stamps(profileId) {
  const [attempts, sessions] = await study(profileId);
  const days = new Map(), add = (date, sessionId) => { if (!days.has(date)) days.set(date, {date, sessionId}); };
  for (const a of attempts) add(a.localDate, a.sessionId);
  // 前の決まり（最後までやった日にもらえる）でもらった分も残す。日付が変わってから終わった学習は、終わった日にも付いていた
  for (const s of sessions) add(doneDate(s), s.sessionId);
  return [...days.values()].sort((x, y) => x.date < y.date ? -1 : 1);
}
// 漢字も合わせたスタンプ（日付の順）。全部あわせて1日1こなので、漢字をやった日は漢字でもらったことにする（sessionId は null）
export async function allStamps(p) {
  const days = new Map((await stamps(p.profileId)).map(s => [s.date, s]));
  for (const date of kanjiCounts(p.kanjiKidId).dates) days.set(date, {date, sessionId: null});
  return [...days.values()].sort((a, b) => a.date < b.date ? -1 : 1);
}
// カレンダーに出す、その日にやった教科とモード（Map：日付 → Map：教科のID → Set：モードのID）。漢字は、写しに日付しかないのでモードは空
export const studyDays = async p => daysOf(...await study(p.profileId), kanjiCounts(p.kanjiKidId).dates);
// 記録の一覧から数える（sessions は最後までやった分だけ）。おうちの人のページも、同じ決まりで数える
export function daysOf(attempts, sessions, kanjiDates) {
  const out = new Map();
  const at = (date, subjectId) => { if (!out.has(date)) out.set(date, new Map()); const d = out.get(date); if (!d.has(subjectId)) d.set(subjectId, new Set()); return d.get(subjectId); };
  for (const date of kanjiDates) at(date, 'kanji');
  for (const a of attempts) at(a.localDate, a.subjectId).add(a.modeId);
  for (const x of sessions) if (!out.has(doneDate(x))) at(doneDate(x), x.subjectId).add(x.modeId); // 終わった日にだけスタンプが付いている分
  return out;
}
