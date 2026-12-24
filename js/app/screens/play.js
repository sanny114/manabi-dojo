// 学習の進行（出題 → 回答の保存 → 正誤の表示 → つぎへ）と結果。どの教科も同じ画面を使う
import {esc} from '../../core/util.js';
import {current} from '../../core/profiles.js';
import {startSession, endSession, saveAttempt, getSession, tally} from '../../core/records.js';
import {stop} from '../../core/speech.js';
import {loadSubject} from '../../subjects/index.js';
import {go, setGuard} from '../router.js';
import {dialog, saveError} from '../ui.js';
import {notFound} from './subject.js';

export async function playScreen(el, subjectId, unitId, modeId) {
  const kid = current(), subject = kid && await loadSubject(subjectId);
  if (!kid) return go('#/', {replace: true});
  const unit = subject && await subject.getUnit(unitId), mode = subject?.modes[modeId];
  if (!unit || unit.status !== 'open' || !unit.modeIds.includes(modeId) || mode?.status !== 'open') return notFound(el);
  const items = await subject.buildSession({unit, modeId, profileId: kid.profileId});
  if (!items.length) return notFound(el);
  const session = await startSession({profileId: kid.profileId, subjectId, unitId, modeId, contentVersion: unit.contentVersion});

  let index = 0, attemptNo = 0, clean = null, alive = true;
  el.innerHTML = `<div class="play"><div class="phead"><button class="btn s" id="quit">やめる</button><b>${esc(mode.title)}</b><span id="pos"></span></div>
    <div class="bar" aria-hidden="true"><i></i></div><section class="card q" id="q"></section><section id="fb" aria-live="polite"></section></div>`;
  const q = el.querySelector('#q'), fb = el.querySelector('#fb');
  const button = (label, fn, cls = '') => { const b = document.createElement('button'); b.className = `btn ${cls}`; b.textContent = label; b.onclick = () => { b.disabled = true; fn(); }; return b; };

  const show = () => {
    clean?.(); clean = null; stop();
    fb.replaceChildren(); q.inert = false;
    const item = items[index];
    el.querySelector('#pos').textContent = `${index + 1} / ${items.length}`;
    el.querySelector('.bar i').style.width = `${index / items.length * 100}%`;
    let done = false;
    const answer = (result, {hintUsed = false} = {}) => {
      if (done || !alive) return;
      done = true; q.inert = true; // 1回答えたら、次の画面まで押せない
      record(item, result, hintUsed);
    };
    clean = subject.renderItem(q, item, {answer}) || null;
  };
  const record = async (item, result, hintUsed) => {
    try { await saveAttempt(session, {index, attemptNo, item, result, hintUsed}); }
    catch (e) {
      if (!alive) return;
      fb.className = 'fb ng'; fb.innerHTML = `<b>${esc(saveError(e))}</b><p>この問題はまだ記録されていません。</p>`;
      fb.append(button('もう一度 保存する', () => record(item, result, hintUsed)));
      return;
    }
    if (alive) feedback(item, result);
  };
  const feedback = (item, result) => {
    if (result === 'practiced' || result === 'skipped') return next();
    if (result === 'correct') {
      fb.className = 'fb ok'; fb.innerHTML = `<b>◯ 正解！</b><p>${esc(item.explanationJa)}</p>`;
      fb.append(button(index + 1 < items.length ? 'つぎへ' : 'けっかを見る', next));
    } else {
      fb.className = 'fb ng'; fb.innerHTML = '<b>もう一度 考えてみよう</b>';
      fb.append(button('もう一度', () => { attemptNo++; show(); }), button('こたえを見る', () => {
        fb.innerHTML = `<b>こたえ：${esc(item.answerText)}</b><p>${esc(item.explanationJa)}</p>`;
        fb.append(button(index + 1 < items.length ? 'つぎへ' : 'けっかを見る', next));
      }, 's'));
    }
    fb.querySelector('button').focus({preventScroll: true});
    fb.scrollIntoView({block: 'nearest'});
  };
  const next = async () => {
    index++; attemptNo = 0;
    if (index < items.length) return show();
    try { await endSession(session.sessionId, 'done'); } catch (e) { console.error(e); }
    if (alive) go(`#/result/${session.sessionId}`, {replace: true, force: true});
  };
  setTimeout(() => { // 画面が出てから始める
    if (!alive) return;
    setGuard(async () => await dialog('<h2>とちゅうで やめる？</h2><p>こたえた問題の記録は のこるよ</p><button class="btn" data-close="yes">やめる</button><button class="btn s" data-close="">つづける</button>') === 'yes');
  });
  el.querySelector('#quit').onclick = () => go(`#/u/${subjectId}/${unitId}`);
  show();
  return () => { alive = false; clean?.(); endSession(session.sessionId, 'quit').catch(console.error); };
}

// 結果は保存した記録から作るので、読み込み直しても数は増えない
export async function resultScreen(el, sessionId) {
  const kid = current(), r = kid && await getSession(sessionId);
  if (!r || r.session.profileId !== kid.profileId) return go('#/', {replace: true}); // ほかの子の結果は見せない
  const {session: s, attempts} = r, t = tally(attempts), base = `${s.subjectId}/${s.unitId}`;
  el.innerHTML = `<section class="card center"><h2>おつかれさま！</h2>
    ${t.answered ? `<p class="score"><b>${t.correct}</b> / ${t.answered}</p><p>はじめの答えで 正解した数だよ</p>${t.hinted ? `<p>ヒントを使った問題 ${t.hinted}</p>` : ''}` : ''}
    ${t.practiced ? `<p class="score"><b>${t.practiced}</b></p><p>練習した数</p>` : ''}
    <div class="row"><button class="btn" data-go="#/play/${base}/${s.modeId}">もう一度</button><button class="btn s" data-go="#/u/${base}">単元へ</button><button class="btn s" data-go="#/">ホーム</button></div></section>`;
  el.querySelector('.row').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
}
