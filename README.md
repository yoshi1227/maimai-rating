# maimai DX レート詳細ツール

maimai でらっくす NET（maimaidx.jp）にログインした状態で実行するブックマークレット。
全スコアと譜面定数（otoge-db）から、新曲枠15曲・旧曲枠35曲のレートを計算して表示する。

- `src/maimai-rating.js` … 本体（読みやすい形）
- `src/install.html` … 導入ページのテンプレート
- `build.js` … `dist/bookmarklet.txt` と導入ページ `dist/index.html` を作る（`npm i && node build.js`）
- `test/` … maimai.net を模したページでの動作テスト

## 計算方法
- 1譜面のレート = floor(定数 × min(達成率, 100.5%) × ランク係数)
- 合計 = 新曲枠（最新バージョンの曲）上位15 + 旧曲枠 上位35
- 新曲の判定は otoge-db の `version` の上3桁が最新のもの

## テスト
```
node test/run-test.js <music-ex.json のパス>
python3 test/check.py test/expected.json
```
