// Okey Asistan — oyunun üstüne işaret çizer (MAIN dünyası).
//
// Oyun taşları canvas'a (PIXI) çiziyor. Istakayı bulmak için oyunun kendi nesnelerini yakalıyoruz:
//  - Istaka sınıfı kurucuda `this.itemByTile = new Map` atar → Object.prototype'a bir setter tuzağı.
//  - Istakadaki her taş nesnesi kurucuda `this._turned = false` atar → aynı yöntem; uzantı oyun
//    ortasında enjekte edildiyse ıstakayı ilk yeni taştan (parent zinciriyle) buluruz.
// Taş kimliği oyunun taş tablosunda (okeyModel.tileMap) ve protokoldeki kimlikle aynı. Ekrandaki yerini PIXI getBounds()
// verir; canvas'ın sayfadaki yerine çevirip üstüne tıklamayı engellemeyen kutular çiziyoruz.
// İşaretler hiçbir şey göndermiyor. Sadece paneldeki "Aç" / "İşle" butonuna basınca oyunun kendi
// açma ve işleme fonksiyonları (Hepsini Aç'ın kullandığı) çağrılıyor; sunucu her hamleyi denetliyor.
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
      const yellow = kind === 'take-bank' || kind === 'pair';
      const color = red ? '#e5332a' : kind === 'take-discard' ? '#1f7ae0' : yellow ? '#f5c518' : '#1fb35a';
      b.style.cssText = 'position:fixed;box-sizing:border-box;border-radius:6px;pointer-events:none;' +
        'border:3px solid ' + color + ';box-shadow:0 0 0 1px rgba(255,255,255,.8),0 0 10px ' + color + ';';
      const tag = b.firstChild;
      tag.textContent = red ? 'İŞLEK' : kind === 'take-bank' ? 'BURADAN ÇEK' : kind === 'take-discard' ? 'YERDEN AL' : kind === 'pair' ? 'ÇİFT' : 'AT';
      tag.style.cssText = 'position:absolute;left:50%;top:-11px;transform:translateX(-50%);' +
        'font:700 10px/14px system-ui,Segoe UI,sans-serif;padding:0 5px;border-radius:7px;white-space:nowrap;' +
        'color:' + (yellow ? '#222' : '#fff') + ';background:' + color + ';letter-spacing:.03em;';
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
      // Masaya çift olarak konabilecek taşlar (çift açtıysam ya da seri açtım ve masada çift var)
      for (const id of marks.pairs || []) if (!want.has(id)) want.set(id, 'pair');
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

  // --- Aç / işle ---
  // Oyunun modeli (rack.okeyModel = okey101Model):
  //  addTableSets(perler, ok, hata)            — "Hepsini Aç" butonunun kullandığı çağrı; per = { tiles: [taş] }
  //  addToTableSet(per, "BEGINNING"|"END", taş, ok, hata)
  //  replaceJokerInTableSet(per, okey, [taş], ok, hata)
  //  changeTableSet(per, yeniDeğer, ok, hata)  — bu el masaya koyduğun (henüz kesinleşmemiş) pere ekleme
  //  okeyActionHints.hintsForTiles             — sunucunun ipuçları: ıstakadaki hangi taş hangi pere işlenir
  let laying = false;
  const sleep = ms => new Promise(res => setTimeout(res, ms));
  function gameCall(fn) {
    return new Promise(resolve => {
      let done = false;
      const fin = v => { if (!done) { done = true; clearTimeout(t); resolve(v); } };
      const t = setTimeout(() => fin({ ok: false, why: 'oyundan cevap gelmedi' }), 5000);
      try {
        fn(() => fin({ ok: true }), e => fin({ ok: false, why: String((e && (e.message || e.code || e.error)) || e || 'reddedildi') }));
      } catch (e) { fin({ ok: false, why: e && e.message }); }
    });
  }
  function rackIds(r) {
    const ids = new Set();
    for (const t of r.itemByTile.keys()) { const id = idOf(r, t); if (id != null) ids.add(id); }
    return ids;
  }
  function tileOf(m, id) {
    const tm = m.tileMap;
    if (!tm) return null;
    if (typeof tm.getTileById === 'function') return tm.getTileById(id) || null;
    return null;
  }
  const isJokerTile = t => { try { return typeof t.getValue === 'function' && t.getValue() === 'joker'; } catch (e) { return false; } };
  function tableSet(m, id) {
    if (m.tableSetMap instanceof Map && m.tableSetMap.has(id)) return m.tableSetMap.get(id);
    return (m.tableSets || []).find(s => s && s.id === id) || null;
  }

  async function lay(sets, work, keep, first) {
    const firstSet = new Set((first || []).map(String));
    const r = findRack();
    const m = r && r.okeyModel;
    if (!m || typeof m.addTableSets !== 'function') return { ok: false, why: 'Oyunun açma fonksiyonu bulunamadı. Oyun sayfasını yenileyip tekrar dene.' };
    if (m.currentPlayer != null && m.myPlayerIndex != null && m.currentPlayer !== m.myPlayerIndex) return { ok: false, why: 'Sıra sende değil.' };
    let laid = 0, worked = 0;
    const errors = [];
    // 1) Perleri aç (hepsi tek seferde: açarken 101 / 5 çift bir arada sayılır)
    const groups = (Array.isArray(sets) ? sets : []).filter(g => Array.isArray(g) && g.length);
    if (groups.length) {
      const have = rackIds(r);
      if (groups.some(g => g.some(id => !have.has(id)))) return { ok: false, why: 'Perlerin taşları ıstakada bulunamadı. Panelde ⟳ ile yenile.' };
      const ts = groups.map(g => ({ tiles: g.map(id => tileOf(m, id)) }));
      if (ts.some(s => s.tiles.some(t => !t))) return { ok: false, why: 'Taşlar oyunun taş tablosunda bulunamadı.' };
      const res = await gameCall((ok, err) => m.addTableSets(ts, ok, err));
      if (!res.ok) return { ok: false, why: 'Oyun açmayı kabul etmedi: ' + res.why };
      laid = groups.length;
      await sleep(900); // sunucu masayı ve yeni ipuçlarını göndersin
    }
    // 2) İşle: sunucunun ipuçlarındaki taşları masadaki perlere koy (okey hariç, en az bir taş elde kalsın)
    if (work) {
      const failed = new Set();
      for (let step = 0; step < 14; step++) {
        const rr = findRack() || r;
        const have = rackIds(rr);
        if (have.size <= 1) break;
        const hints = m.okeyActionHints && m.okeyActionHints.hintsForTiles;
        if (!(hints instanceof Map) || !hints.size) break;
        let act = null;
        // Yerden aldığın taş önce işlensin (aynı taştan iki tane varsa o kopya masaya gitsin)
        const entries = [...hints].sort((x, y) => (firstSet.has(String(y[0])) ? 1 : 0) - (firstSet.has(String(x[0])) ? 1 : 0));
        for (const [tid, list] of entries) {
          if (failed.has(tid) || !have.has(tid) || (keep != null && String(tid) === String(keep))) continue;
          const tile = tileOf(m, tid);
          if (!tile || isJokerTile(tile)) continue;
          for (const h of list || []) {
            if (!h) continue;
            if (h.joker != null && h.targetSet != null) { act = { kind: 'joker', tid, tile, set: tableSet(m, h.targetSet), joker: tileOf(m, typeof h.joker === 'object' ? h.joker.id : h.joker) }; }
            else if (h.target != null) { act = { kind: 'add', tid, tile, set: tableSet(m, h.target), pos: h.position === 'Head' ? 'BEGINNING' : 'END' }; }
            if (act && act.set && (act.kind === 'add' || act.joker)) break;
            act = null;
          }
          if (act) break;
        }
        if (!act) break;
        let res;
        if (act.kind === 'joker') res = await gameCall((ok, err) => m.replaceJokerInTableSet(act.set, act.joker, [act.tile], ok, err));
        else {
          res = await gameCall((ok, err) => m.addToTableSet(act.set, act.pos, act.tile, ok, err));
          // Bu el açtığın per henüz kesinleşmediyse oyun ekleme yerine peri değiştiriyor
          if (!res.ok && act.set.val && typeof m.changeTableSet === 'function') {
            const nv = act.pos === 'BEGINNING' ? act.set.val.withPrepended(act.tile) : act.set.val.withAppended(act.tile);
            res = await gameCall((ok, err) => m.changeTableSet(act.set, nv, ok, err));
          }
        }
        if (res.ok) { worked++; await sleep(700); }
        else { failed.add(act.tid); errors.push(res.why); }
      }
    }
    try { if (typeof r.validateRack === 'function') r.validateRack(); } catch (e) { /* yoksay */ }
    return { ok: true, laid, worked, errors: errors.slice(0, 3) };
  }

  async function onLay(e) {
    if (stopped || e.source !== window || !e.data || e.data.__okeyLay !== 1) return;
    if (!findRack()) { if (window !== window.top) return; }
    let res;
    if (laying) res = { ok: false, why: 'Önceki işlem sürüyor.' };
    else {
      laying = true;
      try { res = await lay(e.data.sets, !!e.data.work, e.data.keep, e.data.first); } catch (err) { res = { ok: false, why: 'Hata: ' + (err && err.message) }; }
      laying = false;
    }
    if (res.ok || findRack() || window === window.top) {
      try {
        const o = location.origin;
        window.postMessage({ __okeyLayResult: 1, res, hasRack: !!findRack() }, o && o !== 'null' ? o : '*');
      } catch (err) { /* yoksay */ }
    }
  }

  window.addEventListener('message', onArrange);
  window.addEventListener('message', onMarks);
  window.addEventListener('message', onLay);

  // Space: sıra bende ve taş çekme aşamasındaysam panelin önerdiği yerden çek (sadece tuşa basınca).
  // Oyunun kendi butonları: "Taş al" = takeTile(false) yerden, banka = takeTile(true) ortadan.
  // Taşı çektikten sonra Space: panelin AT dediği taşı at (oyunun discard(taş, hata, tamam) fonksiyonu).
  let takingAt = 0, discardingAt = 0;
  // Shift tek başına basılıp bırakılınca: panelden ıstakayı düzenlemesini iste (panel sırayla normal / seri / çift dizer)
  let shiftAlone = false;
  function onShiftDown(e) { shiftAlone = e.key === 'Shift' && !e.repeat; }
  function onShiftUp(e) {
    const alone = shiftAlone;
    shiftAlone = false;
    if (stopped || e.key !== 'Shift' || !alone || !marks.shift || Date.now() - marks.ts >= 8000) return;
    const tg = e.target;
    if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || ''))) return;
    if (!findRack()) return;
    try { const o = location.origin; window.postMessage({ __okeyKeyArrange: 1 }, o && o !== 'null' ? o : '*'); } catch (x) { /* yoksay */ }
  }
  function onShiftMouse() { shiftAlone = false; }
  function onKey(e) {
    const enter = e.code === 'Enter' || e.code === 'NumpadEnter';
    if (stopped || (e.code !== 'Space' && !enter) || e.repeat) return;
    const tg = e.target;
    if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || ''))) return; // sohbet yazarken dokunma
    if (doKey(enter ? 'enter' : 'space')) { e.preventDefault(); e.stopPropagation(); }
  }
  // Panelde basılan tuş (panel odaktayken): aynı işi yap
  function onPanelKey(e) {
    if (stopped || e.source !== window || !e.data || e.data.__okeyKey !== 1) return;
    if (e.data.key === 'space' || e.data.key === 'enter') doKey(e.data.key, !!e.data.force);
  }
  // true: tuşu kullandım (oyuna geçmesin)
  // force: paneldeki butondan (kısayol kapalı olsa da çalışır)
  function doKey(key, force) {
    if (!force && (key === 'space' ? !marks.space : !marks.enter)) return false;
    if (Date.now() - marks.ts >= 8000) return false; // panel kapalı / eski öneri
    const r = findRack();
    const m = r && r.okeyModel;
    if (!m) return false;
    const enter = key === 'enter';
    // Enter: panelin Aç / İşle butonunun yaptığını yap (perleri aç, sonra işle)
    if (enter) {
      if (!marks.lay || laying || !m.isMyTurn || m.turnPhase === 'TAKE') return false;
      const req = marks.lay;
      marks.lay = null; // aynı isteği iki kez gönderme; panel yeni durumu yollayınca yenilenir
      laying = true;
      lay(req.sets, true, req.keep, req.first)
        .catch(err => ({ ok: false, why: 'Hata: ' + (err && err.message) }))
        .then(res => {
          laying = false;
          try {
            const o = location.origin;
            window.postMessage({ __okeyLayResult: 1, res: Object.assign({}, res, { key: true }), hasRack: true }, o && o !== 'null' ? o : '*');
          } catch (x) { /* yoksay */ }
        });
      return true;
    }
    if (marks.take && typeof m.takeTile === 'function' && m.allowedToTake) {
      if (Date.now() - takingAt < 2500) return true; // çift basma
      takingAt = Date.now();
      try {
        m.takeTile(marks.take === 'bank', err => { takingAt = 0; console.warn('[Okey Asistan] taş çekilemedi:', err); });
      } catch (err) { takingAt = 0; console.warn('[Okey Asistan] taş çekilemedi:', err); }
      return true;
    }
    if (marks.discard != null && !marks.holdDiscard && typeof m.discard === 'function' && m.allowedToDiscard) {
      if (Date.now() - takingAt < 600) return true; // çekme tuşu basılı kaldıysa hemen atma
      if (!rackIds(r).has(marks.discard)) return false; // öneri eski: taş ıstakada değil
      const tile = tileOf(m, marks.discard);
      if (!tile) return false;
      if (Date.now() - discardingAt < 2500) return true;
      discardingAt = Date.now();
      try {
        m.discard(tile,
          err => { discardingAt = 0; console.warn('[Okey Asistan] taş atılamadı:', err); },
          () => { try { if (typeof r.validateRack === 'function') r.validateRack(); } catch (x) { /* yoksay */ } });
      } catch (err) { discardingAt = 0; console.warn('[Okey Asistan] taş atılamadı:', err); }
      return true;
    }
    return false;
  }
  // --- Puan durumu ---
  // m.getScoreTable(cb): oyunun "Puan Durumu" penceresinin kullandığı istek. s.get("scores") =
  // eller (her el oyuncu başına c[i].get("total").val), s.get("currentRound") = süren el.
  // m.totalRounds = maçtaki el sayısı. Sadece panel açıkken (işaretler tazeyken) sorulur.
  const getf = (o, k) => { try { return o == null ? undefined : typeof o.get === 'function' ? o.get(k) : o[k]; } catch (e) { return undefined; } };
  const toArr = x => Array.isArray(x) ? x : x && typeof x.toArray === 'function' ? x.toArray()
    : x && typeof x !== 'string' && typeof x[Symbol.iterator] === 'function' ? [...x] : [];
  const totalOf = c => {
    let v = getf(c, 'total');
    if (v && typeof v === 'object') v = 'val' in v ? v.val : getf(v, 'val');
    const n = typeof v === 'number' ? v : v == null || v === '' || v === '-' ? NaN : Number(v);
    return Number.isFinite(n) ? n : null;
  };
  let scoreBusy = false, scoreAt = 0, scoreLogged = false;
  function pollScores() {
    if (stopped || scoreBusy || !marks.ts || Date.now() - marks.ts > 10000) return;
    const r = findRack();
    const m = r && r.okeyModel;
    if (!m || typeof m.getScoreTable !== 'function') return;
    scoreBusy = true;
    scoreAt = Date.now();
    const t = setTimeout(() => { scoreBusy = false; }, 6000);
    try {
      m.getScoreTable(s => {
        clearTimeout(t);
        scoreBusy = false;
        try {
          if (!s) return;
          const rounds = toArr(getf(s, 'scores')).map(rd => toArr(rd).map(totalOf));
          const current = toArr(getf(s, 'currentRound')).map(totalOf);
          const total = Number(m.totalRounds);
          const scores = {
            rounds, current: current.length ? current : null,
            total: Number.isFinite(total) && total > 0 ? total : null,
            me: typeof m.myPlayerIndex === 'number' ? m.myPlayerIndex : null,
            at: Date.now()
          };
          if (!scoreLogged) { scoreLogged = true; console.info('[Okey Asistan] puan tablosu okundu:', JSON.stringify(scores)); }
          const o = location.origin;
          window.postMessage({ __okeyScores: 1, scores }, o && o !== 'null' ? o : '*');
        } catch (err) { console.warn('[Okey Asistan] puan tablosu okunamadı:', err); }
      });
    } catch (err) { clearTimeout(t); scoreBusy = false; }
  }

  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keydown', onShiftDown, true);
  window.addEventListener('keyup', onShiftUp, true);
  window.addEventListener('mousedown', onShiftMouse, true);
  window.addEventListener('message', onPanelKey);
  try {
    window.__okeyOverlayCtl = {
      version: 14,
      take: () => ({ rack, lastItem, marks }),
      stop: () => {
        stopped = true;
        window.removeEventListener('message', onArrange);
        window.removeEventListener('message', onMarks);
        window.removeEventListener('message', onLay);
        window.removeEventListener('keydown', onKey, true);
        window.removeEventListener('keydown', onShiftDown, true);
        window.removeEventListener('keyup', onShiftUp, true);
        window.removeEventListener('mousedown', onShiftMouse, true);
        window.removeEventListener('message', onPanelKey);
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
      pairs: Array.isArray(d.pairs) ? d.pairs : [],
      take: d.take === 'bank' || d.take === 'discard' ? d.take : null,
      space: !!d.space,
      enter: !!d.enter,
      shift: !!d.shift,
      holdDiscard: !!d.holdDiscard,
      lay: d.lay && Array.isArray(d.lay.sets) ? d.lay : null,
      ts: Date.now()
    };
    if (Date.now() - scoreAt > 15000) setTimeout(pollScores, 0);
  }
})();
