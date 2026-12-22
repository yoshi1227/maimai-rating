// maimai.net を模したページでブックマークレットを実行し、計算結果を Python 独立実装と突き合わせる
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const db = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const bm = fs.readFileSync(path.join(__dirname, '../dist/bookmarklet.txt'), 'utf8').trim();

// 疑似スコア: MASTER と EXPERT を中心に乱数で
let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const diffs = ['bas', 'adv', 'exp', 'mas', 'remas'];
const lists = [[], [], [], [], []];
const expected = [];
for (const s of db) {
  for (const [pre, kind] of [['dx_lev_', 'dx'], ['lev_', 'std']]) {
    diffs.forEach((d, i) => {
      const lv = s[pre + d];
      if (!lv || i < 2) return;
      if (rnd() > 0.5) { lists[i].push({ title: s.title, lv, kind, ach: null }); return; } // 未プレイ
      const ach = (95 + rnd() * 5.6).toFixed(4);
      lists[i].push({ title: s.title, lv, kind, ach });
      expected.push({ title: s.title, kind, diff: d, ach, c: s[pre + d + '_i'], lv, ver: s.version });
    });
  }
}
fs.writeFileSync(path.join(__dirname, 'expected.json'), JSON.stringify(expected));
const page = (items) => `<html><body>${items.map((x) => `
<div class="w_450 m_15 p_r f_0"><div class="pointer w_450 m_15 p_3 f_0 music_master_score_back">
<img src="https://maimaidx.jp/maimai-mobile/img/music_${x.kind === 'dx' ? 'dx' : 'standard'}.png" class="music_kind_icon">
<div class="music_lv_block f_r t_c f_14">${x.lv}</div>
<div class="music_name_block t_l f_13 break">${x.title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div>
${x.ach ? `<div class="music_score_block w_120 t_r f_l f_12">${x.ach}%</div>
<div class="music_score_block w_180 t_r f_l f_12">1,234 / 2,000</div>` : ''}</div></div>`).join('')}
<div class="music_name_block">未プレイ曲</div></body></html>`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.route('https://maimaidx.jp/**', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('/home/')) return r.fulfill({ contentType: 'text/html', body: '<div class="rating_block">12345</div>' });
    if (u.pathname.includes('musicGenre/search')) return r.fulfill({ contentType: 'text/html', body: page(lists[+u.searchParams.get('diff')]) });
    return r.fulfill({ contentType: 'text/html', body: '<html><body>top</body></html>' });
  });
  await ctx.route(/otoge-db\.net|raw\.githubusercontent\.com/, (r) =>
    r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(db) }));
  await ctx.route('https://cdn.jsdelivr.net/**', (r) =>
    r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, '../dist/maimai-rating.min.js'), 'utf8') }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e));
  await p.goto('https://maimaidx.jp/maimai-mobile/home/');
  await p.evaluate((u) => { location.href = u; }, bm); // 実際のブックマークと同じく javascript: URL として実行
  await p.waitForFunction(() => /取得完了|エラー/.test(document.querySelector('#mmr-overlay .mmr-status')?.textContent || ''), null, { timeout: 30000 });
  console.log(await p.textContent('#mmr-overlay .mmr-status'));
  const cards = await p.$$eval('#mmr-overlay .mmr-card b', (els) => els.map((e) => e.textContent));
  console.log('cards', cards);
  console.log((await p.textContent('#mmr-overlay .mmr-note')).replace(/\s+/g, ' '));
  const rec = await p.$$eval('#mmr-overlay h3 + table', (ts) => [...ts[0].querySelectorAll('tbody tr')].map((tr) => tr.innerText.replace(/\s+/g, ' ')));
  console.log('recommend:\n' + rec.join('\n'));
  const req = []; ctx.on('request', () => {});
  await p.screenshot({ path: path.join(__dirname, 'screenshot.png') });
  await browser.close();
})();
