// かんじ道場の画面と操作を、まなび道場の中の「漢字のページ」として使う。
// 練習の画面（かきとり・クイズ・いちらん・なかま）は、かんじ道場のものをそのまま使っている。
// ちがうところ：だれがやるかは まなび道場で選んだ子で決まる／なかまとスタンプは、まなび道場の全教科の合計で数える／記録は「やったこと」として store.js に渡す／子どもの追加・名前の変更はしない／かきとりで、手のひら・ちょんとさわっただけの線・途中で打ち切られた線を、まちがいに数えない
import {K,GL,GR,QD,RADN,GRADES,QUIZ_GRADES,loadGrades,gradeLabel} from './data.js';
import {expected,judge,plen} from './judge.js';
import {CH,NEEDTXT,SHARED,charPic,watchCharPics,seasonText,isDated,monthCount} from './characters.js';
import {kids,kidInfo,curId,setCur,kid,stateOf,act} from './store.js';
import * as sync from './sync.js';
import {loadProfiles,profiles,current,setKanjiKids} from '../../js/core/profiles.js';
import {stamps} from '../../js/core/records.js';
import {otherCounts,friendStats,isFriend,noteFriends,newest} from '../../js/core/nakama.js';
import {shareToSave} from '../../js/core/util.js';

const NS='http://www.w3.org/2000/svg';
const $=s=>document.querySelector(s);
const V=$('#view');
/* ---------- 学年（子どもごとに選ぶ。はじめは5年生） ---------- */
const pickGrades=st=>{const g=(st?.settings?.grades||[]).filter(x=>GRADES.includes(x));return g.length?[...new Set(g)].sort((a,b)=>a-b):[5]};
const grades=()=>pickGrades(kid());
let KL=[],QL=[],COMBO=[]; // 選んでいる学年の字・そのうち4択クイズに出す字（4年・5年）・部首パズルに出せる字
const quizGrades=()=>grades().filter(g=>QUIZ_GRADES.includes(g));
const OKURI=()=>quizGrades().flatMap(g=>QD[g].OKURI);
const DOUON=()=>quizGrades().flatMap(g=>QD[g].DOUON);
async function useGrades(){
  const gs=grades();await loadGrades(gs);
  KL=gs.flatMap(g=>GL[g]);QL=KL.filter(k=>QUIZ_GRADES.includes(GR[k]));COMBO=QL.filter(k=>K[k].parts);
}
function renderGrade(){const b=$('#gradeBtn');b.hidden=!curId();if(curId())b.textContent=gradeLabel(grades())}
$('#gradeBtn').addEventListener('click',()=>{if(curId())chooseGrades()});
// 学年を選ぶ（いくつでも。最低1つ）
function chooseGrades(){
  const sel=new Set(grades());
  const m=modal(`<h2>どの学年の漢字をやる？</h2><p>いくつでも えらべるよ</p><div class="grades">${GRADES.map(g=>`<button data-g="${g}" class="${sel.has(g)?'on':''}" aria-pressed="${sel.has(g)}">${g}年生</button>`).join('')}</div>
  <p class="msg ng" id="gMsg"></p><button class="btn" id="gOk">これにする</button><button class="btn s" data-close>やめる</button>`);
  m.querySelector('.grades').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b)return;const g=+b.dataset.g;
    sel.has(g)?sel.delete(g):sel.add(g);b.classList.toggle('on',sel.has(g));b.setAttribute('aria-pressed',sel.has(g));m.querySelector('#gMsg').textContent=''});
  m.querySelector('#gOk').addEventListener('click',()=>{
    if(!sel.size){m.querySelector('#gMsg').textContent='1つはえらんでね';return}
    act({o:'grades',g:[...sel].sort((a,b)=>a-b),at:Date.now()});m.remove();go('home');
  });
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>fmt(new Date());
const addDays=(s,n)=>{const [y,m,d]=s.split('-').map(Number);return fmt(new Date(y,m-1,d+n))};
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const pick=(a,n)=>shuffle(a).slice(0,n);
const kata=s=>s.replace(/[\u3041-\u3096]/g,c=>String.fromCharCode(c.charCodeAt(0)+96));

/* ---------- sound ---------- */
let ac=null;
function tone(fs,d=.12,type='sine'){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();let t=ac.currentTime;for(const f of fs){const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d);t+=d*.8}}catch(e){}}
const sOk=()=>tone([660,880]),sNg=()=>tone([220,180],.15,'triangle'),sFan=()=>tone([523,659,784,1046],.16);

/* ---------- characters ---------- */
// all: 選んでいる学年の字をぜんぶ書けたら1（きらりん）
const statOf=k=>({days:Object.keys(k.days).length,correct:k.correct,passed:Object.keys(k.passed).length,all:KL.length&&KL.every(c=>k.passed[c])?1:0});
const unlocked=(c,st)=>!c.need||st[c.need[0]]>=c.need[1];
// 全教科の合計（なかまとスタンプ）。other：漢字以外の分 / order：なかまになった順。ホームとなかまの画面を出すときに読み直す
let other={correct:0,dates:[]},order=[];
const totalOf=k=>friendStats({correct:k.correct,dates:Object.keys(k.days),passed:Object.keys(k.passed).length,chars:k.chars},other);
const friends=()=>{const s=totalOf(kid());return CH.filter(c=>isFriend(c,s))};
async function useOthers(){
  try{[other,order]=await Promise.all([otherCounts(me),noteFriends(me.profileId,['fude',...kid().chars])])}catch(e){console.error(e)} // 読めなくても、漢字はできる
}
function checkUnlock(){
  const k=kid(),st=statOf(k);
  for(const c of CH){
    const had=k.chars.includes(c.id);
    if(!had&&SHARED.has(c.id)&&unlocked(c,st))act({o:'char',id:c.id}); // 漢字の記録に書くのは、かんじ道場にもいる仲間が、漢字だけで条件をみたしたとき（かんじ道場と同じ）
    if(order.some(x=>x.id===c.id)||!isFriend(c,totalOf(k)))continue;
    order.push({id:c.id});noteFriends(me.profileId,had?[c.id]:[],[c.id]).catch(e=>console.error(e));
    if(!had){sFan();
    modal(`${charPic(c)}<h2>なかまがふえた！</h2><p style="font-size:24px;font-weight:900;margin:0">${c.name}</p><p>${c.say}</p><button class="btn" data-close>やったー！</button>`);return}}
}
/* ---------- activity ---------- */
// スタンプは全部あわせて1日1こ。きょう、ほかの教科でもうもらっていたら出さない
async function stampToast(t){
  const had=await stamps(me.profileId).then(a=>a.some(s=>s.date===t),()=>false);
  if(!had)toast('きょうのスタンプをゲット！');
}
function mark(good,k,mode){
  sync.logAnswer(curId(),mode,k,good);
  const t=today(),first=!kid().days[t];
  act({o:'mark',d:t,good:!!good});
  if(first)stampToast(t);
  checkUnlock();
}
const srs=(k,good)=>act({o:'srs',d:today(),k,good:!!good});
/* ---------- 習ってない字（「習ったよ」に戻すまで出さない） ---------- */
const notyet=()=>kid().settings.notyet||{};
const open=k=>!notyet()[k];
const openKL=()=>KL.filter(open);
const setNotyet=(ks,on)=>act({o:'ny',ks,on,at:Date.now()});
const dueList=()=>KL.filter(k=>{const s=kid().srs[k];return open(k)&&s&&s.due<=today()}).sort((a,b)=>kid().srs[a].due<kid().srs[b].due?-1:1);

/* ---------- ui helpers ---------- */
function modal(html,onclose){
  const m=document.createElement('div');m.className='modal';m.innerHTML=`<div>${html}</div>`;document.body.append(m);
  m.addEventListener('click',e=>{const b=e.target.closest('[data-close]');if(b){m.remove();onclose&&onclose(b.dataset.close)}});
  return m;
}
function toast(t){const d=document.createElement('div');d.className='toast';d.textContent=t;document.body.append(d);setTimeout(()=>d.remove(),2200)}
let me=null; // まなび道場でいま選んでいる子（プロフィール）
function renderWho(){
  renderGrade();
  const b=$('#whoBtn');b.hidden=!me;$('#homeBtn').hidden=!curId();
  if(me){b.style.setProperty('--kc',me.color);b.innerHTML=`<i></i>${esc(me.displayName)}<small>きりかえ</small>`;b.setAttribute('aria-label',`いまは${me.displayName}。きりかえる`)}
}
// まなび道場の画面へもどる。その前に、まだ送っていない記録を送る（送りきれなくても端末に残り、次に漢字を開いたときに送る）
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let leaving=false;
async function leaveTo(url){if(leaving)return;leaving=true;await Promise.race([sync.flushAll(),sleep(1500)]);location.href=url}
window.addEventListener('pageshow',()=>{leaving=false});
$('#portalBtn').addEventListener('click',()=>leaveTo('../'));
$('#whoBtn').addEventListener('click',()=>leaveTo('../#/who'));
$('#homeBtn').addEventListener('click',()=>{if(curId())go('home')});
const card=(html,cls='')=>{V.innerHTML=`<div class="setup ${cls}">${html}</div>`};

/* ---------- はじめる前の確認：ログイン・つながっているか・どの子の記録か ---------- */
let starting=0;
async function start(){
  const my=++starting,st=sync.status();
  setCur(null);renderWho();
  if(!st.available){card(`<h2>漢字のじゅんびが できませんでした</h2><p>インターネットにつながっているか確かめて、もう一度ためしてね。</p><button class="btn" id="retry">もう一度</button>`);$('#retry').onclick=()=>location.reload();return}
  if(!navigator.onLine)return offline();
  if(!st.user)return needLogin();
  card('<p>記録をよみこんでいます…</p>');
  loadGrades(pickGrades(stateOf(current()?.kanjiKidId))).catch(()=>{}); // 記録を待つあいだに、漢字のデータも読みはじめる（学年は、この端末にある写しから。ちがっていたら、あとで読み直す）
  const ok=await sync.ensureFresh(0);
  if(my!==starting)return;
  if(!ok)return offline();
  me=current();
  if(!me.kanjiKidId||!kidInfo(me.kanjiKidId))return needSetup();
  setCur(me.kanjiKidId);renderWho();go('home');
}
function offline(){
  card(`<h2>いまは 漢字は おやすみです</h2><p>インターネットにつながっていないので、漢字の記録をたしかめられません。つながったら、もう一度ためしてね（英語は つかえるよ）。</p>
  <div class="row"><button class="btn" id="retry">もう一度</button><button class="btn s" id="toPortal">まなび道場へ</button></div>`);
  $('#retry').onclick=start;$('#toPortal').onclick=()=>leaveTo('../');
}
function needLogin(){
  card(`<h2>漢字をつかうには、おうちの人のログインが必要です</h2><p>漢字は、かんじ道場と同じ記録をつかいます。おうちの人に、かんじ道場と同じアカウントでログインしてもらってね。</p>
  <div class="row"><button class="btn" id="goLogin">おうちの人：ログインする</button><button class="btn s" id="toPortal">まなび道場へ</button></div>`);
  $('#goLogin').onclick=()=>loginModal();$('#toPortal').onclick=()=>leaveTo('../');
}
function needSetup(){
  card(`<h2>${esc(me.displayName)}さんの 漢字の設定が まだです</h2><p>おうちの人に、「かんじ道場のどの子の記録をつかうか」を えらんでもらってね。</p>
  <div class="row"><button class="btn" id="goSet">おうちの人：設定する</button><button class="btn s" id="toPortal">まなび道場へ</button></div>`);
  $('#goSet').onclick=parentGate;$('#toPortal').onclick=()=>leaveTo('../');
}

/* ---------- 漢字の設定（おうちの人）：ログイン・子どもの対応づけ・バックアップ ---------- */
const PKEY='manabi-kanji-parent'; // まなび道場の保護者メニューから来たしるし（1回だけ使える）
// 子どもがうっかり入らないための入口（鍵ではない）
function parentGate(){
  card(`<h2>漢字の設定（おうちの人）</h2><p>おうちの人は、下のボタンを2秒おしつづけてください</p><button class="btn" id="hold">おしつづける</button><p><button class="link" id="bk">もどる</button></p>`);
  const b=$('#hold');let t=null;
  const down=e=>{if(e.type==='keydown'&&![' ','Enter'].includes(e.key))return;if(e.type==='keydown')e.preventDefault();if(t)return;t=setTimeout(parentScreen,2000)};
  const up=()=>{clearTimeout(t);t=null};
  b.addEventListener('pointerdown',down);b.addEventListener('keydown',down);
  for(const ev of ['pointerup','pointerleave','pointercancel','keyup','blur'])b.addEventListener(ev,up);
  b.addEventListener('contextmenu',e=>e.preventDefault());
  $('#bk').onclick=start;
}
const gradesOf=s=>{const g=(s.settings&&s.settings.grades||[]).filter(x=>GRADES.includes(x));return g.length?g:[5]};
const statLine=s=>`書けた字 ${Object.keys(s.passed||{}).length}字・正解 ${s.correct||0}・スタンプ ${Object.keys(s.days||{}).length}こ・${gradeLabel(gradesOf(s))}`;
function parentScreen(){
  starting++;setCur(null);renderWho();
  V.innerHTML=`<div class="setup pm"><h2>漢字の設定（おうちの人）</h2>
  <p>漢字の記録は、かんじ道場と同じ保護者のアカウントに入っています。まなび道場からは、遊んだ分を足すだけです。子どもの追加・名前の変更・アカウントの作成は、かんじ道場で行ってください。</p>
  <h3>アカウント</h3><div id="pmAcc"></div><div id="pmBody"></div>
  <div class="row" style="margin-top:24px"><button class="btn s" id="pmDone">漢字のホームへ</button><button class="btn s" id="pmPortal">まなび道場へ</button></div></div>`;
  drawAccount();
  $('#pmDone').onclick=start;$('#pmPortal').onclick=()=>leaveTo('../');
  $('#pmAcc').addEventListener('click',e=>{if(e.target.closest('#pmLogin'))loginModal();else if(e.target.closest('#pmLogout'))logoutConfirm()});
  if(sync.status().user)drawLinks();
}
function syncText(st){
  if(st.phase==='syncing')return '送信中…';
  if(!st.pending)return 'すべて送信済み';
  if(st.phase==='offline')return `未送信 ${st.pending}件（インターネットにつながると自動で送ります）`;
  if(st.phase==='error')return `未送信 ${st.pending}件（送れませんでした。あとで自動でやり直します）`;
  return `未送信 ${st.pending}件（まもなく送ります）`;
}
function drawAccount(){
  const box=$('#pmAcc');if(!box)return;
  const st=sync.status();
  box.innerHTML=!st.user?'<p>ログインしていません。</p><button class="btn" id="pmLogin">ログイン</button>'
    :`<p>ログイン中：<b>${esc(st.user.email)}</b></p><p class="sync" id="pmSync">${esc(syncText(st))}</p><button class="btn s" id="pmLogout">ログアウト</button>`;
}
sync.onStatus(st=>{const p=$('#pmSync');if(p)p.textContent=syncText(st)});

function loginModal(){
  const m=modal(`<div class="pm"><h2>保護者ログイン</h2><p class="note">かんじ道場と同じメールアドレスとパスワードを入れてください。アカウントを作るときは、かんじ道場で行ってください。</p>
  <form class="lg" id="lgf"><label for="lgE">メールアドレス</label><input id="lgE" type="email" autocomplete="email" required>
  <label for="lgP">パスワード</label><input id="lgP" type="password" minlength="6" autocomplete="current-password" required>
  <p class="msg" id="lgMsg"></p><button class="btn" id="lgBtn">ログイン</button></form>
  <button class="btn s" data-close>やめる</button></div>`);
  const msg=m.querySelector('#lgMsg'),btn=m.querySelector('#lgBtn');
  const say=(t,ok)=>{msg.className='msg '+(ok?'ok':'ng');msg.textContent=t};
  m.querySelector('#lgf').addEventListener('submit',async e=>{
    e.preventDefault();
    btn.disabled=true;say('ログインしています…',true);
    const r=await sync.login(m.querySelector('#lgE').value.trim(),m.querySelector('#lgP').value);
    btn.disabled=false;
    if(!r.ok){say(r.msg);return}
    m.remove();parentScreen(); // ログインできたら、そのまま対応づけの画面へ
  });
  m.querySelector('#lgE').focus();
}
function logoutConfirm(){
  const n=sync.status().pending;
  modal(`<div class="pm"><h2>ログアウトしますか？</h2>
  ${n?`<p class="msg ng">まだ送れていない記録が ${n}件 あります。いまログアウトすると、その記録は消えてしまいます。インターネットにつないで「すべて送信済み」になってからのログアウトをおすすめします。</p>`:''}
  <p>ログアウトすると、まなび道場では漢字がつかえなくなります（記録はアカウントに残ります。かんじ道場のログインは、そのままです）。</p>
  <button class="btn" data-close="out">${n?'それでもログアウトする':'ログアウトする'}</button><button class="btn s" data-close>やめる</button></div>`,
  async v=>{if(v!=='out')return;await sync.logout();location.reload()});
}

// 対応づけとバックアップの欄（アカウントの最新を読んでから出す）
async function drawLinks(){
  const box=$('#pmBody');if(!box)return;
  box.innerHTML='<p>アカウントの記録を読みこんでいます…</p>';
  const ok=await sync.ensureFresh(0);
  if(!box.isConnected)return;
  if(!ok){box.innerHTML='<p class="msg ng">アカウントの記録を読みこめませんでした。インターネットにつながっているか確かめてください。</p><button class="btn" id="pmRetry">もう一度</button>';$('#pmRetry').onclick=drawLinks;return}
  const L=kids(),P=profiles(),line=k=>`「${k.name}」${statLine(stateOf(k.id))}`;
  box.innerHTML=`<h3>子どもの対応づけ</h3>
  ${L.length?'':'<p class="msg ng">このアカウントには、まだ子どもがいません。先に、かんじ道場で登録してください。</p>'}
  <form id="lkf">${P.map(p=>`<div class="same"><label for="lk-${esc(p.profileId)}">まなび道場の「<b>${esc(p.displayName)}</b>」（${p.grade}年生）は、かんじ道場のどの子ですか？</label>
    <select id="lk-${esc(p.profileId)}" data-id="${esc(p.profileId)}"><option value="">つながない（漢字はつかわない）</option>${L.map(k=>`<option value="${k.id}" ${p.kanjiKidId===k.id?'selected':''}>${esc(line(k))}</option>`).join('')}</select></div>`).join('')}
  <p class="note">名前が同じでも、自動ではつなぎません。書けた字やスタンプの数を見て、まちがいのないように選んでください。</p>
  <p class="msg ng" id="lkMsg"></p><button class="btn" id="lkBtn">対応づけを確かめる</button></form>
  <h3>記録のバックアップ</h3>
  <p>アカウントにある漢字の記録（子ども・まとめ・1問ごとの記録）を、ファイルに保存します。読むだけなので、記録は変わりません。</p>
  <div class="row"><button class="btn" id="bkSave">ファイルに保存する</button><button class="btn s" id="bkRestore">ファイルから まとめを戻す…</button></div>`;
  $('#bkSave').onclick=()=>backupFlow();
  $('#bkRestore').onclick=restoreFlow;
  $('#lkf').addEventListener('submit',e=>{
    e.preventDefault();
    const map={},msg=$('#lkMsg');msg.textContent='';
    for(const s of box.querySelectorAll('#lkf select'))map[s.dataset.id]=s.value||null;
    const used=Object.values(map).filter(Boolean);
    if(new Set(used).size!==used.length){msg.textContent='同じ子を、2人につなぐことはできません';return}
    const changed=P.filter(p=>(kidInfo(p.kanjiKidId)?p.kanjiKidId:null)!==map[p.profileId]||(p.kanjiKidId&&!kidInfo(p.kanjiKidId)));
    if(!changed.length){msg.textContent='いまの対応づけと同じです';return}
    confirmLinks(P,map,changed.some(p=>map[p.profileId]),line);
  });
}
// needBackup：新しくつなぐ子がいるときは、先にいまの記録をファイルに保存してもらう
function confirmLinks(P,map,needBackup,line){
  const m=modal(`<div class="pm"><h2>この対応づけで よいですか？</h2>
  <ul class="plain">${P.map(p=>`<li>まなび道場の「<b>${esc(p.displayName)}</b>」 → ${map[p.profileId]?`かんじ道場の${esc(line(kidInfo(map[p.profileId])))}`:'つながない'}</li>`).join('')}</ul>
  ${needBackup?'<p>つなぐ前に、いまの漢字の記録をファイルに保存します（もしものときに、見比べたり戻したりするためです）。</p><button class="btn" id="cfBk">1. いまの記録をファイルに保存する</button>':''}
  <p class="msg ng" id="cfMsg"></p>
  <button class="btn" id="cfOk" ${needBackup?'disabled':''}>${needBackup?'2. ':''}これで決める</button><button class="btn s" data-close>やめる</button></div>`);
  const okBtn=m.querySelector('#cfOk');
  if(needBackup)m.querySelector('#cfBk').onclick=async()=>{if(await backupFlow())okBtn.disabled=false};
  okBtn.onclick=async()=>{
    okBtn.disabled=true;
    try{await setKanjiKids(map)}catch(e){console.error(e);m.querySelector('#cfMsg').textContent='保存できませんでした。もう一度ためしてください';okBtn.disabled=false;return}
    me=current();m.remove();toast('対応づけを保存しました');renderWho();drawLinks();
  };
}
// バックアップ：読みこんでから「保存する」を押してもらう（押した直後でないと、共有メニューを開けないため）。保存できたら true
function backupFlow(){
  return new Promise(done=>{
    let saved=false;
    const m=modal(`<div class="pm"><h2>漢字の記録をファイルに保存</h2><div id="bkBox"><p>アカウントの記録を読みこんでいます…</p></div><button class="btn s" data-close>とじる</button></div>`,()=>done(saved));
    const box=m.querySelector('#bkBox');
    sync.fetchBackup().then(b=>{
      const text='\uFEFF'+JSON.stringify(b),name=`manabi-kanji-backup_${today()}`; // 先頭の目印（BOM）がないと、iPad・iPhoneの「ファイル」で文字化けする
      const files=[new File([text],`${name}.json`,{type:'application/json'}),new File([text],`${name}.txt`,{type:'text/plain'})];
      const share=shareToSave(files);
      box.innerHTML=`<p>子ども ${b.kids.length}人・1問ごとの記録 ${b.activity_log.length}件</p>
      <p>${share?'「保存する」を押して、出てきたメニューから「“ファイル”に保存」を選んでください。':'「保存する」を押すと、ダウンロードフォルダに保存します。'}</p>
      <p class="note">子どもの名前と学習の記録が入っています。人に送らないように気をつけてください。</p>
      <button class="btn" id="bkGo">保存する</button><p class="msg" id="bkMsg"></p>`;
      const msg=box.querySelector('#bkMsg');
      box.querySelector('#bkGo').onclick=async()=>{
        try{
          if(share)await navigator.share({files:[share]});
          else if(navigator.standalone)throw new Error('no share'); // iPad・iPhoneのアイコンからは、ふつうのダウンロードが動かないことがある
          else{const a=document.createElement('a');a.href=URL.createObjectURL(files[0]);a.download=files[0].name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
          saved=true;msg.className='msg ok';msg.textContent='保存しました。ファイルがあるか確かめてから、この窓をとじてください';
        }catch(e){if(e.name!=='AbortError'){console.error(e);msg.className='msg ng';msg.textContent='この端末では保存できませんでした'}}
      };
    },e=>{console.error(e);box.innerHTML='<p class="msg ng">記録を読みこめませんでした。インターネットにつながっているか確かめてください。</p>'});
  });
}
// バックアップのファイルから、1人のまとめだけを戻す（1問ごとの記録と名簿は変えない）
const okState=r=>r&&typeof r.kid_id==='string'&&Number.isInteger(r.correct)&&[r.srs,r.passed,r.days,r.settings].every(x=>x&&typeof x==='object'&&!Array.isArray(x))&&Array.isArray(r.chars);
function restoreFlow(){
  const i=document.createElement('input');
  i.type='file';i.accept='.json,.txt,application/json,text/plain';i.id='restoreFile';i.hidden=true;
  i.oncancel=()=>i.remove();
  i.onchange=async()=>{
    const f=i.files[0];i.remove();if(!f)return;
    let b;
    try{b=JSON.parse((await f.text()).replace(/^\uFEFF/,''));if(!b||b.format!=='manabi-kanji-backup'||!Array.isArray(b.kid_state)||!b.kid_state.every(okState))throw new Error('format')}
    catch(e){modal('<h2>読みこめませんでした</h2><p>まなび道場で保存した、漢字の記録のファイルではありません。記録は変わっていません。</p><button class="btn" data-close>とじる</button>');return}
    const rows=b.kid_state.filter(r=>kidInfo(r.kid_id));
    if(!rows.length){modal('<h2>戻せる子がいません</h2><p>このファイルには、いまのアカウントの子どもの記録が入っていません。記録は変わっていません。</p><button class="btn" data-close>とじる</button>');return}
    const when=b.exportedAt?new Date(b.exportedAt).toLocaleString('ja-JP'):'不明';
    const m=modal(`<div class="pm"><h2>ファイルから まとめを戻す</h2><p>ファイルを保存した日時：${esc(when)}</p>
    <p class="msg ng">選んだ子の「まとめ」（復習の予定・書けた字・正解の数・スタンプ・なかま・学年）を、ファイルを保存したときの内容に置きかえます。そのあとに遊んだ分のまとめは消えます。1問ごとの記録は消えません。</p>
    <div class="same"><label for="rsKid">戻す子</label><select id="rsKid"><option value="">えらんでください</option>${rows.map(r=>`<option value="${r.kid_id}">${esc(kidInfo(r.kid_id).name)}</option>`).join('')}</select></div>
    <p class="note" id="rsCmp"></p>
    <label class="check"><input type="checkbox" id="rsSure"> 上の内容をたしかめました</label>
    <p class="msg ng" id="rsMsg"></p>
    <button class="btn" id="rsOk" disabled>この子のまとめを戻す</button><button class="btn s" data-close>やめる</button></div>`);
    const sel=m.querySelector('#rsKid'),sure=m.querySelector('#rsSure'),okBtn=m.querySelector('#rsOk');
    const row=()=>rows.find(r=>r.kid_id===sel.value);
    const upd=()=>{const r=row();m.querySelector('#rsCmp').innerHTML=r?`いま：${esc(statLine(stateOf(r.kid_id)))}<br>ファイル：${esc(statLine(r))}`:'';okBtn.disabled=!r||!sure.checked};
    sel.onchange=upd;sure.onchange=upd;
    okBtn.onclick=async()=>{
      okBtn.disabled=true;
      try{await sync.restoreState(sel.value,row())}catch(e){console.error(e);m.querySelector('#rsMsg').textContent='戻せませんでした。インターネットにつながっているか確かめて、もう一度ためしてください';okBtn.disabled=false;return}
      m.remove();toast('まとめを戻しました');drawLinks();
    };
  };
  document.body.append(i);i.click();
}
// アプリにもどってきたとき：アカウントの最新を読み直す
document.addEventListener('visibilitychange',async()=>{
  if(document.visibilityState!=='visible'||!curId())return;
  await sync.ensureFresh(0);
  if(!curId())return;
  if(!kidInfo(curId())){start();return}
  if(V.querySelector('.hero')&&!document.querySelector('.modal'))go('home');
});

/* ---------- router ---------- */
let goSeq=0;
async function go(v,arg){
  if(!curId()||!kidInfo(curId())){start();return}
  const seq=++goSeq;
  // 書く・クイズを始める前に、アカウントの最新の記録を確かめる。確かめられないときは始めない
  if(v==='write'||v==='quiz'){
    const ok=await sync.ensureFresh();
    if(seq!==goSeq)return;
    if(!ok){toast('インターネットにつながっていないので、いまは はじめられないよ');return}
    if(!kidInfo(curId())){start();return}
  }
  renderGrade();
  if(grades().some(g=>!GL[g]))V.innerHTML='<p>よみこみ中…</p>';
  try{await Promise.all([useGrades(),v==='home'||v==='zukan'?useOthers():0])}
  catch(e){if(seq!==goSeq)return;V.innerHTML='<div class="setup"><h2>漢字のデータを読みこめませんでした</h2><p>インターネットにつながっているか確かめてね。</p><button class="btn" id="retry">もう一度</button></div>';$('#retry').onclick=()=>go(v,arg);return}
  if(seq!==goSeq)return; // 読みこみ中に別の画面へ移った
  window.scrollTo(0,0);
  ({home,list:kanjiList,detail,write,quiz,zukan})[v](arg);
}

/* ---------- home ---------- */
function home(){
  const k=kid(),st=statOf(k),due=dueList().length,all=friends(),days=totalOf(k).days;
  const last=newest(order,all);
  const tdone=!!k.days[today()]||other.dates.includes(today());
  const name=esc(kidInfo(curId()).name);
  const noQ=!QL.length,NOQ='4年か5年をえらぶとあそべるよ'; // 4択クイズは4年・5年だけ
  const T=[
   ['write','書','かきとり','指でなぞって5字書こう。1画ずつ判定するよ','#e2445f',true],
   ['review','復',`ふくしゅう（${due}字）`,due?'まちがえた字・そろそろの字をもう一度':'いまは ふくしゅうする字はないよ','#c46a00'],
   ['bushu','部','部首パズル','パーツを組み合わせて漢字を作ろう','#5b3fd0',false,noQ],
   ['yomi','読','読み・熟語','熟語の読みと、あてはまる漢字','#2f55a8',false,noQ],
   ['okuri','送','送りがな','「確かめる」？「確める」？','#1d7a5c',false,noQ],
   ['douon','同','使い分け','同じ読みの言葉を正しく使おう','#b02f6e',false,noQ],
   ['list','字','漢字いちらん',`${KL.length}字の書き順と読みを見る`,'#4f4a44'],
   ['zukan','星','なかま・スタンプ',`なかま ${all.length}/${CH.length}・スタンプ ${days}こ`,'#8a6a00']];
  V.innerHTML=`<section class="hero"><div class="mas">${charPic(last)}<div class="bubble">${name}ちゃん、${tdone?'きょうもよくがんばってるね！':'きょうのスタンプをもらおう！'}<br><small style="color:var(--sub)">${last.name}</small></div></div>
  <div class="stats"><div class="stat"><b>${KL.filter(c=>k.passed[c]).length}<small>/${KL.length}</small></b><small>書けた字</small></div><div class="stat"><b>${st.correct}</b><small>正解した数</small></div><div class="stat"><b>${days}</b><small>スタンプ</small></div></div></section>
  <section class="tiles">${T.map(t=>`<button class="tile${t[5]?' big':''}${t[6]?' off':''}" data-go="${t[0]}" style="--tc:${t[4]}" ${t[6]?'aria-disabled="true"':''}><span class="ic kj">${t[1]}</span><b>${t[2]}</b><small>${t[6]?NOQ:t[3]}</small></button>`).join('')}</section>`;
  V.querySelector('.tiles').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;const g=b.dataset.go;
    if(b.classList.contains('off')){toast(NOQ);return}
    if(g==='write'){const L=nextWriteSet();if(!L.length){toast('出せる字がないよ。漢字いちらんで「習ったよ」にもどしてね');return}go('write',{list:L})}
    else if(g==='review'){const d=dueList();if(!d.length){toast('ふくしゅうする字はないよ。かきとりをやってみよう');return}go('write',{list:d.slice(0,5),title:'ふくしゅう'})}
    else if(g==='list'||g==='zukan')go(g);
    else go('quiz',{type:g});
  });
}
// ex: 選ばない字（「習ってない」で入れかえるとき、いま出ている字を除く）
function nextWriteSet(n=5,ex=[]){
  const L=openKL().filter(k=>!ex.includes(k));
  const d=dueList().filter(k=>!ex.includes(k)).slice(0,2);
  const fresh=L.filter(k=>!kid().srs[k]&&!d.includes(k));
  const rest=shuffle(L.filter(k=>!d.includes(k)));
  return [...new Set([...d,...fresh.slice(0,n-d.length),...rest])].slice(0,n);
}

/* ---------- writing ---------- */
function wordHTML(k,trace){
  const [w,,kr]=K[k].w;
  return [...w].map(c=>c===k?(trace?`<span style="color:var(--acc)">${c}</span>`:`<span class="hole">${esc(kr)}</span>`):esc(c)).join('');
}
const TAP=4,PEN_WAIT=1500; // TAP：これより短い線は、まちがいに数えない（書く場所の幅が109） / PEN_WAIT：ペンのあと、指や手のひらを受け付けない時間（ミリ秒）
let penAt=0; // 最後にペンで書いた時刻
function write(opt){
  const list=opt.list,trace=!!opt.trace;let idx=0,results=[];
  const mode=trace?'trace':opt.title==='ふくしゅう'?'review':'write';
  const nyOK=mode!=='trace'&&!opt.title||mode==='review'; // 「習ってない」はかきとりとふくしゅうだけ
  const step=()=>{
    if(idx>=list.length){if(!results.length){go('home');return}return writeDone(list,results,opt)}
    const k=list[idx],EX=expected(k),n=EX.length;
    let cur=0,miss=Array(n).fill(0),total=0,helped=false,busy=false;
    V.innerHTML=`<div class="wr"><div class="prompt">
      <div class="prog">${esc(opt.title||'かきとり')}　${idx+1} / ${list.length}</div>
      <div class="word kj">${wordHTML(k,trace)}</div>
      <div style="color:var(--sub)">読み：${esc(K[k].w[1])}　／　<b>${n}画</b></div>
      <div class="msg" id="msg">${trace?'うすい字をなぞってね':'□に入る漢字を書こう'}</div>
      </div>
      <div class="padbox"><svg id="pad" viewBox="0 0 109 109">
        <line class="g" x1="54.5" y1="0" x2="54.5" y2="109"/><line class="g" x1="0" y1="54.5" x2="109" y2="54.5"/>
        <g id="tr" stroke="#e3e3e8" stroke-width="5">${trace?K[k].p.map(d=>`<path d="${d}"/>`).join(''):''}</g>
        <g id="hn" stroke="#ff5d73" stroke-width="5" opacity=".45"></g>
        <g id="dn" stroke="#1d2238" stroke-width="5.5"></g>
        <polyline id="live" stroke="#3a5bff" stroke-width="5.5" points=""/></svg>
        <div class="big-ok kj" id="bigok">◯</div></div>
      <div class="tools"><div class="row"><button class="btn y" id="hint">1画ヒント</button><button class="btn s" id="anim">書き順を見る</button><button class="btn s" id="redo">さいしょから</button><button class="btn s" id="skip">わからない</button>${nyOK?'<button class="btn s" id="notyet">習ってない</button>':''}</div>
      <p id="cnt" style="color:var(--sub);font-weight:700"></p></div></div>`;
    const pad=$('#pad'),live=$('#live'),dn=$('#dn'),hn=$('#hn'),msg=$('#msg');
    const setMsg=(t,c)=>{msg.textContent=t;msg.className='msg '+(c||'')};
    const cnt=()=>{$('#cnt').textContent=`${cur} / ${n} 画　まちがい ${total}`};cnt();
    $('.wr').scrollIntoView({block:'nearest'}); // せまい画面でも、問題からボタンまでがなるべく1画面に入るところから始める
    const P=e=>{const r=pad.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*109,y:(e.clientY-r.top)/r.height*109}};
    const animStroke=(g,d,dur=500)=>new Promise(res=>{const p=document.createElementNS(NS,'path');p.setAttribute('d',d);g.append(p);const L=p.getTotalLength();p.style.strokeDasharray=L;p.style.strokeDashoffset=L;const a=p.animate([{strokeDashoffset:L},{strokeDashoffset:0}],{duration:dur,fill:'forwards',easing:'ease-in-out'});a.onfinish=()=>res(p);a.oncancel=()=>res(p)});
    // さわっているものごとに線を持つ。手のひらが先にさわっていても、書いている指やペンの線で判定するため
    const on=new Map(),len=s=>plen(s.pts);
    const top=()=>[...on.values()].reduce((a,b)=>a&&len(a)>=len(b)?a:b,null);
    const draw=()=>{const s=top();live.setAttribute('points',s?s.pts.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' '):'')};
    // iPadのSafariは、SVGの touch-action:none を守らないことがある。外側の枠でも、スクロールを止める
    for(const t of ['touchstart','touchmove'])pad.parentElement.addEventListener(t,e=>{if(e.cancelable)e.preventDefault()},{passive:false});
    pad.addEventListener('pointerdown',e=>{if(busy||cur>=n)return;
      const pen=e.pointerType==='pen';
      if(pen){penAt=Date.now();for(const [id,s] of on)if(!s.pen)on.delete(id)} // ペンがさわったら、手のひらや指の線は使わない
      else if([...on.values()].some(s=>s.pen)||Date.now()-penAt<PEN_WAIT)return;
      if(e.isPrimary)on.clear(); // 1本目の指なら、ほかにさわっているものはないはず。離した合図が届かなかった線を残さない
      on.set(e.pointerId,{pen,pts:[P(e)]});pad.setPointerCapture(e.pointerId);draw();e.preventDefault()});
    pad.addEventListener('pointermove',e=>{const s=on.get(e.pointerId);if(!s)return;const c=e.getCoalescedEvents?.();for(const ev of c?.length?c:[e])s.pts.push(P(ev));draw()});
    // 途中で打ち切られた線（スクロールや、iPadのほかの操作に変わったとき）は、判定しないで消す
    pad.addEventListener('pointercancel',e=>{if(!on.delete(e.pointerId))return;draw();if(!on.size)setMsg('もう一度 書いてね','')});
    pad.addEventListener('pointerup',e=>{const s=on.get(e.pointerId);if(!s)return;on.delete(e.pointerId);draw();if(s.pen)penAt=Date.now();
      if(cur>=n||[...on.values()].some(o=>len(o)>len(s)))return; // ほかに書いている線があれば、そちらを待つ
      const r=judge(EX,cur,s.pts,miss[cur]>=3);
      if(!r.ok&&len(s)<TAP)return; // ちょんとさわっただけ（「、」のような短い画は、場所が合っていれば上で正解になる）
      on.clear();draw();
      if(r.ok){const p=document.createElementNS(NS,'path');p.setAttribute('d',K[k].p[cur]);dn.append(p);hn.innerHTML='';cur++;setMsg(cur<n?'いいね！':'できた！','ok');tone([520+cur*30],.08);cnt();if(cur>=n)finish()}
      else{miss[cur]++;total++;sNg();setMsg(r.msg,'ng');pad.classList.remove('shake');void pad.offsetWidth;pad.classList.add('shake');cnt();
        if(miss[cur]===3){setMsg('お手本の赤い線をなぞってね','ng');helped=true;hn.innerHTML='';animStroke(hn,K[k].p[cur],600)}}
    });
    $('#hint').onclick=()=>{if(busy||cur>=n)return;helped=true;hn.innerHTML='';animStroke(hn,K[k].p[cur],600);setMsg(`${cur+1}画目はここから`,'')};
    $('#anim').onclick=async()=>{if(busy)return;busy=true;helped=true;const g=document.createElementNS(NS,'g');g.setAttribute('stroke','#ff5d73');g.setAttribute('stroke-width','5');g.setAttribute('opacity','.6');pad.append(g);
      for(let i=0;i<n;i++)await animStroke(g,K[k].p[i],Math.min(700,250+EX[i].L*6));await new Promise(r=>setTimeout(r,700));g.remove();busy=false;setMsg(`つづきの${cur+1}画目から書いてね`,'')};
    $('#redo').onclick=()=>{if(busy)return;dn.innerHTML='';hn.innerHTML='';cur=0;miss.fill(0);cnt();setMsg('さいしょから書こう','')};
    $('#skip').onclick=()=>{if(busy)return;results.push([k,false]);srs(k,false);mark(false,k,mode);idx++;showAnswer(k,step)};
    if(nyOK)$('#notyet').onclick=()=>{if(busy)return;setNotyet([k],true);toast(`「${k}」は もう出さないよ（習ったら いちらんで もどしてね）`);
      const nx=mode==='write'?nextWriteSet(1,list)[0]:null; // かきとりは別の字に入れかえる
      if(nx)list[idx]=nx;else list.splice(idx,1);step()};
    const finish=()=>{busy=true;const good=!helped&&total<=2;
      $('#bigok').textContent=good?'◯':'△';$('#bigok').classList.add('on');
      good?sFan():tone([440,520]);
      results.push([k,good]);srs(k,good);if(good)act({o:'pass',k});mark(good,k,mode);
      if(!trace)act({o:'w',d:today()});
      setMsg(good?'よくできました！':'書けたね！ふくしゅうにも出すよ','ok');
      setTimeout(()=>{idx++;step()},1500)};
  };
  step();
}
function showAnswer(k,next){
  V.innerHTML=`<div class="qbox"><div class="q"><div class="ask">こたえ</div><div class="big kj">${esc(K[k].w[0])}</div><p>${esc(K[k].w[1])}</p>
  <div class="padbox" style="width:min(320px,80vw);margin:0 auto"><svg id="pad" viewBox="0 0 109 109"><line class="g" x1="54.5" y1="0" x2="54.5" y2="109"/><line class="g" x1="0" y1="54.5" x2="109" y2="54.5"/><g id="an" stroke="#1d2238" stroke-width="5"></g></svg></div>
  <p>ふくしゅうでまた出すね</p><button class="btn" id="nx">つぎへ</button></div></div>`;
  playOrder($('#an'),k);$('#nx').onclick=next;
}
async function playOrder(g,k,speed=1){
  g.innerHTML='';
  for(const d of K[k].p){if(!g.isConnected)return;const p=document.createElementNS(NS,'path');p.setAttribute('d',d);g.append(p);const L=p.getTotalLength();
    await p.animate([{strokeDasharray:L,strokeDashoffset:L},{strokeDasharray:L,strokeDashoffset:0}],{duration:(250+L*6)/speed,fill:'forwards'}).finished.catch(()=>{});}
}
function writeDone(list,res,opt){
  const g=res.filter(r=>r[1]).length;
  V.innerHTML=`<div class="qbox"><div class="q res"><div class="ask">${esc(opt.title||'かきとり')} おしまい</div><div class="sc">${g}<small style="font-size:32px">/${res.length}</small></div>
  <p class="kj" style="font-size:44px;letter-spacing:.1em">${res.map(r=>`<span style="color:${r[1]?'var(--ok)':'var(--acc)'}">${r[0]}</span>`).join('')}</p>
  <p>${g===res.length?'ぜんぶ◯！すばらしい！':'△の字は、ふくしゅうでもう一度出てくるよ'}</p>
  <div class="row" style="justify-content:center"><button class="btn" id="again">もう5字</button><button class="btn s" id="hm">ホームへ</button></div></div></div>`;
  $('#again').onclick=()=>go('write',{list:opt.title==='ふくしゅう'&&dueList().length?dueList().slice(0,5):nextWriteSet(),title:opt.title==='ふくしゅう'&&dueList().length?'ふくしゅう':undefined});
  $('#hm').onclick=()=>go('home');
}

/* ---------- quiz generators（4択クイズは選んでいる学年のうち4年・5年の字 QL から出す） ---------- */
const partSVG=(k,ss,label)=>`<span class="part"><svg viewBox="0 0 109 109"><g stroke="#1d2238" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round">${ss.map(i=>`<path d="${K[k].p[i]}"/>`).join('')}</g></svg>${label?esc(label):'&nbsp;'}</span>`;
const kjBtn=k=>`<span class="kj" style="font-size:52px">${esc(k)}</span>`;
const krPos=(w,r,k,kr)=>w.indexOf(k)===0?r.indexOf(kr):r.lastIndexOf(kr);
function qYomi(k){
  const [w,r,kr]=K[k].w;const pos=krPos(w,r,k,kr);
  const own=[...K[k].on].filter(x=>x!==kr&&x.length<=kr.length+1);
  const sim=QL.filter(x=>x!==k&&K[x].rad===K[k].rad).map(x=>K[x].w[2]);
  const any=QL.filter(x=>x!==k).map(x=>K[x].w[2]).filter(x=>x.length===kr.length&&x[0]!==kr[0]);
  const pool=[...shuffle(own).slice(0,1),...shuffle(sim),...shuffle(any)].filter(x=>x!==kr&&Math.abs(x.length-kr.length)<=1&&!/[.-]/.test(x));
  const opts=new Set();for(const o of pool){const s=r.slice(0,pos)+o+r.slice(pos+kr.length);if(s!==r)opts.add(s);if(opts.size>=3)break}
  const ch=shuffle([r,...opts]);
  return {k,html:`<div class="ask">この言葉の読みは？</div><div class="big kj">${[...w].map(c=>c===k?`<mark>${c}</mark>`:esc(c)).join('')}</div>`,ch:ch.map(esc),ans:ch.indexOf(r),exp:`${w}（${r}）`};
}
function qJuku(k){
  const [w,r,kr]=K[k].w;
  const same=QL.filter(x=>x!==k&&(K[x].w[2]===kr||K[x].on.includes(kr)));
  const rad=QL.filter(x=>x!==k&&K[x].rad&&K[x].rad===K[k].rad);
  const ds=[...new Set([...shuffle(same.filter(open)),...shuffle(rad.filter(open)),...shuffle(QL.filter(open)),...shuffle(QL)])].filter(x=>x!==k&&!w.includes(x)).slice(0,3);
  const ch=shuffle([k,...ds]);
  return {k,html:`<div class="ask">□に入る漢字は？</div><div class="big kj">${wordHTML(k)}</div><div class="ask">${esc(r)}</div>`,ch:ch.map(kjBtn),ans:ch.indexOf(k),exp:`${w}（${r}）`};
}
// item: [言葉, 読み, まちがいの選択肢に出さない書き方（辞書で許される書き方。例：断わる）]
function qOkuri(item){
  const [w,r,exc=[]]=item,k=w[0],kl=r.length-(w.length-1);
  const cand=[];for(let i=1;i<=r.length;i++)if(i!==kl)cand.push(i);
  cand.sort((a,b)=>Math.abs(a-kl)-Math.abs(b-kl));
  const opts=[...cand.map(i=>k+r.slice(i)),k+r].filter(c=>!exc.includes(c)).slice(0,3);
  const ch=shuffle([w,...opts]);
  return {k,html:`<div class="ask">正しい送りがなはどれ？</div><div class="sent"><em>${esc(r)}</em></div>`,ch:ch.map(c=>`<span class="kj" style="font-size:40px">${esc(c)}</span>`),ans:ch.indexOf(w),exp:`「${w}」と書くよ`};
}
function qDouon(item){
  const [s,a,o,h]=item;const ch=shuffle([a,...o]);
  return {k:[...a].find(c=>QL.includes(c))||[...a].find(c=>K[c])||null,html:`<div class="ask">（　）に合う漢字はどれ？</div><div class="sent kj">${esc(s).replace(/（(.+?)）/,'<em>（$1）</em>')}</div>`,ch:ch.map(c=>`<span class="kj" style="font-size:40px">${esc(c)}</span>`),ans:ch.indexOf(a),exp:h};
}
function qBushu(k){
  const P=K[k].parts,lab=el=>RADN[el]?RADN[el]:(el&&!/^CDP/.test(el)?el:'');
  if(Math.random()<.55){
    const els=P.map(p=>p[0]).filter(Boolean);
    const sh=COMBO.filter(x=>x!==k&&open(x)&&K[x].parts.some(p=>els.includes(p[0])));
    const ds=[...new Set([...shuffle(sh),...shuffle(COMBO.filter(open)),...shuffle(COMBO)])].filter(x=>x!==k).slice(0,3);
    const ch=shuffle([k,...ds]);
    return {k,html:`<div class="ask">組み合わせると どの漢字になる？</div><div class="parts">${partSVG(k,P[0][2],lab(P[0][0]))}<span class="op">＋</span>${partSVG(k,P[1][2],lab(P[1][0]))}</div>`,ch:ch.map(kjBtn),ans:ch.indexOf(k),exp:`${k}（${K[k].w[0]}）`};
  }
  const hide=Math.random()<.5?0:1,show=1-hide,pos=P[hide][1];
  const others=shuffle(COMBO.filter(x=>x!==k)).flatMap(x=>K[x].parts.filter(p=>p[1]===pos&&p[0]!==P[hide][0]).map(p=>[x,p]));
  const seen=new Set([P[hide][0]]),ds=[];for(const o of others){const key=o[1][0]||o[0];if(!seen.has(key)){seen.add(key);ds.push(o)}if(ds.length>=3)break}
  const all=shuffle([[k,P[hide]],...ds]);
  return {k,html:`<div class="ask">「<span class="kj" style="font-size:30px">${k}</span>」を作るには、どのパーツが足りない？</div><div class="parts">${partSVG(k,P[show][2],lab(P[show][0]))}<span class="op">＋</span><span class="part"><svg viewBox="0 0 109 109"><text x="54.5" y="72" font-size="50" text-anchor="middle" fill="#ff5d73" font-weight="900">？</text></svg>&nbsp;</span></div>`,
    ch:all.map(o=>`<svg viewBox="0 0 109 109"><g stroke="currentColor" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round">${o[1][2].map(i=>`<path d="${K[o[0]].p[i]}"/>`).join('')}</g></svg>`),ans:all.findIndex(o=>o[0]===k),exp:`${k}（${K[k].w[0]}）`};
}
// n問つくる。used: もう出した問題のキー（「習ってない」で入れかえるときに同じ問題を出さない）
// 問題の ny は「習ってない」を押したときに出さないようにする字、key は問題を見分けるためのもの
const dkj=item=>[...item[1]].filter(c=>K[c]);
function makeQs(type,n=10,used=[]){
  const fresh=k=>open(k)&&!used.includes(k);
  const learnedFirst=n=>{const A=QL.filter(fresh),L=A.filter(k=>kid().srs[k]);return [...shuffle(L).slice(0,Math.ceil(n/2)),...shuffle(A)].filter((v,i,a)=>a.indexOf(v)===i).slice(0,n)};
  const tag=(q,key,ny)=>({...q,key,ny});
  if(type==='yomi')return learnedFirst(n).map((k,i)=>tag(i%2?qJuku(k):qYomi(k),k,[k]));
  if(type==='okuri')return pick(OKURI().filter(o=>fresh(o[0][0])),n).map(o=>tag(qOkuri(o),o[0][0],[o[0][0]]));
  if(type==='douon')return pick(DOUON().filter(d=>dkj(d).every(open)&&!used.includes(d[0])),n).map(d=>tag(qDouon(d),d[0],dkj(d)));
  if(type==='bushu')return shuffle(COMBO.filter(fresh)).slice(0,n).map(k=>tag(qBushu(k),k,[k]));
}
const QT={yomi:'読み・熟語',okuri:'送りがな',douon:'使い分け',bushu:'部首パズル'};
function quiz(opt){
  const qs=makeQs(opt.type);let i=0,score=0,wrong=[];
  if(!qs.length){toast('出せる問題がないよ。漢字いちらんで「習ったよ」にもどしてね');go('home');return}
  const show=()=>{
    if(i>=qs.length)return i?quizDone():go('home');
    const q=qs[i];let done=false;
    V.innerHTML=`<div class="qbox"><div class="qhead"><b>${QT[opt.type]}</b><span class="prog">${i+1} / ${qs.length}　正解 ${score}</span></div><div class="bar"><i style="width:${i/qs.length*100}%"></i></div>
     <div class="q">${q.html}<div class="ch">${q.ch.map((c,j)=>`<button data-j="${j}">${c}</button>`).join('')}</div><div class="exp" id="exp"></div><div id="nxw">${q.ny.length?'<button class="btn s" id="notyet" style="margin-top:14px">習ってない</button>':''}</div></div></div>`;
    if(q.ny.length)$('#notyet').onclick=()=>{if(done)return;done=true;setNotyet(q.ny,true);
      toast(`${q.ny.map(c=>`「${c}」`).join('')}は もう出さないよ（習ったら いちらんで もどしてね）`);
      const nx=makeQs(opt.type,1,qs.map(x=>x.key))[0]; // 別の問題に入れかえる
      if(nx)qs[i]=nx;else qs.splice(i,1);show()};
    V.querySelector('.ch').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||done)return;done=true;const j=+b.dataset.j,ok=j===q.ans;
      V.querySelectorAll('.ch button')[q.ans].classList.add('yes');
      if(ok){score++;sOk();$('#exp').innerHTML=`<span style="color:var(--ok);font-size:24px">◯ 正解！</span>　${esc(q.exp)}`}
      else{b.classList.add('no');sNg();wrong.push(q);$('#exp').innerHTML=`<span style="color:var(--acc);font-size:24px">✕ ざんねん</span>　${esc(q.exp)}`;if(q.k)srs(q.k,false)}
      mark(ok,q.k,opt.type);
      $('#nxw').innerHTML=`<button class="btn" id="nx" style="margin-top:14px">${i+1<qs.length?'つぎへ':'けっかを見る'}</button>`;$('#nx').onclick=()=>{i++;show()};
    });
  };
  const quizDone=()=>{
    V.innerHTML=`<div class="qbox"><div class="q res"><div class="ask">${QT[opt.type]} おしまい</div><div class="sc">${score}<small style="font-size:32px">/${qs.length}</small></div>
     <p style="font-size:22px;font-weight:900">${score===qs.length?'パーフェクト！':score>=7?'よくできました！':'まちがえた漢字は ふくしゅうに入れたよ'}</p>
     <div class="row" style="justify-content:center"><button class="btn" id="again">もう一回</button><button class="btn s" id="hm">ホームへ</button></div></div></div>`;
    $('#again').onclick=()=>go('quiz',opt);$('#hm').onclick=()=>go('home');
  };
  show();
}

/* ---------- list & detail ---------- */
function kanjiList(){
  const k=kid();
  const ny=notyet();
  V.innerHTML=`<h2>${gradeLabel(grades())}の漢字 ${KL.length}字</h2><div class="legend"><span><i></i>まだ</span><span><i style="background:color-mix(in srgb,var(--sun) 45%,var(--card))"></i>れんしゅう中</span><span><i style="background:var(--ok);border-color:var(--ok)"></i>書けた</span><span><i class="nyi"></i>習ってない</span></div>
  <div id="klists">${grades().map(g=>`<h3>${g}年生（${GL[g].length}字・書けた字 ${GL[g].filter(c=>k.passed[c]).length}）</h3>
  <div class="klist">${GL[g].map(c=>`<button class="kj ${ny[c]?'ny':k.passed[c]?'l2':k.srs[c]?'l1':''}" data-k="${c}">${c}</button>`).join('')}</div>`).join('')}</div>`;
  $('#klists').addEventListener('click',e=>{const b=e.target.closest('.klist button');if(b)go('detail',b.dataset.k)});
}
function detail(k){
  const D=K[k],s=kid().srs[k],ny=!!notyet()[k];
  V.innerHTML=`<button class="btn s" id="bk">← いちらん</button>
  ${ny?`<div class="nybox"><p>この字は「習ってない」にしているので、かきとりやクイズに出ないよ。</p><button class="btn" id="learned">習ったよ</button></div>`:''}
  <div class="det" style="margin-top:16px"><div class="padbox" style="width:min(380px,88vw)"><svg id="pad" viewBox="0 0 109 109"><line class="g" x1="54.5" y1="0" x2="54.5" y2="109"/><line class="g" x1="0" y1="54.5" x2="109" y2="54.5"/><g stroke="#e6e6ea" stroke-width="5">${D.p.map(d=>`<path d="${d}"/>`).join('')}</g><g id="an" stroke="#1d2238" stroke-width="5"></g></svg></div>
  <div><h2 class="kj" style="font-size:44px">${k}</h2><dl>
  <dt>画数</dt><dd>${D.p.length}画</dd>
  <dt>音読み</dt><dd>${esc(D.on.map(kata).join('・')||'—')}</dd>
  <dt>訓読み</dt><dd>${esc(D.kun.slice(0,4).map(x=>x.replace('.','（')+(x.includes('.')?'）':'')).join('・')||'—')}</dd>
  <dt>部首</dt><dd>${D.rad?`<span class="kj">${esc(D.rad)}</span>${RADN[D.rad]?'（'+RADN[D.rad]+'）':''}`:'—'}</dd>
  <dt>ことば</dt><dd><span class="kj" style="font-size:26px">${esc(D.w[0])}</span>（${esc(D.w[1])}）</dd>
  <dt>きろく</dt><dd>${s?`◯ ${s.ok}回・△ ${s.ng}回`:'まだ書いていない'}</dd></dl>
  <div class="row" style="margin-top:18px"><button class="btn y" id="pl">書き順を見る</button><button class="btn s" id="tr">なぞって練習</button><button class="btn" id="ts">テストする</button></div>
  <p style="color:var(--sub);font-size:14px">※ 訓読みには中学校で習う読みもふくまれます</p></div></div>`;
  $('#bk').onclick=()=>go('list');
  if(ny)$('#learned').onclick=()=>{setNotyet([k],false);toast(`「${k}」を また出すね`);detail(k)};
  $('#pl').onclick=()=>playOrder($('#an'),k);
  $('#tr').onclick=()=>go('write',{list:[k],trace:true,title:'なぞり練習'});
  $('#ts').onclick=()=>go('write',{list:[k],title:'テスト'});
  playOrder($('#an'),k);
}

/* ---------- zukan ---------- */
function zukan(){
  const k=kid(),st=totalOf(k),mine=friends();
  const now=new Date(),y=now.getFullYear(),m=now.getMonth(),first=new Date(y,m,1).getDay(),dim=new Date(y,m+1,0).getDate();
  const cells=[...'日月火水木金土'].map(d=>`<div class="hd">${d}</div>`).join('')+Array(first).fill('<div class="hd"></div>').join('')+
    Array.from({length:dim},(_,i)=>{const ds=fmt(new Date(y,m,i+1));return `<div class="${k.days[ds]||other.dates.includes(ds)?'st':''} ${ds===today()?'td':''}"><span>${i+1}</span></div>`}).join('');
  V.innerHTML=`<h2>なかま ${mine.length} / ${CH.length}</h2>
  <div class="chars">${CH.map(c=>{const has=mine.includes(c);const need=c.need,all=need&&need[0]==='all';
    if(isDated(c)){const n=has?null:monthCount(c,st.dates,today()),to=need[1][1];return `<div class="chr">${charPic(c,!has)}<b>${has?c.name:'？？？'}</b><small>${seasonText(c,has,today())}</small>${n===null?'':`<div class="pb"><i style="width:${n/to*100}%"></i></div><small>${n} / ${to}</small>`}</div>`}
    const v=!need?1:all?KL.filter(x=>k.passed[x]).length:Math.min(st[need[0]],need[1]),max=!need?1:all?KL.length:need[1];
    return `<div class="chr">${charPic(c,!has)}<b>${has?c.name:'？？？'}</b><small>${!need?'さいしょのなかま':all?NEEDTXT.all:`${NEEDTXT[need[0]]} ${need[1]}${need[0]==='days'?'こ':need[0]==='passed'?'字':'問'}`}</small>${need&&!has?`<div class="pb"><i style="width:${v/max*100}%"></i></div><small>${v} / ${max}</small>`:''}</div>`}).join('')}</div>
  <h3>${m+1}月のスタンプ（ぜんぶで ${st.days}こ）</h3><div class="cal">${cells}</div>`;
}

/* ---------- boot ---------- */
try{
  await loadProfiles();
  me=current();
  if(!me)location.replace('../'); // だれがやるかは、まなび道場のホームで選ぶ
  else{
    renderWho();
    watchCharPics();
    await sync.init();
    let fromMenu=false;
    try{fromMenu=sessionStorage.getItem(PKEY)==='1';sessionStorage.removeItem(PKEY)}catch(e){}
    if(location.hash==='#parent'){history.replaceState(null,'',location.pathname);fromMenu?parentScreen():parentGate()}
    else start();
  }
}catch(e){
  console.error(e);
  card('<h2>記録の保存場所を開けませんでした</h2><p>アプリを閉じて開き直してから、もう一度ためしてください。</p><button class="btn" id="retry">もう一度</button>');
  $('#retry').onclick=()=>location.reload();
}
