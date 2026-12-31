// 教科の登録表。教科を足すときは、js/subjects/ に教科のフォルダを作り、ここに1行足す（ホームや記録の処理は直さなくてよい）。
//   status … open：使える / guide：案内だけ出す / coming：準備中 / test：保護者メニューで表示を入れたときだけ出す
//   direct … true：教科をえらぶとすぐモードが並ぶ。学年と単元は「出すはんい」でいくつでも選べ、その中のまだ解いていない問題を出す / 書かない：先に単元をえらぶ
//   href   … 別のページとして作ってある教科（漢字）。保護者メニューでチェックを外した端末では、カードを押せず note を出す
//   mark・color … スタンプのカレンダーに出す、教科の印（1文字）と色（白い文字が読める濃さにする）
//   load   … 教科の本体。中身の決まりは js/subjects/sample/index.js を見本にする
export const SUBJECTS = [
  {id: 'kanji', title: '漢字', mark: '漢', color: '#c73a52', icon: '書', tint: '#F7E8D0', status: 'guide', note: 'いまは、かんじ道場のアイコンからひらいてね', href: 'kanji/', hrefNote: 'かく・よむ'},
  {id: 'english', title: '英語', mark: '英', color: '#2b67c4', icon: 'Aa', tint: '#E0EBFC', status: 'open', direct: true, note: 'きく・くみたてる', load: () => import('./english/index.js')},
  {id: 'math', title: '算数', mark: '算', color: '#1f7a55', icon: '＋−', tint: '#DCEFE4', status: 'open', direct: true, note: 'けいさん', load: () => import('./math/index.js')},
  {id: 'science', title: '理科', mark: '理', color: '#7a4fc0', icon: '観', tint: '#EAE2F7', status: 'coming'},
  {id: 'social', title: '社会', mark: '社', color: '#a8590f', icon: '地', tint: '#F9E5DC', status: 'coming'},
  {id: 'sample', title: 'おためし', mark: '試', color: '#6e655c', icon: '試', tint: '#EEE9DF', status: 'test', note: '動作をたしかめるための教科', load: () => import('./sample/index.js')},
];
const usable = s => s && (s.status === 'open' || s.status === 'test');
export const subjectInfo = id => SUBJECTS.find(s => s.id === id) || null;
export async function loadSubject(id) {
  const s = subjectInfo(id);
  return usable(s) ? {...s, ...(await s.load()).default} : null;
}
