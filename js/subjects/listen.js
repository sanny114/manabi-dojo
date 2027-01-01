// お手本の音声のボタン（どの教科からも使える）。listen(文) が「聞く・ゆっくり」の入った部品を返す。
//   onstart：音が鳴り始めたとき、onfail：音を出せなかったとき
import {say} from '../core/speech.js';

const FAILED = '音を出せませんでした。音がなくても つづけられるよ';

export function listen(text, {onstart, onfail} = {}) {
  const el = document.createElement('div'); let n = 0;
  el.className = 'listen';
  el.innerHTML = '<button class="btn s">聞く</button><button class="btn s" data-slow>ゆっくり</button><p class="msg ng" role="status"></p>';
  el.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    const my = ++n, msg = el.querySelector('.msg'), mark = x => el.querySelectorAll('button').forEach(y => y.classList.toggle('on', y === x));
    msg.textContent = ''; mark(b);
    const r = await say(text, {slow: 'slow' in b.dataset, onstart});
    if (my !== n) return; // もう一度押されたあと
    mark(null);
    if (r === 'failed') { msg.textContent = FAILED; onfail?.(); }
  });
  return el;
}
// 選択肢の横に置く「聞く」だけの小さいボタン。msg：音を出せなかったときの言葉を出すところ（ほかのボタンと共通）
export function listenButton(text, msg) {
  const b = document.createElement('button'); let n = 0;
  b.className = 'say'; b.textContent = '聞く'; b.setAttribute('aria-label', `${text} を聞く`);
  b.addEventListener('click', async () => {
    const my = ++n;
    msg.textContent = ''; b.classList.add('on');
    const r = await say(text);
    if (my !== n) return; // もう一度押されたあと
    b.classList.remove('on');
    if (r === 'failed') msg.textContent = FAILED;
  });
  return b;
}
