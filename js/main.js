import {loadProfiles, current} from './core/profiles.js';
import {getMeta} from './core/db.js';
import {useVoice} from './core/speech.js';
import {syncAuto, onSync} from './core/cloud.js';
import {VERSION} from './version.js';
import {route, startRouter, go, render} from './app/router.js';
import {toast} from './app/ui.js';
import {homeScreen} from './app/screens/home.js';
import {whoScreen, switchKid, drawWho} from './app/screens/profiles.js';
import {subjectScreen, rangeScreen, unitsScreen, unitScreen} from './app/screens/subject.js';
import {nakamaScreen} from './app/screens/nakama.js';
import {stampsScreen} from './app/screens/stamps.js';
import {playScreen, resultScreen} from './app/screens/play.js';
import {parentScreen, parentOnly} from './app/screens/parent.js';
import {familyScreen} from './app/screens/family.js';

route('/', homeScreen);
route('/who', whoScreen);
route('/s/:subject/:grade', subjectScreen);
route('/range/:subject', rangeScreen);
route('/units/:subject/:grade', unitsScreen);
route('/u/:subject/:unit', unitScreen);
route('/play/:subject/:unit/:mode', playScreen);
route('/result/:session', resultScreen);
route('/result/:session/:place', resultScreen);
route('/nakama', nakamaScreen);
route('/stamps', stampsScreen);
route('/parent', parentScreen);
route('/parent/family', parentOnly(familyScreen));

const view = document.querySelector('#view');
document.querySelector('#homeBtn').onclick = () => go('#/');
document.querySelector('#whoBtn').onclick = switchKid;
// 漢字のページから画面の横スワイプなどでもどると、前のホームがそのまま出ることがあるので、数を作り直す
const atHome = () => ['', '#/'].includes(location.hash);
window.addEventListener('pageshow', e => { if (e.persisted && atHome()) render(); });
// 端末どうしで記録をそろえる（始めた子だけ）。ほかの端末の分が入ったら、ホームの数を作り直す
onSync((state, added) => { if (added && atHome() && current() && !document.querySelector('dialog')) render(); });
window.addEventListener('online', syncAuto);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncAuto(); });

try {
  await loadProfiles();
  drawWho(); // ホーム以外の画面を読み込み直したときも、「きりかえ」を出す
  useVoice(await getMeta('voiceURI'));
  await startRouter(view);
  syncAuto();
  const done = sessionStorage.getItem('manabi-dojo-updated');
  if (done) { sessionStorage.removeItem('manabi-dojo-updated'); toast(done === VERSION ? `最新の版（${VERSION}）です` : '最新にできませんでした。少し待ってからもう一度ためしてください'); }
} catch (e) {
  console.error(e);
  view.innerHTML = '<section class="card"><h2>記録の保存場所を開けませんでした</h2><p>プライベートブラウズを使っているか、端末の空きが足りないかもしれません。ほかの画面でまなび道場を開いていたら閉じてから、もう一度ためしてください。</p><button class="btn">もう一度</button></section>';
  view.querySelector('button').onclick = () => location.reload();
}
