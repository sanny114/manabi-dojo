// おためし教科。土台と、英語のモードが正しく動くかを確かめるためのもので、新しい教科を作るときの見本でもある。
// 教科の本体が用意するもの：
//   modes               … モードの一覧 {title, icon, desc, status: open|coming, back: 前の問題に戻れるか, screen: 問題を出さずに画面だけ出す関数, empty: 出す問題がないときの言葉}
//   listUnits / getUnit … 単元の一覧（units.json から読む catalog() を使えばよい）
//   getQuestions        … その単元の全部の問題。結果画面で、どの問題だったかを出すのにも使う
//   buildSession        … 1回に出す問題。どの問題にも questionId・conceptId・skill を付ける
//   renderItem          … 1問の画面を el に作り、答えが決まったら answer(結果, {hintUsed}) を1回呼ぶ。後片付けがあれば関数を返す
//   getWords・tileNotes … なくてもよい。図鑑に出すことばと、単元の画面でモードに添えるひとこと
//   expand・required    … なくてもよい。教材ファイルから問題を作る決まりと、教材チェックで見る項目
import {catalog, loadJSON} from '../catalog.js';
import {shuffle, esc} from '../../core/util.js';
import {renderChoice} from '../choice.js';
import {expand} from '../english/content.js';
import * as english from '../english/modes.js';

const load = unit => loadJSON(`content/sample/${unit.unitId}.json`);
const getQuestions = async unit => expand(unit, await load(unit));
export default {
  ...catalog('sample'),
  modes: {
    choice: {title: '4択クイズ', icon: '択', desc: '正しいものをえらぼう', status: 'open'},
    cards: {title: 'カード', icon: '札', desc: 'ながめて おぼえよう', status: 'open'},
    ...english.modes,
    later: {title: 'これからのモード', icon: '後', desc: '準備中の見本', status: 'coming'},
  },
  expand, required: english.required, getQuestions,
  getWords: async unit => (await load(unit)).words || [],
  tileNotes: async x => { const data = await load(x.unit); return english.tileNotes(expand(x.unit, data), data.words || [], x); },
  async buildSession(x) {
    const questions = await getQuestions(x.unit);
    return x.modeId in english.modes ? english.buildSession(questions, x) : shuffle(questions.filter(q => q.modeId === x.modeId)).slice(0, 5);
  },
  renderItem(el, item, api) {
    if (item.modeId in english.modes) return english.renderItem(el, item, api);
    if (item.modeId === 'choice') return renderChoice(el, item, api);
    el.innerHTML = `<p class="ask">カードをみて おぼえよう</p><p class="big">${esc(item.prompt)}</p><button class="btn">練習した</button>`;
    el.querySelector('button').onclick = () => api.answer('practiced');
  },
};
