// Okey Asistan — oyunun üstüne işaret çizer (MAIN dünyası).
//
// Oyun taşları canvas'a (PIXI) çiziyor. Istakayı bulmak için oyunun kendi nesnelerini yakalıyoruz:
//  - Istaka sınıfı kurucuda `this.itemByTile = new Map` atar → Object.prototype'a bir setter tuzağı.
//  - Istakadaki her taş nesnesi kurucuda `this._turned = false` atar → aynı yöntem; uzantı oyun
//    ortasında enjekte edildiyse ıstakayı ilk yeni taştan (parent zinciriyle) buluruz.
// Taş kimliği oyunun taş tablosunda (okeyModel.tileMap) ve protokoldeki kimlikle aynı. Ekrandaki yerini PIXI getBounds()
// verir; canvas'ın sayfadaki yerine çevirip üstüne tıklamayı engellemeyen kutular çiziyoruz.
// Hiçbir şey göndermiyor, oyunun durumunu değiştirmiyor.
(function () {
  'use strict';
  // Devralma: uzantı güncellenince sayfadaki eski kopyayı durdur, yakaladığı ıstakayı al.
  // (İlk sürümler durdurulamıyor ama onların çizimi zararsız: taş kimliğini bulamadıkları için
  // hiçbir şey çizmiyorlar. Tuzakları da aşağıda yenisiyle değişiyor.)
  const prev = window.__okeyOverlayCtl;
  let inherited = null;
  if (prev) {
    try { inherited = prev.take(); } catch (e) { /* yoksay */ }
    try { prev.stop(); } catch (e) { /* yoksay */ }
  }
  let stopped = false;

  let rack = inherited ? inherited.rack : null;         // ıstaka nesnesi
  let lastItem = inherited ? inherited.lastItem : null; // en son oluşturulan taş nesnesi (ıstakayı bulmak için)
  let marks = (inherited && inherited.marks) || { on: false, danger: [], discard: null, ts: 0 };

  function trap(name, onSet) {
    try {
      Object.defineProperty(Object.prototype, name, {
        configurable: true,
        enumerable: false,
        get: function () { return undefined; },
        set: function (v) {
          try {
            Object.defineProperty(this, name, { value: v, writable: true, configurable: true, enumerable: true });
          } catch (e) { return; } // dondurulmuş nesne vb.: oyunun kendi davranışı gibi sessizce geç
          try { onSet(this); } catch (e) { /* yoksay */ }
        }
      });
    } catch (e) { /* yoksay */ }
  }
  trap('itemByTile', o => { if ('COLCOUNT' in o || 'ROWCOUNT' in o) { rack = o; scaleCache = null; } });
  trap('_turned', o => { lastItem = o; });

  function findRack() {
    if (rack && rack.canvas && rack.parent) return rack;
    let p = lastItem;
    for (let i = 0; p && i < 12; i++, p = p.parent) {
      if (p.itemByTile instanceof Map && p.canvas) { rack = p; scaleCache = null; return rack; }
    }
    return rack && rack.canvas ? rack : null;
  }

  // Oyunun taş nesnesinde kimlik yok; kimlik oyunun taş tablosunda (tileMap.idByTile) tutuluyor.
  function idOf(r, tile) {
    if (!tile) return null;
    if (tile.id != null) return tile.id;
    try {
      const tm = r.okeyModel && r.okeyModel.tileMap;
      if (tm && typeof tm.getTileId === 'function') return tm.getTileId(tile);
      if (tm && tm.idByTile) { const v = tm.idByTile.get(tile); if (v != null) return v; }
    } catch (e) { /* yoksay */ }
    return null;
  }

  // --- Çizim ---
  let layer = null;
  const boxes = new Map(); // tile id → div

  function ensureLayer() {
    if (layer && layer.isConnected) return layer;
    layer = document.createElement('div');
    layer.setAttribute('data-okey-asistan', '');
    layer.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483646;';
    (document.body || document.documentElement).appendChild(layer);
    boxes.clear();
    return layer;
  }

  function box(id, kind) {
    let b = boxes.get(id);
    if (!b) {
      b = document.createElement('div');
      const tag = document.createElement('span');
      b.appendChild(tag);
      layer.appendChild(b);
      boxes.set(id, b);
    }
    if (b.dataset.kind !== kind) {
      b.dataset.kind = kind;
      const red = kind === 'danger';
      const color = red ? '#e5332a' : kind === 'take-discard' ? '#1f7ae0' : '#1fb35a';
      b.style.cssText = 'position:fixed;box-sizing:border-box;border-radius:6px;pointer-events:none;' +
        'border:3px solid ' + color + ';box-shadow:0 0 0 1px rgba(255,255,255,.8),0 0 10px ' + color + ';';
      const tag = b.firstChild;
      tag.textContent = red ? 'İŞLEK' : kind === 'take-bank' ? 'BURADAN ÇEK' : kind === 'take-discard' ? 'YERDEN AL' : 'AT';
      tag.style.cssText = 'position:absolute;left:50%;top:-11px;transform:translateX(-50%);' +
        'font:700 10px/14px system-ui,Segoe UI,sans-serif;padding:0 5px;border-radius:7px;white-space:nowrap;' +
        'color:#fff;background:' + color + ';letter-spacing:.03em;';
    }
    return b;
  }

  function clear() {
    for (const b of boxes.values()) b.remove();
    boxes.clear();
  }

  function rectOf(o) {
    const r = o.getBounds();
    const x = r.x != null ? r.x : r.minX, y = r.y != null ? r.y : r.minY;
    const w = r.width != null ? r.width : r.maxX - r.minX, h = r.height != null ? r.height : r.maxY - r.minY;
    return { x, y, w, h };
  }

  // PIXI koordinatı → CSS pikseli. Oyun canvas tamponunu devicePixelRatio ile büyütüyor; sahne
  // birimi tampon pikseli mi CSS pikseli mi, ıstakanın ekranın altında durmasından anlıyoruz.
  let scaleCache = null;
  function scaleFor(canvas, cr) {
    const key = canvas.width + 'x' + canvas.height + '/' + Math.round(cr.width) + 'x' + Math.round(cr.height);
    if (scaleCache && scaleCache.key === key) return scaleCache.s;
    const dpr = window.devicePixelRatio || 1;
    const cands = [cr.width / canvas.width, 1, cr.width / (canvas.width / dpr)];
    let s = cands[0];
    try {
      const rb = rectOf(rack);
      let best = Infinity;
      for (const c of cands) {
        const bottom = (rb.y + rb.h) * c / cr.height; // ıstakanın alt kenarı, canvas yüksekliğine oranla
        const right = (rb.x + rb.w) * c / cr.width;
        const err = Math.abs(bottom - 0.97) + Math.max(0, right - 1.02) * 2;
        if (err < best) { best = err; s = c; }
      }
    } catch (e) { /* ilk adayı kullan */ }
    scaleCache = { key, s };
    return s;
  }

  // Nereden çekilecek: ortadaki deste (Banka) ve önceki oyuncunun attığı taş oyunda normal
  // sayfa elemanları; oyunun kendi ipucu baloncukları da bu seçicileri kullanıyor.
  const TAKE_TARGETS = { 'take-bank': '#game-bank-container', 'take-discard': '.discard-block.bottom.left' };
  function drawTake(seen) {
    const kind = marks.take === 'bank' ? 'take-bank' : marks.take === 'discard' ? 'take-discard' : null;
    if (!kind) return;
    const el = document.querySelector(TAKE_TARGETS[kind]);
    if (!el) return;
    const q = el.getBoundingClientRect();
    if (!(q.width > 0 && q.height > 0)) return;
    ensureLayer();
    const b = box('__take', kind);
    const pad = 4;
    b.style.left = (q.left - pad) + 'px';
    b.style.top = (q.top - pad) + 'px';
    b.style.width = (q.width + pad * 2) + 'px';
    b.style.height = (q.height + pad * 2) + 'px';
    seen.add('__take');
  }

  function draw() {
    const fresh = Date.now() - marks.ts < 8000; // panel kapanırsa işaretleri kaldır
    const seen = new Set();
    if (marks.on && fresh) { try { drawTake(seen); } catch (e) { /* yoksay */ } }
    try { drawRack(fresh, seen); } catch (e) { /* yoksay */ }
    for (const [id, b] of boxes) if (!seen.has(id)) { b.remove(); boxes.delete(id); }
  }

  function drawRack(fresh, seen) {
    const r = marks.on && fresh ? findRack() : null;
    const want = new Map();
    if (r) {
      for (const id of marks.danger) want.set(id, 'danger');
      if (marks.discard != null && !want.has(marks.discard)) want.set(marks.discard, 'discard');
    }
    if (!want.size) return;

    const canvas = r.canvas;
    const cr = canvas.getBoundingClientRect();
    if (!cr.width || !canvas.width) return;
    const s = scaleFor(canvas, cr);
    ensureLayer();

    for (const [tile, item] of r.itemByTile) {
      const tid = idOf(r, tile);
      if (tid == null || !want.has(tid)) continue;
      let t = item;
      try { if (item && typeof item.getRackTile === 'function') t = item.getRackTile(tile) || item; } catch (e) { /* yoksay */ }
      if (!t || !t.parent || t.visible === false || t.worldVisible === false) continue;
      let q;
      try { q = rectOf(t); } catch (e) { continue; }
      if (!(q.w > 0 && q.h > 0)) continue;
      const b = box(tid, want.get(tid));
      const pad = 2;
      b.style.left = (cr.left + q.x * s - pad) + 'px';
      b.style.top = (cr.top + q.y * s - pad) + 'px';
      b.style.width = (q.w * s + pad * 2) + 'px';
      b.style.height = (q.h * s + pad * 2) + 'px';
      seen.add(tid);
    }
  }

  let frame = 0;
  function loop() {
    if (stopped) return;
    if (++frame % 2 === 0) { try { draw(); } catch (e) { /* yoksay */ } }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // --- Istakayı düzenle ---
  // Oyunun kendi "olası perler" özelliğinin kullandığı rack.reorderRack(gruplar) fonksiyonunu
  // çağırıyoruz: grupları soldan sağa yan yana dizer (oyun ayarı açıksa per olarak birleştirir),
  // gruba girmeyen taşları sağ alt köşeye toplar. Sadece ıstakanın görünümü; sunucuya gitmez.
  function arrange(groups) {
    const r = findRack();
    if (!r || typeof r.reorderRack !== 'function') return { ok: false, why: 'Istaka bulunamadı. Oyun sayfasını yenileyip tekrar dene.' };
    if (r.selectedItem && (r.selectedItem.dragging || r.selectedItem.grabbing)) return { ok: false, why: 'Taş sürüklenirken düzenlenemez.' };
    const onRack = new Set();
    for (const t of r.itemByTile.keys()) { const id = idOf(r, t); if (id != null) onRack.add(id); }
    const clean = (Array.isArray(groups) ? groups : [])
      .map(g => (Array.isArray(g) ? g : []).filter(id => onRack.has(id)))
      .filter(g => g.length);
    if (!clean.length) return { ok: false, why: 'Istakadaki taşlar elinle eşleşmedi. Panelde ⟳ ile yenile.' };
    r.reorderRack(clean.map(g => g.map(id => ({ id }))));
    try { if (typeof r.updateTileSets === 'function') r.updateTileSets(); } catch (e) { /* yoksay */ }
    try { if (typeof r.depthSorting === 'function') r.depthSorting(); } catch (e) { /* yoksay */ }
    return { ok: true, groups: clean.length };
  }

  window.addEventListener('message', onArrange);
  window.addEventListener('message', onMarks);
  try {
    window.__okeyOverlayCtl = {
      version: 3,
      take: () => ({ rack, lastItem, marks }),
      stop: () => {
        stopped = true;
        window.removeEventListener('message', onArrange);
        window.removeEventListener('message', onMarks);
        clear();
        if (layer) layer.remove();
      }
    };
  } catch (e) { /* yoksay */ }

  function onArrange(e) {
    if (stopped || e.source !== window || !e.data || e.data.__okeyArrange !== 1) return;
    let res;
    try { res = arrange(e.data.groups); } catch (err) { res = { ok: false, why: 'Oyun düzenlemeyi kabul etmedi: ' + (err && err.message) }; }
    // Istakası olmayan çerçeveler sessiz kalsın; sadece ıstakayı bulan cevap versin ya da hiç bulunamadıysa uyarsın
    if (res.ok || findRack() || window === window.top) {
      try {
        const o = location.origin;
        window.postMessage({ __okeyArrangeResult: 1, res, hasRack: !!findRack() }, o && o !== 'null' ? o : '*');
      } catch (err) { /* yoksay */ }
    }
  }

  function onMarks(e) {
    if (stopped || e.source !== window || !e.data || e.data.__okeyOverlay !== 1) return;
    const d = e.data.marks || {};
    marks = {
      on: !!d.on,
      danger: Array.isArray(d.danger) ? d.danger : [],
      discard: d.discard != null ? d.discard : null,
      take: d.take === 'bank' || d.take === 'discard' ? d.take : null,
      ts: Date.now()
    };
  }
})();
