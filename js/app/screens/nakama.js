// なかまの一覧。まだの子は影だけ見せて、あとどれくらいかを出す
import {current} from '../../core/profiles.js';
import {nakama} from '../../core/nakama.js';
import {localDate} from '../../core/util.js';
import {CH, charImg, seasonText, isDated, monthCount} from '../../../kanji/js/characters.js';
import {go} from '../router.js';

const NEED = {days: n => `スタンプ ${n}こ`, correct: n => `正解 ${n}問`, passed: n => `漢字で 書けた字 ${n}字`, all: () => '漢字で えらんだ学年の字を ぜんぶ書く'};
export const face = (c, lock) => `<img class="chimg${lock ? ' lock' : ''}" src="${charImg(c.id)}" alt="${lock ? 'まだひみつ' : c.name}" draggable="false">`;

export async function nakamaScreen(el) {
  const p = current();
  if (!p) return go('#/', {replace: true});
  const {stats, friends} = await nakama(p);
  el.innerHTML = `<nav><button class="btn s" id="back">← ホーム</button></nav><h2>なかま ${friends.length} / ${CH.length}</h2><p>どの教科でも、スタンプや正解が ふえると、なかまが ふえるよ。</p>
    <div class="chars">${CH.map(c => {
      const has = friends.includes(c), [kind, need] = c.need || [], dated = isDated(c), now = monthCount(c, stats.dates, localDate()), max = kind === 'month' ? need[1] : need; // now：その月だけ、今月のスタンプの数を出す
      const bar = !has && kind !== 'all' && (!dated || now !== null), v = bar && Math.min(now ?? stats[kind], max);
      return `<div class="chr" data-c="${c.id}">${face(c, !has)}<b>${has ? c.name : '？？？'}</b><small>${dated ? seasonText(c, has, localDate()) : kind ? NEED[kind](max) : 'さいしょのなかま'}</small>${bar ? `<div class="pb"><i style="width:${v / max * 100}%"></i></div><small>${v} / ${max}</small>` : ''}</div>`;
    }).join('')}</div>`;
  el.querySelector('#back').onclick = () => go('#/');
}
