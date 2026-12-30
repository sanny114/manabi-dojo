// 保護者メニュー：子ども・記録・音声の試聴・アプリの更新
import {esc} from '../../core/util.js';
import {profiles, current, updateProfile, removeProfile, NAME_MAX} from '../../core/profiles.js';
import {summary} from '../../core/records.js';
import {getMeta, setMeta} from '../../core/db.js';
import * as speech from '../../core/speech.js';
import {VERSION} from '../../version.js';
import {go, render} from '../router.js';
import {dialog, toast, busy, saveError} from '../ui.js';
import {gradeOptions, kidForm, wireKidForm, drawWho} from './profiles.js';
import {openExport, openImport, isStandalone} from './backup-ui.js';
import {drawShare} from './share-ui.js';
import {cloudLinks, isOn} from '../../core/cloud.js';

const HOLD = 2000;
let unlocked = false;

// 子どもがうっかり入らないための入口（鍵ではない）
function gate(el) {
  el.innerHTML = `<section class="card center"><h2>保護者メニュー</h2><p>おうちの人は、下のボタンを2秒おしつづけてください</p><button class="btn hold" id="hold">おしつづける</button><p><button class="link" id="back">ホームへもどる</button></p></section>`;
  const b = el.querySelector('#hold');
  let t = null;
  const down = e => { if (e.type === 'keydown' && ![' ', 'Enter'].includes(e.key)) return; if (e.type === 'keydown') e.preventDefault(); if (t) return; b.classList.add('on'); t = setTimeout(() => { unlocked = true; render(); }, HOLD); };
  const up = () => { clearTimeout(t); t = null; b.classList.remove('on'); };
  b.addEventListener('pointerdown', down); b.addEventListener('keydown', down);
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) b.addEventListener(ev, up);
  b.addEventListener('contextmenu', e => e.preventDefault());
  el.querySelector('#back').onclick = () => go('#/');
  return up;
}

// 保護者メニューの中の画面。入口を通るまでは出さず、保護者メニューから出たら、また閉じる
export const parentOnly = screen => async el => {
  if (!unlocked) return gate(el);
  await screen(el);
  return () => { if (!location.hash.startsWith('#/parent')) unlocked = false; };
};
export const openKanjiSet = () => { try { sessionStorage.setItem('manabi-kanji-parent', '1'); } catch (e) {} location.href = 'kanji/#parent'; };

export const parentScreen = parentOnly(async el => {
  const kids = profiles();
  const [sums, last, showTest, showKanji, persisted] = await Promise.all([
    Promise.all(kids.map(k => summary(k.profileId))), getMeta('lastExportAt'), getMeta('showTest'), getMeta('showKanji'), navigator.storage?.persisted?.().catch(() => false)]);
  el.innerHTML = `<nav><button class="btn s" id="back">← ホーム</button></nav><h2>保護者メニュー</h2>
  <section class="card"><h3>おうちの人のページ</h3><p>毎日のスタンプと、どの教科をやったかを、子どもごとに見られます。</p><button class="btn" id="family">ひらく</button></section>
  <section class="card"><h3>子ども</h3>
    ${kids.map((k, i) => `<form class="kidform row1" data-id="${esc(k.profileId)}" style="--kc:${k.color}"><label>名前<input name="name" value="${esc(k.displayName)}" maxlength="${NAME_MAX}" autocomplete="off" required></label><label>学年<select name="grade">${gradeOptions(k.grade)}</select></label><button class="btn s">変更を保存</button><button type="button" class="link ng" data-del>記録ごと消す</button>
      <p class="note">べんきょうした日 ${sums[i].days}日・こたえた問題 ${sums[i].answered}問（正解 ${sums[i].correct}）・練習 ${sums[i].practiced}回</p><p class="msg ng" role="alert"></p></form>`).join('')}
    <h3>子どもを追加</h3><div id="add">${kidForm('追加')}</div></section>
  <section class="card"><h3>記録の書き出し・読み込み</h3>
    <p>英語などの記録は、この端末の中にあります。端末の故障やアイコンの削除にそなえて、ときどき書き出してください（漢字の記録は保護者のアカウントにあり、このファイルには入りません）。</p>
    <p>最後に書き出した日：<b id="lastExport">${last ? esc(new Date(last).toLocaleString('ja-JP')) : 'まだありません'}</b></p>
    <div class="row"><button class="btn" id="exp">書き出す</button><button class="btn s" id="imp">読み込む</button></div></section>
  <section class="card"><h3>漢字</h3>
    <p>漢字は、かんじ道場と同じ記録（保護者のアカウント）を使います。ログインと、子どもの対応づけは「漢字の設定」で行います。</p>
    <label class="check"><input type="checkbox" id="showKanji" ${showKanji !== false ? 'checked' : ''}> 漢字を、まなび道場で使う（この端末だけ。外すと、かんじ道場のアイコンで遊ぶ形にもどります）</label>
    <div class="row"><button class="btn s" id="kanjiSet">漢字の設定をひらく</button></div></section>
  <section class="card"><h3>端末どうしで記録をそろえる</h3><div id="share"></div></section>
  <section class="card" id="voice"><h3>お手本の音声をためす</h3><div></div></section>
  <section class="card"><h3>アプリ</h3>
    <ul class="plain"><li>版：<b id="ver">${VERSION}</b></li><li>開き方：<b id="mode">${isStandalone() ? 'ホーム画面のアイコン' : 'ブラウザ'}</b></li><li>記録の保護：<b>${persisted ? '有効（自動では消されません）' : '確認できません（書き出しをおすすめします）'}</b></li></ul>
    <div class="row"><button class="btn s" id="update">最新にする</button></div>
    <label class="check"><input type="checkbox" id="showTest" ${showTest ? 'checked' : ''}> 動作をたしかめる「おためし」の教科を、ホームに出す</label></section>`;
  el.querySelector('#back').onclick = () => go('#/');
  wireKidForm(el.querySelector('#add form'), () => { toast('追加しました'); render(); });
  for (const f of el.querySelectorAll('form[data-id]')) {
    f.addEventListener('submit', e => {
      e.preventDefault();
      busy(f.querySelector('.btn'), async () => {
        try { await updateProfile(f.dataset.id, {name: f.elements.name.value, grade: Number(f.elements.grade.value)}); }
        catch (err) { f.querySelector('.msg').textContent = err instanceof DOMException ? saveError(err) : err.message; return; }
        drawWho(); toast('保存しました'); render();
      });
    });
    f.querySelector('[data-del]').onclick = async () => {
      const k = kids.find(x => x.profileId === f.dataset.id);
      const shared = isOn(k, await cloudLinks());
      if (await dialog(`<h2>「${esc(k.displayName)}」を消しますか？</h2><p>この子の学習記録も、${shared ? 'この端末から' : ''}すべて消えます。${shared ? '保護者のアカウントに送った分と、ほかの端末の記録は消えません。' : '書き出したファイルがなければ、もとにもどせません。'}</p><button class="btn y" data-close="yes">消す</button><button class="btn s" data-close="">やめる</button>`) !== 'yes') return;
      try { await removeProfile(k.profileId); } catch (e) { f.querySelector('.msg').textContent = saveError(e); return; }
      drawWho(); toast('消しました'); current() ? render() : go('#/');
    };
  }
  el.querySelector('#exp').onclick = async e => { if (await busy(e.target, openExport)) render(); };
  el.querySelector('#imp').onclick = async () => { if (await openImport()) { drawWho(); render(); } };
  el.querySelector('#showTest').onchange = async e => { try { await setMeta('showTest', e.target.checked); } catch (err) { toast(saveError(err)); } };
  el.querySelector('#showKanji').onchange = async e => { try { await setMeta('showKanji', e.target.checked); } catch (err) { toast(saveError(err)); } };
  el.querySelector('#family').onclick = () => go('#/parent/family');
  el.querySelector('#kanjiSet').onclick = openKanjiSet;
  el.querySelector('#update').onclick = e => busy(e.target, updateApp);
  drawShare(el.querySelector('#share')).catch(console.error);
  drawVoice(el.querySelector('#voice > div'));
});

const TRY = ['apple', 'banana', 'soccer', 'I like soccer.', 'What would you like?'];
async function drawVoice(el) {
  if (!speech.available()) { el.innerHTML = '<p>この端末では、読み上げが使えません。</p>'; return; }
  await speech.waitVoices();
  const draw = () => {
    const vs = speech.englishVoices(), v = speech.pickVoice();
    el.innerHTML = `${vs.length ? `<label>声<select id="vs">${vs.map(x => `<option value="${esc(x.voiceURI)}" ${x === v ? 'selected' : ''}>${esc(x.name)}（${esc(x.lang)}）</option>`).join('')}</select></label>` : '<p>英語の声が見つかりません。端末の標準の声で読み上げます。</p>'}
      <ul class="voices">${TRY.map((t, i) => `<li><span lang="en">${esc(t)}</span><button class="btn s" data-i="${i}">聞く</button><button class="btn s" data-i="${i}" data-slow>ゆっくり</button></li>`).join('')}</ul><button class="btn s" id="vstop">止める</button><p class="msg" role="status"></p>`;
    el.querySelector('#vs')?.addEventListener('change', async e => { speech.useVoice(e.target.value); try { await setMeta('voiceURI', e.target.value); } catch (err) { toast(saveError(err)); } });
    el.querySelector('#vstop').onclick = speech.stop;
  };
  draw();
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    const msg = el.querySelector('.msg'); msg.textContent = '再生中…';
    const r = await speech.say(TRY[b.dataset.i], {slow: 'slow' in b.dataset});
    if (r !== 'stopped') msg.textContent = r === 'ended' ? '最後まで再生しました（聞こえないときは、音量と消音モードを確かめてください）' : '再生できませんでした';
    else if (msg.textContent === '再生中…') msg.textContent = '止めました';
  });
}

// 使っているファイルを全部取り直してから、開き直す（アイコンから開くと、再読み込みのボタンがないため）
async function updateApp() {
  let latest;
  try { latest = (await (await fetch('js/version.js', {cache: 'no-store'})).text()).match(/VERSION = '([^']+)'/)[1]; }
  catch (e) { toast('インターネットにつながっているか確かめてください'); return; }
  try {
    const mine = performance.getEntriesByType('resource').map(x => x.name.split('#')[0]).filter(u => u.startsWith(new URL('./', location.href).href));
    const page = location.href.split('#')[0];
    const rs = await Promise.all([...new Set([page, ...mine])].map(u => fetch(u, {cache: 'reload'})));
    if (rs.some(r => !r.ok && r.status !== 404)) throw new Error('取得できないファイルがあります');
  } catch (e) { console.error(e); toast('最新にできませんでした。もう一度ためしてください'); return; }
  try { sessionStorage.setItem('manabi-dojo-updated', latest); } catch (e) {}
  location.reload();
}
