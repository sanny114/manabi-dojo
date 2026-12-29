// リスニング：音を聞いて、合うものをえらぶ。答え合わせまで、英語の文字は出さない（ヒントを使うと出る）
import {shuffle, esc} from '../../core/util.js';
import {renderChoice} from '../choice.js';
import {listen} from '../listen.js';

// 単語の問題は、同じ仲間（theme）のことばを先に使って4つにしぼる
export function choose(item, n = 4) {
  const right = item.options.find(o => item.acceptedAnswers.includes(o.optionId));
  if (!item.pick) return item.options;
  const rest = shuffle(item.options.filter(o => o !== right));
  return [right, ...rest.sort((a, b) => (b.theme === right.theme) - (a.theme === right.theme))].slice(0, n);
}

// view：えらぶ画面（choice.js）に足して渡すもの
export function renderListening(el, item, {answer, memo}, view = {}) {
  const options = memo.options ||= choose(item), read = !!memo.read;
  const top = `<p class="ask">${esc(item.prompt)}</p>${read ? `<p class="note">読む練習（点数には 入らないよ）</p>${item.name ? `<p class="line">${esc(item.name)}</p>` : `<p class="line" lang="en">${esc(item.sayText)}</p>`}` : '<div data-listen></div><p class="note" data-first>まず「聞く」を おしてね</p><p><button class="btn s" data-read hidden>文字を見て 練習する</button></p>'}`;
  renderChoice(el, {...item, options, hint: read ? '' : item.hint}, {answer: (r, x) => answer(r, {...x, practice: read})}, {top, hintText: item.sayText, ...view});
  if (read) return;
  const buttons = el.querySelectorAll('.choices button'), first = el.querySelector('[data-first]'), toRead = el.querySelector('[data-read]');
  buttons.forEach(b => { b.disabled = true; }); // 1回聞くまでは えらべない
  if (!view.hintText) el.querySelector('.hint').lang = 'en';
  el.querySelector('[data-listen]').replaceWith(listen(item.sayText, {
    onstart: () => { buttons.forEach(b => { b.disabled = false; }); first.hidden = toRead.hidden = true; },
    onfail: () => { first.hidden = true; toRead.hidden = false; },
  }));
  toRead.onclick = () => { memo.read = true; renderListening(el, item, {answer, memo}, view); };
}
