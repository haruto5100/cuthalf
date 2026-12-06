# CutHalf

図形をスワイプで一刀両断し、ぴったり50%ずつに切る1スワイプ計測ゲーム。
ビルド不要。`index.html` をブラウザで開けば動きます。

## ファイル構成

| ファイル | 中身 |
|---|---|
| `index.html` | 画面の骨組み（ヘッダー、盤面、各パネル）とフォント読み込み |
| `style.css` | 見た目（色の変数、シート、ボタン、アニメーション、スマホ・ダークモード） |
| `script.js` | ゲーム処理（図形、ステージ、モード、保存、描画、効果音） |

## よく触る場所（script.js）

- 図形を追加：`MAKERS` に形、`KNAMES` に名前、`KIND` に分類を追加
- ステージ難易度：`WORLDS`、`stageCfg`
- ★の基準：`starReq`
- モード：`MODES`、`MODE_ORDER`
- 実績：`ACH`

## 保存データ（localStorage）

`cuthalf-prog`（★）、`cuthalf-best`（エンドレス）、`cuthalf-modes`（各モードのベスト）、
`cuthalf-daily`（デイリー）、`cuthalf-stats`（通算・図鑑・実績）、`cuthalf-settings`（設定）。
キー名や中身の形を変えると既存プレイヤーの記録に影響するので注意。

## Android でアプリとして動かす（PWA）

`manifest.webmanifest`（アプリ名・アイコン・表示方法）と `sw.js`（オフライン対応）で、ホーム画面に追加できるアプリになります。
ホーム画面への追加とオフライン動作には HTTPS 配信が必要なので、GitHub Pages を使います。

1. GitHub のリポジトリで Settings → Pages → Branch を `main` / `/ (root)` にして Save
2. 数分後、Android の Chrome で `https://haruto5100.github.io/cuthalf/` を開く
3. メニュー（︙）→「ホーム画面に追加」→「インストール」
4. ホーム画面の CutHalf アイコンから起動（全画面・アドレスバーなしで動く）

- 更新を反映するには：push して Pages の更新後、アプリを一度閉じて開き直す（2回開くと確実）
- 配信するファイルを増やしたら `sw.js` の `SHELL` に追加し、`VERSION` を上げる
- アイコンの元データは `icons/icon.svg`。PNG（192/512）はこれから書き出したもの
