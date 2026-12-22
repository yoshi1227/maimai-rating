# maimai DX レート詳細ツール

maimai でらっくす NET（maimaidx.jp）にログインした状態で実行するブックマークレット。
EXPERT 以上のスコアと譜面定数（otoge-db）から、新曲枠15曲・旧曲枠35曲のレートを計算し、レート上げにおすすめの譜面と一緒に表示する。

- `src/maimai-rating.js` … 本体（読みやすい形）
- `src/install.html` … 導入ページのテンプレート
- `build.js` … `dist/bookmarklet.txt` と導入ページ `dist/index.html` を作る（`npm i && node build.js`）
- `test/` … maimai.net を模したページでの動作テスト

## 計算方法
- 1譜面のレート = floor(定数 × min(達成率, 100.5%) × ランク係数)
- 合計 = 新曲枠（最新バージョンの曲）上位15 + 旧曲枠 上位35
- 新曲の判定は otoge-db の `version` の上3桁が最新のもの
- BASIC / ADVANCED は読み込まない

## おすすめの選び方
- 定数が近い（±0.2〜0.6）プレイ済み譜面の達成率から、その定数で「普段取れる達成率」を出す
- プレイ済み: 上位25%の達成率までのランク、または あと0.5%以内のランク（SSS+ を除く）を目標にする
- 未プレイ: 中央値の達成率以下で一番上のランクを目標にする
- 目標を達成したときの上昇幅（枠内なら今のレートとの差、枠外なら枠の最下位との差）が大きい順に15件

## テスト
```
node test/run-test.js <music-ex.json のパス>
python3 test/check.py test/expected.json
```
