// 保護者メニューの「端末どうしで記録をそろえる」（しくみは js/core/cloud.js）
import {esc} from '../../core/util.js';
import {profiles} from '../../core/profiles.js';
import {loggedIn, cloudLinks, isOn, status, onSync, syncNow, checkLinks, startCloud, unsent} from '../../core/cloud.js';
import {dialog, toast, busy, saveError} from '../ui.js';
import {openExport} from './backup-ui.js';

const PHASE = {
  syncing: 'そろえています…',
  offline: 'インターネットにつながっていません。つながったら、自動でそろえます',
  login: 'ログインが切れています。「漢字の設定」で、もう一度ログインしてください',
  error: 'うまくそろえられませんでした。あとで自動でやり直します',
};
let box = null;
onSync(() => { if (box?.isConnected) draw(); });

export function drawShare(el) { box = el; return draw(); }
let seq = 0;
async function draw() {
  const my = ++seq, el = box, links = await cloudLinks(), linked = profiles().filter(p => p.kanjiKidId), on = linked.filter(p => isOn(p, links)), wait = linked.filter(p => !isOn(p, links));
  const rest = on.length ? await unsent(on, links) : 0, st = status();
  if (my !== seq || el !== box) return;
  const ready = loggedIn() && linked.length;
  el.innerHTML = `<p>スマホとiPadなど、何台かで使うときに、英語などの記録を同じにします。漢字と同じ保護者のアカウントを使います。</p>
    ${ready || on.length ? '' : '<p>先に、上の「漢字の設定をひらく」で、ログインと子どもの対応づけをしてください。</p>'}
    ${on.length ? `<p>そろえている子：<b>${on.map(p => esc(p.displayName)).join('・')}</b></p><p class="state" role="status" id="shareState">${PHASE[st.phase] || (st.at ? `そろえた時刻：${esc(new Date(st.at).toLocaleString('ja-JP'))}` : '')}${rest ? `（まだ送っていない回答 ${rest}件）` : ''}</p>` : ''}
    <div class="row">${on.length ? '<button class="btn s" id="shareNow">いま そろえる</button>' : ''}${ready && wait.length ? `<button class="btn" id="shareStart">${wait.map(p => `「${esc(p.displayName)}」`).join('')}の記録をそろえる…</button>` : ''}</div>`;
  const now = el.querySelector('#shareNow'), start = el.querySelector('#shareStart');
  if (now) now.onclick = () => busy(now, syncNow);
  if (start) start.onclick = () => busy(start, () => begin(wait));
}

// 始める前に、記録をファイルに残し、組み合わせを見て確かめてもらう（まちがえて混ざると、アプリからは元に戻せないため）
async function begin(list) {
  let rows;
  try { rows = await checkLinks(list); }
  catch (e) { console.warn(e); await dialog('<h2>アカウントを確かめられませんでした</h2><p>インターネットにつながっているか、「漢字の設定」でログインしているかを確かめてください。記録は変わっていません。</p><button class="btn" data-close="">とじる</button>'); return; }
  const good = rows.filter(r => r.kid);
  const ok = await dialog(`<h2>この組み合わせで よいですか？</h2>
    <ul class="plain">${rows.map(r => `<li>まなび道場の「<b>${esc(r.profile.displayName)}</b>」 → ${r.kid ? `かんじ道場の「<b>${esc(r.kid.name)}</b>」<br>この端末の回答 ${r.here}件・アカウントの回答 ${r.there}件` : '<span class="ng">このアカウントにいません。「漢字の設定」で対応づけをやり直してください</span>'}</li>`).join('')}</ul>
    ${good.length ? `<p>両方の回答を足し合わせます。同じ記録は二重に入りません。</p>
    <p class="ng">組み合わせをまちがえると、2人の記録が混ざり、アプリからは元に戻せません。</p>
    <button class="btn" id="shBk">1. いまの記録をファイルに書き出す</button><button class="btn" id="shOk" disabled>2. この組み合わせで はじめる</button>` : ''}<button class="btn s" data-close="">やめる</button>`,
  d => {
    const bk = d.querySelector('#shBk'), go = d.querySelector('#shOk');
    if (!bk) return;
    bk.onclick = () => busy(bk, async () => { if (await openExport()) go.disabled = false; });
    go.onclick = () => d.close('ok');
  });
  if (ok !== 'ok') return;
  try { await startCloud(good.map(r => r.profile)); } catch (e) { toast(saveError(e)); return; }
  if (status().phase === 'idle') toast('記録をそろえました');
}
