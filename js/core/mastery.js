// 習熟度と復習日のルール（計算だけ。保存はしない）。全教科共通で、覚えること（conceptId）× 技能（skill）ごとに数える。
// 段階：0 未確認 → 1 練習中 → 2 できてきた → 3・4 定着
import {addDays, localDate, shuffle} from './util.js';

const GAP = [1, 1, 3, 7, 14]; // その段階になったら、次は何日後に復習するか
const MAX = 4;

export const isGraded = a => a.first && (a.result === 'correct' || a.result === 'incorrect');

// 回答1つを反映した新しい習熟度を返す。採点しない回答（練習・やり直し）では変わらない
export function applyAttempt(prev, a) {
  if (!isGraded(a)) return prev || null;
  const m = prev ? {...prev} : {
    profileId: a.profileId, subjectId: a.subjectId, conceptId: a.conceptId, skill: a.skill,
    stage: 0, successCount: 0, dueDate: null, lastGradedDate: null, lastPracticeAt: null,
  };
  const tomorrow = addDays(a.localDate, 1);
  const byTomorrow = d => !d || d > tomorrow ? tomorrow : d;
  const clean = a.result === 'correct' && !a.hintUsed;
  if (clean) m.successCount++;
  if (m.lastGradedDate === a.localDate) {
    // 段階が動くのは1日1回、その日の最初の結果だけ。あとで間違えたら、復習日だけ早める
    if (!clean) m.dueDate = byTomorrow(m.dueDate);
  } else if (a.result === 'incorrect') {
    m.stage = Math.max(0, m.stage - 1);
    m.dueDate = tomorrow;
  } else if (a.hintUsed) {
    m.dueDate = byTomorrow(m.dueDate);
  } else if (!m.dueDate || a.localDate >= m.dueDate) { // 復習日より前の正解では進めない
    m.stage = Math.min(MAX, m.stage + 1);
    m.dueDate = addDays(a.localDate, GAP[m.stage]);
  }
  m.lastGradedDate = a.localDate;
  m.lastPracticeAt = a.occurredAt;
  return m;
}

export const masteryKey = x => [x.subjectId, x.conceptId, x.skill].join('\n');

// 回答の一覧から、習熟度を最初から計算し直す（読み込みのあとに使う）
export function rebuild(attempts) {
  const map = new Map();
  const sorted = [...attempts].sort((a, b) => a.occurredAt < b.occurredAt ? -1 : a.occurredAt > b.occurredAt ? 1 : a.attemptId < b.attemptId ? -1 : 1);
  for (const a of sorted) {
    const k = masteryKey(a), m = applyAttempt(map.get(k), a);
    if (m) map.set(k, m);
  }
  return [...map.values()];
}

// 単元の進み具合。targets：その単元で確かめる {conceptId, skill} の一覧
export function progress(subjectId, targets, mastery) {
  const map = new Map(mastery.map(m => [masteryKey(m), m]));
  const out = {total: targets.length, learning: 0, better: 0, solid: 0};
  for (const t of targets) {
    const m = map.get(masteryKey({subjectId, ...t}));
    if (!m) continue;
    if (m.stage >= 3) out.solid++; else if (m.stage === 2) out.better++; else out.learning++;
  }
  return out;
}

// 出す問題をえらぶ。復習日が来たもの → まだやっていないもの → そのほか の順（同じ順位の中では、まだ出していない問題を先に。あとはランダム）
//   tried：前に出した問題（Set：questionId）
export function pickItems(items, subjectId, mastery, n, rank, tried = new Set()) {
  const map = new Map(mastery.map(m => [masteryKey(m), m])), today = localDate();
  rank ||= q => { const m = map.get(masteryKey({...q, subjectId})); return !m ? 1 : m.dueDate <= today ? 0 : 2; };
  return shuffle(items).sort((a, b) => rank(a) - rank(b) || tried.has(a.questionId) - tried.has(b.questionId)).slice(0, n);
}

// 単元をアプリがえらぶとき。やりかけの単元 → まだの単元（並び順）→ 全部ひと通りやったら、いちばん長くやっていない単元
//   list：[{unit, questions: その単元の、そのモードの問題}]（並び順）、attempts：回答（古い順）
//   「やりかけ」は、まだ出していない問題か、最後が「覚えてない」の問題が残っている単元。いくつもあれば、最後にやったもの
export function pickUnit(list, attempts) {
  const last = new Map(attempts.map(a => [a.questionId, a]));
  const units = list.map(({unit, questions}) => {
    const mine = questions.map(q => last.get(q.questionId));
    return {unit, left: mine.some(a => !a || a.result === 'skipped'), at: mine.reduce((t, a) => a && a.occurredAt > t ? a.occurredAt : t, '')};
  });
  const left = units.filter(u => u.left), begun = left.filter(u => u.at);
  if (begun.length) return begun.reduce((x, y) => y.at > x.at ? y : x).unit;
  return (left[0] || units.reduce((x, y) => y.at < x.at ? y : x)).unit;
}

// 復習に出す問題。復習日が来たもの（覚えること × 技能）ごとに1問、古いものから n 問。今日もう確かめたものは出さない。
//   asked：前に出した問題（Map：masteryKey → questionId）。同じことを確かめる別の問題があれば、そちらを出す
export function pickReview(items, subjectId, mastery, n = Infinity, asked = new Map()) {
  const today = localDate(), out = [];
  const due = shuffle(mastery.filter(m => m.subjectId === subjectId && m.dueDate && m.dueDate <= today && m.lastGradedDate !== today)).sort((a, b) => a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0);
  for (const m of due) {
    const k = masteryKey(m), own = shuffle(items.filter(q => (q.options || q.acceptedOrders) && masteryKey({...q, subjectId}) === k));
    if (own.length) out.push(own.find(q => q.questionId !== asked.get(k)) || own[0]);
    if (out.length >= n) break;
  }
  for (let i = 1; i < out.length; i++) { // 同じことばが続かないように入れかえる
    const j = out.findIndex((q, x) => x > i && q.conceptId !== out[i - 1].conceptId);
    if (out[i].conceptId === out[i - 1].conceptId && j > 0) [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
