# まなび道場

小学1〜6年生向けの学習アプリです。1つのアプリの中に、教科を足していきます（英語は、単語カード・スペルパズル・英文パズル・英会話・リスニング・発音チャレンジ・復習・単語図鑑の8つのモードがあり、問題は5年生の「好きなものを伝えよう」から順に足しています。英語はメニューからすぐ始められ、どの単元を出すかはアプリがえらびます）。

- 変換作業のいらない静的サイト（HTML・CSS・JavaScript）
- 子どもごとの記録は、使っている端末の中（IndexedDB）だけに保存します。外部には送りません
- 発音チャレンジの録音は、画面のメモリの中だけに置き、次へ進むと消えます。保存も送信もしません
- 記録は保護者メニューから、ファイルに書き出し・読み込みができます

| 場所 | 中身 |
|---|---|
| `js/app/` | 画面と移動 |
| `js/core/` | 保存、習熟度、書き出し、音声（全教科で共通） |
| `js/subjects/` | 教科。登録表は `index.js`、作り方の見本は `sample/` |
| `content/` | 教材データ（教科ごとの `units.json` と、単元ごとの問題） |
| `tools/check-content.mjs` | 教材のまちがい探し |
| `tests/` | 自動テスト |

## 単元を足す

1. `content/<教科>/<単元ID>.json` に問題を書く（UTF-8で保存）
2. `content/<教科>/units.json` のその単元を `"status": "open"` にし、`targets` に「覚えること」と「技能」を書く
3. `npm run check` でまちがいがないか確かめる

一度公開した問題や単元のIDは、変えたり使い回したりしないでください（学習記録とつながっているため）。

### 英語の教材ファイル

`content/sample/sample-g5-english.json` が見本です。

- `words`：ことばの一覧。単語カード・スペルパズル・リスニング（1語）・発音・図鑑は、ここから自動でできます（空白やハイフンの入った語は、スペルパズルには出ません）。絵があれば `"image": "assets/…"` を足します。長くてむずかしい語は `"spell": false` でスペルパズルから外せます。`theme`（なかま）は図鑑の分類とリスニングの選択肢に、`ex`・`exJa`（例文と意味）は図鑑に使います
- `questions`：英文パズル（`sentence-order`）・英会話（`dialogue`）・文のリスニング（`listening`。読み上げる文は `sayText`）。発音には英文パズルの文も使います。`acceptedOrders` の1つ目がお手本で、ほかにも正しい並びがあれば続けて書きます
- `targets` の技能は、スペルパズルが `spell`、英文パズルが `sentence`、英会話が `dialogue`、リスニングが `listen` です。復習は、この技能ごとに復習日が来たものを出します

## 教科を足す

1. `js/subjects/<教科>/index.js` を作る（`sample/index.js` が見本）
2. `content/<教科>/units.json` を作る
3. `js/subjects/index.js` の登録表を直す（`direct: true` にすると、教科をえらんですぐモードが並ぶ。書かなければ、先に単元をえらぶ）

## 手元で動かす

```sh
npm install
npx playwright install chromium webkit   # 初回だけ
npm run serve                            # http://localhost:4174
npm test
```

公開するたびに `js/version.js` の版を上げてください。フォントは Google Fonts の Klee One・Yomogi・Andika（SIL Open Font License）を読み込んでいます。`assets/english/` の絵（`.webp`）は、このアプリのために画像生成AI（OpenAI）で作ったものです。時計と数字（`.svg`）はプログラムで描いたものです。
