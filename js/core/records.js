// 学習の記録（1回分の学習・1問ごとの回答・習熟度）の読み書き
import {tx, wait} from './db.js';
import {applyAttempt, isGraded} from './mastery.js';
import {localDate} from './util.js';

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
    subjectId: session.subjectId, unitId: session.unitId, modeId: session.modeId,
    questionId: item.questionId, conceptId: item.conceptId, skill: item.skill,
    result, first: attemptNo === 0, hintUsed: !!hintUsed,
    occurredAt: now.toISOString(), localDate: localDate(now), contentVersion: session.contentVersion,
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
    practiced: attempts.filter(a => a.result === 'practiced').length,
    days: new Set(attempts.map(a => a.localDate)).size,
  };
}
export const summary = async profileId => tally(await tx(['attempts'], 'readonly', t => wait(t.objectStore('attempts').index('profileId').getAll(profileId))));
