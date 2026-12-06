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
