// 英語の教材ファイル（content/…/<単元ID>.json）から、問題の一覧を作る。
//   words     … ことば {conceptId, en, ja, image, theme, ex, exJa, spell}。単語カード・スペルパズル・リスニング（1語）・発音・図鑑は、ここから自動で作る（spell: false の語は、スペルパズルに出さない）
//   questions … 英文パズル・英会話・リスニング（文）。人が書いて、目で確かめたもの。発音には、英文パズルの文も使う
const SPELLABLE = /^[a-z]{2,12}$/i; // 空白やハイフンの入った語は、スペルパズルに出さない

const LISTEN_HINT = 'もう一度 よく聞いてみよう';

export function expand(unit, {words = [], questions = []}) {
  const has = m => unit.modeIds.includes(m), out = [];
  for (const w of words) {
    const base = {lang: 'en', conceptId: w.conceptId, en: w.en, ja: w.ja, image: w.image, sayText: w.en, answerText: w.en, label: `${w.en}（${w.ja}）`, explanationJa: `${w.en} は「${w.ja}」という意味だよ。`};
    if (has('flashcards')) out.push({...base, questionId: `${unit.unitId}.${w.conceptId}.card`, modeId: 'flashcards', skill: 'look', prompt: w.en});
    if (has('spelling') && w.spell !== false && SPELLABLE.test(w.en)) out.push({...base, questionId: `${unit.unitId}.${w.conceptId}.spell`, modeId: 'spelling', skill: 'spell', prompt: w.ja, kind: 'letters', acceptedOrders: [[...w.en]], hint: '待っていると、つぎの文字が うっすら出てくるよ'});
    if (has('listening') && words.length > 1) out.push({...base, questionId: `${unit.unitId}.${w.conceptId}.listen`, modeId: 'listening', skill: 'listen', prompt: '聞こえた ことばは どれかな', hint: LISTEN_HINT, pick: true, options: words.map(x => ({optionId: x.conceptId, label: x.ja, image: x.image, theme: x.theme})), acceptedAnswers: [w.conceptId]});
    if (has('pronunciation')) out.push({...base, questionId: `${unit.unitId}.${w.conceptId}.say`, modeId: 'pronunciation', skill: 'say', prompt: w.en});
  }
  for (const q of questions) {
    if (q.modeId === 'sentence-order') {
      const first = q.acceptedOrders?.[0] || [], en = first.join(' ') + (q.end || '');
      out.push({...q, lang: 'en', skill: 'sentence', kind: 'words', answerText: en, sayText: en, hint: q.hint || `さいしょは ${first[0]}`});
      if (has('pronunciation')) out.push({questionId: `${q.questionId}.say`, conceptId: q.conceptId, modeId: 'pronunciation', skill: 'say', lang: 'en', en, ja: q.prompt, image: q.image, prompt: en, sayText: en, answerText: en, label: `${en}（${q.prompt}）`});
    } else if (q.modeId === 'listening') {
      out.push({...q, lang: 'en', skill: 'listen', answerText: q.sayText, hint: q.hint || LISTEN_HINT});
    } else if (q.modeId === 'dialogue') {
      const en = q.options?.find(o => o.optionId === q.acceptedAnswers?.[0])?.label;
      out.push({...q, lang: 'en', skill: 'dialogue', answerText: en, sayText: en, hint: q.hint && `${q.hint}（${q.line} は「${q.lineJa}」という意味）`});
    } else out.push(q);
  }
  return out;
}
