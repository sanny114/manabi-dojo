// 教材データのチェック。content/<教科>/ を調べ、まちがいがあれば一覧を出して失敗で終わる
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const text = v => typeof v === 'string' && v.trim() !== '';
const dup = a => a.filter((x, i) => a.indexOf(x) !== i);

// units：単元の一覧、questionsOf(unitId)：その単元の問題（ファイルがなければ null）、modeIds：教科にあるモード、
// required：モードごとに必ず書く項目、canMake(型)：数字を毎回作る問題を、本当に作れるか、exists(パス)：絵のファイルがあるか
export function checkSubject({units, questionsOf, modeIds, required = {}, exists = () => true, canMake = () => true}) {
  const errs = [], bad = (where, msg) => errs.push(`${where}：${msg}`);
  for (const x of dup(units.map(u => u.unitId))) bad(x, '単元IDが重複しています');
  for (const x of dup(units.map(u => `${u.grade}年の${u.order}番目`))) bad(x, '並び順が重複しています');
  const qids = [];
  for (const u of units) {
    const w = u.unitId || '（IDのない単元）';
    if (!text(u.unitId) || !/^[\w-]+$/.test(u.unitId)) bad(w, '単元IDは英数字とハイフンで書いてください');
    if (![1, 2, 3, 4, 5, 6].includes(u.grade)) bad(w, '学年は1〜6にしてください');
    for (const k of ['title', 'objective', 'contentVersion']) if (!text(u[k])) bad(w, `${k} がありません`);
    if (!['open', 'coming'].includes(u.status)) bad(w, 'status は open か coming にしてください');
    if (!Array.isArray(u.targets)) bad(w, 'targets がありません');
    if (!Array.isArray(u.modeIds) || !u.modeIds.length) { bad(w, 'modeIds がありません'); continue; }
    for (const m of u.modeIds) if (!modeIds.includes(m)) bad(w, `モード ${m} はこの教科にありません`);
    if (u.status !== 'open') continue;
    const qs = questionsOf(u.unitId);
    if (!qs || !qs.length) { bad(w, '公開なのに問題がありません'); continue; }
    for (const q of qs) {
      const at = `${w} / ${q.questionId}`;
      qids.push(q.questionId);
      for (const k of ['questionId', 'conceptId', 'skill', 'prompt']) if (!text(q[k])) bad(at, `${k} がありません`);
      if (!u.modeIds.includes(q.modeId)) bad(at, `モード ${q.modeId} はこの単元にありません`);
      for (const k of required[q.modeId] || []) if (!text(q[k])) bad(at, `${k} がありません`);
      if (q.image && !exists(q.image)) bad(at, `絵 ${q.image} がありません`);
      if (!q.options && !q.acceptedOrders && !q.generated) continue;
      if (!q.generated) for (const k of ['answerText', 'explanationJa']) if (!text(q[k])) bad(at, `${k} がありません`);
      if (!u.targets?.some(t => t.conceptId === q.conceptId && t.skill === q.skill)) bad(at, `単元の targets に ${q.conceptId}（${q.skill}）がありません`);
      if (q.generated) { if (!canMake(q)) bad(at, `型 ${q.type} の問題を作れません`); continue; }
      if (q.acceptedOrders) {
        const set = o => [...o].map(x => String(x).trim().toLowerCase()).sort().join('\n'), [first = []] = q.acceptedOrders;
        if (first.length < 2) bad(at, 'ならべるものが足りません');
        if (first.some(x => !text(x))) bad(at, '空のタイルがあります');
        if (q.acceptedOrders.some(o => set(o) !== set(first))) bad(at, '正しい並びどうしで、使うタイルがちがいます');
        continue;
      }
      const ids = q.options.map(o => o.optionId);
      if (ids.length < 2) bad(at, '選択肢が足りません');
      if (dup(ids).length) bad(at, '選択肢のIDが重複しています');
      if (dup(q.options.map(o => String(o.label).trim())).length) bad(at, '同じ選択肢が2つあります');
      if (q.options.some(o => !text(o.label))) bad(at, '空の選択肢があります');
      for (const o of q.options) if (o.image && !exists(o.image)) bad(at, `絵 ${o.image} がありません`);
      if (!q.acceptedAnswers?.length) bad(at, '正解がありません');
      for (const a of q.acceptedAnswers || []) if (!ids.includes(a)) bad(at, `正解 ${a} が選択肢にありません`);
    }
    for (const t of u.targets || []) if (!qs.some(q => q.conceptId === t.conceptId && q.skill === t.skill)) bad(w, `目標 ${t.conceptId}（${t.skill}）の問題がありません`);
  }
  for (const x of dup(qids)) bad(x, '問題IDが重複しています');
  return errs;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  // 文字コードが UTF-8 でないファイルは、文字化けするので失敗にする
  const read = f => {
    try { return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(fs.readFileSync(f))); }
    catch (e) { throw new Error(`${path.relative(root, f)} を読めません（文字コードか書き方のまちがい）：${e.message}`); }
  };
  let failed = false;
  for (const dir of fs.readdirSync(path.join(root, 'content'))) {
    const base = path.join(root, 'content', dir), {units} = read(path.join(base, 'units.json'));
    const subject = (await import(pathToFileURL(path.join(root, 'js/subjects', dir, 'index.js')).href)).default;
    const errs = checkSubject({units, modeIds: Object.keys(subject.modes), required: subject.required, canMake: subject.canMake, exists: f => fs.existsSync(path.join(root, f)),
      questionsOf: id => { const f = path.join(base, `${id}.json`); if (!fs.existsSync(f)) return null; const j = read(f); return subject.expand ? subject.expand(units.find(u => u.unitId === id), j) : j.questions; }});
    console.log(`${dir}：${units.length}単元（公開 ${units.filter(u => u.status === 'open').length}）${errs.length ? '' : ' 問題なし'}`);
    for (const e of errs) { failed = true; console.error('  × ' + e); }
  }
  if (failed) process.exit(1);
}
