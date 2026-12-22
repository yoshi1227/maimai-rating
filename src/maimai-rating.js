/*
 * maimai DX レート詳細ビューア（ブックマークレット本体）
 *
 * maimai でらっくす NET（maimaidx.jp / maimaidx-eng.com）にログインした状態で実行すると、
 *   1. EXPERT 以上のスコア一覧（ジャンル別: ALL）を取得
 *   2. 譜面定数を otoge-db の公開データから取得
 *   3. 新曲枠15曲 + 旧曲枠35曲 のレートを計算
 *   4. 普段の達成率から、レート上げにおすすめの譜面を選ぶ
 * して、ページ上にオーバーレイで表示する。
 * ID・パスワードは一切扱わない（ブラウザのログイン状態をそのまま使う）。
 */
(async () => {
  'use strict';

  const OVERLAY_ID = 'mmr-overlay';
  const SONG_DB_URLS = [
    'https://otoge-db.net/maimai/data/music-ex.json',
    'https://raw.githubusercontent.com/zvuc/otoge-db/master/maimai/data/music-ex.json',
  ];
  const DIFFS = [
    { id: 0, key: 'bas', label: 'BASIC', color: '#45c124' },
    { id: 1, key: 'adv', label: 'ADVANCED', color: '#ffba01' },
    { id: 2, key: 'exp', label: 'EXPERT', color: '#ff7b7b' },
    { id: 3, key: 'mas', label: 'MASTER', color: '#9f51dc' },
    { id: 4, key: 'remas', label: 'Re:MASTER', color: '#c48fe8' },
  ];
  // 読み込む難易度（BASIC / ADVANCED はレート対象になることがほぼ無いので省略）
  const FETCH_DIFFS = DIFFS.filter((d) => d.id >= 2);
  const NEW_COUNT = 15;
  const RECOMMEND_COUNT = 15;
  const OLD_COUNT = 35;

  // 達成率(×10000) の下限 → ランク名・係数(×10)
  const RANK_TABLE = [
    [1005000, 'SSS+', 224],
    [1004999, 'SSS', 222],
    [1000000, 'SSS', 216],
    [999999, 'SS+', 214],
    [995000, 'SS+', 211],
    [990000, 'SS', 208],
    [989999, 'S+', 206],
    [980000, 'S+', 203],
    [970000, 'S', 200],
    [969999, 'AAA', 176],
    [940000, 'AAA', 168],
    [900000, 'AA', 152],
    [800000, 'A', 136],
    [799999, 'BBB', 128],
    [750000, 'BBB', 120],
    [700000, 'BB', 112],
    [600000, 'B', 96],
    [500000, 'C', 80],
    [400000, 'D', 64],
    [300000, 'D', 48],
    [200000, 'D', 32],
    [100000, 'D', 16],
    [0, 'D', 0],
  ];
  // 「次の目標」に使う区切り（達成率×10000）
  const RANK_STEPS = [970000, 980000, 990000, 995000, 1000000, 1005000];

  // ---------- 計算 ----------
  const rankOf = (ach10k) => RANK_TABLE.find((r) => ach10k >= r[0]);

  /** 1譜面のレート。const10 = 定数×10, ach10k = 達成率×10000 */
  const songRating = (const10, ach10k) => {
    const a = Math.min(ach10k, 1005000);
    return Math.floor((const10 * rankOf(a)[2] * a) / 1e8);
  };

  /** 定数 const10 で、レートが今より上がる最小の達成率（RANK_STEPS の中から） */
  const nextTarget = (const10, ach10k) => {
    const now = songRating(const10, ach10k);
    for (const step of RANK_STEPS) {
      if (step <= ach10k) continue;
      const r = songRating(const10, step);
      if (r > now) return { ach10k: step, rating: r, gain: r - now };
    }
    return null;
  };

  // ---------- 文字列 ----------
  const norm = (s) =>
    String(s || '')
      .normalize('NFKC')
      .replace(/\s+/g, ' ')
      .trim();
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmtAch = (a10k) => (a10k / 10000).toFixed(4) + '%';
  const fmtStep = (a10k) => a10k / 10000 + '%';
  const fmtConst = (c10, est) => (c10 / 10).toFixed(1) + (est ? '?' : '');

  /** "13+" → 定数の下限(×10)。定数データが無い譜面の推定用 */
  const levelToConst10 = (lv) => {
    const m = String(lv || '').match(/(\d+)(\+?)/);
    if (!m) return 0;
    return Number(m[1]) * 10 + (m[2] ? 6 : 0);
  };

  // ---------- UI ----------
  const old = document.getElementById(OVERLAY_ID);
  if (old) old.remove();
  const overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  overlay.innerHTML = `
<style>
#${OVERLAY_ID}{position:fixed;inset:0;z-index:2147483647;background:rgba(10,12,24,.72);overflow:auto;-webkit-overflow-scrolling:touch;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;color:#1d2033;text-align:left}
#${OVERLAY_ID} *{box-sizing:border-box}
#${OVERLAY_ID} .mmr-panel{max-width:860px;margin:16px auto;background:#fff;border-radius:14px;padding:16px 14px 24px;box-shadow:0 10px 40px rgba(0,0,0,.35)}
#${OVERLAY_ID} .mmr-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
#${OVERLAY_ID} h2{font-size:18px;margin:0}
#${OVERLAY_ID} h3{font-size:15px;margin:22px 0 6px;display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:4px}
#${OVERLAY_ID} h3 small{font-weight:normal;color:#666;font-size:12px}
#${OVERLAY_ID} button{font:inherit;border:1px solid #ccd;border-radius:8px;background:#f4f5fa;padding:6px 12px;cursor:pointer;color:#1d2033}
#${OVERLAY_ID} .mmr-status{margin:12px 0;color:#444;font-size:14px;white-space:pre-wrap}
#${OVERLAY_ID} .mmr-err{color:#c0262d}
#${OVERLAY_ID} .mmr-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:12px}
#${OVERLAY_ID} .mmr-card{background:#f4f5fa;border-radius:10px;padding:10px 12px}
#${OVERLAY_ID} .mmr-card b{display:block;font-size:24px;line-height:1.2}
#${OVERLAY_ID} .mmr-card span{font-size:12px;color:#555}
#${OVERLAY_ID} .mmr-note{font-size:12px;color:#666;margin-top:8px;line-height:1.6}
#${OVERLAY_ID} table{width:100%;border-collapse:collapse;font-size:13px}
#${OVERLAY_ID} th,#${OVERLAY_ID} td{padding:5px 4px;border-bottom:1px solid #e6e7ef;vertical-align:middle}
#${OVERLAY_ID} th{font-size:11px;color:#666;font-weight:600;text-align:left;white-space:nowrap}
#${OVERLAY_ID} td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
#${OVERLAY_ID} td.t{word-break:break-all}
#${OVERLAY_ID} .mmr-diff{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}
#${OVERLAY_ID} .mmr-kind{font-size:10px;border-radius:4px;padding:0 4px;margin-left:4px;color:#fff;background:#888;white-space:nowrap}
#${OVERLAY_ID} .mmr-kind.dx{background:#e0782b}
#${OVERLAY_ID} .mmr-kind.std{background:#2b7de0}
#${OVERLAY_ID} .mmr-next{font-size:11px;color:#2a7d3f;white-space:nowrap}
#${OVERLAY_ID} tr.mmr-cand td{color:#777}
#${OVERLAY_ID} .mmr-gain{color:#d0306f;font-size:15px}
#${OVERLAY_ID} details{margin-top:8px}
#${OVERLAY_ID} summary{cursor:pointer;font-size:13px;color:#335}
</style>
<div class="mmr-panel">
  <div class="mmr-head"><h2>maimai DX レート詳細</h2><button type="button" data-close>閉じる</button></div>
  <div class="mmr-status">準備中…</div>
  <div class="mmr-body"></div>
</div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('[data-close]').addEventListener('click', () => overlay.remove());
  const statusEl = overlay.querySelector('.mmr-status');
  const bodyEl = overlay.querySelector('.mmr-body');
  const setStatus = (msg, isErr) => {
    statusEl.textContent = msg;
    statusEl.classList.toggle('mmr-err', !!isErr);
  };

  // ---------- 取得 ----------
  const base = location.origin + '/maimai-mobile/';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const fetchDoc = async (path) => {
    const res = await fetch(base + path, { credentials: 'include' });
    if (!res.ok) throw new Error(`${path} の取得に失敗しました (HTTP ${res.status})`);
    const html = await res.text();
    return new DOMParser().parseFromString(html, 'text/html');
  };

  const fetchSongDb = async () => {
    let lastErr;
    for (const url of SONG_DB_URLS) {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (res.ok) return await res.json();
        lastErr = new Error('HTTP ' + res.status);
      } catch (e) {
        lastErr = e;
      }
    }
    throw new Error('譜面定数データ（otoge-db）の取得に失敗しました: ' + (lastErr && lastErr.message));
  };

  /** スコア一覧ページから譜面を取り出す（未プレイは ach10k = null） */
  const parseScoreList = (doc, diff) => {
    const out = [];
    doc.querySelectorAll('.music_name_block').forEach((nameEl) => {
      let box = nameEl.closest('div[class*="_score_back"]');
      if (!box) {
        // 想定外の構造のときは、曲名を1つだけ含む親要素を1曲分とみなす
        box = nameEl.parentElement;
        if (!box || box.querySelectorAll('.music_name_block').length !== 1) return;
      }
      const title = nameEl.textContent;
      const lv = (box.querySelector('.music_lv_block') || {}).textContent || '';
      let ach = null;
      box.querySelectorAll('.music_score_block').forEach((el) => {
        const m = el.textContent.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*%/);
        if (m && ach === null) ach = m[1];
      });
      const kindImg = box.querySelector('img.music_kind_icon, img[src*="music_dx"], img[src*="music_standard"]');
      const src = kindImg ? kindImg.getAttribute('src') || '' : '';
      const kind = /music_dx/.test(src) ? 'dx' : /music_standard/.test(src) ? 'std' : '';
      let ach10k = null;
      if (ach !== null) {
        const [ip, fp = ''] = ach.split('.');
        ach10k = Number(ip) * 10000 + Number((fp + '0000').slice(0, 4));
      }
      out.push({ title, lv: lv.trim(), ach10k, kind, diff });
    });
    return out;
  };

  /** ホーム画面に表示されているレート（比較用） */
  const parseHomeRating = (doc) => {
    const el = doc.querySelector('.rating_block');
    const n = el ? Number(el.textContent.replace(/[^\d]/g, '')) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  try {
    if (!/maimaidx(-eng)?\.(jp|com)$/.test(location.hostname)) {
      throw new Error('maimai でらっくす NET（maimaidx.jp）のページを開いた状態で実行してください。');
    }

    setStatus('譜面定数データを取得中…');
    const songDb = await fetchSongDb();

    // otoge-db を 曲名 → 曲情報 に
    const dbByTitle = new Map();
    let maxVer = 0;
    for (const s of songDb) {
      const v = Number(s.version) || 0;
      if (v > maxVer) maxVer = v;
      const k = norm(s.title);
      if (!dbByTitle.has(k)) dbByTitle.set(k, []);
      dbByTitle.get(k).push(s);
    }
    const curVer = Math.floor(maxVer / 100);

    setStatus('ホーム画面を取得中…');
    let homeRating = null;
    try {
      homeRating = parseHomeRating(await fetchDoc('home/'));
    } catch (e) {
      /* 比較用なので失敗しても続行 */
    }

    const scraped = [];
    for (const [i, d] of FETCH_DIFFS.entries()) {
      setStatus(`スコアを取得中… ${d.label}`);
      const doc = await fetchDoc(`record/musicGenre/search/?genre=99&diff=${d.id}`);
      if (i === 0 && !doc.querySelector('.music_name_block')) {
        throw new Error(
          'スコア一覧を読み取れませんでした。\nmaimai でらっくす NET にログインしているか確認してください（ログイン画面やエラー画面になっている可能性があります）。'
        );
      }
      scraped.push(...parseScoreList(doc, d));
      await sleep(400); // サーバーに負担をかけないよう間隔をあける
    }

    setStatus('計算中…');
    const unknown = [];
    const charts = [];
    const unplayed = [];
    for (const p of scraped) {
      const cands = dbByTitle.get(norm(p.title)) || [];
      const pick = (kind) => {
        const pre = kind === 'dx' ? 'dx_lev_' : 'lev_';
        return cands.find((s) => s[pre + p.diff.key]) ? { kind, pre } : null;
      };
      let k = p.kind ? pick(p.kind) : pick('dx') || pick('std');
      const song =
        k &&
        (cands.find((s) => s[k.pre + p.diff.key] === p.lv) || cands.find((s) => s[k.pre + p.diff.key]));
      let const10 = 0;
      let est = false;
      let isNew = false;
      if (song) {
        const c = parseFloat(song[k.pre + p.diff.key + '_i']);
        if (Number.isFinite(c) && c > 0) const10 = Math.round(c * 10);
        isNew = Math.floor((Number(song.version) || 0) / 100) === curVer;
      } else if (p.ach10k !== null) {
        unknown.push(p);
      }
      if (!const10) {
        const10 = levelToConst10(p.lv);
        est = true;
      }
      const kind = p.kind || (k ? k.kind : '');
      if (p.ach10k === null) {
        // 未プレイ: 定数がわかる譜面だけおすすめの対象にする
        if (!est) unplayed.push({ ...p, kind, const10, est, isNew, rating: 0 });
        continue;
      }
      charts.push({ ...p, kind, const10, est, isNew, rating: songRating(const10, p.ach10k) });
    }

    const byRating = (a, b) => b.rating - a.rating || b.const10 - a.const10 || b.ach10k - a.ach10k;
    const newAll = charts.filter((c) => c.isNew).sort(byRating);
    const oldAll = charts.filter((c) => !c.isNew).sort(byRating);
    const newTop = newAll.slice(0, NEW_COUNT);
    const oldTop = oldAll.slice(0, OLD_COUNT);
    const sum = (arr) => arr.reduce((t, c) => t + c.rating, 0);
    const newSum = sum(newTop);
    const oldSum = sum(oldTop);
    const total = newSum + oldSum;

    // ---------- おすすめ ----------
    // 「同じくらいの定数の譜面で普段どのくらい取れているか」から、現実的な目標を決める
    const skillAt = (c10, q) => {
      for (const w of [2, 4, 6]) {
        const near = charts.filter((c) => Math.abs(c.const10 - c10) <= w).map((c) => c.ach10k);
        if (near.length >= 5 || (w === 6 && near.length >= 3)) {
          near.sort((a, b) => a - b);
          return near[Math.min(near.length - 1, Math.floor(near.length * q))];
        }
      }
      return null;
    };
    const recommend = [];
    for (const [isNew, top, count] of [
      [true, newTop, NEW_COUNT],
      [false, oldTop, OLD_COUNT],
    ]) {
      const floor = top.length >= count ? top[top.length - 1].rating : 0;
      const pool = charts.filter((c) => c.isNew === isNew).concat(unplayed.filter((c) => c.isNew === isNew));
      for (const c of pool) {
        const inFrame = top.includes(c);
        const base = inFrame ? c.rating : floor;
        let target = null;
        if (c.ach10k !== null) {
          // プレイ済み: 普段の上振れ（上位25%）までのランクか、あと0.5%以内のランク（SSS+ 以外）を目標に
          const reach = skillAt(c.const10, 0.75);
          target = RANK_STEPS.find(
            (st) =>
              st > c.ach10k &&
              songRating(c.const10, st) > base &&
              ((reach !== null && st <= reach) || (st - c.ach10k <= 5000 && st < 1005000))
          );
        } else {
          // 未プレイ: 同じくらいの定数で普段取れている達成率（中央値）以下で一番上のランク
          const typical = skillAt(c.const10, 0.5);
          if (typical !== null) {
            target = [...RANK_STEPS].reverse().find((st) => st <= typical);
          }
        }
        if (!target) continue;
        const gain = songRating(c.const10, target) - base;
        if (gain <= 0) continue;
        recommend.push({ c, target, gain, inFrame, gap: c.ach10k === null ? null : target - c.ach10k });
      }
    }
    recommend.sort((a, b) => b.gain - a.gain || (a.gap ?? 99999) - (b.gap ?? 99999) || b.c.const10 - a.c.const10);
    const recTop = recommend.slice(0, RECOMMEND_COUNT);

    // ---------- 描画 ----------
    const kindTag = (k) => (k ? `<span class="mmr-kind ${k}">${k === 'dx' ? 'DX' : 'STD'}</span>` : '');
    const row = (c, i, floor) => {
      const nt = nextTarget(c.const10, c.ach10k);
      // 枠外の曲は「枠の最下位を超えたら何点増えるか」を表示
      let next = '';
      if (floor != null) {
        const need = [970000, 980000, 990000, 995000, 1000000, 1005000].find(
          (s) => s > c.ach10k && songRating(c.const10, s) > floor
        );
        if (need) {
          const r = songRating(c.const10, need);
          next = `<span class="mmr-next">${fmtStep(need)}で +${r - floor}</span>`;
        }
      } else if (nt) {
        next = `<span class="mmr-next">${fmtStep(nt.ach10k)}で +${nt.gain}</span>`;
      }
      return `<tr class="${floor != null ? 'mmr-cand' : ''}">
<td class="n">${i + 1}</td>
<td class="t"><span class="mmr-diff" style="background:${c.diff.color}" title="${c.diff.label}"></span>${esc(c.title)}${kindTag(c.kind)}</td>
<td class="n">${esc(c.lv)}</td>
<td class="n">${fmtConst(c.const10, c.est)}</td>
<td class="n">${fmtAch(c.ach10k)}<br><small>${rankOf(Math.min(c.ach10k, 1005000))[1]}</small></td>
<td class="n"><b>${c.rating}</b></td>
<td>${next}</td></tr>`;
    };
    const recRow = (r, i) => {
      const c = r.c;
      const how =
        c.ach10k === null
          ? '未プレイ'
          : `${fmtAch(c.ach10k)}<br><small>あと${(r.gap / 10000).toFixed(4)}%</small>`;
      const why = r.inFrame ? '枠内の更新' : c.ach10k === null ? '新しく枠入り' : '枠入り';
      return `<tr>
<td class="n">${i + 1}</td>
<td class="t"><span class="mmr-diff" style="background:${c.diff.color}" title="${c.diff.label}"></span>${esc(c.title)}${kindTag(c.kind)}<br><small>${c.isNew ? '新曲枠' : '旧曲枠'}・${why}</small></td>
<td class="n">${fmtConst(c.const10, c.est)}</td>
<td class="n">${how}</td>
<td class="n"><b>${fmtStep(r.target)}</b><br><small>${rankOf(r.target)[1]}</small></td>
<td class="n"><b class="mmr-gain">+${r.gain}</b></td></tr>`;
    };
    const recSection = recTop.length
      ? `
<h3>レート上げのおすすめ<small>上がる幅が大きい順 ／ 全部達成すると最大 +${recTop.reduce((t, r) => t + r.gain, 0)}（同じ枠の入れ替えが重なると少し減ります）</small></h3>
<table><thead><tr><th>#</th><th>曲名</th><th>定数</th><th>現在</th><th>目標</th><th>上昇</th></tr></thead>
<tbody>${recTop.map(recRow).join('')}</tbody></table>
<div class="mmr-note">目標は、同じくらいの定数の譜面で普段取れている達成率から決めています（プレイ済みは上振れライン、未プレイは平均的なライン）。</div>`
      : '';

    const table = (top, all, count, label) => {
      const floor = top.length >= count ? top[top.length - 1].rating : 0;
      const cands = all.slice(count, count + 10);
      const avg = top.length ? (sum(top) / top.length).toFixed(1) : '-';
      return `
<h3>${label}（${top.length}/${count}曲）<small>合計 ${sum(top)} ／ 平均 ${avg} ／ 枠の最下位 ${floor}</small></h3>
<table><thead><tr><th>#</th><th>曲名</th><th>Lv</th><th>定数</th><th>達成率</th><th>レート</th><th>次の目標</th></tr></thead>
<tbody>${top.map((c, i) => row(c, i)).join('')}</tbody></table>
${
  cands.length
    ? `<details><summary>枠のすぐ下の曲（プレイ済み・${count + 1}位〜${count + cands.length}位）</summary><table><tbody>${cands
        .map((c, i) => row(c, count + i, floor))
        .join('')}</tbody></table></details>`
    : ''
}`;
    };

    const diffNote =
      homeRating == null
        ? 'maimai.net の表示レートは取得できませんでした。'
        : homeRating === total
          ? `maimai.net の表示レート（${homeRating}）と一致しています。`
          : `maimai.net の表示レートは ${homeRating}（差 ${total - homeRating > 0 ? '+' : ''}${total - homeRating}）。定数データの誤差や、新曲の判定の違いが原因の可能性があります。`;

    const estCount = charts.filter((c) => c.est && (newTop.includes(c) || oldTop.includes(c))).length;

    bodyEl.innerHTML = `
<div class="mmr-cards">
  <div class="mmr-card"><span>計算レート</span><b>${total}</b></div>
  <div class="mmr-card"><span>新曲枠（${NEW_COUNT}曲）</span><b>${newSum}</b></div>
  <div class="mmr-card"><span>旧曲枠（${OLD_COUNT}曲）</span><b>${oldSum}</b></div>
  <div class="mmr-card"><span>maimai.net 表示</span><b>${homeRating ?? '-'}</b></div>
</div>
<div class="mmr-note">${esc(diffNote)}<br>
プレイ済み ${charts.length}譜面（EXPERT 以上）／ 新曲の判定: 譜面定数データの最新バージョン（${curVer}xx）の曲。
${estCount ? `<br>定数データが無い ${estCount}譜面はレベルから推定しています（定数に「?」）。` : ''}
${unknown.length ? `<br>定数データに見つからない曲: ${unknown.length}譜面（${esc(unknown.slice(0, 5).map((u) => u.title).join(' / '))}${unknown.length > 5 ? ' ほか' : ''}）` : ''}
</div>
${recSection}
${table(newTop, newAll, NEW_COUNT, '新曲枠')}
${table(oldTop, oldAll, OLD_COUNT, '旧曲枠')}
<div class="mmr-note">「次の目標」は、次のランク（S / S+ / SS / SS+ / SSS / SSS+）に上げたときに増えるレート。<br>
譜面定数: <a href="https://otoge-db.net/maimai/" target="_blank" rel="noopener">otoge-db</a>（有志データ）。</div>`;
    setStatus(`取得完了（${new Date().toLocaleString('ja-JP')}）`);
  } catch (e) {
    setStatus('エラー: ' + (e && e.message ? e.message : e), true);
    console.error(e);
  }
})();
