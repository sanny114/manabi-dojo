// キャラクター（なかま）の定義と、画像がないときのSVG描画
export const CH=[
 {id:'fude',name:'ふでまる',c:'#ffd88a',ear:'none',acc:'brush',need:null,say:'いっしょに書こう！'},
 {id:'usa',name:'すずぴょん',c:'#ffb8cc',ear:'bunny',acc:'none',need:['days',2],say:'2日目もきてくれたね'},
 {id:'neko',name:'もじにゃん',c:'#ffab5e',ear:'cat',acc:'none',need:['correct',30],say:'正解30こ、すごいにゃ'},
 {id:'tori',name:'ことりん',c:'#8fd3ff',ear:'bird',acc:'none',need:['days',5],say:'5日つづけたね！'},
 {id:'hana',name:'はなっぴ',c:'#c9a7ff',ear:'round',acc:'flower',need:['correct',100],say:'100問正解のお祝い！'},
 {id:'kuma',name:'くまごろう',c:'#c68b59',ear:'round',acc:'none',need:['passed',20],say:'20字も書けたクマ'},
 {id:'hoshi',name:'ほしぽん',c:'#ffe14d',ear:'none',acc:'star',need:['days',10],say:'10日分のスタンプだ'},
 {id:'kumo',name:'くもじい',c:'#dfe6f2',ear:'none',acc:'cloud',need:['correct',300],say:'ほっほ、300問とな'},
 {id:'ryu',name:'りゅうた',c:'#5bd1a5',ear:'horn',acc:'none',need:['passed',100],say:'100字マスター！'},
 {id:'kira',name:'きらりん',c:'#ff7ab6',ear:'bunny',acc:'crown',need:['all',1],say:'えらんだ学年の字、ぜんぶ書けたね！'},
 {id:'kame',name:'こつかめ',c:'#96e8d8',ear:'none',acc:'none',need:['days',30],say:'30日分、こつこつ すごいカメ'},
 {id:'fuku',name:'ほーはかせ',c:'#5b63b5',ear:'cat',acc:'none',need:['correct',500],say:'500問！きみも はかせだホー'},
 {id:'mochi',name:'もこもち',c:'#f3e3cf',ear:'round',acc:'none',need:['season',['01-01','01-15']],say:'あけまして おめでとうメェ'},
 {id:'pen',name:'ぺんたろう',c:'#3f4c9a',ear:'none',acc:'none',need:['days',50],say:'50日分、よちよち ここまで きたね'},
 {id:'kitsune',name:'こんすけ',c:'#ff9d45',ear:'cat',acc:'none',need:['correct',800],say:'800問！ばけるくらい すごいコン'},
 {id:'kujira',name:'くじまる',c:'#8cc8f5',ear:'none',acc:'none',need:['correct',1000],say:'1000問！海より 大きな がんばりだ'},
 {id:'yuki',name:'ゆきまる',c:'#dcecf8',ear:'none',acc:'none',need:['month',['01',10]],say:'1月に 10日も！ゆきも とけちゃう がんばりだ'},
 {id:'oni',name:'おにっぴ',c:'#f58a8a',ear:'horn',acc:'none',need:['month',['02',10]],say:'おには そと？なかまに いれて！'},
 {id:'chou',name:'ひらりん',c:'#ffc4d9',ear:'bunny',acc:'flower',need:['month',['03',10]],say:'10日 できたね。はるが きたよ'}
];
// かんじ道場にもいる10体。漢字の記録（かんじ道場と共通）に書くのは、この10体だけ。ここより後に足した仲間は書かない
export const SHARED=new Set(['fude','usa','neko','tori','hana','kuma','hoshi','kumo','ryu','kira']);
// all: 選んでいる学年の字をぜんぶ書けたら（学年を変えると数も変わる）
export const NEEDTXT={days:'スタンプ',correct:'正解',passed:'書けた字',all:'えらんだ学年の字をぜんぶ書く'};
// season: 毎年この期間（月-日。年はまたがない）に、スタンプを1こもらったら
export const inSeason=(c,date)=>c.need?.[0]==='season'&&date.slice(5)>=c.need[1][0]&&date.slice(5)<=c.need[1][1];
// month: その月（何年でもよい）に、スタンプをこの数だけもらったら。続けた日でなくてよい。とどかなかった子は、次の年の同じ月にまた会える
export const metInMonth=(c,dates)=>{const [m,n]=c.need[1],by={};return dates.some(d=>d.slice(5,7)===m&&(by[d.slice(0,4)]=(by[d.slice(0,4)]||0)+1)>=n)};
// いまがその月なら、今月のスタンプの数。ちがう月なら null（一覧で、あといくつかを出すため）
export const monthCount=(c,dates,today)=>c.need?.[0]==='month'&&today.slice(5,7)===c.need[1][0]?dates.filter(d=>d.slice(0,7)===today.slice(0,7)).length:null;
// 期間や月が決まっている仲間の、一覧に出す文（HTML）
export const isDated=c=>c.need?.[0]==='season'||c.need?.[0]==='month';
export function seasonText(c,has,today){
  const [from,to]=c.need[1],m=+from.slice(0,2);
  if(c.need[0]==='month'&&!has&&today.slice(5,7)===from)return `${m}月の<br>スタンプ ${to}こ`;
  return has?`${m}月の なかま`:inSeason(c,today)?`${+to.slice(0,2)}月${+to.slice(3)}日までに<br>スタンプ 1こ`:`${m}月に 会えるよ`;
}
// 絵は assets/characters/{id}.png。画面を先に出し、絵はとどいたら出る。読めなかったときは、下のSVGで描いた図に替える。
// まだ仲間になっていない子は、画像をCSSでシルエットにする（.chimg.lock）
export const charImg=id=>new URL(`../assets/characters/${id}.png`,import.meta.url).href; // まなび道場のホームからも使うので、このファイルからの場所で書く
export const charPic=(c,lock)=>`<img class="chimg${lock?' lock':''}" data-ch="${c.id}" src="${charImg(c.id)}" alt="${lock?'まだひみつ':c.name}" draggable="false">`;
// 読めなかった絵を、図に替える（漢字のページで1回だけ呼ぶ）
export const watchCharPics=()=>document.addEventListener('error',e=>{
  const i=e.target,c=i instanceof HTMLImageElement&&CH.find(x=>x.id===i.dataset.ch);
  if(c)i.outerHTML=charSVG(c,i.classList.contains('lock'));
},true);
function charSVG(c,lock){
  const f=lock?'#c3c7d6':c.c,d=lock?'#a7abbd':'rgba(0,0,0,.12)';
  const ear={bunny:`<ellipse cx="42" cy="22" rx="9" ry="24" fill="${f}"/><ellipse cx="78" cy="22" rx="9" ry="24" fill="${f}"/>`,
   cat:`<path d="M26 44 30 12 52 34Z M94 44 90 12 68 34Z" fill="${f}"/>`,
   round:`<circle cx="30" cy="38" r="13" fill="${f}"/><circle cx="90" cy="38" r="13" fill="${f}"/>`,
   bird:`<path d="M60 30 C52 10 66 6 64 22 C72 8 80 16 66 32Z" fill="${f}"/>`,
   horn:`<path d="M38 36 30 8 50 30Z M82 36 90 8 70 30Z" fill="${lock?f:'#ffe08a'}"/>`,none:''}[c.ear];
  const acc=lock?'':{brush:`<rect x="54" y="2" width="12" height="26" rx="4" fill="#8a5a2b"/><path d="M52 26h16l-8 12z" fill="#222"/>`,
   flower:`<g transform="translate(88 30)">${[0,72,144,216,288].map(a=>`<circle cx="${Math.cos(a*Math.PI/180)*7}" cy="${Math.sin(a*Math.PI/180)*7}" r="6" fill="#ff8fb1"/>`).join('')}<circle r="4" fill="#ffd23f"/></g>`,
   star:`<path d="M60 4l6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9 13-2z" fill="#ff9f1c"/>`,
   cloud:`<path d="M20 108 q-10 0 -8-10 q2-8 10-6 q4-10 14-4 q-4 20-16 20z" fill="#fff" stroke="#c9d2e3"/><path d="M48 92 q12 20 24 0" fill="#fff" stroke="#c9d2e3" stroke-width="2"/>`,
   crown:`<path d="M40 30 44 8 54 20 60 4 66 20 76 8 80 30Z" fill="#ffd23f" stroke="#e0a800" stroke-width="2"/>`,none:''}[c.acc];
  const face=lock?`<text x="60" y="84" font-size="34" text-anchor="middle" fill="#fff" font-weight="900">?</text>`:
   `<circle cx="46" cy="70" r="6" fill="#2b2b3a"/><circle cx="74" cy="70" r="6" fill="#2b2b3a"/><circle cx="48" cy="68" r="2" fill="#fff"/><circle cx="76" cy="68" r="2" fill="#fff"/>
    <ellipse cx="36" cy="82" rx="7" ry="4" fill="#ff8fa3" opacity=".7"/><ellipse cx="84" cy="82" rx="7" ry="4" fill="#ff8fa3" opacity=".7"/>
    <path d="M54 82 q6 6 12 0" stroke="#2b2b3a" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 120 120" role="img" aria-label="${lock?'まだひみつ':c.name}">${ear}<ellipse cx="60" cy="74" rx="44" ry="40" fill="${f}"/><ellipse cx="60" cy="102" rx="20" ry="9" fill="${d}"/>${face}${acc}</svg>`;
}
