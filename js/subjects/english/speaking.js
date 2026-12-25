// 発音チャレンジ：お手本を聞いて声に出す。録音して聞き返せるが、採点はしない。マイクがなくても最後まで進める
import {esc} from '../../core/util.js';
import {stop as stopVoice} from '../../core/speech.js';
import {canRecord, createRecorder, LIMIT} from '../../core/recorder.js';
import {listen} from '../listen.js';
import {picHTML} from '../pic.js';

const NO_MIC = 'マイクが 使えないみたい。お手本を聞いて 声に出せば だいじょうぶだよ';
export function renderSpeaking(el, item, {answer}) {
  el.innerHTML = `${picHTML(item)}<p class="line" lang="en">${esc(item.en)}</p><p class="ask">${esc(item.ja)}</p><div data-listen></div>
    <div class="rec"><p data-state role="status"></p><div class="row"><button class="btn y" data-rec>録音する</button><button class="btn s" data-play hidden>聞き返す</button></div><p class="note">声は どこにも のこらないよ。つぎへ進むと 消えるよ</p></div>
    <button class="btn wide" data-done>れんしゅうできた</button>`;
  const $ = s => el.querySelector(s);
  $('[data-listen]').replaceWith(listen(item.sayText));
  $('[data-done]').onclick = () => answer('practiced');
  if (!canRecord()) { $('.rec').innerHTML = `<p>${NO_MIC}</p>`; return; }
  const model = el.querySelectorAll('.listen button');
  const draw = ({state, sec}) => {
    const on = state === 'rec';
    $('.rec').classList.toggle('on', on);
    $('[data-state]').textContent = {
      idle: 'お手本を聞いたら、声に出してみよう', asking: 'マイクを じゅんびしているよ', rec: `● 録音中 ${sec}秒（${LIMIT}秒まで）`,
      done: 'とれたよ。お手本と 聞きくらべてみよう', playing: 'じぶんの声を 聞いているよ', denied: NO_MIC, failed: 'うまく とれなかったみたい。もう一度 ためしてね',
    }[state];
    $('[data-rec]').textContent = on ? '止める' : state === 'done' || state === 'playing' ? 'もう一度 録音' : '録音する';
    $('[data-rec]').disabled = state === 'asking';
    $('[data-play]').hidden = state !== 'done' && state !== 'playing';
    model.forEach(b => { b.disabled = on || state === 'asking'; }); // 録音にお手本の声が入らないようにする
  };
  let now = 'idle';
  const rec = createRecorder(x => { now = x.state; draw(x); });
  $('[data-rec]').onclick = () => { if (now === 'rec') rec.stop(); else { stopVoice(); rec.start(); } };
  $('[data-play]').onclick = () => { stopVoice(); rec.hush(); rec.play(); };
  $('.listen').addEventListener('click', () => rec.hush(), true); // お手本と自分の声を重ねない
  draw({state: 'idle', sec: 0});
  return () => rec.dispose();
}
