// だれが使うかを選ぶ・切り替える・はじめての登録
import {esc} from '../../core/util.js';
import {profiles, current, setCurrent, addProfile, NAME_MAX} from '../../core/profiles.js';
import {dialog, busy, saveError} from '../ui.js';
import {go, render} from '../router.js';
import {openImport} from './backup-ui.js';

export function drawWho() {
  const b = document.querySelector('#whoBtn'), p = current();
  b.hidden = !p;
  if (p) { b.innerHTML = `<i style="--kc:${p.color}"></i><span>${esc(p.displayName)}</span><small><span>きりかえ</span>▾</small>`; b.setAttribute('aria-label', `いまは${p.displayName}。きりかえる`); }
}
const kidButtons = () => `<div class="kids">${profiles().map(p => `<button data-kid="${esc(p.profileId)}" class="${current()?.profileId === p.profileId ? 'on' : ''}" style="--kc:${p.color}"><b>${esc(p.displayName)}</b><small>${p.grade}年生</small></button>`).join('')}</div>`;

// ヘッダーの切り替えボタン。学習の途中なら、router の確認を先に通す
export async function switchKid() {
  const id = await dialog(`<h2>だれに かわる？</h2>${kidButtons()}<button class="btn s" data-close="">やめる</button>`,
    d => d.querySelector('.kids').addEventListener('click', e => { const b = e.target.closest('[data-kid]'); if (b) d.close(b.dataset.kid); }));
  if (!id || id === current()?.profileId) return;
  // 前の子の画面を片付けてから、新しい子に切り替える
  if (!(await go('#/who'))) return;
  setCurrent(id); drawWho();
  await go('#/', {replace: true});
}

export const gradeOptions = g => [1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${n === g ? 'selected' : ''}>${n}年生</option>`).join('');
export const kidForm = label => `<form class="kidform"><label>名前<input name="name" placeholder="ニックネーム" maxlength="${NAME_MAX}" autocomplete="off" required></label><label>学年<select name="grade">${gradeOptions(5)}</select></label><button class="btn">${label}</button><p class="msg ng" role="alert"></p></form>`;
export function wireKidForm(form, done) {
  form.addEventListener('submit', e => {
    e.preventDefault();
    const msg = form.querySelector('.msg'); msg.textContent = '';
    busy(form.querySelector('button'), async () => {
      try { await addProfile(form.elements.name.value, Number(form.elements.grade.value)); }
      catch (err) { msg.textContent = err instanceof DOMException ? saveError(err) : err.message; return; }
      navigator.storage?.persist?.().catch(() => {}); // 端末に「この記録は消さないで」とお願いする
      form.reset(); done();
    });
  });
}

// だれが使うか聞く画面。だれも登録されていなければ、登録の画面になる
export async function whoScreen(el) {
  drawWho();
  if (!profiles().length) return setup(el);
  el.innerHTML = `<section class="card center"><h2>きょうは だれがやる？</h2>${kidButtons()}</section>`;
  el.querySelector('.kids').addEventListener('click', e => {
    const b = e.target.closest('[data-kid]');
    if (b) { setCurrent(b.dataset.kid); drawWho(); go('#/', {replace: true}); }
  });
}
function setup(el) {
  let added = 0;
  el.innerHTML = `<section class="card"><h2>はじめに、つかう人を登録しよう</h2>
    <p>名前と記録は、この端末の中だけに保存されます。あとから「保護者メニュー」で変えたり、増やしたりできます。</p>
    ${kidForm('追加')}<ul class="kidlist"></ul>
    <button class="btn y" id="start" hidden>はじめる</button>
    <p><button class="link" id="restore">書き出したファイルから記録をもどす</button></p></section>`;
  wireKidForm(el.querySelector('form'), () => {
    el.querySelector('.kidlist').innerHTML = profiles().map(p => `<li style="--kc:${p.color}"><i></i>${esc(p.displayName)}（${p.grade}年生）</li>`).join('');
    el.querySelector('#start').hidden = false; added++;
  });
  el.querySelector('#start').onclick = () => added && render();
  el.querySelector('#restore').onclick = async () => { if (await openImport()) render(); };
}
