// キャラクター（なかま）。全教科のスタンプ・正解の合計と、漢字の「書けた字」で増える。
// 仲間かどうかは、いつも記録から計算する（漢字の記録に入っている仲間＋合計で条件をみたした仲間）。漢字の記録には書きこまない。
// 端末に覚えておくのは「だれが、いつ仲間になったか」だけ（いちばん新しい仲間と、「ふえたよ」を出すため）
import {CH, inSeason, metInMonth} from '../../kanji/js/characters.js';
import {tx, wait} from './db.js';
import {tally, stamps} from './records.js';
import {kanjiCounts} from './kanji-copy.js';
import {localDate} from './util.js';

// 漢字以外の分。correct：正解の数 / dates：スタンプをもらった日
export async function otherCounts(p) {
  const [all, st] = await Promise.all([tx(['attempts'], 'readonly', t => wait(t.objectStore('attempts').index('profileId').getAll(p.profileId))), stamps(p.profileId)]);
  return {correct: tally(all).correct, dates: st.map(s => s.date)};
}
// 仲間を決めるもとの数（dates はスタンプをもらった日）。kanji：漢字の分 {correct, dates, passed, chars} / other：漢字以外の分
export const friendStats = (kanji, other) => { const dates = [...new Set([...kanji.dates, ...other.dates])]; return {dates, days: dates.length, correct: kanji.correct + other.correct, passed: kanji.passed, chars: kanji.chars}; };
// 「えらんだ学年の字をぜんぶ」（all）は、漢字のページで仲間になったときの記録だけで決まる
export const isFriend = (c, s) => !c.need || s.chars.includes(c.id) || (c.need[0] === 'season' ? s.dates.some(d => inSeason(c, d)) : c.need[0] === 'month' ? metInMonth(c, s.dates) : s[c.need[0]] >= c.need[1]);

// 仲間になった順の記録に足して、全部を返す（[{id, date, by}]。古い順）。
// known：前からいた仲間（日付なしで足す） / joined：いま条件をみたした仲間 / by：それに気づいた学習（sessionId）
export const noteFriends = (profileId, known, joined = [], by = null) => tx(['meta'], 'readwrite', async t => {
  const st = t.objectStore('meta'), all = (await wait(st.get('nakama')))?.value || {}, list = all[profileId] || [];
  const add = [...known.map(id => ({id, date: null, by: null})), ...joined.map(id => ({id, date: localDate(new Date()), by}))].filter((x, i, a) => !list.some(y => y.id === x.id) && a.findIndex(y => y.id === x.id) === i);
  if (add.length) await wait(st.put({key: 'nakama', value: {...all, [profileId]: [...list, ...add]}}));
  return [...list, ...add];
});
// いちばん新しい仲間
export const newest = (order, friends) => friends.find(c => c.id === order.filter(x => friends.some(f => f.id === x.id)).at(-1)?.id) || friends.at(-1) || CH[0];

// ホームなどで使う。stats：もとの数 / friends：いまの仲間 / last：いちばん新しい仲間 / order：仲間になった順
export async function nakama(p, by = null) {
  const stats = friendStats(kanjiCounts(p.kanjiKidId), await otherCounts(p)), friends = CH.filter(c => isFriend(c, stats));
  const order = await noteFriends(p.profileId, ['fude', ...stats.chars], friends.map(c => c.id), by);
  return {stats, friends, order, last: newest(order, friends)};
}
