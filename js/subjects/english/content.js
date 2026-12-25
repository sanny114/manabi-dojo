// 英語の教材ファイル（content/…/<単元ID>.json）から、問題の一覧を作る。
//   words     … ことば {conceptId, en, ja, image, spell}。単語カードとスペルパズルは、ここから自動で作る（spell: false の語は、スペルパズルに出さない）
//   questions … 英文パズルと英会話。人が書いて、目で確かめたもの
const SPELLABLE = /^[a-z]{2,12}$/i; // 空白やハイフンの入った語は、スペルパズルに出さない

export function expand(unit, {words = [], questions = []}) {
  const has = m => unit.modeIds.includes(m), out = [];
  for (const w of words) {
    const base = {lang: 'en', conceptId: w.conceptId, en: w.en, ja: w.ja, image: w.image, sayText: w.en, answerText: w.en, label: `${w.en}（${w.ja}）`, explanationJa: `${w.en} は「${w.ja}」という意味だよ。`};
    if (has('flashcards')) out.push({...base, questionId: `${unit.unitId}.${w.conceptId}.card`, modeId: 'flashcards', skill: 'look', prompt: w.en});
    if (has('spelling') && w.spell !== false && SPELLABLE.test(w.en)) out.push({...base, questionId: `${unit.unitId}.${w.conceptId}.spell`, modeId: 'spelling', skill: 'spell', prompt: w.ja, kind: 'letters', acceptedOrders: [[...w.en]], hint: '待っていると、とちゅうの文字が うっすら出てくるよ'});
  }
  for (const q of questions) {
    if (q.modeId === 'sentence-order') {
      const first = q.acceptedOrders?.[0] || [], en = first.join(' ') + (q.end || '');
      out.push({...q, lang: 'en', skill: 'sentence', kind: 'words', answerText: en, sayText: en, hint: q.hint || `さいしょは ${first[0]}`});
    } else if (q.modeId === 'dialogue') {
      const en = q.options?.find(o => o.optionId === q.acceptedAnswers?.[0])?.label;
      out.push({...q, lang: 'en', skill: 'dialogue', answerText: en, sayText: en, hint: q.hint && `${q.hint}（${q.line} は「${q.lineJa}」という意味）`});
    } else out.push(q);
  }
  return out;
}
