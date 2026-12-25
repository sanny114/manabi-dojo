// お手本の音声のボタン（どの教科からも使える）。listen(文) が「聞く・ゆっくり」の入った部品を返す
import {say} from '../core/speech.js';

export function listen(text) {
  const el = document.createElement('div'); let n = 0;
  el.className = 'listen';
  el.innerHTML = '<button class="btn s">聞く</button><button class="btn s" data-slow>ゆっくり</button><p class="msg ng" role="status"></p>';
  el.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    const my = ++n, msg = el.querySelector('.msg'), mark = x => el.querySelectorAll('button').forEach(y => y.classList.toggle('on', y === x));
    msg.textContent = ''; mark(b);
    const r = await say(text, {slow: 'slow' in b.dataset});
    if (my !== n) return; // もう一度押されたあと
    mark(null);
    if (r === 'failed') msg.textContent = '音を出せませんでした。音がなくても つづけられるよ';
  });
  return el;
}
