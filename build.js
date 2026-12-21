// src/maimai-rating.js を圧縮して dist/ に出力し、起動用ブックマークレットと導入ページを作る
const fs = require('fs');
const { minify } = require('terser');

// 本体の置き場所（公開リポジトリを jsDelivr 経由で配信）
const SCRIPT_URL = 'https://cdn.jsdelivr.net/gh/yoshi1227/maimai-rating@main/dist/maimai-rating.min.js';

(async () => {
  const src = fs.readFileSync(__dirname + '/src/maimai-rating.js', 'utf8');
  const { code } = await minify(src, { ecma: 2020, compress: true, mangle: true, format: { comments: false, ascii_only: true } });
  fs.mkdirSync(__dirname + '/dist', { recursive: true });
  fs.writeFileSync(__dirname + '/dist/maimai-rating.min.js', code + '\n');

  // 起動用（短い）: 本体の script タグを差し込むだけ。Date.now() でブラウザのキャッシュを避ける
  const loader =
    "javascript:(d=>{let s=d.createElement('script');s.src='" + SCRIPT_URL + "?'+Date.now();d.body.append(s)})(document)";
  fs.writeFileSync(__dirname + '/dist/bookmarklet.txt', loader + '\n');

  const tpl = fs.readFileSync(__dirname + '/src/install.html', 'utf8');
  fs.writeFileSync(__dirname + '/dist/index.html', tpl.replace('__BOOKMARKLET_JSON__', JSON.stringify(loader).replace(/</g, '\\u003c')));
  console.log('loader length:', loader.length, '/ script bytes:', code.length);
})();
