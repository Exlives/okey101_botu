// Okey Asistan — öneri motoru (101 Okey).
// Elindeki taşlardan en yüksek puanlı per dizilişini bulur, görülmemiş taşlara
// göre olasılık hesaplar ve hangi taşı atman / yerden alman gerektiğini önerir.
(function (root) {
  'use strict';

  const K = (c, n) => c * 13 + n - 1;
  const C = k => Math.floor(k / 13);
  const N = k => (k % 13) + 1;
  const TOTAL_TILES = 106;

  // ---------- Eli sayılara çevir ----------
  // Canlıda doğrulandı (oyun 13-13-joker = 39 saydı): sunucu GERÇEK OKEYİ "joker"
  // işaretli gönderiyor → her taşın yerine geçer (wild). Sahte okey ise okeyin
  // renk/sayısıyla normal taş olarak geliyor → o değerde düz taş sayılır.
  function normalize(hand) {
    const counts = new Array(52).fill(0);
    let wild = 0;
    for (const t of hand) {
      if (!t) continue;
      if (t.joker) { wild++; continue; }
      counts[K(t.color, t.num)]++;
    }
    return { counts, wild };
  }

  // Taşın motor içindeki anahtarı (-1 = okey/joker)
  function keyOf(t) {
    if (!t) return null;
    if (t.joker) return -1;
    return K(t.color, t.num);
  }

  // ---------- En iyi per dizilişi ----------
  // Seri: aynı renk ardışık >=3 (1 sadece başta). Grup: aynı sayı farklı renk 3-4.
  // Puan = taşların sayı toplamı (joker yerine geçtiği sayıyı alır).
  // Tek gerçek taş + okeylerden oluşan per belirsiz: oyun onu grup da (10-10-10) seri de
  // (10-11-12) sayabilir. Açılış sınırda kalmasın diye en düşük ihtimalle sayılır.
  function singleRealPts(n, len) {
    let best = len <= 4 ? n * len : Infinity;
    for (let s = Math.max(1, n - len + 1); s <= n && s + len - 1 <= 13; s++) best = Math.min(best, len * s + len * (len - 1) / 2);
    return best;
  }
  function bestMelds(counts0, wild0) {
    const counts = counts0.slice();
    const memo = new Map();

    function rec(wild) {
      let k = 0;
      while (k < 52 && counts[k] === 0) k++;
      if (k >= 52) return { pts: 0, melds: null };
      const key = counts.join('') + '|' + wild;
      const hit = memo.get(key);
      if (hit) return hit;

      const c = C(k), n = N(k);
      // a) bu taşı boşta bırak
      counts[k]--;
      let best = rec(wild);
      counts[k]++;

      // b) bu taşla başlayan (altı jokerle doldurulmuş olabilir) seriler
      for (let s = Math.max(1, n - wild); s <= n; s++) {
        let used = n - s;
        let pts = 0;
        for (let p = s; p <= n; p++) pts += p;
        const cells = [];
        for (let p = s; p < n; p++) cells.push({ c, n: p, w: true });
        cells.push({ c, n, w: false });
        counts[k]--;
        const taken = [];
        for (let p = n + 1; p <= 14; p++) {
          if (p - s >= 3) {
            const r = rec(wild - used);
            const mp = taken.length === 0 ? singleRealPts(n, p - s) : pts;
            if (r.pts + mp > best.pts) best = { pts: r.pts + mp, melds: { m: { type: 'seri', cells: cells.slice(), pts: mp }, next: r.melds } };
          }
          if (p === 14) break;
          const kp = K(c, p);
          if (counts[kp] > 0) { counts[kp]--; taken.push(kp); cells.push({ c, n: p, w: false }); }
          else { used++; if (used > wild) break; cells.push({ c, n: p, w: true }); }
          pts += p;
        }
        for (const kp of taken) counts[kp]++;
        counts[k]++;
      }

      // c) gruplar: aynı sayı, farklı renkler (daha düşük renkler zaten işlendi)
      const avail = [];
      for (let c2 = c + 1; c2 < 4; c2++) if (counts[K(c2, n)] > 0) avail.push(c2);
      const subsets = 1 << avail.length;
      for (let mask = 0; mask < subsets; mask++) {
        const pick = avail.filter((_, i) => mask & (1 << i));
        for (const size of [3, 4]) {
          const w = size - 1 - pick.length;
          if (w < 0 || w > wild) continue;
          counts[k]--;
          for (const c2 of pick) counts[K(c2, n)]--;
          const r = rec(wild - w);
          const pts = pick.length === 0 ? singleRealPts(n, size) : n * size;
          if (r.pts + pts > best.pts) {
            const cells = [{ c, n, w: false }, ...pick.map(c2 => ({ c: c2, n, w: false }))];
            for (let i = 0; i < w; i++) cells.push({ c: null, n, w: true });
            best = { pts: r.pts + pts, melds: { m: { type: 'grup', cells, pts }, next: r.melds } };
          }
          for (const c2 of pick) counts[K(c2, n)]++;
          counts[k]++;
        }
      }

      memo.set(key, best);
      return best;
    }

    const r = rec(wild0);
    const melds = [];
    for (let x = r.melds; x; x = x.next) melds.push(x.m);
    const left = counts0.slice();
    let wildLeft = wild0;
    for (const m of melds) for (const cell of m.cells) {
      if (cell.w) wildLeft--; else left[K(cell.c, cell.n)]--;
    }
    return { pts: r.pts, melds, left, wildLeft };
  }

  // ---------- Çift ----------
  function pairInfo(counts, wild) {
    let pairs = 0;
    const singles = [];
    for (let k = 0; k < 52; k++) {
      pairs += Math.floor(counts[k] / 2);
      if (counts[k] % 2) singles.push(k);
    }
    const use = Math.min(wild, singles.length);
    return { pairs: pairs + use + Math.floor((wild - use) / 2), singles };
  }

  // ---------- Görülen / kalan taşlar ----------
  function liveInfo(st) {
    const vis = new Array(52).fill(0);
    const ids = new Set();
    let total = 0, jokers = 0;
    const add = t => {
      if (!t || ids.has(t.id)) return;
      ids.add(t.id);
      total++;
      if (t.joker) jokers++; else vis[K(t.color, t.num)]++;
    };
    (st.hand || []).forEach(add);
    add(st.indicator);
    Object.values(st.piles || {}).forEach(p => p.forEach(add));
    Object.values(st.takenBy || {}).forEach(p => p.forEach(add));
    (st.tableTiles || []).forEach(add);
    const live = vis.map(v => Math.max(0, 2 - v));
    const unseen = Math.max(1, TOTAL_TILES - total);
    return { live, unseen, liveJokers: Math.max(0, 2 - jokers) };
  }

  function chance(liveCount, unseen, draws) {
    if (liveCount <= 0) return 0;
    const p = Math.min(1, liveCount / unseen);
    return 1 - Math.pow(1 - p, draws);
  }

  // ---------- Yarım perler (bir taş eksik) ----------
  function partials(left, live, unseen, draws) {
    const L = left.slice();
    const cand = [];
    const lv = (c, n) => (n >= 1 && n <= 13 ? live[K(c, n)] : 0);
    for (let k = 0; k < 52; k++) {
      if (!L[k]) continue;
      const c = C(k), n = N(k);
      if (n <= 12 && L[K(c, n + 1)]) {
        const need = [n - 1, n + 2].filter(x => x >= 1 && x <= 13);
        cand.push({ keys: [k, K(c, n + 1)], need: need.map(x => K(c, x)), pts: 3 * n + 1.5, liveSum: lv(c, n - 1) + lv(c, n + 2) });
      }
      if (n <= 11 && L[K(c, n + 2)]) {
        cand.push({ keys: [k, K(c, n + 2)], need: [K(c, n + 1)], pts: 3 * n + 3, liveSum: lv(c, n + 1) });
      }
      for (let c2 = c + 1; c2 < 4; c2++) {
        if (!L[K(c2, n)]) continue;
        const others = [0, 1, 2, 3].filter(x => x !== c && x !== c2);
        cand.push({ keys: [k, K(c2, n)], need: others.map(x => K(x, n)), pts: 3 * n, liveSum: others.reduce((s, x) => s + live[K(x, n)], 0) });
      }
    }
    for (const p of cand) { p.p = chance(p.liveSum, unseen, draws); p.value = p.pts * p.p; }
    cand.sort((a, b) => b.value - a.value);
    const picked = [];
    let total = 0;
    for (const p of cand) {
      if (p.keys.some(x => L[x] <= 0) || (p.keys[0] === p.keys[1] && L[p.keys[0]] < 2)) continue;
      p.keys.forEach(x => L[x]--);
      picked.push(p);
      total += p.value;
    }
    // all: seçilmese de tamamlanma ihtimali olan bütün yarım perler. Bir taş başka bir yarım
    // pere verildiği için seçilmeyen eşleşmeler (ör. kırmızı 7 gruba gitti, kırmızı 6-7 seçilmedi)
    // kaybolmasın: o taşlar "işe yaramıyor" sayılmasın.
    return { value: total, list: picked, all: cand.filter(p => p.p > 0) };
  }

  // ---------- Masadaki perlere işlenebilir mi (işlek taş = ceza) ----------
  // Döner: null ya da { set, how } — hangi pere, nasıl (başa / sona / gruba / okeyin yerine)
  function fitsTableInfo(key, tableSets) {
    if (key == null || key < 0 || !tableSets) return null;
    const c = C(key), n = N(key);
    for (const s of tableSets) {
      if (!s || !Array.isArray(s.tiles) || s.tiles.length < 3) continue;
      const cells = s.values || s.tiles; // jokerin değeri biliniyorsa onu kullan
      const real = cells.filter(t => !t.joker || typeof t.num === 'number');
      if (!real.length) continue;
      const nums = new Set(real.map(t => t.num));
      const len = s.tiles.length;
      if (nums.size === 1 && real.length >= 1 && (len <= 4) && (real.length < 2 || !real.every(t => t.color === real[0].color))) {
        // grup: aynı sayı, farklı renkler
        if (real[0].num === n && !real.some(t => t.color === c)) {
          if (len < 4) return { set: s, how: 'gruba' };
          if (s.tiles.some(t => t.joker)) return { set: s, how: 'okeyin yerine' };
        }
        // tek gerçek taş + okeyler: seri de olabilir, aşağıda seri olarak da dene
        if (real.length >= 2) continue;
      }
      if (!real.every(t => t.color === real[0].color) || real[0].color !== c) continue;
      // seri: sıralı dizildiği varsayımıyla başlangıç değerini bul
      let start = null;
      for (let i = 0; i < cells.length; i++) {
        const t = cells[i];
        if (!t.joker || typeof t.num === 'number') { start = t.num - i; break; }
      }
      const free = t => t.joker && typeof t.num !== 'number';
      let sorted = start != null && cells.every((t, i) => free(t) || t.num === start + i);
      let desc = false;
      if (!sorted && real.length >= 2) {
        // oyun serileri ters sırada da tutabiliyor (13-12-11)
        let top = null;
        for (let i = 0; i < cells.length; i++) if (!free(cells[i])) { top = cells[i].num + i; break; }
        if (top != null && cells.every((t, i) => free(t) || t.num === top - i)) { sorted = true; desc = true; start = top - len + 1; }
      }
      let lo, hi;
      if (sorted && start != null) { lo = start; hi = start + len - 1; }
      else { // sıra belirsiz: jokerler her iki uçta da olabilir
        const mn = Math.min(...real.map(t => t.num)), mx = Math.max(...real.map(t => t.num));
        const j = len - real.length;
        if (n === mn - 1 || n === mx + 1 || n === mn - 1 - j || n === mx + 1 + j) return { set: s, how: 'seriye' };
        continue;
      }
      if (n === lo - 1 && lo > 1) return { set: s, how: 'serinin başına' };
      if (n === hi + 1 && hi < 13) return { set: s, how: 'serinin sonuna' };
      if (sorted) {
        const i = desc ? hi - n : n - lo;
        if (i >= 0 && i < len && s.tiles[i] && s.tiles[i].joker) return { set: s, how: 'okeyin yerine' };
      }
    }
    return null;
  }
  const fitsTable = (key, tableSets) => !!fitsTableInfo(key, tableSets);

  // ---------- Bitiş: elimde nereye de gitmeyen kaç taş kaldı ----------
  // Perlere (seri) ya da çiftlere (çift açtıysam) girmeyen taşlardan masadaki perlere
  // işlenebilenleri düşer. İşlenen taş masadaki peri uzatır (bir sonraki taş da işlenebilir).
  // Bitmek: hepsini açıp son taşı atmak → elde 22 taşken "kalan" 1 ise şimdi bitebilirim.
  const cloneSets = tableSets => (tableSets || []).filter(x => x && Array.isArray(x.tiles) && x.tiles.length >= 3)
    .map(x => ({ tiles: x.tiles.slice(), values: (x.values || x.tiles).slice() }));
  // Taşı masadaki (kopya) perlere koy; koyamazsa false
  function layOnto(S, hk, k) {
    let f = S.length ? fitsTableInfo(k, S) : null;
    if (!f && hk.get(k) > 0) { hk.set(k, hk.get(k) - 1); f = { how: 'ipucu' }; }
    if (!f) return false;
    if (f.set) {
      const t = { joker: false, color: C(k), num: N(k) };
      const st = f.set;
      if (f.how === 'serinin başına') { st.tiles.unshift(t); st.values.unshift(t); }
      else if (f.how === 'okeyin yerine') {
        let j = st.values.findIndex(v => v.joker && v.num === N(k));
        if (j < 0) j = st.tiles.findIndex(v => v.joker);
        if (j >= 0) { st.tiles[j] = t; st.values[j] = t; }
      } else { st.tiles.push(t); st.values.push(t); }
    }
    return true;
  }
  function finishInfo(counts, wild, tableSets, mode, hintKeys) {
    return finishCore(counts, wild, cloneSets(tableSets), new Map(hintKeys || []), mode, null);
  }
  function finishCore(counts, wild, S, hk, mode, bm0) {
    let L, W, haveMelds;
    if (mode === 'cift') {
      L = pairInfo(counts, 0).singles.slice();
      W = wild;
      haveMelds = true;
    } else {
      const bm = bm0 || bestMelds(counts, wild);
      L = [];
      for (let k = 0; k < 52; k++) for (let i = 0; i < bm.left[k]; i++) L.push(k);
      W = bm.wildLeft;
      haveMelds = bm.melds.length > 0;
    }
    let changed = true;
    while (changed && L.length) {
      changed = false;
      for (let i = 0; i < L.length; i++) {
        if (!layOnto(S, hk, L[i])) continue;
        L.splice(i, 1); i--; changed = true;
      }
    }
    if (mode === 'cift') {
      const use = Math.min(W, L.length);
      L.splice(0, use);
      W = (W - use) % 2;
    } else if (W > 0 && (haveMelds || S.length)) W = 0; // okey bir pere eklenebilir
    // Seri açtım ama masada açılmış çift var: elimdeki çiftleri de masaya koyabilirim
    if (mode === 'seriPairs' && L.length > 1) {
      const cnt = new Map();
      for (const k of L) cnt.set(k, (cnt.get(k) || 0) + 1);
      L = [];
      for (const [k, c] of cnt) if (c % 2) L.push(k); // her çift masaya gider, tek kalan elde
    }
    return { remaining: L.length + W, left: L };
  }

  // Okey işlekli bir perdeyse: işlek taşı perden çıkarıp önce masaya işlemek okeyi başka bir pere
  // serbest bırakabilir (ör. kırmızı 10-11-okey; kırmızı 10 ve ardından 11 masaya gider, okey sarı
  // 8-?-10'a geçer). İşlek taşları sırayla önce masaya koymayı dener; elde kalan taş azalıyorsa
  // o dizilişi seçer. minPts: açmadan önce perlerin hâlâ 101'i geçmesi gerekir.
  function preLaySearch(counts, wild, tableSets, mode, hintKeys, minPts) {
    if (!(wild > 0) || mode === 'cift' || !tableSets) return null;
    const S0 = cloneSets(tableSets);
    if (!S0.length) return null;
    const evalPre = pre => {
      const S = cloneSets(S0), hk = new Map(hintKeys || []), c = counts.slice();
      for (const k of pre) { if (!c[k] || !layOnto(S, hk, k)) return null; c[k]--; }
      const bm = bestMelds(c, wild);
      if (minPts && bm.pts < minPts) return null;
      const r = finishCore(c, wild, S, hk, mode, bm);
      return { pre, remaining: r.remaining, left: r.left, counts: c, pts: bm.pts };
    };
    const base = evalPre([]);
    if (!base) return null;
    let best = base;
    for (let it = 0; it < 4; it++) {
      let cand = null;
      for (let k = 0; k < 52; k++) {
        if (!best.counts[k]) continue;
        const r = evalPre(best.pre.concat(k));
        if (r && r.remaining < (cand ? cand.remaining : best.remaining)) cand = r;
      }
      if (!cand) break;
      best = cand;
    }
    return best.pre.length && best.remaining < base.remaining ? best : null;
  }

  // Bir taş çekince bitebilir miyim: çekilen taşla "kalan" en fazla 1 olmalı (onu atıp biterim).
  function finishDrawOdds(counts, wild, ctx) {
    const r0 = finishInfo(counts, wild, ctx.tableSets, ctx.mode, ctx.hintKeys).remaining;
    if (r0 <= 0) return { p: 1, keys: [] };
    if (r0 > 3) return { p: 0, keys: [] };
    let good = 0;
    const keys = [];
    for (let k = 0; k < 52; k++) {
      if (!ctx.live[k]) continue;
      counts[k]++;
      const r = finishInfo(counts, wild, ctx.tableSets, ctx.mode, ctx.hintKeys).remaining;
      counts[k]--;
      if (r <= 1) { good += ctx.live[k]; keys.push(k); }
    }
    if (ctx.liveJokers && finishInfo(counts, wild + 1, ctx.tableSets, ctx.mode, ctx.hintKeys).remaining <= 1) good += ctx.liveJokers;
    return { p: Math.min(1, good / Math.max(1, ctx.unseen)), keys };
  }

  // ---------- Rakip okuma: attığım taş SONRAKİ oyuncunun işine yarar mı ----------
  // Sinyaller: taşın genel kullanışlılığı (komşuları oyunda kalmış mı), sonraki oyuncunun
  // attıkları, benim attığım ama almadıkları, yerden aldıkları ve açıp açmadığı.
  function nextSeatOf(st) {
    const o = st.turnOrder;
    if (!o || st.mySeat == null) return null;
    const i = o.indexOf(st.mySeat);
    return i < 0 ? null : o[(i + 1) % o.length];
  }

  // Benden hemen önce oynayan koltuk: sıranın bana geçişinden öğrenilen, yoksa sıra listesi
  function prevSeatOf(st) {
    if (st.myPrev != null) return st.myPrev;
    const o = st.turnOrder;
    if (!o || st.mySeat == null) return null;
    const i = o.indexOf(st.mySeat);
    return i < 0 ? null : o[(i - 1 + o.length) % o.length];
  }

  const COLOR_NAMES = ['siyah', 'kırmızı', 'mavi', 'sarı'];
  const isOpen = os => !!os && os !== 'not-opened';
  const isPairOpen = os => isOpen(os) && /double|pair|cift|same/i.test(os);

  // Her rakip için: nerede oturuyor, açtı mı (seri/çift), elinde tahminen kaç taş kaldı,
  // yerden ne aldı (topladığı), hangi rengi bolca attı (toplamadığı).
  // Not: 101'de attığım taşı sadece sonraki oyuncu alabilir; diğerleri için bu bilgi
  // bitişe yakınlık (savunma) ve panelde göstermek için kullanılır.
  function opponentProfiles(st) {
    if (st.mySeat == null) return [];
    const n = st.playerCount || 4;
    const order = st.turnOrder || Array.from({ length: n }, (_, i) => i);
    const next = nextSeatOf(st), prev = prevSeatOf(st);
    const out = [];
    for (const seat of order) {
      if (seat === st.mySeat) continue;
      const os = st.openStates && st.openStates[seat];
      const laid = (st.laid && st.laid[seat]) || 0;
      const opened = isOpen(os);
      // Sıra dışındayken herkesin elinde 21 taş var; masaya koyduğu kadar azalır.
      const left = opened ? Math.max(0, 21 - laid) : null;
      const taken = ((st.takenBy && st.takenBy[seat]) || []).filter(t => t && !t.joker);
      const pile = ((st.piles && st.piles[seat]) || []).filter(t => t && !t.joker);
      const colorCount = [0, 0, 0, 0];
      pile.forEach(t => colorCount[t.color]++);
      const dumps = [];
      for (let c = 0; c < 4; c++) if (colorCount[c] >= 3 && !taken.some(t => t.color === c)) dumps.push(c);
      let threat = 0;
      if (opened && left != null && st.laidFromStart !== false) threat = left <= 3 ? 2 : left <= 6 ? 1 : 0;
      out.push({
        seat,
        rel: seat === next ? 'sonraki' : seat === prev ? 'önceki' : 'karşı',
        opened, pairs: isPairOpen(os), laid, left,
        approx: st.laidFromStart === false,
        taken, dumps: dumps.map(c => COLOR_NAMES[c]),
        threat
      });
    }
    return out;
  }

  function opponentRisk(key, st, live) {
    if (key == null || key < 0) return { risk: 0, level: 'yok', reasons: [] };
    const c = C(key), n = N(key);
    const lv = (cc, nn) => (nn >= 1 && nn <= 13 ? live[K(cc, nn)] : 0);
    const reasons = [];
    // 1) Genel kullanışlılık: bu taşla per kurmaya yarayan taşlar hâlâ oyunda mı
    let u = (lv(c, n - 1) + lv(c, n + 1)) + 0.5 * (lv(c, n - 2) + lv(c, n + 2));
    for (let c2 = 0; c2 < 4; c2++) if (c2 !== c) u += 0.7 * live[K(c2, n)];
    u = Math.min(1, u / 10.2);
    let risk = 0.5 * u;
    if (u < 0.2) reasons.push('Komşu taşları çoğunlukla oyundan çıkmış');

    const next = nextSeatOf(st);
    if (next == null) return finish(risk, reasons);
    const toKey = t => (t && !t.joker ? K(t.color, t.num) : null);
    const nextDisc = ((st.piles && st.piles[next]) || []).map(toKey);
    const passed = ((st.piles && st.piles[st.mySeat]) || []).map(toKey); // attığım, almadığı
    const taken = ((st.takenBy && st.takenBy[next]) || []).filter(t => t && !t.joker);
    const near = (k2, d) => k2 != null && C(k2) === c && Math.abs(N(k2) - n) <= d && k2 !== key;

    if (nextDisc.includes(key)) { risk *= 0.25; reasons.push('Aynı taşı kendisi attı'); }
    else if (passed.includes(key)) { risk *= 0.35; reasons.push('Aynı taşı attığında almadı'); }
    else if (nextDisc.some(k2 => near(k2, 2))) { risk *= 0.6; reasons.push('Bu renkte yakın taşlar attı'); }
    else if (passed.some(k2 => near(k2, 1))) { risk *= 0.8; }

    const collecting = taken.find(t => (t.color === c && Math.abs(t.num - n) <= 2) || t.num === n);
    if (collecting) {
      risk = Math.min(1, risk + 0.4);
      reasons.push('Yerden ' + COLOR_NAMES[collecting.color] + ' ' + collecting.num + ' aldı, bu taşları topluyor');
    }
    const os = st.openStates && st.openStates[next];
    if (os && os !== 'not-opened') { risk = Math.min(1, risk * 1.5 + 0.1); reasons.push('Açtı, işine yarayan taşı hemen alabilir'); }
    return finish(risk, reasons);

    function finish(r, why) {
      const level = r < 0.22 ? 'düşük' : r < 0.45 ? 'orta' : 'yüksek';
      return { risk: r, level, reasons: why };
    }
  }

  // ---------- Elin değerlendirmesi ----------
  function evaluate(counts, wild, ctx) {
    const bm = bestMelds(counts, wild);
    const pi = pairInfo(counts, wild);
    const pt = partials(bm.left, ctx.live, ctx.unseen, ctx.draws);
    let leftSum = 0;
    for (let k = 0; k < 52; k++) leftSum += bm.left[k] * N(k);
    let pairPot = 0;
    for (const k of pi.singles) pairPot += chance(ctx.live[k], ctx.unseen, ctx.draws);
    const seriScore = bm.pts + pt.value;          // perler + yarım perlerin beklenen puanı
    const ciftUnits = pi.pairs + pairPot;          // çiftler + tek taşların eşini bulma ihtimali
    let score;
    if (ctx.mode === 'cift') score = ciftUnits * 10;
    else if (ctx.opened) score = -leftSum + pt.value;
    else if (ctx.mode === 'karma') {
      // İki yolu birlikte tart: hangi yol açmaya daha yakınsa ağırlığı o kadar fazla,
      // ama diğer yolun taşları da korunur (seri taşlarını çift uğruna attırmaz).
      const c = ciftUnits / ctx.pairTarget, s = seriScore / ctx.target;
      score = 100 * (ctx.wc * c + ctx.ws * s) / (ctx.wc + ctx.ws);
    } else score = seriScore;
    return { score, pts: bm.pts, melds: bm.melds, pairs: pi.pairs, potential: pt.value, partials: pt.list, partialsAll: pt.all, leftSum, seriScore, ciftUnits };
  }

  // Elin her taşının görevi: pere giriyor mu, çift mi, yarım pere mi
  function tileRoles(counts, bm, partialList, partialAll) {
    const roles = new Array(52).fill(null).map(() => ({ meld: 0, pair: false, partial: false }));
    for (const m of bm.melds) for (const c of m.cells) if (!c.w) roles[K(c.c, c.n)].meld++;
    for (let k = 0; k < 52; k++) if (counts[k] >= 2) roles[k].pair = true;
    for (const p of partialList) for (const k of p.keys) roles[k].partial = true;
    for (const p of partialAll || []) for (const k of p.keys) roles[k].partial = true;
    return roles;
  }
  const isUseless = r => !r.meld && !r.pair && !r.partial;

  // Ortadan çekince işine yarayacak taş gelme olasılığı
  function drawOdds(counts, wild, ctx) {
    const usePairs = ctx.mode === 'cift' || ctx.mode === 'karma';
    const usePts = ctx.mode !== 'cift';
    const baseBm = usePts ? bestMelds(counts, wild) : null;
    const basePts = baseBm ? baseBm.pts : 0;
    // Perlere girmeyen taşlardaki yarım perleri tamamlayan taşlar listede öne geçer (ör. siyah 7 ·
    // mavi 7 varken kırmızı 7): yeni per kurar, eldeki boş taşları azaltır
    const needKeys = new Set();
    if (baseBm) {
      const left = counts.slice();
      for (const m of baseBm.melds) for (const c of m.cells) if (!c.w) left[K(c.c, c.n)]--;
      for (const pt of partials(left, ctx.live, ctx.unseen || 1, ctx.draws || 1).list) for (const k of pt.need) needKeys.add(k);
    }
    const basePairs = usePairs ? pairInfo(counts, wild).pairs : 0;
    let good = 0;
    const helpers = [];
    for (let k = 0; k < 52; k++) {
      if (!ctx.live[k]) continue;
      counts[k]++;
      const dp = usePts ? bestMelds(counts, wild).pts - basePts : 0;
      const dc = usePairs ? pairInfo(counts, wild).pairs - basePairs : 0;
      counts[k]--;
      if (dp > 0 || dc > 0) {
        good += ctx.live[k];
        // sıralama için: bir çift ≈ hedefe göre seri puanı karşılığı
        const partial = dp > 0 && needKeys.has(k);
        const rank = dp + dc * (ctx.target / ctx.pairTarget) * (ctx.mode === 'cift' ? 1 : 0.6) + (partial ? 1000 : 0);
        helpers.push({ key: k, gain: dp > 0 ? dp : dc, unit: dp > 0 ? 'puan' : 'çift', live: ctx.live[k], rank, partial });
      }
    }
    // Okey (joker) çekmek de işe yarar
    if (ctx.liveJokers) good += ctx.liveJokers;
    helpers.sort((a, b) => b.rank - a.rank);
    return { p: Math.min(1, good / ctx.unseen), helpers: helpers.slice(0, 5) };
  }

  // Ben taşımı çektikten sonra ortada kaç taş kalacak (sıra bende değilse önümdekilerin çekişleri düşülür)
  function stackAfterMyDraw(st, players) {
    if (st.stackSize == null || st.mySeat == null) return null;
    const mine = st.currentPlayer === st.mySeat;
    if (mine) return st.phase === 'TAKE' ? st.stackSize - 1 : st.stackSize;
    const o = st.turnOrder;
    if (!o || st.currentPlayer == null) return null;
    const i = o.indexOf(st.currentPlayer), j = o.indexOf(st.mySeat);
    if (i < 0 || j < 0) return null;
    const dist = (j - i + o.length) % o.length; // sırası bana gelene kadar oynayacaklar (şimdiki dahil)
    const before = st.phase === 'TAKE' ? dist : dist - 1;
    return st.stackSize - before - 1;
  }

  // ---------- Kazanma tahmini ----------
  // Bu eli benim bitirme ihtimalim (yaklaşık). Girdiler: bitişe kaç taş kaldığı, açıp açmadığım,
  // çekişte işe yarar taş gelme ihtimali, ortada kalan tur sayısı, rakiplerin açıp açmadığı ve
  // açmış rakiplerin elinde kalan taş. Ağırlıklar kendi kendine oynatılan ellerden (selfplay) çıkarıldı.
  // 400 el / 8354 hamlede lojistik regresyon; tahmin dilimleri gerçek oranlarla ±%5 içinde örtüşüyor.
  const WIN_W = { b: -2.015, open: 0.56, need: -0.395, can: 3.353, canOpen: -0.112, q: -1.403, rounds: 0.617, oppOpen: -0.07, oppClose: -0.358 };
  function winFeatures(res, st, x) {
    const players = x.players || 4;
    const rounds = st.stackSize != null ? st.stackSize / players : 3;
    let need;
    if (x.opened) need = res.finish ? res.finish.need : 3;
    else {
      const seriTiles = Math.ceil(Math.max(0, x.target - x.bm0.pts) / 11);
      const pairTiles = Math.max(0, x.pairTarget - x.pi0.pairs);
      const openNeed = x.mode === 'seri' ? seriTiles : x.mode === 'cift' ? pairTiles : Math.min(seriTiles, pairTiles);
      const inMelds = x.bm0.melds.reduce((n, m) => n + m.cells.length, 0);
      const leftover = Math.max(0, x.hand.length - (x.mode === 'cift' ? x.pi0.pairs * 2 : inMelds) - 1);
      need = openNeed + Math.ceil(leftover * 0.35);
    }
    const opp = (x.profiles || []).filter(p => p.opened);
    const minLeft = opp.length ? Math.min(...opp.map(p => (p.left != null ? p.left : 21))) : 21;
    return {
      open: x.opened ? 1 : 0,
      need: Math.min(15, need),
      can: res.finish && res.finish.canFinishNow ? 1 : 0,
      canOpen: !x.opened && x.canOpenNow ? 1 : 0,
      q: res.drawOdds ? res.drawOdds.p : 0,
      rounds: Math.min(12, rounds),
      oppOpen: opp.length,
      oppClose: Math.max(0, 8 - minLeft) / 8
    };
  }
  function winChance(res, st, x) {
    const f = winFeatures(res, st, x);
    let z = WIN_W.b;
    for (const k in f) z += (WIN_W[k] || 0) * f[k];
    return { p: 1 / (1 + Math.exp(-z)), f };
  }

  // ---------- Maç sonu sıralaması ----------
  // Puan tablosundan (biten ellerin puanları) ve kalan el sayısından, maç bittiğinde 1. ve 2. olma
  // ihtimalini Monte Carlo ile tahmin eder. 101'de düşük puan iyidir. Süren el için senin bitirme
  // ihtimalin (res.win.p) ve kimin açtığı kullanılır; sonraki eller için herkes eşit sayılır.
  // Ceza modeli kaba: biten -101 (okeyle/çiftle bitişte ×2), açmayan 202, açan elinde kalanlar.
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function standings(scores, st, res, sims) {
    if (!scores || !Array.isArray(scores.rounds)) return null;
    const me = scores.me != null ? scores.me : st && st.mySeat;
    let rows = scores.rounds.filter(r => Array.isArray(r) && r.length);
    const n = Math.max(st && st.playerCount || 0, ...rows.map(r => r.length), 2);
    if (me == null || me < 0 || me >= n) return null;
    // Henüz oynanmamış / süren el satırları (hepsi boş ya da 0) sayılmaz
    const played = r => r.some(v => v != null && v !== 0);
    while (rows.length && !played(rows[rows.length - 1])) rows = rows.slice(0, -1);
    rows = rows.filter(played);
    const totals = Array.from({ length: n }, (_, i) => rows.reduce((s, r) => s + (r[i] || 0), 0));
    const inRound = !!(st && (st.inRound || (st.hand && st.hand.length)));
    const total = scores.total || rows.length + (inRound ? 1 : 0);
    const left = Math.max(0, total - rows.length);
    const rankOf = (t, rnd) => {
      let better = 0, ties = 0;
      for (let i = 0; i < n; i++) if (i !== me) { if (t[i] < t[me]) better++; else if (t[i] === t[me]) ties++; }
      let r = better;
      for (let k = 0; k < ties; k++) if (rnd() < 0.5) r++;
      return r + 1;
    };
    // Süren elde kim açtı (açan kesin 202 yemez)
    const openNow = Array.from({ length: n }, () => null);
    if (inRound && res) {
      openNow[me] = !!res.opened;
      (res.opponents || []).forEach(p => { if (p.seat >= 0 && p.seat < n) openNow[p.seat] = !!p.opened; });
    }
    const pMeNow = res && res.win ? res.win.p : 1 / n;
    const R = rng(1234567 + totals.reduce((s, v, i) => s + v * (i + 3), 0) + left * 101 + Math.round(pMeNow * 1000));
    const N = sims || 3000;
    let first = 0, second = 0;
    const t = new Array(n);
    for (let s = 0; s < N; s++) {
      for (let i = 0; i < n; i++) t[i] = totals[i];
      for (let h = 0; h < left; h++) {
        const cur = h === 0 && inRound;
        // Kim bitirdi (%10 kimse bitiremez, taşlar biter)
        let winner = -1;
        const u = R();
        if (cur) {
          const pm = Math.min(0.97, pMeNow);
          if (u < pm) winner = me;
          else if (u < Math.max(pm, 0.9)) {
            const others = [];
            for (let i = 0; i < n; i++) if (i !== me) others.push(i);
            // Açmış rakiplerin bitirme şansı daha yüksek
            const w = others.map(i => (openNow[i] ? 3 : 1));
            let x = R() * w.reduce((a, b) => a + b, 0);
            winner = others[others.length - 1];
            for (let k = 0; k < others.length; k++) { x -= w[k]; if (x <= 0) { winner = others[k]; break; } }
          }
        } else if (u < 0.9) winner = Math.min(n - 1, Math.floor(R() * n));
        const d = winner >= 0 && R() < 0.25 ? 2 : 1; // okeyle ya da çiftle bitiş
        for (let i = 0; i < n; i++) {
          if (i === winner) { t[i] -= 101 * d; continue; }
          const opened = cur && openNow[i] ? true : R() < (cur && openNow[i] === false ? 0.45 : 0.65);
          t[i] += opened ? Math.round((5 + R() * 85) * d) : 202 * d;
        }
      }
      const r = rankOf(t, R);
      if (r === 1) first++;
      else if (r === 2) second++;
    }
    const rnow = rankOf(totals, () => 0);
    return { p1: first / N, p2: second / N, left, total, played: rows.length, totals, me, rank: rnow };
  }

  // ---------- Ana öneri ----------
  function advise(st) {
    const hand = (st.hand || []).filter(Boolean);
    if (!hand.length) return null;
    const okey = st.okey;
    const { live, unseen, liveJokers } = liveInfo(st);
    const players = st.playerCount || 4;
    const draws = Math.max(1, Math.min(6, Math.ceil((st.stackSize != null ? st.stackSize : 20) / players)));
    const myOpen = st.mySeat != null ? st.openStates && st.openStates[st.mySeat] : null;
    const opened = !!myOpen && myOpen !== 'not-opened';
    const target = (st.openAmount && st.openAmount.normalScore) || 101;
    const pairTarget = (st.openAmount && st.openAmount.sameScore) || 5;

    const base = normalize(hand, okey);
    const pi0 = pairInfo(base.counts, base.wild);
    const bm0 = bestMelds(base.counts, base.wild);
    let mode = 'seri';
    if (opened && myOpen && /double|pair|cift|same/i.test(myOpen)) mode = 'cift';
    // Çift umudu kalmadı mı: ortada kalan taşlarla bana gelecek çekiş sayısı (her çekiş en fazla
    // bir çift ekler) eksik çiftlere yetmiyorsa çift yolu bırakılır — çiftler bozulup atılabilir
    let pairDead = false;
    if (!opened && pi0.pairs < pairTarget) {
      const l = stackAfterMyDraw(st, players);
      if (l != null) {
        const nowDraw = st.currentPlayer === st.mySeat && st.phase === 'TAKE' ? 1 : st.currentPlayer !== st.mySeat ? 1 : 0;
        const maxNew = nowDraw + Math.max(0, Math.floor(l / players));
        pairDead = pairTarget - pi0.pairs > maxNew;
      }
    }
    if (!opened && pi0.pairs >= 3 && !pairDead) mode = 'karma'; // seri + çift birlikte
    // Karma ağırlıkları: açmaya yakın olan yol daha ağır (üs 1.5: güçlü yol öne çıksın)
    const wc = pairDead ? 0 : Math.pow(Math.min(1, pi0.pairs / pairTarget), 1.5) + 0.05;
    const ws = Math.pow(Math.min(1, bm0.pts / target), 1.5) + 0.05;
    const ctx = { live, unseen, liveJokers, draws, opened, mode, target, pairTarget, wc, ws };

    const res = { mode, opened, target, pairTarget, unseen, draws, okey, isMyTurn: st.currentPlayer === st.mySeat, phase: st.phase, pairDead };
    // Rakipler ve savunma: açmış bir rakibin elinde az taş kaldıysa el her an bitebilir
    const profiles = opponentProfiles(st);
    res.opponents = profiles;
    const threats = profiles.filter(p => p.threat > 0).sort((a, b) => a.left - b.left);
    res.threat = threats[0] || null;
    const nextThreat = profiles.find(p => p.rel === 'sonraki' && p.threat > 0) || null;
    const tableSets = st.tableSets && st.tableSets.some(s => s && s.tiles && s.tiles.length) ? st.tableSets : null;
    // Seri açtım ve masada açılmış çift var (kim açmış olursa olsun): elimdeki çiftleri de masaya koyabilirim
    const pairLayOk = opened && mode !== 'cift' && Object.values(st.openStates || {}).some(v => /double|pair|cift|same/i.test(v || ''));
    res.pairLayOk = pairLayOk;
    const finMode = pairLayOk ? 'seriPairs' : mode;

    // Elin şu anki hali ve her taşın görevi
    // Okey saklanacaksa (okeysiz de seriyle açabiliyorum) atma kararı okeysiz dizilime göre verilir;
    // yoksa okeyli dizilimde başka pere giden taş (ör. sarı 9 9'lu gruba) yüzünden eşi (sarı 8)
    // boşta sanılır, ıstakada ise okey ayrı durduğu için sarı 8-9 yarım per görünür.
    const bmNoOkey = !opened && base.wild > 0 && mode !== 'cift' && bm0.pts >= target ? bestMelds(base.counts, base.wild - 1) : null;
    // Son el: ben çektikten sonra ortada sıra bana bir daha gelmeyecek kadar taş kalıyor. Okeyi
    // saklamanın (son taş olarak atıp iki kat yazdırmanın) anlamı yok: okey perlere katılır,
    // yerden aldığım taşla birlikte açılsın ve elde ceza olarak kalmasın.
    const endNear = (() => { const l = stackAfterMyDraw(st, players); return l != null && l <= players - 1; })();
    res.endNear = endNear;
    // Okeyi yerden aldıysam (elimde ve yerden aldıklarım arasında) o el masaya açılmalı: saklanmaz
    const takenNowIds = new Set(((st.takenBy && st.mySeat != null && st.takenBy[st.mySeat]) || []).filter(Boolean).map(t => t.id));
    const okeyTaken = hand.some(t => t.joker && takenNowIds.has(t.id));
    res.okeyTaken = okeyTaken;
    const keepEarly = !endNear && !okeyTaken && !!(bmNoOkey && bmNoOkey.pts >= target);
    const wD = keepEarly ? base.wild - 1 : base.wild;
    const bmD = keepEarly ? bmNoOkey : bm0;
    const cur = evaluate(base.counts, wD, ctx);
    const roles = tileRoles(base.counts, bmD, cur.partials, mode === 'cift' ? [] : cur.partialsAll);
    // Masaya çift olarak konabilecek taşlar (seri perlerin dışında kalan çiftler)
    const layPairKeys = new Set();
    if (pairLayOk && bmD.left) for (let k = 0; k < 52; k++) if (bmD.left[k] >= 2) layPairKeys.add(k);
    const livePartialKeys = new Set();
    for (const p of cur.partialsAll || []) if (p.p > 0) p.keys.forEach(x => livePartialKeys.add(x));
    // Görevi olmayan taşı atmak her zaman önce gelsin (puan biriminde küçük bir öncelik)
    const USELESS_BONUS = 4;
    // Perden ayrılabilecek taşlarla (4+ taşlı serinin ucu, 4'lü grubun herhangi biri) yarım per
    // kurabilen boştaki taşlar: ör. siyah 10-okey-12-13 perindeki 13 ile sarı 13 (bir 13 daha
    // gelirse 13'lü per, seri 10-okey-12 olarak kalır). Hiç işe yaramayan taşlar bitmeden atılmasın.
    const meldLinkKeys = new Set();
    if (mode !== 'cift') {
      const lvB = (c, n) => (n >= 1 && n <= 13 ? live[K(c, n)] : 0);
      const spare = [];
      for (const m of bmD.melds) {
        const cs = m.cells;
        if (cs.length < 4) continue;
        const run = cs.filter(c => !c.w).every((c, _, arr) => c.c === arr[0].c) && cs.some((c, i) => i && !c.w && !cs[i - 1].w && c.n !== cs[i - 1].n);
        const pick = run ? [cs[0], cs[cs.length - 1]] : cs;
        for (const c of pick) if (!c.w) spare.push(K(c.c, c.n));
      }
      for (let k = 0; k < 52; k++) {
        if (!base.counts[k]) continue;
        const c1 = C(k), n1 = N(k);
        for (const j of spare) {
          if (j === k) continue;
          const c2 = C(j), n2 = N(j);
          let ok = false;
          if (n1 === n2 && c1 !== c2) ok = [0, 1, 2, 3].some(x => x !== c1 && x !== c2 && lvB(x, n1) > 0);
          else if (c1 === c2 && Math.abs(n1 - n2) === 1) { const lo = Math.min(n1, n2), hi = Math.max(n1, n2); ok = lvB(c1, lo - 1) + lvB(c1, hi + 1) > 0; }
          else if (c1 === c2 && Math.abs(n1 - n2) === 2) ok = lvB(c1, Math.min(n1, n2) + 1) > 0;
          if (ok) { meldLinkKeys.add(k); break; }
        }
      }
    }
    const SMALL_FIRST = 0.3; // 1 ile 13 arası en çok ~3.6 puan fark
    // Istaka dizilince boşta kalan taşlara öncelik (açmadan önce): öneri gördüğün dizilimle aynı olsun.
    // Perdeki (-300) ve işlek (-1000) cezalarını geçmez, yarım per ve çift farklarını geçer.
    const REST_BONUS = 40;

    // Sunucunun kendi ipucu: elimdeki hangi taş masaya işlenebilir (açtıktan sonra gelir).
    // Kendi hesabımız bir per dizilişini kaçırsa bile işlek taş asla önerilmesin.
    const hints = st.actionHints || {};
    const hintFit = k => {
      for (const t of hand) {
        const h = hints[t.id];
        if (h && h.length && keyOf(t) === k) return { set: h[0].set, how: h[0].how };
      }
      return null;
    };
    const hintKeys = new Map();
    for (const t of hand) {
      const h = hints[t.id];
      if (h && h.length && !t.joker) { const k = keyOf(t); hintKeys.set(k, (hintKeys.get(k) || 0) + 1); }
    }

    // Atılacak taş: elde 22 taş varken (ya da sırası değilken bile 21'den önizleme)
    const candidates = [];
    const seenKeys = new Set();
    // Aynı taştan iki tane varsa yerden aldığım kopyayı atma önerisine koyma (o el açılmalı)
    const takenIds = new Set(((st.takenBy && st.mySeat != null && st.takenBy[st.mySeat]) || []).filter(Boolean).map(t => t.id));
    const handOrd = hand.filter(t => !takenIds.has(t.id)).concat(hand.filter(t => takenIds.has(t.id)));
    for (const t of handOrd) {
      const k = keyOf(t, okey);
      if (k === -1 || k == null) continue; // okey atılmaz
      if (seenKeys.has(k)) continue;
      seenKeys.add(k);
      const counts = base.counts.slice();
      counts[k]--;
      const ev = evaluate(counts, wD, ctx);
      const n = N(k);
      // Açmadan önce seri yolunda küçük taş biraz daha önce atılsın (büyük taş 101'e daha çok katar);
      // kesin kural değil, perler / yarım perler / rakip riski yine önde. Açtıktan sonra büyük taş
      // önce gider (elde kalırsa ceza yazar). Çift yolunda sayı fark etmez.
      const tie = opened ? 0.01 * n : mode === 'cift' ? 0.01 * (14 - n) : SMALL_FIRST * (14 - n);
      const fit = fitsTableInfo(k, tableSets) || hintFit(k);
      const danger = !!fit;
      const opp = opponentRisk(k, st, live);
      // Sonraki oyuncuya yarama riski: o açtıysa daha pahalı
      let oppWeight = opp.reasons.some(r => r.startsWith('Açtı')) ? 15 : 8;
      // Sonraki oyuncu bitmeye yakınsa ona taş vermek daha da pahalı
      if (nextThreat) oppWeight *= nextThreat.threat === 2 ? 3 : 2;
      const meldLink = meldLinkKeys.has(k) && isUseless(roles[k]);
      const useless = isUseless(roles[k]) && !meldLink;
      // Bitmiş peri bozma: atınca seri per puanı ya da çift sayısı düşüyorsa o taş perde demektir.
      // Hangi perler korunur: çift açtıysam çiftler, seri yolundaysam seriler, karmada ikisi.
      const breaksSeri = mode !== 'cift' && ev.pts < bmD.pts;
      const pairLay = layPairKeys.has(k); // masaya çift olarak konacak: atınca eşi boşta kalır
      const breaksPair = (mode !== 'seri' && ev.pairs < pi0.pairs) || pairLay;
      const inMeld = breaksSeri || breaksPair;
      // Seri açtıktan sonra: tamamlanma ihtimali olan yarım peri bozma. Tamamlayan taşlar oyunda
      // kalmadıysa (ihtimal yok) o taş korunmaz, atılabilir.
      const livePartials = list => list.filter(p => p.p > 0).length;
      // Gelme ihtimali olan herhangi bir yarım perdeki taş da korunur: siyah 10-12-13'te 13'ü
      // atınca 10-12 yarım peri kalsa bile siyah 11 gelince 10-11-12-13 yerine 10-11-12 olur.
      // Önce hiçbir işe yaramayan taşlar atılsın (açtıktan sonra yüksek taşı atma eğilimi bunu ezmesin).
      const breaksPartial = opened && mode !== 'cift' && (livePartials(ev.partials) < livePartials(cur.partials) || livePartialKeys.has(k));
      candidates.push({
        tile: t, key: k, ev, danger, fit: fit ? fit.how : null, opp, useless, role: roles[k], inMeld, breaksSeri, breaksPair, breaksPartial,
        score: ev.score + tie + (useless ? USELESS_BONUS : 0) - (danger ? 1000 : 0) - (inMeld ? 300 : 0) - (breaksPartial ? 150 : 0) - (meldLink ? 12 : 0) - opp.risk * oppWeight,
        meldLink
      });
      // Savunma (açtıysam): el biterse elimde kalan taşların sayı toplamı ceza yazılır.
      // Bir rakip bitişe yakınken perde olmayan yüksek taşları önce elden çıkar.
      if (opened && res.threat && !danger && !inMeld) {
        const c = candidates[candidates.length - 1];
        c.defense = n * (res.threat.threat === 2 ? 2 : 1);
        c.score += c.defense;
      }
    }
    // Son el: ben attıktan sonra ortada kalan taşlar diğer oyunculara yetiyor, sıra bana bir
    // daha gelmeyecek ve şu an açamıyorum. Elimi korumanın anlamı kalmadı:
    //  - ortada tam (oyuncu-1) taş kaldıysa (4 kişide 3): sonraki oyuncunun işine yarayabilecek taşı at
    //  - daha az kaldıysa (2 ya da 1): sonraki oyuncunun işine YARAMAYACAK taşı at
    // İkisinde de okey ve işlek taş atılmaz.
    const canOpenNow = !opened && ((mode !== 'cift' && bm0.pts >= target) || (mode !== 'seri' && pi0.pairs >= pairTarget));
    // Seriyle açabiliyorsam: okeyi işlekli perden işleksiz pere alıp işlek taşı açınca masaya işle
    if (!opened && mode !== 'cift' && bm0.pts >= target && base.wild > 0) {
      const pre = preLaySearch(base.counts, base.wild, tableSets, mode, hintKeys, target);
      if (pre) res.preLay = pre.pre;
    }
    const left = stackAfterMyDraw(st, players);
    res.stackAfterMe = left;
    // Sadece sıra bende ve taşımı çektikten sonra: çektiğim taş da hesaba girsin.
    const drawn = res.isMyTurn && st.phase !== 'TAKE';
    res.lastTurn = drawn && !opened && !canOpenNow && left != null && left <= players - 1;
    res.lastMode = res.lastTurn ? (left === players - 1 ? 'feed' : 'safe') : null;
    if (res.lastTurn) {
      const sign = res.lastMode === 'feed' ? 1 : -1;
      for (const c of candidates) {
        // Perdeki / çiftteki taş atılmaz: rakip yerden alırsa ortadaki taş azalmaz, sıra bana
        // yine gelir ve açma ihtimalim doğabilir. Önce boştaki taşlar arasından seçilir.
        c.score = sign * c.opp.risk * 100 + 0.01 * N(c.key) - (c.danger ? 1000 : 0) - (c.inMeld ? 500 : 0) - (c.breaksPartial ? 60 : 0);
      }
    }
    // Bitiş (açtıktan sonra): elimde nereye de gitmeyen kaç taş var, bir çekişte bitebilir miyim.
    // Atılacak taşı seçerken sonraki çekişte bitme ihtimalini en çok artıranı öne al.
    const holding = res.isMyTurn && st.phase !== 'TAKE'; // elde fazladan taş var, birini atacağım
    if (opened) {
      const fctx = { tableSets, mode: finMode, hintKeys, live, unseen, liveJokers };
      let fin0 = finishInfo(base.counts, base.wild, tableSets, finMode, hintKeys);
      const pre = preLaySearch(base.counts, base.wild, tableSets, finMode, hintKeys, 0);
      if (pre && pre.remaining < fin0.remaining) { fin0 = { remaining: pre.remaining, left: pre.left }; res.preLay = pre.pre; }
      // Kalan 0 ise bütün taşlar yerleşiyor ama atacak taş lazım: bir taşı çıkarınca
      // geri kalanı yine tamamen yerleşmeli (çiftte bir çifti bozmak bitirmez).
      let zeroLast = null, zeroOk = false;
      const takenOnly = k => { let n = 0; for (const t of hand) if (takenIds.has(t.id) && keyOf(t, okey) === k) n++; return n > 0 && base.counts[k] <= n; };
      const leftTaken = holding && fin0.remaining === 1 && fin0.left.length === 1 && takenOnly(fin0.left[0]);
      if (holding && (fin0.remaining === 0 || leftTaken)) {
        // Yerden aldığım taş son taş olamaz (o el masaya gitmeli); iki tane varsa olur
        const takenKeys = new Map();
        for (const t of hand) if (takenIds.has(t.id)) { const tk = keyOf(t, okey); if (tk >= 0) takenKeys.set(tk, (takenKeys.get(tk) || 0) + 1); }
        // Önce masaya işlenmeyen bir taşı son taş yap; yoksa işlek olanı (el bittiği için ceza yok)
        for (const pass of [0, 1]) for (let k = 0; k < 52 && !zeroOk; k++) {
          if (!base.counts[k] || base.counts[k] <= (takenKeys.get(k) || 0)) continue;
          if (pass === 0 && (fitsTable(k, tableSets) || hintKeys.get(k) > 0)) continue;
          const cc = base.counts.slice(); cc[k]--;
          if (finishInfo(cc, base.wild, tableSets, finMode, hintKeys).remaining === 0) { zeroOk = true; zeroLast = k; }
        }
        if (!zeroOk && base.wild > 0 && finishInfo(base.counts, base.wild - 1, tableSets, finMode, hintKeys).remaining === 0) { zeroOk = true; zeroLast = -1; }
      }
      res.finish = {
        remaining: fin0.remaining,
        need: Math.max(0, fin0.remaining - (holding ? 1 : 0)) + (holding && fin0.remaining === 0 && !zeroOk ? 1 : 0),
        canFinishNow: holding && ((fin0.remaining === 1 && !leftTaken) || zeroOk),
        okeyLast: holding && ((fin0.remaining === 1 && fin0.left.length === 0) || zeroLast === -1),
        pNext: 0
      };
      if (res.finish.okeyLast) { const j = hand.find(t => t.joker); res.finish.lastTileId = j ? j.id : null; }
      if (!holding) {
        const fo = finishDrawOdds(base.counts.slice(), base.wild, fctx);
        res.finish.pNext = fo.p;
        res.finish.keys = fo.keys;
        res.finish.minDraws = fo.p > 0 ? 1 : 2;
      } else if (res.finish.canFinishNow) {
        res.finish.minDraws = 0;
        // Son taş olarak elde boşta kalanı at (hepsi yerleşiyorsa en yüksek puanlıyı)
        const lastKey = fin0.remaining === 1 && !leftTaken ? fin0.left[0] : (zeroLast >= 0 ? zeroLast : undefined);
        for (const c of candidates) {
          if (c.key === zeroLast && zeroLast >= 0) { c.score += 1500; c.finishLast = true; }
          else if (!c.danger && (lastKey == null || c.key === lastKey)) c.score += 500 + (lastKey == null ? N(c.key) : 0);
        }
      } else if (fin0.remaining <= 4) {
        for (const c of candidates) {
          if (c.danger) continue;
          const cc = base.counts.slice();
          cc[c.key]--;
          const fo = finishDrawOdds(cc, base.wild, fctx);
          c.finishP = fo.p;
          c.score += fo.p * 200;
        }
      }
    }
    // Hangi yolla açma ihtimalim daha yüksek: perler + yarım perlerin beklenen puanı / 101 ile
    // çiftler + tek taşların eşini bulma ihtimali / 5 karşılaştırılır.
    // Çift tarafı: eksik çift sayısı kadar, eşini bulma ihtimali en yüksek tek taşlar sayılır
    // (bütün tekleri toplamak ihtimali şişirir).
    const singleOdds = pi0.singles.map(k => chance(live[k], unseen, draws)).sort((x, y) => y - x);
    const needPairs = Math.max(0, pairTarget - pi0.pairs);
    const pairExp = pi0.pairs + singleOdds.slice(0, needPairs).reduce((x, y) => x + y, 0);
    res.seriProgress = Math.min(1, cur.seriScore / target);
    res.pairProgress = Math.min(1, pairExp / pairTarget);
    // Seriyle açabiliyorsam çiftler öne alınmaz (5 çift olsa bile seri dizilir)
    res.preferPairs = opened ? mode === 'cift' : bm0.pts >= target || pairDead ? false : (pi0.pairs >= pairTarget || res.pairProgress > res.seriProgress);
    // Okeyin eşi: çift yoluna gidiyorsam okey bir tek taşla çift olur. Hangi tekle olduğu çift
    // sayısını değiştirmez ama ıstakada o ikili çift olarak durur; atma önerisi onu bozmasın.
    // Eş olarak eşinin gelme ihtimali en düşük tek seçilir (diğer teklerin eşi gelebilsin);
    // eşitse büyük sayı. Istaka dizme de aynı seçimi kullanır (rackLayout).
    res.okeyPartners = [];
    if (res.preferPairs && base.wild > 0) {
      const need = opened ? base.wild : Math.max(0, Math.min(base.wild, pairTarget - (pi0.pairs - Math.min(base.wild, pi0.singles.length))));
      res.okeyPartners = pi0.singles.slice().sort((x, y) => (live[x] - live[y]) || (y - x)).slice(0, need);
      const keep = new Set(res.okeyPartners);
      for (const c of candidates) {
        if (!keep.has(c.key) || c.inMeld) continue;
        c.breaksPair = true; c.inMeld = true; c.useless = false;
        c.score -= 300;
      }
    }
    // Istakadaki boş taşlar: ıstaka dizilince sağ alta düşen taşlar (perde, çiftte, yarım perde
    // olmayanlar). Atma önerisi önce bunlardan seçilsin ki ıstakada gördüğünle aynı olsun
    // (ör. kırmızı 2'ler çift olduğu için mavi 2 boşta; mavi 7-8 ise yarım per).
    // Açtıktan sonra da (seri): ıstakada seri perde görünen taş, okey başka yere kayınca puan
    // düşmese bile (ör. sarı 7-8-9-okey-11 + kırmızı 6-7 → sarı 7-8-9 + kırmızı 6-7-okey) atılmasın.
    if (!res.lastTurn && (!opened || mode !== 'cift')) {
      try {
        const lay = rackLayout(st, {
          preferPairs: res.preferPairs, okeyPartners: res.okeyPartners, pairTarget, mode, opened, keepOkey: keepEarly ? 'seri' : undefined, forLay: true,
          current: { pairs: pi0.pairs }, live, unseen, draws
        });
        if (lay) {
          const restIds = new Set(lay.rest);
          const seriIds = new Set([].concat(...lay.groups.filter((g, i) => lay.kinds[i] === 'seri')));
          const inSeri = k => hand.some(t => !t.joker && keyOf(t, okey) === k) && hand.every(t => t.joker || keyOf(t, okey) !== k || seriIds.has(t.id));
          const restByKey = new Map(); // anahtar -> boştaki kopya
          for (const t of hand) if (restIds.has(t.id) && !t.joker) { const k = keyOf(t, okey); if (!restByKey.has(k)) restByKey.set(k, t); }
          for (const c of candidates) {
            const rt = opened ? null : restByKey.get(c.key);
            if (!rt && !c.inMeld && !c.danger && inSeri(c.key)) {
              c.score -= 300; c.inMeld = true; c.breaksSeri = true; c.useless = false;
              continue;
            }
            if (opened) continue;
            if (rt) {
              c.tile = rt; // aynı taştan iki tane varsa "AT" boştaki kopyanın üstüne
              if (!c.danger) {
                c.rest = true; c.score += REST_BONUS;
                // Istakada boşta: motorun kendi dizilişinde bir pere giriyor olsa bile (ör. siyah 1'ler
                // çift dizildiği için kırmızı 1 · mavi 1 · siyah 1 grubu yok) gösterilen plana göre boş
                if (c.inMeld) { c.score += 300; c.inMeld = false; c.breaksSeri = false; c.breaksPair = false; }
              }
            } else {
              // ıstakada bir gruba (per, çift, yarım per) giriyor: "işine yaramıyor" denmesin
              c.useless = false;
            }
          }
        }
      } catch (e) { /* dizilim hesaplanamazsa eski sıralama */ }
    }
    // Elde sadece okey(ler) kaldıysa okeyi atmak bitiştir
    if (!candidates.length) {
      const j = hand.find(t => t.joker);
      if (j) candidates.push({ tile: j, key: -1, ev: cur, danger: false, fit: null, opp: { risk: 0, level: 'yok', reasons: [] }, useless: false, okeyOnly: true, score: 0 });
    }
    // (elde fazladan taş varken en az çekiş sayısı sıralamadan sonra belli olur)
    candidates.sort((a, b) => b.score - a.score);

    // Okeyi saklama: okey her taşın yerine geçer ve okeyle bitmek rakiplere iki kat yazar.
    // Okeysiz de açabiliyorsam ya da açtıktan sonra okey bitişi kısaltmıyorsa elde tutulsun.
    if (base.wild > 0 && okeyTaken) {
      res.okeyNote = { kind: 'need', text: 'Okeyi yerden aldın: bu el ' + (mode === 'cift' ? 'bir çifte' : 'bir pere') + ' katıp masaya açman gerekiyor.' };
    } else if (base.wild > 0 && endNear && !(res.finish && res.finish.canFinishNow)) {
      res.okeyNote = { kind: 'need', text: 'Son el: okeyi saklama, perlere kat (yerden aldığın taşla birlikte açılsın; elde kalırsa ceza yazar).' };
    } else if (base.wild > 0) {
      if (!opened) {
        const bmNo = bestMelds(base.counts, base.wild - 1);
        const piNo = pairInfo(base.counts, base.wild - 1);
        if (mode !== 'cift' && bm0.pts >= target && bmNo.pts >= target) {
          res.keepOkey = 'seri';
          res.okeyNote = { kind: 'keep', text: 'Okeysiz de seriyle açabiliyorsun (' + bmNo.pts + ' puan). Okeyi perlere koyma, elde tut: her taşın yerine geçer, bitişte son taş olarak atarsan iki kat yazar.' };
        } else if (bm0.pts < target && pi0.pairs >= pairTarget && piNo.pairs >= pairTarget) {
          res.keepOkey = 'cift';
          res.okeyNote = { kind: 'keep', text: 'Okeysiz de ' + piNo.pairs + ' çiftle açabiliyorsun. Okeyi çifte harcama, elde tut.' };
        } else if (bm0.pts >= target || pi0.pairs >= pairTarget) {
          res.okeyNote = { kind: 'need', text: 'Açmak için okeyi kullanman gerekiyor.' };
        }
      } else if (res.finish && !res.finish.canFinishNow) {
        const finNo = finishInfo(base.counts, base.wild - 1, tableSets, finMode, hintKeys).remaining;
        // Okeyi elde tutup en son atmak: kalan taşlar + okey; masaya koymaktan kötü değilse sakla
        if (finNo + 1 <= res.finish.remaining) {
          res.keepOkey = mode === 'cift' ? 'cift' : 'seri';
          res.okeyNote = { kind: 'keep', text: 'Okeyi masaya işleme, elde tut: bitişte son taş olarak atarsan rakiplere iki kat yazar.' };
        }
      }
    }

    // Savunma notu
    if (res.threat) {
      const t = res.threat;
      res.defense = {
        seat: t.seat, rel: t.rel, left: t.left, level: t.threat, pairs: t.pairs,
        tip: opened
          ? 'Perde olmayan yüksek taşlarını önce at; el biterse elinde kalanların toplamı ceza yazılır.'
          : 'Açamadan el biterse ceza yersin; açmaya en yakın yolu oyna.',
        noFeed: t.rel === 'sonraki'
      };
    }
    if (res.finish && res.finish.minDraws == null) res.finish.minDraws = candidates[0] && candidates[0].finishP > 0 ? 1 : 2;
    res.discards = candidates.slice(0, 4);
    res.uselessTiles = candidates.filter(c => c.useless && !c.danger).map(c => c.tile);

    // Çift perler: elde iki tane olan taşlar (okey ile yapılabilecek çiftler ayrıca sayılır)
    const pairList = [];
    for (let k = 0; k < 52; k++) for (let i = 0; i < Math.floor(base.counts[k] / 2); i++) pairList.push(k);
    res.current = {
      pts: bm0.pts, pairs: pi0.pairs, melds: bm0.melds, partials: cur.partials,
      pairList, pairWild: pi0.pairs - pairList.length
    };

    // Kalan taşlar: her taştan oyunda (benim görmediğim yerlerde) kaç tane var ve
    // önümüzdeki çekişlerde en az birinin bana gelme ihtimali
    res.live = live;
    res.liveJokers = liveJokers;
    res.tileOdds = live.map(n => chance(n, unseen, draws));
    // Yarım perler (bir taş eksik): hangi taşlar tamamlar, kaçı kaldı, gelme ihtimali
    res.partialOdds = (mode === 'cift' ? [] : cur.partials).map(p => ({
      keys: p.keys,
      need: p.need,
      needLive: p.need.map(k => live[k]),
      p: p.p,
      pts: Math.round(p.pts)
    }));

    if (candidates.length) {
      const best = candidates[0];
      const after = best.ev;
      res.after = { pts: after.pts, pairs: after.pairs };
      // Gerekçe
      const usedNow = bmD.melds.some(m => m.cells.some(c => !c.w && K(c.c, c.n) === best.key));
      const inPartial = cur.partials.some(p => p.keys.includes(best.key));
      res.risk = best.opp;
      res.dangerTiles = candidates.filter(c => c.danger).map(c => ({ tile: c.tile, how: c.fit }));
      res.dangerCount = res.dangerTiles.length;
      if (best.okeyOnly) res.reason = 'Elinde sadece okey kaldı: okeyi at, okeyle bitersin.';
      else if (res.finish && res.finish.canFinishNow && (!best.danger || best.finishLast)) res.reason = res.finish.okeyLast
        ? 'Bitebilirsin! Perlerini aç, son taş olarak okeyi at (okeyle bitmek rakiplere iki kat ceza yazar).'
        : 'Bitebilirsin! Perlerini aç, masaya işleyebileceklerini işle, son taş olarak bunu at.';
      else if (res.finish && best.finishP > 0 && !best.danger) res.reason = 'Bunu atarsan sonraki çekişte bitme ihtimalin %' + Math.round(best.finishP * 100) + '.';
      else if (res.lastTurn && !best.danger) res.reason = 'Son el: ortada ' + left + ' taş kalıyor, sıra sana büyük ihtimalle gelmeyecek ve açamıyorsun. ' +
        (res.lastMode === 'feed' ? 'Sonraki oyuncunun işine yarayabilecek taşı at' : 'Sonraki oyuncunun işine yaramayacak taşı at') +
        (best.inMeld ? '' : ', perlerin bozulmasın') +
        (best.opp.reasons.length ? ' (' + best.opp.reasons.join('; ') + ')' : '') + '.';
      else if (best.inMeld && !best.danger) res.reason = 'Bütün taşların perde; bunu atmak en az zarar veriyor (' +
        (best.breaksPair ? 'bir çift bozuluyor' : 'seri per ' + bmD.pts + ' → ' + best.ev.pts + ' puan') + ').';
      else if (opened && mode !== 'cift' && !best.danger && best.breaksPartial) res.reason = 'Boştaki bütün taşların yarım perde; tamamlanma ihtimali en düşük olan bu.';
      else if (opened && mode !== 'cift' && !best.danger && cur.partials.some(p => p.p === 0 && p.keys.includes(best.key)))
        res.reason = 'Seri olma ihtimali yok: tamamlayacak taşlar oyunda kalmadı.';
      else if (best.danger) res.reason = 'Dikkat: bütün taşların masadaki perlere işleniyor (' + best.fit + '), ceza riski var.';
      else if (best.rest && !best.useless && !best.danger) res.reason = 'Istakanda boşta duruyor: perlerine, çiftlerine ve yarım perlerine girmiyor.';
      else if (best.useless) res.reason = mode === 'seri'
        ? 'İşine yaramıyor: ne pere ne yarım pere giriyor.'
        : 'İşine yaramıyor: ne pere, ne çifte, ne yarım pere giriyor.';
      else if (mode === 'cift') res.reason = live[best.key] === 0 ? 'Çifti oyunda kalmadı.' : 'Çift olma ihtimali en düşük tek taş.';
      else if (mode === 'karma') res.reason = 'Boşta taş kalmadı; seri ve çift yollarına en az zarar veren bu.';
      else if (!usedNow && !inPartial) res.reason = 'Hiçbir pere ya da yarım pere girmiyor.';
      else if (!usedNow) res.reason = 'Yarım perdeki en zayıf taş (tamamlayan taş az kaldı).';
      else res.reason = 'En az puan kaybettiren taş.';
      // Sonraki çekişte işe yarama ihtimali (önerilen taşı attıktan sonra)
      const c2 = base.counts.slice();
      c2[best.key]--;
      res.drawOdds = drawOdds(c2, base.wild, ctx);
    }

    // Yerden alınan taşla bitebilir miyim: alınan taş masaya girmeli ve elde atılacak tam bir taş
    // kalmalı. Her olası son taşı (alınan taş hariç) çıkarıp gerisi masaya tamamen giriyor mu bakılır.
    const canFinishWithTaken = (counts, w, k) => {
      for (let d = -1; d < 52; d++) {
        if (d === -1 ? w < 1 : !counts[d]) continue;
        if (d === k && counts[d] < 2) continue; // alınan taşı geri atmak bitiş sayılmaz
        const c2 = counts.slice();
        let w2 = w;
        if (d === -1) w2--; else c2[d]--;
        const f = finishInfo(c2, w2, tableSets, finMode, hintKeys);
        if (f.remaining === 0) return true;
      }
      return false;
    };
    // Yerden alma önerisi (sıra bende ve TAKE aşamasındaysam)
    const order = st.turnOrder;
    let prev = st.myPrev != null ? st.myPrev : null;
    if (prev == null && order && st.mySeat != null) {
      const i = order.indexOf(st.mySeat);
      if (i >= 0) prev = order[(i - 1 + order.length) % order.length];
    }
    if (st.mySeat != null) {
      // Sadece benden hemen önceki oyuncunun attığı taş alınabilir; karşıdakinin ya da
      // sonrakinin attığı taşa bakılmaz.
      //  - Sıra bende ve çekme aşamasındaysam en son atılan taş zaten önceki oyuncunun taşıdır.
      //  - Değilsem en son atılan taş önceki oyuncudan geldiyse ona bakılır.
      const ld = st.lastDiscard;
      const ldOk = ld && ld.tile && ld.player !== st.mySeat;
      const myTake = res.isMyTurn && st.phase === 'TAKE';
      let top = null;
      if (ldOk && (myTake || ld.player === prev)) top = ld.tile;
      else if (myTake && prev != null) {
        const pile = (st.piles && st.piles[prev]) || [];
        top = pile[pile.length - 1] || null;
      }
      if (top) {
        const k = keyOf(top, okey);
        const counts = base.counts.slice();
        let w = base.wild;
        if (k === -1) w++; else if (k != null) counts[k]++;
        const bm = bestMelds(counts, w);
        const pi = pairInfo(counts, w);
        const usesTop = k === -1 || bm.melds.some(m => m.cells.some(c => !c.w && K(c.c, c.n) === k));
        let take = false, why;
        if (!opened && mode !== 'cift' && bm.pts >= target && usesTop) { take = true; why = 'Bu taşla ' + bm.pts + ' puan → açabilirsin.'; }
        else if (!opened && mode !== 'seri' && pi.pairs >= pairTarget && pi.pairs > pi0.pairs) { take = true; why = 'Bu taşla ' + pi.pairs + ' çift → çiftle açabilirsin.'; }
        // Çift açtıysam sadece çift yapan taş işime yarar; seri taşı almanın anlamı yok
        // Yerden alınan taş o el kullanılmalı: taşı alıp geri atmak bitiş sayılmaz
        else if (opened && canFinishWithTaken(counts, w, k)) {
          take = true; why = 'Bu taşla bitebilirsin!';
        }
        // Yeni çifti açınca elde atacak taş kalmalı
        else if (opened && mode === 'cift' && pi.pairs > pi0.pairs && hand.length >= 2) {
          take = true;
          why = k === -1 ? 'Okey: bir tek taşının eşi olur, yeni çift.'
            : base.counts[k] > 0 ? 'Elindeki tek ' + ['siyah', 'kırmızı', 'mavi', 'sarı'][C(k)] + ' ' + N(k) + ' ile çift olur.'
            : 'Okeyinle çift olur.';
        }
        else if (opened && mode !== 'cift' && usesTop && bm.pts > bm0.pts &&
          bm.melds.reduce((n, m) => n + m.cells.length, 0) < hand.length + 1) { take = true; why = 'Perine giriyor (+' + (bm.pts - bm0.pts) + ' puan).'; }
        else if (pairLayOk && k >= 0 && bmD.left && bmD.left[k] === 1 && hand.length >= 2) {
          take = true; why = 'Elindeki tek ' + ['siyah', 'kırmızı', 'mavi', 'sarı'][C(k)] + ' ' + N(k) + ' ile çift olur, masaya çift olarak koyabilirsin.';
        }
        else if (opened && k >= 0 && fitsTable(k, tableSets)) { take = true; why = 'Masadaki pere işleyebilirsin.'; }
        else why = opened ? (mode === 'cift' ? 'Çiftine yaramıyor, elinde eşi yok.' : 'Perlerine girmiyor.') : 'Bu taşla açamıyorsun (' +
          (mode === 'cift' ? pi.pairs + ' çift' : mode === 'karma' ? bm.pts + ' puan, ' + pi.pairs + ' çift' : bm.pts + ' puan') + ').';
        res.take = { tile: top, take, why };
      }
    }
    // Seri açtım, masada çift var, elimdeki çift masaya konabilir; ama kalan taşlarım gelme ihtimali
    // olan yarım perlerde (bir iki taşla bitebilirim): çifti son ele kadar elde tut. Hemen
    // bitebiliyorsam ya da son eldeysem (ortada sıra bana gelmeyecek kadar taş) çift de açılır.
    const partialRest = hand.some(t => !t.joker && livePartialKeys.has(keyOf(t, okey)) && !layPairKeys.has(keyOf(t, okey)));
    // Yerden aldığım taş bir çifte giriyorsa o el açılmalı: tutulmaz
    const takenInPair = hand.some(t => takenNowIds.has(t.id) && layPairKeys.has(keyOf(t, okey)));
    res.holdPairs = !!(pairLayOk && layPairKeys.size && partialRest && !takenInPair && !endNear && !(res.finish && res.finish.canFinishNow));
    if (pairDead && pi0.pairs >= 2) res.pairNote = 'Çiftle açma ihtimalin kalmadı (' + pi0.pairs + ' / ' + pairTarget + ' çift, ortada az taş var): çiftleri korumana gerek yok, gerekirse bozup atabilirsin.';
    if (res.holdPairs) res.pairNote = 'Elindeki çifti şimdi masaya koyma: kalan taşların yarım perde, çifti son ele kadar tut (bitebileceğin el ya da son el gelince birlikte açılır).';
    // Açtıysam: elimde masadaki perlere işleyebileceğim taşlar
    if (opened && (tableSets || Object.keys(hints).length)) {
      res.layable = [];
      const seenL = new Set();
      for (const t of hand) {
        const k = keyOf(t);
        if (k == null || k < 0 || seenL.has(k)) continue;
        seenL.add(k);
        const f = fitsTableInfo(k, tableSets) || hintFit(k);
        if (f) res.layable.push({ tile: t, how: f.how });
      }
      // Masada açılmış çift varsa elimdeki çiftler de masaya konabilir
      for (const k of res.holdPairs ? [] : layPairKeys) {
        if (res.layable.some(l => keyOf(l.tile) === k)) continue;
        hand.filter(t => !t.joker && keyOf(t) === k).slice(0, 2).forEach(t => res.layable.push({ tile: t, how: 'çift olarak masaya', pair: true }));
      }
    }
    if (!res.drawOdds) res.drawOdds = drawOdds(base.counts.slice(), base.wild, ctx);
    res.win = winChance(res, st, { hand, bm0, pi0, opened, target, pairTarget, mode, profiles, players, canOpenNow });
    return res;
  }

  // ---------- Istaka düzeni ----------
  // Elin taşlarını gruplara böler: oyun her grubu yan yana (aralarında boşlukla) dizer, gruba
  // girmeyen taşları ıstakanın sağ alt köşesine renk/sayı sırasıyla toplar.
  // Sıra: açmaya daha yakın yol önce (seri perler ya da çiftler), sonra diğeri, sonra yarım perler.
  function rackLayout(st, a) {
    a = a || advise(st);
    const hand = (st.hand || []).filter(Boolean);
    if (!a || !hand.length) return null;
    const pool = new Map(); // anahtar → kullanılmamış taşlar
    const jokers = [];
    for (const t of hand) {
      if (t.joker) { jokers.push(t); continue; }
      const k = K(t.color, t.num);
      if (!pool.has(k)) pool.set(k, []);
      pool.get(k).push(t);
    }
    // Yerden aldığım taş o el masaya açılmalı (sunucu o kopyayı takip ediyor): aynı taştan iki
    // tane varsa perlere önce yerden alınan kopya girsin, boşta diğeri kalsın.
    const takenIds = new Set(((st.takenBy && st.mySeat != null && st.takenBy[st.mySeat]) || []).map(t => t && t.id));
    if (takenIds.size) for (const l of pool.values()) l.sort((x, y) => (takenIds.has(y.id) ? 1 : 0) - (takenIds.has(x.id) ? 1 : 0));
    const take = k => { const l = pool.get(k); return l && l.length ? l.shift() : null; };
    const groups = [], kinds = [];
    // Masaya önce işlenecek taşlar (okeyi işleksiz pere bırakmak için): perlere girmezler, boşta dururlar
    const preTiles = [];
    if (Array.isArray(a.preLay) && !(a.opened && a.mode === 'cift')) for (const k of a.preLay) { const t = take(k); if (t) preTiles.push(t); }

    const poolCounts = () => {
      const c = new Array(52).fill(0);
      for (const [k, l] of pool) c[k] = l.length;
      return c;
    };
    // Seri perler: kalan taşlarla en iyi diziliş, hücre sırasıyla (okeyin yeri korunur)
    // Okey saklanacaksa perlere ve çiftlere katılmaz, en başta ayrı durur
    // Yerden alınan okey saklanmaz (o el açılmalı)
    const jokerTaken = jokers.some(t => takenIds.has(t.id));
    const keep = a.keepOkey && !jokerTaken ? Math.min(1, jokers.length) : 0;
    const kept = jokers.splice(0, keep);
    const seri = () => {
      const bm = bestMelds(poolCounts(), jokers.length);
      for (const m of bm.melds) {
        const ids = m.cells.map(c => (c.w ? jokers.shift() : take(K(c.c, c.n)))).filter(Boolean).map(t => t.id);
        if (ids.length) { groups.push(ids); kinds.push('seri'); }
      }
    };
    // Çiftler: kalan taşlardan, her çift ayrı grup (oyun çifti de per olarak tanır)
    const cift = () => {
      for (let k = 0; k < 52; k++) {
        const l = pool.get(k);
        while (l && l.length >= 2) { groups.push([l.shift().id, l.shift().id]); kinds.push('cift'); }
      }
    };
    // Önce seri perler, sonra kalan çiftler. Çiftle açma ihtimalim seriden yüksekse (5 çift dahil)
    // ya da çift açtıysam çiftler önce gelir, seriler kalan taşlardan kurulur.
    // Çift açtıysam elde sadece çiftler dizilir, seri per kurulmaz (Seri diz tercihi de geçmez)
    const pairOpened = !!(a.opened && a.mode === 'cift');
    const pairsFirst = pairOpened || (a.preferPairs != null ? a.preferPairs : a.current.pairs >= a.pairTarget);
    if (pairsFirst) {
      cift();
      // 5 çifte okeyle ulaşılıyorsa okeyi en büyük tek taşın yanına koy. Çift açtıysam okey (hele
      // yerden aldıysam) en büyük sayılı tek taşla çift olur: elde kalan ceza azalır.
      let have = kinds.filter(k => k === 'cift').length;
      const byNum = Array.from({ length: 52 }, (_, i) => i).sort((x, y) => N(y) - N(x) || y - x);
      // Yerden aldığım okey o el açılmalı: çift düzeninde 5 çift tamam olsa bile okey en büyük
      // tek taşla bir çift daha olur ve çiftlerle birlikte açılır
      const okeyPair = pairOpened || jokerTaken;
      const order = pairOpened ? byNum : (a.okeyPartners && a.okeyPartners.length ? a.okeyPartners : []).concat(jokerTaken ? byNum : Array.from({ length: 52 }, (_, i) => 51 - i));
      // Okeyin eşi önerilen atılacak taş olmasın (başka tek taş varsa): kart "at" derken o taş çiftte durmasın
      const d0 = okeyPair && a.discards && a.discards[0] && a.discards[0].tile;
      const dk = d0 && !d0.joker && d0.num ? K(d0.color, d0.num) : null;
      let order2 = dk == null ? order : order.filter(k => k !== dk).concat([dk]);
      // Yerden aldığım taş o el açılmalı: okeyin eşi önce o olsun (yoksa okey başka taşla çift olur,
      // yerden alınan taş elde kalır ve bitiş kaçar)
      const takenKeys = hand.filter(t => takenIds.has(t.id) && !t.joker).map(t => K(t.color, t.num));
      if (takenKeys.length) order2 = takenKeys.concat(order2.filter(k => !takenKeys.includes(k)));
      for (const k of order2) {
        if ((!okeyPair && have >= a.pairTarget) || !jokers.length) break;
        const l = pool.get(k);
        if (l && l.length === 1) { groups.push([l.shift().id, jokers.shift().id]); kinds.push('cift'); have++; }
      }
      if (!pairOpened) seri();
    }
    // Yarım perler (bir taşı eksik): yan yana dursunlar. Tamamlanma ihtimali olmayanlar boş sayılır.
    const usePartials = a.mode !== 'cift' && !!a.live;
    const yarim = () => {
      const pt = partials(poolCounts(), a.live, a.unseen || 1, a.draws || 1);
      for (const p of pt.list) {
        if (!(p.p > 0)) continue;
        if (p.keys.some(k => !(pool.get(k) || []).length) || (p.keys[0] === p.keys[1] && pool.get(p.keys[0]).length < 2)) continue;
        groups.push(p.keys.map(k => take(k).id)); kinds.push('yarim');
      }
    };
    // Seriyle açabiliyorsam (101'i geçiyorum) ya da seri açtıysam çiftin işi yok: seri perlerden
    // sonra yarım perler gelir, bir taş hem çifte hem yarım pere giriyorsa yarım per kazanır;
    // çiftler kalan taşlardan kurulur. (Seri açıp masada açılmış çift varsa çiftler masaya
    // işlenebilir, o zaman çiftler önce kalır.)
    const seriOk = !pairsFirst && a.mode !== 'cift' && (a.opened ? !a.pairLayOk : !!a.current && a.current.pts >= a.target);
    let partialsDone = false;
    if (!pairsFirst) {
      seri();
      if (seriOk && usePartials) { yarim(); partialsDone = true; }
      cift();
    }
    // Perler ve çiftler alındıktan sonra KALAN taşlardan yeniden aranır: elin genel
    // hesabındaki yarım perlerin taşı bir çifte gitmiş olabilir (ör. kırmızı 7 çiftte değil,
    // mavi 7 çiftte → kırmızı 6-7 yine yarım per).
    if (usePartials) {
      if (!partialsDone) yarim();
      // Bir taş tek bir yarım pere girebiliyor; o pere giremeyen ama yine per olma ihtimali olan
      // taş, eşinin bulunduğu yarım perin yanına eklenir (ör. siyah 9 kırmızı 9 ile gruba gitti,
      // siyah 7 de siyah 8 gelirse siyah 7-8-9 olur → siyah 7 · siyah 9 · kırmızı 9).
      const keyById = new Map(hand.filter(t => !t.joker).map(t => [t.id, K(t.color, t.num)]));
      const lvA = (c, n) => (n >= 1 && n <= 13 ? a.live[K(c, n)] : 0);
      const linkLive = (k, j) => {
        const c1 = C(k), n1 = N(k), c2 = C(j), n2 = N(j);
        if (k === j) return false;
        if (c1 === c2) {
          const lo = Math.min(n1, n2), hi = Math.max(n1, n2);
          if (hi - lo === 1) return lvA(c1, lo - 1) + lvA(c1, hi + 1) > 0;
          if (hi - lo === 2) return lvA(c1, lo + 1) > 0;
          return false;
        }
        if (n1 !== n2) return false;
        return [0, 1, 2, 3].some(x => x !== c1 && x !== c2 && lvA(x, n1) > 0);
      };
      for (const [k, l] of pool) {
        while (l.length) {
          let gi = -1, at = -1;
          for (let g = 0; g < groups.length && gi < 0; g++) {
            if (kinds[g] !== 'yarim' || groups[g].length >= 4) continue;
            // Aynı taş bir gruba iki kez girmez (kırmızı 5 · sarı 5 · kırmızı 5 olmaz)
            if (groups[g].some(id => keyById.get(id) === k)) continue;
            const idx = groups[g].findIndex(id => linkLive(k, keyById.get(id)));
            if (idx >= 0) { gi = g; at = idx; }
          }
          if (gi < 0) break;
          const j = keyById.get(groups[gi][at]);
          const t = l.shift();
          // Aynı renkte küçükse eşinin soluna, büyükse sağına; farklı renkse eşinin yanına
          if (C(j) === C(k) && N(k) < N(j)) groups[gi].splice(at, 0, t.id);
          else groups[gi].splice(at + 1, 0, t.id);
        }
      }
    }
    // Saklanan okey (onsuz açabiliyorum): ıstakada köşede ayrı durmasın, bir perin içinde beklesin.
    // Seri perin ucuna (13'te bitiyorsa başına), aynı sayılı 3'lü pere dördüncü olarak; seri yoksa
    // çift düzeninde en büyük boştaki taşla çift olur. Aç / İşle planı (forLay) okeyi elde tutar.
    if (kept.length && !a.forLay) {
      const byId = new Map(hand.map(t => [t.id, t]));
      const fit = g => {
        const ts = groups[g].map(id => byId.get(id));
        const known = ts.map((t, i) => ({ t, i })).filter(x => x.t && !x.t.joker);
        if (!known.length) return 0;
        if (known.every(x => x.t.num === known[0].t.num) && known.length > 1 && known.every(x => x.t.color !== known[0].t.color || x === known[0])) return ts.length < 4 ? 1 : 0;
        const start = known[0].t.num - known[0].i, end = start + ts.length - 1;
        return end < 13 ? 1 : start > 1 ? -1 : 0;
      };
      // Önce boştaki / yarım perdeki iki taşla okeyden YENİ bir per kur (ör. mavi 10 · sarı 10 ·
      // okey): elde kalan iki taş pere girer. En yüksek puanlı seçilir. Yoksa mevcut bir perin ucuna.
      if (!pairsFirst) {
        const cand = [];
        groups.forEach((g, gi) => { if (kinds[gi] === 'yarim') g.forEach(id => cand.push({ t: byId.get(id), gi })); });
        for (const l of pool.values()) for (const t of l) cand.push({ t, gi: -1 });
        let best = null;
        for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) {
          const x = cand[i].t, y = cand[j].t;
          if (!x || !y || x.joker || y.joker) continue;
          let ids = null, pts = 0;
          const jid = kept[0].id;
          if (x.num === y.num && x.color !== y.color) { ids = [x.id, y.id, jid]; pts = x.num * 3; }
          else if (x.color === y.color) {
            const [lo, hi] = x.num < y.num ? [x, y] : [y, x];
            if (hi.num - lo.num === 1) {
              if (hi.num < 13) { ids = [lo.id, hi.id, jid]; pts = lo.num * 2 + 1 + hi.num; }
              else { ids = [jid, lo.id, hi.id]; pts = lo.num * 2 - 1 + hi.num; }
            } else if (hi.num - lo.num === 2) { ids = [lo.id, jid, hi.id]; pts = (lo.num + 1) * 3; }
          }
          if (ids && (!best || pts > best.pts)) best = { ids, pts, src: [cand[i], cand[j]] };
        }
        if (best) {
          kept.shift();
          for (const c of best.src) {
            if (c.gi >= 0) groups[c.gi] = groups[c.gi].filter(id => id !== c.t.id);
            else { const l = pool.get(K(c.t.color, c.t.num)); l.splice(l.indexOf(c.t), 1); }
          }
          // Yarım perde tek taş kaldıysa boşa düşer
          for (let g = groups.length - 1; g >= 0; g--) {
            if (kinds[g] === 'yarim' && groups[g].length < 2) {
              for (const id of groups[g]) { const t = byId.get(id); pool.get(K(t.color, t.num)).push(t); }
              groups.splice(g, 1); kinds.splice(g, 1);
            }
          }
          const at = kinds.lastIndexOf('seri') + 1;
          groups.splice(at, 0, best.ids); kinds.splice(at, 0, 'seri');
        }
      }
      for (let g = 0; g < groups.length && kept.length; g++) {
        if (kinds[g] !== 'seri') continue;
        const f = fit(g);
        if (f > 0) groups[g].push(kept.shift().id);
        else if (f < 0) groups[g].unshift(kept.shift().id);
      }
      if (kept.length && pairsFirst) {
        let best = null;
        for (const [k, l] of pool) if (l.length === 1 && (!best || N(k) > N(best))) best = k;
        if (best != null) { groups.push([pool.get(best).shift().id, kept.shift().id]); kinds.push('cift'); }
      }
    }
    // Kullanılmayan okeyler en başa, tek başına grup
    jokers.unshift(...kept);
    if (jokers.length) { groups.unshift(jokers.map(t => t.id)); kinds.unshift('okey'); }
    const rest = preTiles.slice();
    for (const l of pool.values()) rest.push(...l);
    return { groups, kinds, rest: rest.map(t => t.id) };
  }

  // Masaya açılacak perler (paneldeki Aç / İşle butonu): seriyle açabiliyorsam seriler (çiftle
  // karışık açılamaz), değilse çiftler; açtıktan sonra açtığım türden yeni perler. Atılacak taş
  // hiçbir zaman açılmaz: elde mutlaka atacak bir taş kalır (bitişte son taş).
  function layPlan(st, a) {
    a = a || advise(st);
    if (!a) return { kind: null, groups: [] };
    const seriOk = a.mode !== 'cift' && a.current.pts >= a.target;
    let useSeri = a.opened ? a.mode !== 'cift' : seriOk;
    let kind = useSeri ? 'seri' : 'cift';
    let keepOkey = a.keepOkey;
    const pick = h => {
      const lay = rackLayout(Object.assign({}, st, { hand: h }), Object.assign({}, a, { preferPairs: !useSeri, keepOkey, forLay: true }));
      const gs = lay ? lay.groups.filter((g, i) => lay.kinds[i] === kind) : [];
      // Seri açtım, masada açılmış çift var: perlerin dışında kalan çiftleri de koy
      if (a.opened && a.pairLayOk && !a.holdPairs && kind === 'seri') {
        const used = new Set([].concat(...gs));
        const byKey = new Map();
        for (const t of h) {
          if (!t || t.joker || used.has(t.id)) continue;
          const k = t.color * 13 + t.num;
          if (!byKey.has(k)) byKey.set(k, []);
          byKey.get(k).push(t.id);
        }
        for (const ids of byKey.values()) if (ids.length >= 2) gs.push(ids.slice(0, 2));
      }
      return gs;
    };
    const hand = (st.hand || []).filter(Boolean);
    let groups = pick(hand);
    // Yerden aldığım taş bu el açılmalı: okeysiz açılmıyorsa okeyi saklamaktan vazgeç
    const takenNow = ((st.takenBy && st.mySeat != null && st.takenBy[st.mySeat]) || []).filter(t => t && hand.some(h => h.id === t.id));
    const missing = () => takenNow.some(t => !groups.some(g => g.includes(t.id)));
    if (keepOkey && missing()) { keepOkey = undefined; groups = pick(hand); }
    // Okeyi saklayınca dizilen perler 101'e yetmiyorsa (okeysiz hesap başka dizilimle yetiyordu)
    // okeyi saklamaktan vazgeç, onunla aç
    if (keepOkey && !a.opened && kind === 'seri') {
      const byId = new Map(hand.map(t => [t.id, t]));
      const pts = gs => gs.reduce((sum, g) => {
        const ts = g.map(id => byId.get(id));
        const kn = ts.map((t, i) => ({ t, i })).filter(x => x.t && !x.t.joker);
        if (!kn.length) return sum;
        if (kn.every(x => x.t.num === kn[0].t.num) && (kn.length < 2 || kn[1].t.color !== kn[0].t.color)) return sum + kn[0].t.num * ts.length;
        const st0 = kn[0].t.num - kn[0].i;
        return sum + ts.reduce((q, _, i) => q + st0 + i, 0);
      }, 0);
      if (pts(groups) < a.target) { keepOkey = undefined; groups = pick(hand); }
    }
    // Yerden aldığım taş hâlâ dışarıdaysa atılacak taşı ayırıp yeniden diz (başka bir perle açılabilir)
    const d0 = a.discards && a.discards[0] && a.discards[0].tile;
    if (missing() && d0 && !takenNow.some(t => t.id === d0.id)) {
      const g2 = pick(hand.filter(t => t.id !== d0.id));
      if (takenNow.every(t => g2.some(g => g.includes(t.id)))) groups = g2;
    }
    // Taşı çift için aldıysam ve seri açılışa girmiyorsa çiftle aç
    if (!a.opened && useSeri && missing() && a.mode !== 'seri' && a.current.pairs >= a.pairTarget) {
      useSeri = false; kind = 'cift'; groups = pick(hand);
    }
    // Bütün el açılıyorsa atılacak taşı dışarıda bırak (bitişte son taş); elde taş kalıyorsa
    // dokunma: atılacak taş açmadan önce seçildiği için bir peri bozabilir.
    // Perlerin dışında kalanların hepsi masaya işlenecekse de elde atacak taş kalmaz
    const fitKeys = new Set((a.layable || []).map(l => l.tile.color * 13 + l.tile.num));
    const inG = new Set([].concat(...groups));
    const rest = hand.filter(t => !inG.has(t.id));
    const restKeys = rest.map(t => t.color * 13 + t.num);
    const restWorks = rest.length > 0 && new Set(restKeys).size === rest.length && rest.every(t => !t.joker && fitKeys.has(t.color * 13 + t.num));
    if (groups.length && (restWorks || groups.reduce((n, g) => n + g.length, 0) >= hand.length)) {
      let d = a.discards && a.discards[0] ? a.discards[0].tile.id : null;
      // Dışarıda bırakılacak taş yerden aldığım taş olamaz (o el açılmalı): bitişteki son taşı,
      // yoksa okeyi, yoksa yerden alınmamış başka bir taşı ayır
      if (d != null && takenNow.some(t => t.id === d)) {
        const fl = a.finish && a.finish.lastTileId;
        const j = hand.find(t => t.joker);
        const other = hand.find(t => !t.joker && !takenNow.some(x => x.id === t.id));
        d = fl != null && !takenNow.some(t => t.id === fl) ? fl : j ? j.id : other ? other.id : d;
      }
      groups = d == null ? [] : pick(hand.filter(t => t.id !== d));
    }
    return { kind, groups };
  }

  const api = { advise, standings, rackLayout, layPlan, bestMelds, normalize, pairInfo, fitsTable, fitsTableInfo, opponentRisk, opponentProfiles, nextSeatOf, prevSeatOf, K };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OkeyEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
