---
name: verify
description: まなび道場を実際に開いて子どもと同じように操作し、今回の変更が本当に動くかを iPhone・iPad・パソコンの大きさで確かめる。画面・教材・記録・復習にかかわる変更のあと、コミットの前に使う。「動くか確かめて」「画面を見て」「verify」でも使う。説明文やテストだけの変更には使わない。
---

# まなび道場を動かして確かめる

自動テスト（`npm test`）は、前からの決まりが壊れていないかを見るもの。ここでは、今回変えたところをアプリで触り、画面を目で見る。どちらかで、もう一方の代わりにはしない。

## 手順

1. `git diff` と `git status` を見て、子どもや保護者から見て何が変わるかを1〜3行で書き出す。それを確かめる項目にする
2. 下の見本をもとに、操作を `test-results/verify/` の中に書いて動かす（Gitの対象外。リポジトリの一番上で実行する）
3. できた写真を1枚ずつ開いて、「見るところ」に照らす。写真を撮っただけで合格にしない
4. 今回の変更が原因の不具合は直して、もう一度動かす。前からあった不具合は、直さずに報告する
5. 「報告」の形で伝える

## 動かし方

初回だけ `npm install` と `npx playwright install chromium webkit`。

```js
// test-results/verify/try.mjs → node test-results/verify/try.mjs
import {verify} from '../../.claude/skills/verify/open.mjs';
import {setRange, fb, next} from '../../tests/helpers.js';

await verify(async ({page, shot, later}) => {            // テストAのホームから始まる
  await setRange(page, ['math-g1-add'], 'math');        // 「出すはんい」で単元をえらぶ
  await page.locator('[data-mode=calculation]').click();
  await page.locator('[data-key="9"]').click(); await page.locator('[data-key="9"]').click();
  await page.locator('[data-check]').click(); await fb(page).waitFor();
  await shot('wrong');                                   // test-results/verify/iphone-wrong.png など3枚
  await page.getByRole('button', {name: 'こたえを見る'}).click(); await next(page);
  await later(1);                                        // 次の日に開き直す
  await page.locator('[data-go=math]').click(); await page.locator('[data-mode=review]').waitFor();
  await shot('nextday');                                 // 「きょうの復習 1もん」
});
```

- `open.mjs` が、サーバー（4175番）・架空の子ども2人・仮の保存場所・仮の読み上げを用意する。画面のエラー、横のはみ出し、途中で止まったことは「要確認」と出る
- 2つ目の引数で変えられる：`{names: ['iphone']}`（機種をしぼる）、`{date: '2027-01-05'}`（季節限定の仲間など）、`{voice: false}`（音が出ない端末のつもり）
- 操作の書き方は `tests/helpers.js` と、同じ教科の `tests/*.spec.js` にある。漢字・ログイン・端末どうしの共有は `tests/kanji.spec.js` と `tests/cloud.spec.js` のやり方に合わせ、`fake` に仮の利用者を足す

## 安全のための決まり

- 本番の保存場所（Supabase）にログインしない。公開中のアプリで記録を作らない
- 子どもの名前と記録は架空のものだけ。実際の記録のファイルを読み込まない

## 触り方

変えたところに関係するものだけでよい。

- 最後まで解いて、結果の画面まで進む
- わざと間違える → ヒント → 答えを見る → 次へ
- 途中でやめる、もう1人の子に切り替える。もう1人の記録に混ざらないこと
- 記録や復習を変えたら、`later(1)` で次の日の復習まで見る
- 音にかかわる変更は、`{voice: false}` でも先へ進めること

## 見るところ

- **使いやすさ**：次に何を押すかが、説明を読まなくても分かる。押すところが小さすぎない、重ならない
- **見た目**：文字が切れない、ボタンの中で変な所で折り返さない。絵が出ていて、何の絵か分かる。前からある画面と同じ見た目になっている
- **答えがばれない**：見出し・単元名・ヒント・選択肢の絵が、答えや解き方を先に教えていない
- **言葉**：1・2年生の問題文・ヒント・説明に、習っていない漢字がない。英語の単語や文が、その学年に長すぎない
- **気持ち**：間違えたときの言葉が、責める言い方や負けた感じになっていない
- **数**：ホーム・結果・おうちの人のページの数が食い違わない。違う数え方なら、画面に書いてある

## 報告

- **確かめたこと**：操作と結果。機種名も書く
- **見つけたこと**：直したもの／前からあって直していないもの
- **実機で見てほしいこと**：下から、今回の変更に関係するものだけを、そのまま試せる文で書く

パソコンの WebKit は本物の Safari ではない。次は、ここでは確かめられない。「確認した」と書かず、実機の確認にまわす。

- 読み上げの声と発音の聞こえ方、録音とマイク
- 指や Apple Pencil で書く感じ、手のひらの誤タッチ
- ホーム画面のアイコンから開いたときの、ログインと記録の残り方

「動作済み」と言ってよいのは、自動テストと実機の両方で確認できたものだけ。
