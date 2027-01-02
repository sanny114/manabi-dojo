// 学習の進行（出題 → 回答の保存 → 正誤の表示 → つぎへ）と結果。どの教科も同じ画面を使う
import {esc, localDate} from '../../core/util.js';
import {current} from '../../core/profiles.js';
import {startSession, endSession, saveAttempt, getSession, attemptsOf, tally, allStamps} from '../../core/records.js';
import {isGraded, leftQuestions, pickUnit} from '../../core/mastery.js';
import {stop} from '../../core/speech.js';
import {syncNow} from '../../core/cloud.js';
import {loadSubject} from '../../subjects/index.js';
import {listen} from '../../subjects/listen.js';
import {isWhole} from '../../subjects/catalog.js';
import {rangeUnit, lapOf, startLap} from '../../subjects/range.js';
import {nakama} from '../../core/nakama.js';
import {face} from './nakama.js';
import {go, render, setGuard} from '../router.js';
import {dialog, toast, saveError} from '../ui.js';
import {notFound} from './subject.js';

// もどる先：出すはんい（range）や学年ぜんぶ（g5 など）から始めたら教科のメニュー、単元から始めたらその単元
const backTo = (subjectId, place) => isWhole(place) ? {hash: `#/s/${subjectId}/${/^g/.test(place) ? place[1] : current().grade}`, name: 'メニュー'} : {hash: `#/u/${subjectId}/${place}`, name: '単元'};

// place：単元のIDか、出すはんい（range）。はんいのときは、その中のまだ解いていない問題だけを出し、どの単元からにするかはアプリがえらぶ。
// 復習（all のモード）は、はんいに関係なく全部の単元から出す
export async function playScreen(el, subjectId, place, modeId) {
  const kid = current(), subject = kid && await loadSubject(subjectId);
  if (!kid) return go('#/', {replace: true});
  const from = subject && (place === 'range' ? subject.direct && await rangeUnit(subject, subjectId, kid) : await subject.getUnit(place)), mode = subject?.modes[modeId];
  if (!from || from.status !== 'open' || !from.modeIds.includes(modeId) || mode?.status !== 'open') return notFound(el);
  const back = backTo(subjectId, place);
  if (mode.screen) return mode.screen(el, {subject, subjectId, unit: from, profileId: kid.profileId, back}); // 問題を出さないモード（記録も付けない）
  let unit = from.parts && (mode.all || mode.generated) ? await subject.getUnit('all') : from, only; // generated：問題を毎回作るモード（算数）。解き終わることがないので、教科が出すものを決める
  if (from.parts && !mode.all && !mode.generated) {
    const questions = (await subject.getQuestions(from)).filter(q => q.modeId === modeId);
    const rest = leftQuestions(questions, await attemptsOf(kid.profileId, subjectId), modeId, await lapOf(kid, subjectId, modeId, from));
    if (questions.length && !rest.left.length) return allDone(el, {kid, subjectId, modeId, mode, unit: from, back, min: rest.min, graded: questions.some(q => q.options || q.acceptedOrders)});
    unit = pickUnit(from.parts.map(u => ({unit: u, questions: questions.filter(q => q.unitId === u.unitId)})), rest) || from;
    only = new Set(rest.left.map(q => q.questionId));
  }
  const items = await subject.buildSession({subjectId, unit, from, modeId, profileId: kid.profileId, only});
  if (!items.length && mode.empty) {
    el.innerHTML = `<section class="card center"><h2>${esc(mode.empty.title)}</h2><p>${esc(mode.empty.text)}</p><button class="btn">${back.name}へ</button></section>`;
    el.querySelector('button').onclick = () => go(back.hash);
    return;
  }
  if (!items.length) return notFound(el);
  const session = await startSession({profileId: kid.profileId, subjectId, unitId: unit.unitId, modeId, contentVersion: unit.contentVersion});

  let index = 0, clean = null, alive = true, stampDay = '';
  // その日の1問目に答えたら、スタンプのお知らせを出す（漢字やほかの学習で、もうもらっていたら出さない）
  const stampToast = async () => {
    const today = localDate();
    if (stampDay === today) return;
    stampDay = today;
    if ((await allStamps(kid)).some(s => s.date === today && s.sessionId === session.sessionId)) toast('きょうのスタンプをゲット！', {up: true});
  };
  const memos = items.map(() => ({})); // 問題ごとの、やり直しても残しておくもの
  const saved = items.map(() => 0); // 問題ごとの、保存した回答の数（次の回答が何回目かになる）
  el.innerHTML = `<div class="play"><div class="phead"><button class="btn s" id="quit">やめる</button><div class="ptitle"><b>${esc(mode.title)}</b><small id="unit"></small></div><span id="pos"></span></div>
    <div class="bar" aria-hidden="true"><i></i></div><section class="card q" id="q"></section><section id="fb" aria-live="polite"></section><p class="center"><button class="link" id="prev" hidden>← 前のカード</button></p></div>`;
  const q = el.querySelector('#q'), fb = el.querySelector('#fb'), prev = el.querySelector('#prev');
  prev.onclick = () => { index--; show(); };
  const button = (label, fn, cls = '') => { const b = document.createElement('button'); b.className = `btn ${cls}`; b.textContent = label; b.onclick = () => { b.disabled = true; fn(); }; return b; };

  const show = () => {
    clean?.(); clean = null; stop();
    fb.className = ''; fb.replaceChildren(); q.inert = false;
    const item = items[index];
    el.querySelector('#unit').textContent = (unit.parts?.find(u => u.unitId === item.unitId) || unit).title;
    el.querySelector('#pos').textContent = `${index + 1} / ${items.length}`;
    el.querySelector('.bar i').style.width = `${index / items.length * 100}%`;
    prev.hidden = !mode.back || !index; prev.disabled = false;
    let done = false;
    // practice：正誤は見せるが、採点には入れない（音が出ないときの、読む練習など）
    const answer = (result, {hintUsed = false, practice = false} = {}) => {
      if (done || !alive) return;
      done = true; q.inert = true; prev.disabled = true; // 1回答えたら、次の画面まで押せない
      record(item, result, hintUsed, practice);
    };
    clean = subject.renderItem(q, item, {answer, memo: memos[index]}) || null;
  };
  const record = async (item, result, hintUsed, practice) => {
    try { await saveAttempt(session, {index, attemptNo: saved[index], item, result: practice ? 'practiced' : result, hintUsed}); saved[index]++; }
    catch (e) {
      if (!alive) return;
      fb.className = 'fb ng'; fb.innerHTML = `<b>${esc(saveError(e))}</b><p>この問題はまだ記録されていません。</p>`;
      fb.append(button('もう一度 保存する', () => record(item, result, hintUsed, practice)));
      return;
    }
    stampToast().catch(console.error); // お知らせが出せなくても、学習は続ける
    if (alive) feedback(item, result);
  };
  const nextButton = () => button(index + 1 < items.length ? 'つぎへ' : 'けっかを見る', next);
  const lang = item => item.lang ? ` lang="${item.lang}"` : '';
  // 答えと説明。音声のある問題は、ここでお手本を聞ける
  const explain = item => { if (subject.explainHTML) { fb.insertAdjacentHTML('beforeend', subject.explainHTML(item)); return; } fb.insertAdjacentHTML('beforeend', `<p class="ans"${lang(item)}>${esc(item.answerText)}</p><p>${esc(item.explanationJa)}</p>`); if (item.sayText) fb.append(listen(item.sayText)); };
  const feedback = (item, result) => {
    if (result === 'practiced' || result === 'skipped') return next();
    if (result === 'correct') {
      fb.className = 'fb ok'; fb.innerHTML = '<b class="pop">◯ 正解！</b>';
      explain(item); fb.append(nextButton());
    } else {
      fb.className = 'fb ng'; fb.innerHTML = `<b>もう一度 考えてみよう</b>${item.why || item.hint ? `<p>${esc(item.why || item.hint)}</p>` : ''}`;
      fb.append(button('もう一度', show), button('こたえを見る', () => {
        fb.innerHTML = '<b>こたえ</b>'; explain(item);
        const b = nextButton(); fb.append(b); b.focus({preventScroll: true});
      }, 's'));
    }
    fb.querySelector(':scope > .btn').focus({preventScroll: true});
    fb.scrollIntoView({block: 'nearest'});
  };
  const next = async () => {
    if (index + 1 < items.length) { index++; return show(); }
    try { await endSession(session.sessionId, 'done'); }
    catch (e) {
      if (!alive) return;
      fb.className = 'fb ng'; fb.innerHTML = `<b>${esc(saveError(e))}</b>`; fb.append(button('もう一度 保存する', next));
      return;
    }
    syncNow();
    if (alive) go(`#/result/${session.sessionId}${from.parts ? `/${place}` : ''}`, {replace: true, force: true});
  };
  setTimeout(() => { // 画面が出てから始める
    if (!alive) return;
    setGuard(async () => await dialog('<h2>とちゅうで やめる？</h2><p>こたえた問題の記録は のこるよ</p><button class="btn" data-close="yes">やめる</button><button class="btn s" data-close="">つづける</button>') === 'yes');
  });
  el.querySelector('#quit').onclick = () => go(back.hash);
  show();
  return () => { alive = false; clean?.(); endSession(session.sessionId, 'quit').then(syncNow).catch(console.error); };
}

// はんいの問題を全部解いたとき
function allDone(el, {kid, subjectId, modeId, mode, unit, back, min, graded}) {
  el.innerHTML = `<section class="card center"><h2>ぜんぶ といたよ！</h2><p>いまの はんいの「${esc(mode.title)}」は、ぜんぶ おわったよ。${graded ? 'まちがえた問題は、「復習」に出てくるよ。' : ''}</p>
    <div class="row"><button class="btn" id="lap">もう1周する</button><button class="btn s" id="more">はんいを ふやす</button><button class="btn s" id="menu">${back.name}へ</button></div></section>`;
  el.querySelector('#lap').onclick = async () => { try { await startLap(kid, subjectId, modeId, unit, min); } catch (e) { toast(saveError(e)); return; } render(); };
  el.querySelector('#more').onclick = () => go(`#/range/${subjectId}`);
  el.querySelector('#menu').onclick = () => go(back.hash);
}

// 結果は保存した記録から作るので、読み込み直しても数は増えない
// place：出すはんいから始めたときだけ付く（もどる先と、「もう一度」の始め方が変わる）
export async function resultScreen(el, sessionId, place) {
  const kid = current(), r = kid && await getSession(sessionId);
  if (!r || r.session.profileId !== kid.profileId) return go('#/', {replace: true}); // ほかの子の結果は見せない
  const {session: s, attempts} = r, t = tally(attempts), start = isWhole(place) ? place : s.unitId, back = backTo(s.subjectId, start);
  const [subject, all] = await Promise.all([loadSubject(s.subjectId), allStamps(kid)]);
  const {friends, order} = await nakama(kid, sessionId), joined = friends.filter(c => order.some(x => x.id === c.id && x.by === sessionId)); // この学習でふえた仲間
  const unit = await subject?.getUnit(s.unitId);
  const questions = unit ? await subject.getQuestions(unit).catch(e => { console.error(e); return []; }) : []; // 読めなくても点数は出す
  // 問題ごとに、採点は最初の答え、練習は最後の答えで分ける
  const good = [], again = [], seen = [], more = [];
  for (const id of new Set([...attempts].sort((a, b) => a.occurredAt < b.occurredAt ? -1 : 1).map(a => a.questionId))) {
    const q = questions.find(x => x.questionId === id) || subject?.restore?.(id, questions), mine = attempts.filter(a => a.questionId === id).sort((a, b) => a.occurredAt < b.occurredAt ? -1 : 1), g = mine.find(isGraded);
    const name = q && (q.labelHTML || esc(q.label || q.answerText || q.prompt)) + (q.modeId === s.modeId ? '' : `・${esc(subject.modes[q.modeId]?.title)}`); // 復習では、どのモードの問題かも出す
    if (q) (g ? (g.result === 'correct' && !g.hintUsed ? good : again) : (mine.at(-1).result === 'practiced' ? seen : more)).push(name);
  }
  const {practiced = '練習した', skipped = 'もう一度 見たい'} = subject?.modes[s.modeId]?.labels || {};
  const list = (title, xs) => xs.length ? `<h3>${title}</h3><ul class="words">${xs.map(x => `<li>${x}</li>`).join('')}</ul>` : '';
  const from = unit && isWhole(start) ? await (start === 'range' ? rangeUnit(subject, s.subjectId, kid) : subject.getUnit(start)) : null; // 「つづき」を押したときに出すはんい
  const note = unit && (subject.resultNote ? await subject.resultNote({session: s, unit: await rangeUnit(subject, s.subjectId, kid), from, profileId: kid.profileId}).catch(e => { console.error(e); })
    : await unitDone(kid, subject, s, from).catch(e => { console.error(e); })) || null; // 教科が足すもの（算数の「1周」）。なければ、単元が終わったことと、つぎの単元
  el.innerHTML = `<section class="card center"><h2>おつかれさま！</h2>${unit ? `<p class="note">${unit.parts ? '' : `${esc(unit.title)}・`}${esc(subject.modes[s.modeId]?.title)}</p>` : ''}
    ${t.answered ? `<p class="score"><b>${t.correct}</b> / ${t.answered}</p><p>はじめの答えで 正解した数だよ</p>${t.hinted ? `<p>ヒントを使った問題 ${t.hinted}</p>` : ''}` : ''}
    ${t.practiced ? `<p class="score"><b>${t.practiced}</b></p><p>${practiced}数</p>` : ''}
    ${note?.html || ''}${s.status === 'done' ? sheet(all, s.sessionId) : ''}${joined.map(c => `<div class="joined">${face(c)}<p><b>なかまが ふえたよ！ <span>${c.name}</span></b><br>「${c.say}」</p></div>`).join('')}
    ${list('できた', good)}${list('もう一度 やってみよう', again)}${list(practiced, seen)}${list(skipped, more)}
    <div class="row"><button class="btn" data-go="#/play/${s.subjectId}/${start}/${s.modeId}">${note?.next || (start === 'range' && !subject?.modes[s.modeId]?.all ? 'つづきを やる' : 'もう一度')}</button><button class="btn s" data-go="${back.hash}">${back.name}へ</button><button class="btn s" data-go="#/">ホーム</button></div></section>`;
  el.querySelector('.row').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
}
// はんいの中の1つの単元を解き終わったとき：終わったことと、「つづき」で出るつぎの単元の名前を出す（出す単元の決め方は playScreen と同じ）
async function unitDone(kid, subject, s, from) {
  const mode = subject.modes[s.modeId];
  if (!from?.parts || s.status !== 'done' || mode.all || mode.generated) return null;
  const questions = (await subject.getQuestions(from)).filter(q => q.modeId === s.modeId);
  const rest = leftQuestions(questions, await attemptsOf(kid.profileId, s.subjectId), s.modeId, await lapOf(kid, s.subjectId, s.modeId, from));
  const next = pickUnit(from.parts.map(u => ({unit: u, questions: questions.filter(q => q.unitId === u.unitId)})), rest), done = from.parts.find(u => u.unitId === s.unitId);
  if (!done || !next || next.unitId === s.unitId || rest.left.some(q => q.unitId === s.unitId)) return null;
  return {html: `<div class="lap"><p><b>「${esc(done.title)}」の ${esc(mode.title)}</b></p><p>ぜんぶ といたよ！</p></div>`, next: `つぎの「${esc(next.title)}」へ`};
}
// スタンプの台紙（10こで1枚）。この学習でもらったときだけ出し、最後の1つが動く。もうもらっていた日は、文だけにする
function sheet(all, sessionId) {
  const got = all.at(-1)?.sessionId === sessionId, n = all.length ? (all.length - 1) % 10 + 1 : 0;
  if (!got) return `<div class="sheet"><p>きょうのスタンプは もうもらったよ（ぜんぶで ${all.length}こ）</p></div>`;
  return `<div class="sheet"><p><b>スタンプ +1</b>（ぜんぶで ${all.length}こ）</p>
    <div aria-hidden="true">${Array.from({length: 10}, (_, i) => `<i class="${i < n ? 'on' : ''}${got && i === n - 1 ? ' pop' : ''}">${i < n ? '★' : ''}</i>`).join('')}</div></div>`;
}
