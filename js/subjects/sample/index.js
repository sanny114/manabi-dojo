// おためし教科。土台が正しく動くかを確かめるためのもので、新しい教科を作るときの見本でもある。
// 教科の本体が用意するもの：
//   modes               … モードの一覧 {title, icon, desc, status: open|coming}
//   listUnits / getUnit … 単元の一覧（units.json から読む catalog() を使えばよい）
//   buildSession        … 出す問題の一覧。どの問題にも questionId・conceptId・skill を付ける
//   renderItem          … 1問の画面を el に作り、答えが決まったら answer(結果, {hintUsed}) を1回呼ぶ。後片付けがあれば関数を返す
import {catalog, loadJSON} from '../catalog.js';
import {shuffle, esc} from '../../core/util.js';
import {renderChoice} from '../choice.js';

export default {
  ...catalog('sample'),
  modes: {
    choice: {title: '4択クイズ', icon: '択', desc: '正しいものをえらぼう', status: 'open'},
    cards: {title: 'カード', icon: '札', desc: 'ながめて おぼえよう', status: 'open'},
    later: {title: 'これからのモード', icon: '後', desc: '準備中の見本', status: 'coming'},
  },
  async buildSession({unit, modeId}) {
    const {questions} = await loadJSON(`content/sample/${unit.unitId}.json`);
    return shuffle(questions.filter(q => q.modeId === modeId)).slice(0, 5);
  },
  renderItem(el, item, api) {
    if (item.modeId === 'choice') return renderChoice(el, item, api);
    el.innerHTML = `<p class="ask">カードをみて おぼえよう</p><p class="big">${esc(item.prompt)}</p><button class="btn">練習した</button>`;
    el.querySelector('button').onclick = () => api.answer('practiced');
  },
};
