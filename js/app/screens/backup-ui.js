// 記録の書き出し・読み込みの画面
import {esc, localDate} from '../../core/util.js';
import {setMeta} from '../../core/db.js';
import {buildBackup, parseBackup, previewImport, importBackup} from '../../core/backup.js';
import {loadProfiles} from '../../core/profiles.js';
import {dialog, toast, busy, saveError} from '../ui.js';

export const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

// ファイルを作ってから「保存する」を押してもらう（押した直後でないと、共有メニューを開けないため）
export async function openExport() {
  let file, n;
  try {
    const b = await buildBackup();
    n = `${b.profiles.length}人・回答${b.attempts.length}件`;
    // 先頭の目印（BOM）がないと、iPad・iPhoneの「ファイル」で開いたときに日本語が文字化けする
    const text = '\uFEFF' + JSON.stringify(b), name = `manabi-dojo_${localDate()}`;
    const files = [new File([text], `${name}.json`, {type: 'application/json'}), new File([text], `${name}.txt`, {type: 'text/plain'})];
    file = {share: files.find(f => navigator.canShare?.({files: [f]})), save: files[0]};
  } catch (e) { console.error(e); await dialog('<h2>書き出せませんでした</h2><p>記録を読み取れませんでした。</p><button class="btn" data-close="">とじる</button>'); return false; }
  const r = await dialog(`<h2>書き出しの準備ができました</h2><p>${n}</p>
    <p>${file.share ? '「保存する」を押して、出てきたメニューから「“ファイル”に保存」を選んでください。' : '「保存する」を押すと、ダウンロードフォルダに保存します。'}</p>
    <p class="note">子どもの名前と学習の記録が入っています。人に送らないように気をつけてください。</p>
    <button class="btn" id="saveFile">保存する</button><button class="btn s" data-close="">やめる</button><p class="msg ng" role="alert"></p>`,
  d => {
    const btn = d.querySelector('#saveFile'), msg = d.querySelector('.msg');
    btn.onclick = () => busy(btn, async () => {
      try {
        if (file.share) await navigator.share({files: [file.share]});
        else if (isStandalone() && navigator.standalone) throw new Error('no share'); // iPad・iPhoneのアイコンからは、ふつうのダウンロードが動かないことがある
        else {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(file.save); a.download = file.save.name; a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        }
        d.close('done');
      } catch (e) { if (e.name !== 'AbortError') { console.error(e); msg.textContent = 'この端末では保存できませんでした'; } }
    });
  });
  if (r !== 'done') return false;
  try { await setMeta('lastExportAt', new Date().toISOString()); } catch (e) { console.error(e); }
  toast('書き出しました。ファイルがあるか確かめてね');
  return true;
}

export async function openImport() {
  const file = await new Promise(res => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = '.json,.txt,application/json,text/plain'; i.id = 'importFile'; i.hidden = true;
    i.onchange = () => { res(i.files[0] || null); i.remove(); };
    i.oncancel = () => { res(null); i.remove(); };
    document.body.append(i); i.click();
  });
  if (!file) return false;
  let data, list;
  try { data = parseBackup(await file.text()); list = await previewImport(data); }
  catch (e) { await dialog(`<h2>読み込めませんでした</h2><p>${esc(e instanceof DOMException ? 'ファイルか記録を開けませんでした' : e.message)}</p><p>いまの記録は変わっていません。</p><button class="btn" data-close="">とじる</button>`); return false; }
  const when = data.exportedAt ? new Date(data.exportedAt).toLocaleString('ja-JP') : '不明';
  const ok = await dialog(`<h2>この記録を読み込みますか？</h2><p>書き出した日時：${esc(when)}</p>
    <ul class="plain">${list.map(x => `<li><b>${esc(x.name)}</b>：回答 ${x.total}件（新しく入る ${x.added}件）${x.exists ? '' : '・この端末に追加'}${x.sameNameOther ? '<br><span class="ng">この端末に同じ名前の別の子がいます。2人にわかれて表示されます</span>' : ''}</li>`).join('') || '<li>子どもの記録が入っていません</li>'}</ul>
    <p class="note">いまの記録に足します。同じ記録は二重に入りません。</p>
    ${list.length ? '<button class="btn" data-close="ok">読み込む</button>' : ''}<button class="btn s" data-close="">やめる</button>`);
  if (ok !== 'ok') return false;
  try { await importBackup(data); await loadProfiles(); }
  catch (e) { await dialog(`<h2>読み込めませんでした</h2><p>${esc(saveError(e))}。いまの記録は変わっていません。</p><button class="btn" data-close="">とじる</button>`); return false; }
  toast('読み込みました');
  return true;
}
