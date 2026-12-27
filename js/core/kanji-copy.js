// 漢字の記録の写し（kanji/js/store.js がこの端末に置いたもの）から、ホームに足す数だけを読む。書きこみはしない。
// 写しは、漢字のページを開くと最新になる。ログインしていない端末・つないでいない子では、0として扱う
const KEY = 'manabi-kanji-v1';
const num = v => Number.isFinite(v) && v > 0 ? v : 0;

// answered：こたえた問題（漢字の記録には「まちがえた数」がないので、正解した数＋漢字ごとのまちがえた数） / dates：漢字でスタンプをもらった日
// passed：書けた字の数 / chars：漢字の記録に入っている仲間
export function kanjiCounts(kidId) {
  let st = null;
  if (kidId) try { st = JSON.parse(localStorage.getItem(KEY) || 'null')?.state?.[kidId]; } catch (e) {}
  const correct = num(st?.correct);
  return {correct, answered: correct + Object.values(st?.srs || {}).reduce((n, s) => n + num(s?.ng), 0), dates: Object.keys(st?.days || {}),
    passed: Object.keys(st?.passed || {}).length, chars: Array.isArray(st?.chars) ? st.chars : []};
}
