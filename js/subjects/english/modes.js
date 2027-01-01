// 英語のモードの画面と、出す問題のえらび方
import {esc} from '../../core/util.js';
import {pickItems, pickReview, masteryKey} from '../../core/mastery.js';
import {getMastery, lastResults, attemptsOf} from '../../core/records.js';
import {profiles} from '../../core/profiles.js';
import {renderChoice} from '../choice.js';
import {renderTiles} from '../tiles.js';
import {listen} from '../listen.js';
import {picHTML, wirePic} from '../pic.js';
import {renderListening} from './listening.js';
import {renderSpeaking} from './speaking.js';
import {renderLetters} from './letters.js';
import {collectionScreen, found} from './collection.js';

export const modes = {
  flashcards: {title: '単語カード', icon: '札', desc: '絵と音で ことばをおぼえよう', status: 'open', back: true, labels: {practiced: '覚えた', skipped: '覚えてない'}},
  spelling: {title: 'スペルパズル', icon: '組', desc: '文字をならべて 単語をつくろう', status: 'open'},
  'sentence-order': {title: '英文パズル', icon: '文', desc: 'ことばをならべて 文をつくろう', status: 'open'},
  dialogue: {title: '英会話チャレンジ', icon: '話', desc: 'ぴったりの返事をえらぼう', status: 'open'},
  listening: {title: 'リスニング', icon: '聞', desc: '英語をきいて えらぼう', status: 'open'},
  pronunciation: {title: '発音チャレンジ', icon: '声', desc: 'お手本をきいて 言ってみよう', status: 'open'},
  letters: {title: 'アルファベット', icon: 'Aa', desc: '文字の 形と 名前を おぼえよう', status: 'open'},
  review: {title: '復習', icon: '復', desc: 'もう一度やってみよう', status: 'open', all: true, empty: {title: 'きょうの復習は おやすみ！', text: 'まちがえた問題や、しばらくたった問題が ここに出るよ。ほかのモードで あそぼう'}},
  collection: {title: '単語図鑑', icon: '図', desc: '見つけたことばを ながめよう', status: 'open', all: true, screen: collectionScreen},
};
// 教材チェックで、問題に必ず入っているか見る項目
export const required = {flashcards: ['en', 'ja'], spelling: ['en', 'ja', 'hint'], 'sentence-order': ['hint'], dialogue: ['scene', 'line', 'lineJa', 'hint'], listening: ['sayText'], pronunciation: ['en', 'ja', 'sayText'], letters: ['sayText', 'name', 'hint']};

// 1・2年生の復習：自分の学年までの問題で同じことを確かめられるときは、上の学年の問題（漢字がまじる）を出さない
function forYoung(questions, grade) {
  if (!(grade <= 2)) return questions;
  const key = q => `${q.conceptId}\n${q.skill}`, own = new Set(questions.filter(q => q.grade <= grade).map(key));
  return questions.filter(q => q.grade <= grade || !own.has(key(q)));
}

let hide = 'ja'; // 単語カードの表でかくすほう。始めるたびに日本語に戻す
// only：出してよい問題（Set：questionId）。まだ解いていない問題だけを出すとき（core/mastery.js の leftQuestions）に渡す
export async function buildSession(questions, {subjectId, modeId, profileId, only}) {
  if (modeId === 'review') {
    const asked = new Map((await attemptsOf(profileId, subjectId)).map(a => [masteryKey(a), a.questionId]));
    return pickReview(forYoung(questions, profiles().find(p => p.profileId === profileId)?.grade), subjectId, await getMastery(profileId), 5, asked);
  }
  const list = questions.filter(q => q.modeId === modeId && (!only || only.has(q.questionId)));
  if (modeId !== 'flashcards') {
    if (only) return pickItems(list, subjectId, [], 5, () => 0);
    const tried = new Set((await attemptsOf(profileId, subjectId)).map(a => a.questionId));
    return pickItems(list, subjectId, await getMastery(profileId), 5, modeId === 'pronunciation' ? () => 0 : undefined, tried); // 発音は採点しないので、まだ言っていないものから
  }
  hide = 'ja';
  // 「覚えてない」→ まだ見ていない → 「覚えた」の順
  const last = await lastResults(profileId, subjectId, modeId), rank = q => ({skipped: 0, practiced: 2}[last.get(q.conceptId)] ?? 1);
  return pickItems(list, subjectId, [], 10, rank);
}

// 単元の画面で、モードの説明の代わりに出すひとこと
export async function tileNotes(questions, words, {subjectId, unit, profileId}) {
  const has = m => unit.modeIds.includes(m), out = {};
  if (has('review')) { const n = pickReview(questions, subjectId, await getMastery(profileId)).length; out.review = n ? `きょうの復習 ${n}もん` : 'きょうの復習は おやすみ'; }
  if (has('collection')) out.collection = `見つけたことば ${(await found(words, {profileId, subjectId})).length} / ${words.length}`;
  return out;
}

export function renderItem(el, item, api) {
  if (item.modeId === 'flashcards') return card(el, item, api);
  let clean;
  if (item.modeId === 'letters') return renderLetters(el, item, api);
  if (item.modeId === 'listening') return renderListening(el, item, api);
  if (item.modeId === 'pronunciation') { clean = renderSpeaking(el, item, api); wirePic(el); return clean; }
  if (item.modeId === 'spelling') {
    clean = renderTiles(el, item, api, `${picHTML(item)}<p class="big">${esc(item.ja)}</p><div data-listen></div>`);
    el.querySelector('[data-listen]').replaceWith(listen(item.sayText));
  } else if (item.modeId === 'sentence-order') { // お手本の音声は答えになるので、答え合わせのあとに出す
    clean = renderTiles(el, item, api, `${picHTML(item)}<p class="big">${esc(item.prompt)}</p>`);
  } else {
    clean = renderChoice(el, item, api, {lang: 'en', voice: true, top: `<p class="note">${esc(item.scene)}</p>${picHTML(item)}<div class="bubble"><p class="line" lang="en">${esc(item.line)}</p><div data-listen></div></div><p class="ask">${esc(item.prompt)}</p>`});
    el.querySelector('[data-listen]').replaceWith(listen(item.line));
  }
  wirePic(el);
  return clean;
}

function card(el, item, {answer}) {
  const draw = open => {
    const en = `<p class="word" lang="en">${esc(item.en)}</p><div data-listen></div>`, ja = `${picHTML(item)}<p class="big">${esc(item.ja)}</p>`;
    const [front, back] = hide === 'ja' ? [en, ja] : [ja, en];
    el.innerHTML = `<div class="seg" role="group" aria-label="かくすほう"><button data-hide="ja" aria-pressed="${hide === 'ja'}">日本語をかくす</button><button data-hide="en" aria-pressed="${hide === 'en'}">英語をかくす</button></div>
      <div class="fcard">${front}${open ? `<hr>${back}` : ''}</div>
      ${open ? '<div class="row done"><button class="btn s" data-r="skipped">覚えてない</button><button class="btn" data-r="practiced">覚えた</button></div>' : '<button class="btn wide" data-flip>めくる</button>'}`;
    el.querySelector('[data-listen]')?.replaceWith(listen(item.sayText));
    wirePic(el);
  };
  el.onclick = e => {
    const b = e.target.closest('button');
    if (b?.dataset.hide) { hide = b.dataset.hide; draw(false); }
    else if (b?.dataset.r) answer(b.dataset.r);
    else if (b ? 'flip' in b.dataset : e.target.closest('.fcard') && el.querySelector('[data-flip]')) { draw(true); el.querySelector('[data-r=practiced]').focus({preventScroll: true}); }
  };
  draw(false);
  return () => { el.onclick = null; };
}
