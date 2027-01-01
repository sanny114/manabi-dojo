// えらぶ問題の画面（どの教科からも使える）。item：{prompt, options: [{optionId, label, image}], acceptedAnswers, hint}
//   hintText：ヒントのボタンで出す文（書かなければ hint）
//   letters：アルファベットの1文字をえらぶとき true（大きく、2列に並べる）
//   top：問題文の代わりに上に出すもの、lang：選択肢の言語（en にすると、英語の字体で1列に並べる）
//   voice：選択肢の横に「聞く」を付けるとき true（押しても回答にはならない）
import {shuffle, esc} from '../core/util.js';
import {picHTML, wirePic} from './pic.js';
import {listenButton} from './listen.js';

export function renderChoice(el, item, {answer}, {top, lang, letters, voice, hintText = item.hint} = {}) {
  let hintUsed = false;
  const pics = item.options.some(o => o.image);
  el.innerHTML = `${top ?? `<p class="big">${esc(item.prompt)}</p>`}
    <div class="choices${letters ? ' short abc' : lang ? ' stack' : pics ? ' short pics' : item.options.every(o => o.label.length <= 6) ? ' short' : ''}${voice ? ' voice' : ''}">${shuffle(item.options).map(o => `<button data-id="${esc(o.optionId)}"${lang ? ` lang="${lang}"` : ''}>${picHTML(o)}${esc(o.label)}</button>`).join('')}</div>${voice ? '<p class="msg ng" data-failed role="status"></p>' : ''}
    ${item.hint ? '<button class="btn s" data-hint>ヒント</button><p class="hint" role="status"></p>' : ''}`;
  el.querySelector('[data-hint]')?.addEventListener('click', e => { hintUsed = true; e.target.disabled = true; el.querySelector('.hint').textContent = hintText; });
  wirePic(el);
  if (voice) el.querySelectorAll('.choices [data-id]').forEach(b => b.after(listenButton(item.options.find(o => o.optionId === b.dataset.id).label, el.querySelector('[data-failed]'))));
  el.querySelector('.choices').addEventListener('click', e => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    const ok = item.acceptedAnswers.includes(b.dataset.id);
    b.classList.add(ok ? 'yes' : 'no');
    answer(ok ? 'correct' : 'incorrect', {hintUsed});
  });
}
