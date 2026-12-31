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

// まだ解いていない問題（同じ問題をくり返し出さないため。まちがえた問題も「解いた」とし、また出すのは復習だけ）。attempts：回答（古い順）
//   解いた回数は、そのモードで解いた学習の数。はじめて解いたのが復習だったときは、それも1回と数える
//   lap：「もう1周」のしるし（何回ずつ解いたあとの周か）。全部解いたあとは、しるしが合うときだけ、いちばん少ない回数の問題を出す
//   単語カードの「覚えてない」（skipped）は、「覚えた」になるまで何度でも出す
// 返すもの：{left: 出してよい問題, min: いちばん少ない回数, at: 問題ごとの最後に解いた時刻（Map）}
export function leftQuestions(questions, attempts, modeId, lap = 0) {
  const done = new Map();
  for (const a of attempts) {
    const d = done.get(a.questionId) || {times: new Set(), at: '', again: false};
    if (a.modeId === modeId) { d.times.add(a.sessionId); d.at = a.occurredAt; d.again = a.result === 'skipped'; }
    else if (!d.times.size) d.times.add('other');
    done.set(a.questionId, d);
  }
  const of = q => done.get(q.questionId), times = q => of(q)?.times.size || 0;
  const rest = questions.filter(q => !of(q)?.again), min = rest.length ? Math.min(...rest.map(times)) : 0;
  return {
    left: questions.filter(q => of(q)?.again || ((!min || min === lap) && times(q) === min)), min,
    at: new Map(questions.map(q => [q.questionId, of(q)?.at || ''])),
  };
}
// 単元をアプリがえらぶとき。まだの問題がある、いちばん前の学年の中で、やりかけの単元（いくつもあれば、最後にやったもの） → まだの単元（並び順）
//   list：[{unit, questions: その単元の、そのモードの問題}]（学年、並び順）、left・at：leftQuestions の結果
export function pickUnit(list, {left, at}) {
  const ids = new Set(left.map(q => q.questionId));
  const units = list.map(({unit, questions}) => ({unit, all: questions.length, n: questions.filter(q => ids.has(q.questionId)).length, at: questions.reduce((t, q) => at.get(q.questionId) > t ? at.get(q.questionId) : t, '')})).filter(u => u.n);
  const begun = units.filter(u => u.n < u.all && u.unit.grade === units[0].unit.grade);
  return (begun.length ? begun.reduce((x, y) => y.at > x.at ? y : x) : units[0])?.unit;
}

// 復習に出す問題。復習日が来たもの（覚えること × 技能）ごとに1問、古いものから n 問。今日もう確かめたものは出さない。
//   generated：数字を毎回作る問題の型（算数）。どの数字にするかは、教科が決める
//   asked：前に出した問題（Map：masteryKey → questionId）。同じことを確かめる別の問題があれば、そちらを出す
export function pickReview(items, subjectId, mastery, n = Infinity, asked = new Map()) {
  const today = localDate(), out = [];
  const due = shuffle(mastery.filter(m => m.subjectId === subjectId && m.dueDate && m.dueDate <= today && m.lastGradedDate !== today)).sort((a, b) => a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0);
  for (const m of due) {
    const k = masteryKey(m), own = shuffle(items.filter(q => (q.options || q.acceptedOrders || q.generated) && masteryKey({...q, subjectId}) === k));
    if (own.length) out.push(own.find(q => q.questionId !== asked.get(k)) || own[0]);
    if (out.length >= n) break;
  }
  for (let i = 1; i < out.length; i++) { // 同じことばが続かないように入れかえる
    const j = out.findIndex((q, x) => x > i && q.conceptId !== out[i - 1].conceptId);
    if (out[i].conceptId === out[i - 1].conceptId && j > 0) [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
