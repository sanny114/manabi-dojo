// アルファベット：見本の大文字を見るか、文字の名前を聞いて、合う文字をえらぶ
import {shuffle, esc} from '../../core/util.js';
import {renderChoice} from '../choice.js';
import {renderListening} from './listening.js';

export function renderLetters(el, item, api) {
  const view = {lang: 'en', letters: true, hintText: '2つに へらしたよ'};
  if (item.sample) renderChoice(el, item, api, {...view, top: `<p class="ask">${esc(item.prompt)}</p><p class="abcbig" lang="en">${esc(item.sample)}</p>`});
  else renderListening(el, item, api, view);
  // ヒント：まちがいの選択肢を2つ消す（文字を見せると、答えになってしまうため）
  el.querySelector('[data-hint]').addEventListener('click', () => {
    const wrong = [...el.querySelectorAll('.choices button')].filter(b => !item.acceptedAnswers.includes(b.dataset.id));
    shuffle(wrong).slice(1).forEach(b => b.classList.add('out'));
  });
}
