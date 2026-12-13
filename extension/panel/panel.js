// Okey Asistan — yan panel: oturum deposundaki durumu çizer.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const COLOR_NAMES = ['Siyah', 'Kırmızı', 'Mavi', 'Sarı'];
  const PHASES = { TAKE: 'taş çekecek', DISCARD: 'taş atacak', LAY: 'per açabilir' };
  const MY_PHASES = { TAKE: 'taş çek', DISCARD: 'taş at', LAY: 'per açabilirsin' };
  const tileName = t => (t.joker ? 'Okey' : COLOR_NAMES[t.color] + ' ' + t.num);
  const fromKey = k => ({ color: Math.floor(k / 13), num: (k % 13) + 1 });
  const pct = p => '%' + Math.round(p * 100);

  function renderAdvice(st) {
    const box = $('advice');
    let a = null;
    try { a = window.OkeyEngine ? window.OkeyEngine.advise(st) : null; } catch (e) { console.error(e); }
    box.hidden = !a;
    if (!a) return null;
    const okey = st.okey;
    const best = a.discards && a.discards[0];
    const myTurn = a.isMyTurn;
    let title, why, tile = null;

    if (myTurn && a.phase === 'TAKE') {
      if (a.take && a.take.take) { title = 'Yerden al: ' + tileName(a.take.tile); why = a.take.why; tile = a.take.tile; }
      else { title = 'Ortadan çek'; why = a.take ? 'Yerdeki taş: ' + a.take.why : 'Yerde alınacak taş yok.'; }
    } else if (best) {
      title = (myTurn ? 'At: ' : 'En zayıf taşın: ') + tileName(best.tile);
      why = (myTurn ? '' : 'Sıra sende değil, önizleme. ') + (a.reason || '');
      tile = best.tile;
      if (myTurn && a.finish && a.finish.okeyLast) { title = 'Bit: okeyi at'; tile = { joker: true }; }
      else if (myTurn && a.finish && a.finish.canFinishNow) title = 'Bit: ' + tileName(best.tile) + ' at';
    } else {
      title = 'Öneri yok';
      why = '';
    }
    $('adviceTile').replaceChildren(...(tile ? [tileEl(tile, okey)] : []));
    $('adviceTitle').textContent = title;
    $('adviceWhy').textContent = why;

    // Bitiş kutusu (açtıktan sonra)
    const fb = $('finishBox');
    const f = a.finish;
    if (f && (f.canFinishNow || f.pNext > 0 || (best && best.finishP > 0))) {
      fb.hidden = false;
      fb.className = 'risk finish' + (f.canFinishNow ? ' now' : '');
      const b = document.createElement('b');
      const t = document.createElement('span');
      if (f.canFinishNow) {
        b.textContent = 'Bitebilirsin!';
        t.textContent = f.okeyLast ? 'Perlerini aç, son taş olarak okeyi at.' : 'Perlerini aç, işleyebileceklerini işle, son taşı at.';
        fb.replaceChildren(b, t);
      } else if (f.pNext > 0) {
        b.textContent = 'Sonraki çekişte bitme ihtimali: %' + Math.round(f.pNext * 100);
        const row = document.createElement('span');
        row.className = 'tiles';
        (f.keys || []).slice(0, 8).forEach(k => { const ft = fromKey(k); row.append(withLeft(tileEl(ft, okey, { small: true }), ft, a)); });
        t.textContent = (f.keys || []).length ? 'Biri gelirse bitersin:' : '';
        fb.replaceChildren(b, t, row);
      } else {
        b.textContent = 'Bitişe yakın:';
        t.textContent = 'Önerilen taşı atarsan sonraki çekişte bitme ihtimalin %' + Math.round(best.finishP * 100) + '.';
        fb.replaceChildren(b, t);
      }
    } else fb.hidden = true;

    // Rakip bitişe yakın: savunma
    const thb = $('threatBox');
    if (a.defense) {
      const df = a.defense;
      thb.hidden = false;
      const b = document.createElement('b');
      b.textContent = df.level === 2 ? 'Dikkat, el bitebilir!' : 'Rakip bitişe yaklaşıyor:';
      const t = document.createElement('span');
      t.textContent = seatLabel(st, df.seat) + ' ' + (df.pairs ? 'çift ' : '') + 'açtı, elinde ~' + df.left + ' taş kaldı. ' +
        df.tip + (df.noFeed ? ' Attığın taşı o alabilir, işine yarayacak taş verme.' : '');
      thb.replaceChildren(b, t);
    } else thb.hidden = true;

    // Okeyi saklama
    const okb = $('okeyBox');
    const okeyFirst = okeyLayFirst(st, a);
    if (a.okeyNote || okeyFirst) {
      okb.hidden = false;
      okb.className = 'alert okeynote ' + (okeyFirst ? 'bad' : 'warn') + (okeyFirst || a.okeyNote.kind === 'need' ? ' need' : '');
      const b = document.createElement('b');
      b.textContent = okeyFirst === 'open' ? 'Son el:' : 'Okey:';
      const t = document.createElement('span');
      t.textContent = okeyFirst === 'open'
        ? 'Elin açılıyor! Taş atmadan önce perlerini aç (Enter / Aç ve işle), yoksa açmadan kalırsın ve ceza yazar. O zamana kadar Space taş atmaz.'
        : okeyFirst ? 'Son el! Okey elinde kalmasın: önce okeyli peri yere indir (Enter / Aç ve işle), sonra at. O zamana kadar Space taş atmaz.' : a.okeyNote.text;
      okb.replaceChildren(b, t);
    } else okb.hidden = true;
    const phb = $('pairHoldBox');
    if (a.pairNote) {
      phb.hidden = false;
      const b = document.createElement('b');
      b.textContent = 'Çift:';
      const t = document.createElement('span');
      t.textContent = a.pairNote;
      phb.replaceChildren(b, t);
    } else phb.hidden = true;

    // Son el: sıra bana bir daha gelmeyecek ve açamıyorum
    const lsb = $('lastBox');
    if (a.lastTurn) {
      lsb.hidden = false;
      const b = document.createElement('b');
      b.textContent = 'Son el:';
      const t = document.createElement('span');
      t.textContent = 'Ortada ' + a.stackAfterMe + ' taş kalıyor, sıra sana büyük ihtimalle gelmeyecek. Perlerin bozulmadan, ' +
        (a.lastMode === 'feed' ? 'sonraki oyuncunun işine yarayabilecek' : 'sonraki oyuncunun işine yaramayacak') +
        ' boştaki taş öneriliyor (rakip yerden alırsa sıra sana dönebilir). Okey ve işlek taşlar hariç.';
      lsb.replaceChildren(b, t);
    } else lsb.hidden = true;

    // Sonraki oyuncuya yarama riski (önerilen taş için)
    const rb = $('riskBox');
    if (best && best.opp && !(myTurn && a.phase === 'TAKE')) {
      rb.hidden = false;
      const b = document.createElement('b');
      b.textContent = a.lastMode === 'feed' ? 'Sonraki oyuncuya yarama ihtimali:' : 'Sonraki oyuncuya yarama riski:';
      const lvl = document.createElement('span');
      lvl.className = 'lvl ' + best.opp.level;
      lvl.textContent = best.opp.level;
      const why2 = document.createElement('span');
      why2.className = 'muted';
      why2.textContent = best.opp.reasons.length ? '— ' + best.opp.reasons.join('; ') : '';
      rb.replaceChildren(b, lvl, why2);
    } else rb.hidden = true;

    // İşlek taş uyarısı: masadaki perlere işlenen taşları atma
    const wb = $('warnBox');
    // Bitişte son taş olarak atılacak işlek taş uyarıda gösterilmez (el bittiği için ceza yok)
    const lastD = a.discards && a.discards[0] && a.discards[0].finishLast ? a.discards[0].key : null;
    const dangers = (a.dangerTiles || []).filter(d => lastD == null || d.tile.color * 13 + d.tile.num - 1 !== lastD);
    if (dangers.length) {
      wb.hidden = false;
      const b = document.createElement('b');
      b.textContent = 'İşlek taş — atarsan ceza:';
      wb.replaceChildren(b, ...dangers.map(d => {
        const el = tileEl(d.tile, okey, { small: true });
        el.title += ' — ' + d.how + ' işlenir';
        return el;
      }));
    } else wb.hidden = true;

    // Açtıysan: masaya işleyebileceğin taşlar / açmadıysan: açmaya hazır mısın
    const lb = $('layBox');
    const pairsOk = a.mode !== 'seri' && a.current.pairs >= a.pairTarget;
    const seriOk = a.mode !== 'cift' && a.current.pts >= a.target;
    const canOpen = !a.opened && (pairsOk || seriOk);
    lb.className = 'risk' + (canOpen ? ' open' : '');
    if (canOpen) {
      lb.hidden = false;
      const b = document.createElement('b');
      b.textContent = 'Açabilirsin!';
      const s = document.createElement('span');
      s.textContent = seriOk
        ? a.current.pts + ' puanlık perin var (' + a.target + ' gerekiyor). Aşağıdaki perleri aç.'
        : a.current.pairs + ' çiftin var (' + a.pairTarget + ' gerekiyor).';
      lb.replaceChildren(b, s);
      if (canLayNow(a)) lb.append(layButton('Aç', 'Perlerini masaya açar, sonra işleyebileceğin taşları işler', () => doLay(st, a, true)));
    } else if (a.opened) {
      // Açtıktan sonra: elde yeni per oluştuysa onu da aç, masaya işlenebilenleri işle
      let groups = [];
      try { groups = window.OkeyEngine.layPlan(st, a).groups; } catch (e) { console.error(e); }
      const inG = new Set([].concat(...groups));
      const byId = new Map(st.hand.filter(Boolean).map(t => [t.id, t]));
      const d0 = a.discards && a.discards[0];
      const keepId = d0 && d0.finishLast ? d0.tile.id : null; // bitişte atılacak son taş işlenmez
      const work = (a.layable || []).filter(d => !inG.has(d.tile.id) && d.tile.id !== keepId);
      if (!groups.length && !work.length) lb.hidden = true;
      else {
        lb.hidden = false;
        lb.className = 'risk open';
        lb.replaceChildren();
        if (groups.length) {
          const b = document.createElement('b');
          b.textContent = 'Kalan taşlarını da aç:';
          const row = document.createElement('span');
          row.className = 'laygroups';
          groups.forEach(g => {
            const gr = document.createElement('span');
            const pr = g.length === 2 && (a.mode === 'cift' || a.pairLayOk);
            gr.className = 'tiles laygroup' + (pr ? ' pairgroup' : '');
            if (pr) gr.title = 'Çift: masaya çift olarak konur (Enter ya da Aç)';
            g.forEach(id => gr.append(tileEl(byId.get(id), okey, { small: true })));
            row.append(gr);
          });
          const line = document.createElement('div');
          line.className = 'layline';
          line.append(b, row);
          lb.append(line);
        }
        if (work.length) {
          const b = document.createElement('b');
          b.textContent = 'Masaya işleyebileceğin:';
          const line = document.createElement('div');
          line.className = 'layline';
          line.append(b, ...work.map(d => {
            const el = tileEl(d.tile, okey, { small: true });
            el.title += ' — ' + d.how;
            return el;
          }));
          lb.append(line);
        }
        if (canLayNow(a)) lb.append(groups.length
          ? layButton(work.length ? 'Aç ve işle' : 'Aç', 'Yeni perlerini masaya açar, sonra işleyebileceğin taşları işler (okey hariç, elde atacak taş kalır)', () => doLay(st, a, true))
          : layButton('İşle', 'Bu taşları masadaki perlere işler (okey hariç)', () => doLay(st, a, false)));
      }
    } else lb.hidden = true;

    // Önceki oyuncunun yerdeki taşı (sıra bende TAKE değilken de bilgi olarak)
    const tb = $('takeBox');
    // Sıra bendeyse ve çekme aşaması geçtiyse (zaten çektim) gösterme
    if (a.take && !myTurn) {
      tb.hidden = false;
      tb.className = 'take' + (a.take.take ? ' yes' : '');
      const label = document.createElement('b');
      label.textContent = a.take.take ? 'Yerden alınabilir:' : 'Yerdeki taş:';
      const txt = document.createElement('span');
      txt.textContent = a.take.why;
      tb.replaceChildren(label, tileEl(a.take.tile, okey, { small: true }), txt);
    } else tb.hidden = true;

    // Göstergeler
    let label, val, frac;
    if (a.opened && a.finish) {
      // Açtıktan sonra asıl hedef bitmek: elde nereye de gitmeyen kaç taş kaldı
      const hl = (st.hand ? st.hand.filter(Boolean).length : 21) || 21;
      const md = a.finish.minDraws;
      label = 'Bitmeye (boşta ' + a.finish.need + ' taş)';
      val = md === 0 ? 'hazır' : md === 1 ? '1 doğru taş' : 'en az 2 taş';
      frac = md === 0 ? 1 : md === 1 ? 0.75 : Math.max(0.05, 0.6 - a.finish.need / hl);
    }
    else if (a.mode === 'cift') { label = 'Çift'; val = a.current.pairs + ' / ' + a.pairTarget; frac = a.current.pairs / a.pairTarget; }
    else if (a.mode === 'karma') {
      label = 'Seri ve çift birlikte';
      val = a.current.pts + ' / ' + a.target + ' · ' + a.current.pairs + ' / ' + a.pairTarget + ' çift';
      frac = Math.max(a.current.pts / a.target, a.current.pairs / a.pairTarget);
    }
    else if (a.opened) { label = 'Açtın — perdeki puan'; val = a.current.pts; frac = 1; }
    else { label = 'Seri açma puanı'; val = a.current.pts + ' / ' + a.target; frac = a.current.pts / a.target; }
    $('meterLabel').textContent = label;
    $('meterVal').textContent = val;
    $('meterBar').style.width = Math.min(100, frac * 100) + '%';
    const odds = a.drawOdds ? a.drawOdds.p : 0;
    $('oddsVal').textContent = pct(odds);
    $('oddsBar').style.width = Math.min(100, odds * 100) + '%';
    setRing('oddsArc', 'oddsRing', odds, '#64a8ff');
    renderMove(st, a, best);

    // Gelirse işine yarayacak taşlar (alternatif atılacak taşların yerine)
    const alts = $('alts');
    alts.replaceChildren();
    const gain = (a.drawOdds ? a.drawOdds.helpers : []).slice(0, 6);
    if (gain.length) {
      alts.append(document.createTextNode('Gelirse işine yarar:'));
      gain.forEach(x => {
        const ft = fromKey(x.key);
        const el = tileEl(ft, okey, { small: true });
        el.title += ' — +' + x.gain + ' ' + (x.unit || 'puan') + (x.partial ? ' — yarım peri tamamlar' : '');
        const sp = document.createElement('span');
        sp.className = 'alt';
        sp.append(withLeft(el, ft, a));
        alts.append(sp);
      });
    }

    // İşine yaramayan taşlar (ne pere, ne çifte, ne yarım pere giren)
    const ub = $('useless');
    const useless = a.uselessTiles || [];
    ub.replaceChildren();
    if (useless.length) {
      ub.append(document.createTextNode('İşine yaramayanlar:'));
      const row = document.createElement('span');
      row.className = 'tiles';
      useless.forEach(t => row.append(withLeft(tileEl(t, okey, { small: true }), t, a)));
      ub.append(row);
    } else if (a.mode !== 'seri') {
      ub.textContent = 'Boşta taş yok, bütün taşların pere, çifte ya da yarım pere giriyor.';
    }

    // En çok işe yarayacak taşlar
    const h = $('helpers');
    h.replaceChildren();
    const helpers = a.drawOdds ? a.drawOdds.helpers : [];
    if (helpers.length) {
      h.append(document.createTextNode('Gelirse en çok işine yarar:'));
      const row = document.createElement('span');
      row.className = 'tiles';
      helpers.forEach(x => {
        const ft = fromKey(x.key);
        const el = tileEl(ft, okey, { small: true });
        el.title += ' — +' + x.gain + ' ' + (x.unit || 'puan');
        row.append(withLeft(el, ft, a));
      });
      h.append(row);
    }
    return a;
  }

  // Kalan taşlar tablosu: her hücre bir taş; noktalar = oyunda kaç tane kaldı
  function renderLive(st, a) {
    const grid = $('liveGrid');
    grid.replaceChildren();
    if (!a || !a.live) { $('liveSummary').textContent = ''; return; }
    const okey = st.okey;
    const inHand = new Array(52).fill(0);
    (st.hand || []).forEach(t => { if (t && !t.joker) inHand[t.color * 13 + t.num - 1]++; });
    let gone = 0;
    for (let c = 0; c < 4; c++) {
      for (let n = 1; n <= 13; n++) {
        const k = c * 13 + n - 1;
        const left = a.live[k];
        const cell = document.createElement('div');
        cell.className = 'lc c' + c;
        const num = document.createElement('span');
        num.textContent = n;
        const pips = document.createElement('span');
        pips.className = 'pips';
        for (let i = 0; i < left; i++) { const p = document.createElement('i'); p.className = 'pip'; pips.append(p); }
        cell.append(num, pips);
        if (left === 0) {
          gone++;
          if (!inHand[k]) cell.classList.add('gone'); // hepsi bende ise çizme
        }
        if (inHand[k]) cell.classList.add('mine');
        const isOkeyVal = okey && okey.color === c && okey.num === n;
        if (isOkeyVal) cell.classList.add('okeycell');
        let title = COLOR_NAMES[c] + ' ' + n + ': oyunda ' + left + ' kaldı';
        if (inHand[k]) title += ', elinde ' + inHand[k];
        if (left) title += ' — sonraki ' + a.draws + ' çekişte gelme ihtimali ' + pct(a.tileOdds[k]);
        if (isOkeyVal) title += ' (bu değerdeki düz taş = sahte okey)';
        cell.title = title;
        grid.append(cell);
      }
    }
    $('liveSummary').textContent = '(' + a.unseen + ' taş görülmedi · ' + gone + ' çeşit bitti · okey ' + a.liveJokers + ' kaldı)';
  }

  // Yarım perler: hangi taş tamamlar, kaçı kaldı, gelme yüzdesi
  function renderPartials(st, a) {
    const list = (a && a.partialOdds) || [];
    $('partialCard').hidden = !list.length;
    const box = $('partials');
    box.replaceChildren();
    const okey = st.okey;
    const sorted = list.slice().sort((x, y) => y.p - x.p);
    for (const p of sorted) {
      const row = document.createElement('div');
      row.className = 'partial';
      const have = document.createElement('div');
      have.className = 'tiles';
      p.keys.forEach(k => have.append(tileEl(fromKey(k), okey, { small: true })));
      const arrow = document.createElement('span');
      arrow.className = 'arrow';
      arrow.textContent = '+';
      const need = document.createElement('span');
      need.className = 'need';
      p.need.forEach((k, i) => {
        const el = tileEl(fromKey(k), okey, { small: true });
        el.title += ' — oyunda ' + p.needLive[i] + ' kaldı';
        if (!p.needLive[i]) el.classList.add('out');
        need.append(el);
      });
      const pc = document.createElement('span');
      const total = p.needLive.reduce((s, x) => s + x, 0);
      pc.className = 'pct' + (p.p ? '' : ' zero');
      pc.textContent = p.p ? pct(p.p) : 'tükendi';
      pc.title = total + ' taş tamamlar, ' + a.draws + ' çekişte en az birinin gelme ihtimali';
      const bar = document.createElement('div');
      bar.className = 'pbar';
      const fill = document.createElement('span');
      fill.style.width = Math.round(p.p * 100) + '%';
      bar.append(fill);
      row.append(have, arrow, need, pc, bar);
      box.append(row);
    }
  }

  function renderPairs(st, a) {
    const box = $('pairs');
    box.replaceChildren();
    const cur = a && a.current;
    const list = (cur && cur.pairList) || [];
    const wild = (cur && cur.pairWild) || 0;
    const target = (a && a.pairTarget) || 5;
    const total = list.length + wild;
    $('pairCount').textContent = '(' + total + ' / ' + target + (total >= target && !(a && a.opened) ? ' — çiftle açabilirsin' : '') + ')';
    if (!total) { box.textContent = 'Elinde çift yok.'; return; }
    for (const k of list) {
      const t = fromKey(k);
      const p = document.createElement('div');
      p.className = 'pair' + (total >= target ? ' ready' : '');
      p.append(tileEl(t, st.okey, { small: true }), tileEl(t, st.okey, { small: true }));
      box.append(p);
    }
    // Okeyle yapılacak çift: ters dönmüş okey + soru işaretli taş (okey bir tek taşın eşi olur)
    for (let i = 0; i < wild; i++) {
      const p = document.createElement('div');
      p.className = 'pair' + (total >= target ? ' ready' : '');
      p.title = 'Okey ile çift: okeyi elindeki tek taşlardan birinin eşi yaparsın';
      const back = document.createElement('div');
      back.className = 'tile small back';
      back.title = 'Okey (ters)';
      const q = document.createElement('div');
      q.className = 'tile small qmark';
      q.textContent = '?';
      q.title = 'Okeyin eşi olacak tek taş';
      p.append(back, q);
      box.append(p);
    }
  }

  function renderMelds(st, a) {
    renderPairs(st, a);
    const box = $('melds');
    box.replaceChildren();
    const melds = (a && a.current && a.current.melds) || [];
    $('meldPts').textContent = melds.length ? '(' + a.current.pts + ' puan)' : '';
    if (!melds.length) { box.textContent = 'Henüz seri per yok.'; return; }
    for (const m of melds) {
      const row = document.createElement('div');
      row.className = 'meld';
      const tiles = document.createElement('div');
      tiles.className = 'tiles';
      m.cells.forEach(c => {
        const el = tileEl({ color: c.c == null ? null : c.c, num: c.n }, null, { small: true });
        if (c.w) { el.classList.add('wildcell'); el.title = 'Okey ile'; }
        tiles.append(el);
      });
      const pts = document.createElement('span');
      pts.className = 'pts';
      pts.textContent = m.pts;
      row.append(tiles, pts);
      box.append(row);
    }
  }

  // Taşın içine (alt kısmına) oyunda kaç tane kaldığını nokta olarak ekle (kalan taşlar tablosundaki gibi)
  function withLeft(el, t, a) {
    if (t && !t.joker && t.color != null && a && a.live) {
      const left = a.live[t.color * 13 + t.num - 1] || 0;
      const pips = document.createElement('span');
      pips.className = 'pips';
      for (let i = 0; i < left; i++) { const p = document.createElement('i'); p.className = 'pip'; pips.append(p); }
      el.append(pips);
      el.classList.add('haspips');
      if (left === 0) el.classList.add('gone'); // bitti: gelme ihtimali yok
      el.title += left === 0 ? ' — oyunda kalmadı, gelme ihtimali yok' : ' — oyunda ' + left + ' kaldı';
    }
    return el;
  }

  function tileEl(t, okey, opts) {
    const el = document.createElement('div');
    el.className = 'tile' + (opts && opts.small ? ' small' : '');
    if (!t) { el.classList.add('empty'); return el; }
    let color = t.color, num = t.num;
    if (t.joker) {
      // Gerçek okey: sunucu "joker" olarak gönderiyor, her taşın yerine geçer
      el.classList.add('okey');
      if (okey) { color = okey.color; num = okey.num; }
      el.title = 'Okey (joker)';
    } else if (okey && color === okey.color && num === okey.num) {
      // Okeyin değerinde normal taş = sahte okey (o değerde düz taş)
      el.classList.add('fake');
      el.title = 'Sahte okey (' + COLOR_NAMES[color] + ' ' + num + ' yerine)';
    }
    if (color != null) {
      el.classList.add('c' + color);
      if (!el.title) el.title = COLOR_NAMES[color] + ' ' + num;
    }
    el.textContent = num != null ? num : '★';
    if (opts && opts.taken) { el.classList.add('taken'); el.title += ' (alındı)'; }
    return el;
  }

  // Koltuğun bana göre konumu
  function seatLabel(st, seat) {
    const pos = seatPos(st, seat);
    const name = seat !== st.mySeat && st.names && st.names[seat];
    return name ? pos + ' (' + name + ')' : pos;
  }
  function seatPos(st, seat) {
    if (seat === st.mySeat) return 'Sen';
    if (st.myPrev != null && seat === st.myPrev) return 'Senden önceki';
    const o = st.turnOrder;
    if (!o || st.mySeat == null) return 'Oyuncu ' + seat;
    const n = o.length;
    const d = (o.indexOf(seat) - o.indexOf(st.mySeat) + n) % n;
    if (d === n - 1) return 'Senden önceki';
    if (d === 1) return 'Senden sonraki';
    return 'Karşındaki';
  }

  // Kazanma tahmini: bu eli benim bitirme ihtimalim
  // Halka gösterge: arc dairesini yüzdeye göre doldur
  function setRing(arcId, valId, p, color) {
    const c = 2 * Math.PI * 23;
    const arc = $(arcId);
    arc.style.strokeDasharray = (c * Math.max(0, Math.min(1, p || 0))) + ' ' + c;
    arc.style.stroke = color;
    $(valId).textContent = p == null ? '–' : '%' + Math.round(p * 100);
    $(valId).style.color = color;
  }
  const levelColor = p => (p >= 0.5 ? 'var(--accent)' : p >= 0.2 ? 'var(--warn)' : '#ff7468');
  function renderWin(a) {
    const box = $('winBox');
    const w = a && a.win;
    if (!w) { setRing('winArc', 'winVal', null, 'var(--muted)'); return; }
    setRing('winArc', 'winVal', w.p, levelColor(w.p));
    const f = w.f || {};
    box.title = 'Bu eli senin bitirme ihtimalin (tahmini). ' +
      (f.open ? 'Açtın' : 'Açmadın') + ', bitişe ~' + f.need + ' doğru taş' +
      (f.oppOpen ? ', ' + f.oppOpen + ' rakip açtı' : '') + ', ortada ~' + Math.round(f.rounds) + ' tur kaldı.';
  }

  // Maç sonu sıralaması: overlay.js oyunun puan tablosunu okuyup yollar
  let lastScores = null;
  function renderRank(st, a) {
    const box = $('rankBox');
    let r = null;
    if (lastScores && Date.now() - lastScores.at < 10 * 60 * 1000 && window.OkeyEngine && window.OkeyEngine.standings) {
      try { r = window.OkeyEngine.standings(lastScores, st, a); } catch (e) { console.error(e); }
    }
    if (!r || !r.total) {
      setRing('rankArc', 'rank1', null, 'var(--muted)');
      $('rankInfo').textContent = 'tablo bekleniyor'; $('rank2Item').hidden = true;
      box.title = 'Puan Durumu tablosu okununca maç sonunda 1. olma ihtimalin burada görünür.';
      return;
    }
    const cls = p => (p >= 50 ? 'hi' : p >= 20 ? 'mid' : 'lo');
    const p1 = Math.round(r.p1 * 100), p2 = Math.round(r.p2 * 100);
    void cls; void p1;
    setRing('rankArc', 'rank1', r.p1, levelColor(r.p1));
    $('rank2').textContent = '%' + p2;
    $('rank2Item').hidden = r.rank < 2;
    $('rankInfo').textContent = r.left ? (r.left === 1 ? 'son el' : r.left + ' el kaldı') + ' · şu an ' + r.rank + '.' : 'maç bitti · ' + r.rank + '.';
    const pts = r.totals.map((v, i) => (i === r.me ? 'Sen' : (st.names && st.names[i]) || ('Oyuncu ' + i)) + ': ' + v).join(', ');
    box.title = $('rankInfo').textContent + ' — Maç bittiğinde 1. ve 2. olma ihtimalin (tahmini). ' + r.played + '/' + r.total + ' el oynandı. Puanlar: ' + pts +
      '. Düşük puan iyidir; süren el için kazanma tahminin kullanılır.';
  }
  // Istaka görünümü: oyundaki gibi iki sıra; perlerin altında renkli çizgi (seri yeşil, çift sarı,
  // yarım per kesik), seri perin puanı altında; atılacak taş yukarı kalkık "AT", işlekler kırmızı
  function groupPts(tiles) {
    const n = tiles.length;
    const known = tiles.map((t, i) => ({ t, i })).filter(x => x.t && !x.t.joker);
    if (!known.length) return 0;
    if (known.every(x => x.t.num === known[0].t.num)) return known[0].t.num * n;
    const start = known[0].t.num - known[0].i;
    let s = 0;
    for (let i = 0; i < n; i++) s += start + i;
    return s;
  }
  function renderRack(st, a) {
    const box = $('rack');
    let lay = null;
    try {
      let aa = a;
      if (aa && arrangeStyle !== 'auto') aa = Object.assign({}, aa, { preferPairs: arrangeStyle === 'cift' });
      lay = aa && window.OkeyEngine.rackLayout(st, aa);
    } catch (e) { console.error(e); }
    const byId = new Map((st.hand || []).filter(Boolean).map(t => [t.id, t]));
    let mk = null;
    try { mk = marksFor(st, a); } catch (e) { mk = null; }
    const islek = new Set(mk ? mk.danger : []);
    const at = mk ? mk.discard : null;
    const tile = id => {
      const el = tileEl(byId.get(id), st.okey, { small: true });
      if (islek.has(id)) { el.classList.add('isl'); el.title += ' — işlek'; }
      if (id === at) { el.classList.add('at'); el.title += ' — at'; }
      return el;
    };
    const mkGroup = (kind, ids) => {
      const g = document.createElement('span');
      g.className = 'grp ' + kind;
      g.title = { seri: 'Seri per', cift: 'Çift', yarim: 'Yarım per', okey: 'Okey (elde tutuluyor)', bos: 'Boştaki taşlar' }[kind] || '';
      const ts = document.createElement('span');
      ts.className = 'ts';
      ids.forEach(id => ts.append(tile(id)));
      const ul = document.createElement('span');
      ul.className = 'ul';
      g.append(ts, ul);
      if (kind === 'seri') {
        const pt = document.createElement('span');
        pt.className = 'pts';
        pt.textContent = groupPts(ids.map(id => byId.get(id)));
        g.append(pt);
      }
      return { el: g, n: ids.length };
    };
    const items = [];
    if (lay) {
      lay.groups.forEach((g, i) => items.push(mkGroup(lay.kinds[i], g)));
    } else (st.hand || []).filter(Boolean).forEach(t => items.push(mkGroup('bos', [t.id])));
    const bos = lay && lay.rest.length ? mkGroup('bos', lay.rest) : null;
    // İki sıraya böl: ilk sıraya ~13 taş sığar, kalanlar ve boş taşlar ikinci sırada
    const row1 = document.createElement('div'), row2 = document.createElement('div');
    row1.className = row2.className = 'row';
    let n1 = 0, toSecond = false;
    for (const it of items) {
      if (!toSecond && n1 + it.n <= 13) { row1.append(it.el); n1 += it.n; } else { toSecond = true; row2.append(it.el); }
    }
    if (bos) row2.append(bos.el);
    box.replaceChildren(row1, row2);
  }

  // Hamle kartı: Çek → Aç/İşle → At adımları, üç kısa bilgi, kısayollu butonlar
  const LEVEL_CLS = { yüksek: 'bad', orta: 'warn' };
  function renderMove(st, a, best) {
    const myTurn = a.isMyTurn;
    const taking = myTurn && a.phase === 'TAKE';
    const canOpen = !a.opened && ((a.mode !== 'seri' && a.current.pairs >= a.pairTarget) || (a.mode !== 'cift' && a.current.pts >= a.target));
    let lay = null;
    if (myTurn && !taking) { try { lay = enterLay(st, a); } catch (e) { lay = null; } }
    const finishing = myTurn && !taking && a.finish && a.finish.canFinishNow;
    const okeyFirst = okeyLayFirst(st, a);
    $('adviceKicker').textContent = !myTurn ? 'Önizleme — sıra sende değil'
      : taking ? 'Önce çek' : finishing ? 'Bitir' : okeyFirst === 'open' ? 'Son el — önce aç, sonra at' : okeyFirst ? 'Son el — önce okeyli peri indir' : lay ? (a.opened ? 'İşle, sonra at' : 'Aç, sonra at') : 'Şimdi at';
    $('adviceKicker').classList.toggle('dim', !myTurn);
    // Adımlar
    const st2 = !myTurn || taking ? '' : lay ? 'now' : a.opened ? 'done' : canOpen ? 'now' : 'skip';
    const steps = [
      { n: 'Çek', s: !myTurn ? '' : taking ? 'now' : 'done' },
      { n: a.opened ? 'İşle' : 'Aç', s: st2 },
      { n: 'At', s: !myTurn || taking ? '' : st2 === 'now' ? '' : 'now' }
    ];
    const sb = $('steps');
    sb.replaceChildren();
    steps.forEach((x, i) => {
      if (i) { const l = document.createElement('span'); l.className = 'stepline'; sb.append(l); }
      const e = document.createElement('span');
      e.className = 'step ' + x.s;
      const ic = document.createElement('i');
      ic.textContent = x.s === 'done' ? '✓' : String(i + 1);
      e.append(ic, document.createTextNode(x.n));
      sb.append(e);
    });
    // Bilgi kutuları
    const facts = [];
    const live = a.live || [];
    if (taking) {
      facts.push(['Yerdeki taş', a.take ? (a.take.take ? 'al' : 'alma') : 'yok', a.take && a.take.take ? 'ok' : '']);
      facts.push(['Çekişte işe yarar', pct(a.drawOdds ? a.drawOdds.p : 0), '']);
      facts.push(['Ortada', st.stackSize != null ? String(st.stackSize) : '–', '']);
    } else if (myTurn && best) {
      const lv = best.opp ? best.opp.level : 'yok';
      facts.push(['Sonrakine yarar', lv, LEVEL_CLS[lv] || 'ok']);
      const k = best.tile.color * 13 + best.tile.num - 1;
      facts.push(['Oyunda kaldı', best.tile.joker ? '–' : (live[k] || 0) + ' tane', '']);
      if (a.opened && a.finish) facts.push(['Bitişe', a.finish.need === 0 ? 'hazır' : a.finish.need + ' taş', a.finish.need <= 1 ? 'ok' : '']);
      else facts.push(['Açılış', $('meterVal').textContent, canOpen ? 'ok' : '']);
    } else {
      const o = st.turnOrder || [];
      const d = o.length && st.currentPlayer != null && st.mySeat != null ? (o.indexOf(st.mySeat) - o.indexOf(st.currentPlayer) + o.length) % o.length : null;
      facts.push(['Sıra sana', d == null ? '–' : d === 1 ? 'sıradaki' : d + ' oyuncu sonra', '']);
      const th = (a.opponents || []).filter(p => p.opened && p.left != null).sort((x, y) => x.left - y.left)[0];
      facts.push(['Tehlike', th ? (th.threat ? '~' + th.left + ' taş' : 'yok') : 'yok', th && th.threat ? 'bad' : 'ok']);
      facts.push(['Atacağın', best ? tileName(best.tile) : '–', '']);
    }
    $('facts').replaceChildren(...facts.map(([l, v, c]) => {
      const f = document.createElement('div');
      f.className = 'fact';
      const lb = document.createElement('div'); lb.className = 'l'; lb.textContent = l;
      const vb = document.createElement('div'); vb.className = 'v ' + c; vb.textContent = v;
      f.append(lb, vb);
      return f;
    }));
    // Butonlar (oyunda Enter / Space ile aynı)
    $('actions').hidden = !myTurn;
    const eb = $('enterBtn'), sp = $('spaceBtn');
    eb.hidden = !(lay && canLayNow(a));
    eb.firstChild.textContent = a.opened ? (lay && lay.sets && lay.sets.length ? 'Aç ve işle ' : 'İşle ') : 'Aç ve işle ';
    sp.firstChild.textContent = taking ? (a.take && a.take.take ? 'Yerden al ' : 'Ortadan çek ') : 'At ';
    sp.disabled = !taking && (okeyFirst || !(best && (!best.danger || best.finishLast)));
    sp.title = okeyFirst === 'open' ? 'Son el: önce perlerini aç (Enter), sonra at' : okeyFirst ? 'Son el: önce okeyli peri yere indir (Enter), sonra at' : 'Oyunda Space ile aynı: önerilen yerden çeker ya da önerilen taşı atar';
    eb.classList.toggle('pri', !eb.hidden);
    sp.classList.toggle('pri', eb.hidden);
  }

  // Masa haritası: rakipler gerçek yerlerinde (sonraki sağda, önceki solda, karşıdaki üstte)
  const REL_POS = { sonraki: 'seatRight', 'önceki': 'seatLeft', 'karşı': 'seatTop' };
  const REL_NAME = { sonraki: 'Sonraki', 'önceki': 'Önceki', 'karşı': 'Karşıdaki' };
  function seatHtml(el, opts) {
    el.replaceChildren();
    el.hidden = false;
    el.className = 'seat ' + opts.pos + (opts.turn ? ' turn' : '') + (opts.threat ? ' threat' : '');
    const av = document.createElement('span'); av.className = 'av'; av.textContent = opts.av;
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = opts.name;
    const sx = document.createElement('span'); sx.className = 'st';
    opts.status.forEach(([txt, c]) => { const s = document.createElement('span'); if (c) s.className = c; s.textContent = txt; sx.append(s); });
    nm.append(sx);
    el.append(av, nm);
    if (opts.last) {
      const ld = document.createElement('span'); ld.className = 'lastdisc';
      ld.append(document.createTextNode('attı '));
      const t = tileEl(opts.last, opts.okey, { small: true }); t.classList.add('xs');
      ld.append(t);
      el.append(ld);
    }
    el.title = opts.title || '';
  }
  function renderSeats(st, a) {
    const profiles = (a && a.opponents) || [];
    ['seatTop', 'seatLeft', 'seatRight'].forEach(id => { $(id).hidden = true; });
    for (const p of profiles) {
      const id = REL_POS[p.rel];
      if (!id || !$(id).hidden) continue;
      const name = (st.names && st.names[p.seat]) || REL_NAME[p.rel];
      const pile = ((st.piles && st.piles[p.seat]) || []).filter(Boolean);
      const status = p.opened
        ? [[p.pairs ? 'çift açtı' : 'seri açtı', p.threat ? 'b' : 'o'], [p.left != null ? ' · ~' + p.left + ' taş' : '', p.threat ? 'b' : '']]
        : [['açmadı', '']];
      seatHtml($(id), {
        pos: { seatTop: 'top', seatLeft: 'left', seatRight: 'right' }[id],
        av: (name[0] || '?').toLocaleUpperCase('tr'), name, status,
        turn: st.currentPlayer === p.seat, threat: p.threat > 0,
        last: pile.length ? pile[pile.length - 1] : null, okey: st.okey,
        title: seatLabel(st, p.seat) + (p.taken && p.taken.length ? ' — yerden ' + p.taken.length + ' taş aldı' : '') + (p.dumps && p.dumps.length ? ' — bol attığı renk: ' + p.dumps.join(', ') : '')
      });
    }
    let meSt;
    if (!a) meSt = [['', '']];
    else if (a.opened) meSt = [['açtın', 'o'], [a.finish ? ' · boşta ' + a.finish.need : '', '']];
    else {
      const canOpen = (a.mode !== 'seri' && a.current.pairs >= a.pairTarget) || (a.mode !== 'cift' && a.current.pts >= a.target);
      meSt = [[$('meterVal').textContent, ''], [canOpen ? ' · açabilirsin' : '', 'o']];
    }
    seatHtml($('seatMe'), { pos: 'bottom', av: 'S', name: 'Sen', status: meSt, turn: st.currentPlayer === st.mySeat });
  }

  // Sekmeler (son seçilen hatırlanır)
  function showTab(id) {
    if (!$(id)) id = 'tGel';
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === id));
    document.querySelectorAll('.tabcard .pane').forEach(p => p.classList.toggle('on', p.id === id));
  }
  document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => {
    showTab(b.dataset.tab);
    chrome.storage.local.set({ panelTab: b.dataset.tab });
  }));
  chrome.storage.local.get('panelTab').then(({ panelTab }) => { if (panelTab) showTab(panelTab); });
  // Kısayollar menüsü üstteki ⌨ simgesinden açılır
  $('scToggle').addEventListener('click', () => {
    const c = $('shortcutsCard');
    c.hidden = !c.hidden;
    c.open = !c.hidden;
    $('scToggle').classList.toggle('on', !c.hidden);
  });
  $('enterBtn').addEventListener('click', () => {
    if (last && last.tabId != null) chrome.tabs.sendMessage(last.tabId, { type: 'key', key: 'enter', force: true }).catch(() => {});
  });
  $('spaceBtn').addEventListener('click', () => {
    if (last && last.tabId != null) chrome.tabs.sendMessage(last.tabId, { type: 'key', key: 'space', force: true }).catch(() => {});
  });
  chrome.runtime.onMessage.addListener(m => {
    if (!m || m.type !== 'scores' || !m.scores) return;
    lastScores = m.scores;
    if (last) render(last);
  });
  function render(st) {
    const has = st && (st.inRound || (st.hand && st.hand.length));
    const fresh = st && Date.now() - (st.receivedAt || 0) < 5 * 60 * 1000;
    $('empty').hidden = !!has;
    $('live').hidden = !has;
    const status = $('status');
    status.textContent = has ? (fresh ? 'Canlı' : 'Bağlantı yok') : 'Masa bekleniyor';
    status.className = 'status ' + (has && fresh ? 'on' : 'off');
    if (!has) return;

    const okey = st.okey;

    // Gösterge, okey, ortadaki taş sayısı
    const ind = $('indicator');
    ind.replaceChildren(st.indicator ? tileEl(st.indicator, null) : document.createTextNode('–'));
    const ok = $('okey');
    ok.replaceChildren(okey ? tileEl({ joker: true }, okey) : document.createTextNode('–'));
    $('stack').textContent = st.stackSize != null ? st.stackSize : '–';

    // Sıra
    const turn = $('turn');
    if (st.currentPlayer != null) {
      const mine = st.currentPlayer === st.mySeat;
      const phase = PHASES[st.phase] || (st.phase ? st.phase.toLowerCase() : '');
      const myPhase = MY_PHASES[st.phase] || phase;
      turn.textContent = mine
        ? 'Sıra sende' + (myPhase ? ' — ' + myPhase : '')
        : 'Sıra: ' + seatLabel(st, st.currentPlayer) + (phase ? ' (' + phase + ')' : '');
      turn.className = 'turnline' + (mine ? ' me' : '');
    } else {
      turn.textContent = st.inRound ? 'El sürüyor' : 'El bitti';
      turn.className = 'turnline';
    }

    // Öneri ve perler
    const advice = renderAdvice(st);
    renderWin(advice);
    renderRank(st, advice);
    renderRack(st, advice);
    renderSeats(st, advice);
    const notes = $('notesCard');
    notes.hidden = [...notes.children].every(c => c.hidden);
    sendOverlay(st, advice);
    maybeAutoArrange(st);
    renderMelds(st, advice);
    renderPartials(st, advice);
    $('partialEmpty').hidden = !$('partialCard').hidden;
    renderLive(st, advice);

    // El
    const hand = st.hand || [];
    $('handCount').textContent = '(' + hand.filter(Boolean).length + ' taş)';
    const handEl = $('hand');
    handEl.replaceChildren(...hand.map(t => tileEl(t, okey)));

    // Masadaki perler (kim açtı)
    const sets = (st.tableSets || []).filter(s => s && Array.isArray(s.tiles) && s.tiles.length);
    $('tableCard').hidden = !sets.length;
    const tbl = $('table');
    tbl.replaceChildren(...sets.map(s => {
      const row = document.createElement('div');
      row.className = 'tset';
      const who = document.createElement('span');
      who.className = 'who';
      who.textContent = typeof s.creator === 'number' && s.creator >= 0 ? seatLabel(st, s.creator) : '';
      const tiles = document.createElement('div');
      tiles.className = 'tiles';
      s.tiles.forEach(t => tiles.append(tileEl(t, okey, { small: true })));
      row.append(who, tiles);
      return row;
    }));

    // Atılan taşlar (koltuk sırası: senden önceki en üstte)
    const piles = $('piles');
    piles.replaceChildren();
    const order = (st.turnOrder || Object.keys(st.piles || {}).map(Number)).slice();
    if (st.mySeat != null && order.includes(st.mySeat)) {
      const i = order.indexOf(st.mySeat);
      const rot = order.slice(i).concat(order.slice(0, i));
      order.splice(0, order.length, ...rot.slice(1).reverse(), rot[0]);
    }
    let any = false;
    let profiles = [];
    try { profiles = window.OkeyEngine ? window.OkeyEngine.opponentProfiles(st) : []; } catch (e) { profiles = []; }
    for (const seat of order) {
      const pile = (st.piles && st.piles[seat]) || [];
      const taken = (st.takenBy && st.takenBy[seat]) || [];
      const box = document.createElement('div');
      box.className = 'pile';
      const who = document.createElement('div');
      who.className = 'who';
      const name = document.createElement('b');
      name.textContent = seatLabel(st, seat);
      who.append(name, document.createTextNode(' — ' + pile.length + ' taş' + (taken.length ? ', yerden aldığı: ' + taken.length : '')));
      const row = document.createElement('div');
      row.className = 'tiles';
      pile.forEach(t => row.append(tileEl(t, okey, { small: true })));
      box.append(who);
      // Rakip profili: açtı mı, elinde kaç taş kaldı, hangi rengi bolca attı
      const pr = profiles.find(p => p.seat === seat);
      if (pr) {
        const bits = [];
        if (pr.opened) bits.push(pr.pairs ? 'çift açtı' : 'açtı');
        if (pr.opened && pr.left != null) bits.push('elinde ' + (pr.approx ? 'en çok ' : '~') + pr.left + ' taş');
        if (pr.taken.length) bits.push('topluyor: ' + pr.taken.slice(-3).map(t => ['siyah', 'kırmızı', 'mavi', 'sarı'][t.color] + ' ' + t.num).join(', '));
        if (pr.dumps.length) bits.push('bolca attığı: ' + pr.dumps.join(', '));
        if (bits.length) {
          const pf = document.createElement('div');
          pf.className = 'prof';
          if (pr.threat) { const h = document.createElement('span'); h.className = 'hot'; h.textContent = 'Bitişe yakın · '; pf.append(h); }
          pf.append(document.createTextNode(bits.join(' · ')));
          box.append(pf);
        }
      }
      box.append(row);
      if (taken.length) {
        const trow = document.createElement('div');
        trow.className = 'tiles';
        trow.style.marginTop = '4px';
        taken.forEach(t => trow.append(tileEl(t, okey, { small: true, taken: true })));
        box.append(trow);
      }
      piles.append(box);
      if (pile.length || taken.length) any = true;
    }
    if (!any) piles.textContent = 'Henüz taş atılmadı.';

    // Hata ayıklama
    const rec = $('recent');
    rec.replaceChildren(...(st.recent || []).slice().reverse().map(r => {
      const li = document.createElement('li');
      const b = document.createElement('b');
      b.textContent = r.cmd;
      li.append(b, document.createTextNode(' ' + (r.arg || '')));
      return li;
    }));
  }

  let last = null;

  // Oyunun üstündeki işaretler: işlek taşlar (kırmızı) ve sıra sendeyken atılacak taş (yeşil).
  // Oyun sekmesindeki overlay.js 8 sn yeni bilgi gelmezse işaretleri kaldırır; bu yüzden
  // panel açıkken her 2 sn'de bir son bilgiyi yeniden yolluyoruz.
  let overlayOn = true;
  let shortcuts = { space: true, enter: true, shift: true };
  let lastMarks = null;
  function marksFor(st, a) {
    const marks = { on: overlayOn, space: shortcuts.space, enter: shortcuts.enter, shift: shortcuts.shift, danger: [], discard: null, take: null };
    if (!a || !st || !st.hand) return marks;
    const dk = new Set((a.dangerTiles || []).map(d => d.tile.color * 13 + d.tile.num));
    for (const t of st.hand) {
      if (t && !t.joker && t.id != null && dk.has(t.color * 13 + t.num)) marks.danger.push(t.id);
    }
    const best = a.discards && a.discards[0];
    // Bitişte son taş işlek olsa da atılır: üstünde İŞLEK yerine AT yazsın
    if (best && best.finishLast) marks.danger = marks.danger.filter(id => id !== best.tile.id);
    if (a.isMyTurn && a.phase !== 'TAKE' && a.finish && a.finish.okeyLast && a.finish.lastTileId != null) marks.discard = a.finish.lastTileId;
    else if (a.isMyTurn && a.phase !== 'TAKE' && best && (!best.danger || best.finishLast) && best.tile.id != null) marks.discard = best.tile.id;
    // Bitebiliyorsam ve perler henüz açılmadıysa Space ile atma: önce Aç / İşle
    try { marks.lay = enterLay(st, a); } catch (e) { marks.lay = null; }
    marks.pairs = layPairIds(st, a);
    marks.holdDiscard = !!(a.finish && a.finish.canFinishNow && (st.hand || []).filter(Boolean).length > 1) || !!okeyLayFirst(st, a);
    // Sıra bende ve çekme aşamasındaysam: yerden mi alayım ortadan mı çekeyim
    if (a.isMyTurn && a.phase === 'TAKE') marks.take = a.take && a.take.take ? 'discard' : 'bank';
    return marks;
  }
  function pushOverlay() {
    if (!lastMarks || lastMarks.tabId == null) return;
    chrome.tabs.sendMessage(lastMarks.tabId, { type: 'overlay', marks: lastMarks.marks }).catch(() => {});
  }
  function sendOverlay(st, a) {
    lastMarks = { tabId: st.tabId, marks: marksFor(st, a) };
    pushOverlay();
  }
  setInterval(pushOverlay, 2000);

  // Aç / işle: oyunun kendi açma ("Hepsini Aç") ve işleme fonksiyonlarını çağırır. Sadece sıra
  // sendeyken ve taşını çektikten sonra. Sunucu her hamleyi kendisi denetler.
  let layWait = null;
  function canLayNow(a) { return a.isMyTurn && a.phase && a.phase !== 'TAKE'; }
  function layButton(text, title, fn) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn primary laybtn';
    btn.textContent = layWait ? 'Bekle…' : text;
    btn.title = title;
    btn.disabled = !!layWait;
    btn.addEventListener('click', fn);
    return btn;
  }
  // Açılacak perler: seriyle açabiliyorsam seriler (çift ile karışık açılamaz), değilse çiftler.
  // Açtıktan sonra elde yeni per oluştuysa onlar da açılır (seri açtıysam seri, çift açtıysam çift).
  function setsToLay(st, a) { return window.OkeyEngine.layPlan(st, a).groups; }
  // Aç / İşle isteği: açılacak perler, elde tutulacak (atılacak) taş, önce işlenecek (yerden alınan) taşlar
  function layRequest(st, a, open) {
    let sets = [];
    try { sets = open || a.opened ? setsToLay(st, a) : []; } catch (e) { console.error(e); }
    const d0 = a && a.discards && a.discards[0];
    const keep = d0 && d0.tile && (!d0.danger || d0.finishLast) ? d0.tile.id : null;
    const first = ((st.takenBy && st.mySeat != null && st.takenBy[st.mySeat]) || []).filter(Boolean).map(t => t.id);
    return { sets, keep, first };
  }
  // Açtıysam masaya çift olarak konabilecek taşlar (çift açtım ya da seri açtım ve masada açılmış çift var)
  function layPairIds(st, a) {
    if (!a || !a.opened || !(a.mode === 'cift' || a.pairLayOk)) return [];
    let groups = [];
    try { groups = window.OkeyEngine.layPlan(st, a).groups; } catch (e) { return []; }
    const byId = new Map((st.hand || []).filter(Boolean).map(t => [t.id, t]));
    const isPair = g => g.length === 2 && (() => { const [x, y] = g.map(id => byId.get(id)); return x && y && (x.joker || y.joker || (x.color === y.color && x.num === y.num)); })();
    return [].concat(...groups.filter(isPair));
  }
  // Enter ile Aç / İşle: panel o an Aç ya da İşle butonu gösterecekse isteği oyuna önceden gönder
  // Son el ve okey elimde: okey bir pere girip masaya inebiliyorsa (Aç / İşle) önce o yapılsın,
  // Space ile taş atılmasın — unutup okeyi elde bırakırsam ceza yazar
  // Son elde elim açılıyorsa (henüz açmadım) da önce açılsın: açmadan atarsam ceza yazar.
  // Dönüş: 'open' (açmadın, açabiliyorsun), 'okey' (okey pere girip inebiliyor) ya da false
  function okeyLayFirst(st, a) {
    if (!a || !a.isMyTurn || a.phase === 'TAKE' || !(a.endNear || a.lastTurn)) return false;
    if (a.finish && a.finish.canFinishNow) return false;
    let lay = null;
    try { lay = enterLay(st, a); } catch (e) { lay = null; }
    if (!lay) return false;
    if (!a.opened && lay.sets && lay.sets.length) return 'open';
    const js = (st.hand || []).filter(t => t && t.joker).map(t => t.id);
    if (!js.length) return false;
    const inSets = new Set([].concat(...(lay.sets || [])));
    return js.some(id => inSets.has(id)) || (a.layable || []).some(d => d.tile && d.tile.joker) ? 'okey' : false;
  }
  function enterLay(st, a) {
    if (!a || !canLayNow(a)) return null;
    const pairsOk = a.mode !== 'seri' && a.current.pairs >= a.pairTarget;
    const seriOk = a.mode !== 'cift' && a.current.pts >= a.target;
    if (!a.opened) return pairsOk || seriOk ? layRequest(st, a, true) : null;
    const req = layRequest(st, a, false);
    const inG = new Set([].concat(...req.sets));
    const work = (a.layable || []).some(d => !inG.has(d.tile.id) && d.tile.id !== req.keep);
    return req.sets.length || work ? req : null;
  }
  function doLay(st, a, open) {
    const msg = $('layMsg');
    if (layWait || !st || st.tabId == null) return;
    // Atman önerilen taş işlenmesin: elde o kalsın (yerden aldığın taş işlenir)
    const { sets, keep, first } = layRequest(st, a, open);
    if (open && !sets.length) { msg.hidden = false; msg.textContent = 'Açılacak per bulunamadı.'; return; }
    msg.hidden = false;
    msg.textContent = open ? 'Açılıyor…' : 'İşleniyor…';
    chrome.tabs.sendMessage(st.tabId, { type: 'lay', sets, work: true, keep, first }).catch(() => {});
    layWait = setTimeout(() => {
      layWait = null;
      msg.textContent = 'Oyundan cevap gelmedi. Oyun sayfasını yenileyip tekrar dene.';
      if (last) render(last);
    }, 20000);
    if (last) render(last);
  }
  chrome.runtime.onMessage.addListener(m => {
    if (!m || m.type !== 'layResult' || (!layWait && !(m.res && m.res.key))) return;
    const res = m.res || {};
    if (!res.ok && !m.hasRack) return;
    clearTimeout(layWait);
    layWait = null;
    const msg = $('layMsg');
    msg.hidden = false;
    if (!res.ok) msg.textContent = res.why || 'Oyun kabul etmedi.';
    else {
      const parts = [];
      if (res.laid) parts.push(res.laid + ' per açıldı');
      if (res.worked) parts.push(res.worked + ' taş işlendi');
      msg.textContent = (parts.join(', ') || 'İşlenecek taş yok') + (res.errors && res.errors.length ? ' (kabul edilmeyen: ' + res.errors.join('; ') + ')' : '') + '. Şimdi taşını at.';
    }
    setTimeout(() => { if (!layWait) msg.hidden = true; }, 8000);
    if (last) render(last);
  });

  // Istakayı düzenle: perler/çiftler/yarım perler soldan, işe yaramayanlar sağ alt köşeye
  let arrangeWait = null;
  let arrangeAuto = false;
  // Dizme biçimi: 'auto' (motor seçer), 'cift' (çiftler önce), 'seri' (seriler önce).
  // Çift diz / seri diz butonuyla seçilen biçim o el boyunca otomatik dizmede de kullanılır;
  // "Otomatik düzenle" ve yeni el otomatiğe döndürür.
  let arrangeStyle = 'auto', styleRound = null;
  const ARRANGE_BTNS = ['arrangeBtn', 'arrangeCift', 'arrangeSeri'];
  function setArrangeStyle(style) {
    arrangeStyle = style;
    styleRound = last ? last.round : null;
    showArrangeStyle();
  }
  // Seçili dizme biçiminin butonu yeşil yanar (Otomatik düzenle = motor seçer)
  function showArrangeStyle() {
    $('arrangeBtn').classList.toggle('on', arrangeStyle === 'auto');
    $('arrangeCift').classList.toggle('on', arrangeStyle === 'cift');
    $('arrangeSeri').classList.toggle('on', arrangeStyle === 'seri');
  }
  function doArrange(auto) {
    const msg = $('arrangeMsg');
    const st = last;
    if (st && arrangeStyle !== 'auto' && st.round !== styleRound) setArrangeStyle('auto');
    let lay = null;
    try {
      if (st) {
        let a = window.OkeyEngine.advise(st);
        if (a && arrangeStyle !== 'auto') a = Object.assign({}, a, { preferPairs: arrangeStyle === 'cift' });
        lay = a && window.OkeyEngine.rackLayout(st, a);
      }
    } catch (e) { console.error(e); }
    if (!lay || st.tabId == null) { if (!auto) msg.textContent = 'Önce bir masaya otur.'; return; }
    arrangeAuto = auto;
    ARRANGE_BTNS.forEach(b => { $(b).disabled = true; });
    msg.textContent = auto ? 'Yeniden diziliyor…' : 'Düzenleniyor…';
    // Hiç grup yoksa (ör. çift açtım, elde çift kalmadı) oyun hiçbir şey dizmiyordu. Taşları tek tek
    // göndermek de ıstakaya aralıklı dağıtıyordu: aynı renkteki taşlar bir arada, sayıya göre sıralı
    // tek grup olsun (renkler arasında bir boşluk kalır)
    let send = lay.groups;
    if (!send.length && lay.rest.length) {
      const byId = new Map((st.hand || []).filter(Boolean).map(t => [t.id, t]));
      const buckets = new Map();
      for (const id of lay.rest) {
        const t = byId.get(id);
        const c = !t || t.joker ? 4 : t.color;
        if (!buckets.has(c)) buckets.set(c, []);
        buckets.get(c).push(id);
      }
      const num = id => { const t = byId.get(id); return t && !t.joker ? t.num : 99; };
      send = [...buckets.keys()].sort((x, y) => x - y).map(c => buckets.get(c).sort((x, y) => num(x) - num(y)));
    }
    chrome.tabs.sendMessage(st.tabId, { type: 'arrange', groups: send }).catch(() => {});
    clearTimeout(arrangeWait);
    arrangeWait = setTimeout(() => {
      arrangeWait = null;
      ARRANGE_BTNS.forEach(b => { $(b).disabled = false; });
      msg.textContent = 'Oyundan cevap gelmedi. Oyun sayfasını yenileyip tekrar dene.';
    }, 2500);
    const n = { seri: 0, cift: 0, yarim: 0 };
    lay.kinds.forEach(k => { if (k in n) n[k]++; });
    $('arrangeBtn').dataset.summary = [n.seri && n.seri + ' seri', n.cift && n.cift + ' çift', n.yarim && n.yarim + ' yarım per']
      .filter(Boolean).join(', ') + (lay.rest.length ? '; ' + lay.rest.length + ' boş taş sağ alta' : '');
  }
  $('arrangeBtn').addEventListener('click', () => { setArrangeStyle('auto'); doArrange(false); });
  $('arrangeCift').addEventListener('click', () => { setArrangeStyle('cift'); doArrange(false); });
  $('arrangeSeri').addEventListener('click', () => { setArrangeStyle('seri'); doArrange(false); });

  // Otomatik düzenle: taş çektiğimde (ortadan ya da yerden elime yeni taş girdiyse) ve taş
  // attığımda (elimden çıkan taş yere benim attığım taş olarak düştüyse) ıstakayı yeniden diz.
  // Oyun taşı ıstakaya yerleştirsin / kaldırsın diye kısa bir süre bekliyoruz.
  let autoArrange = true;
  let prevHand = null, prevRound = null, autoTimer = null, pendingGone = null;
  function maybeAutoArrange(st) {
    const ids = new Set((st.hand || []).filter(Boolean).map(t => t.id));
    let trigger = false, delay = 700;
    // Yeni el dağıtıldı: el yeni tur numarasıyla ya da boşken bir anda dolduysa hemen diz
    // (dağıtma animasyonu için biraz daha bekle).
    if (prevHand && ids.size >= 21 && (prevRound !== st.round || prevHand.size < 14)) {
      trigger = true; delay = 1500; pendingGone = null;
    } else if (prevHand && prevRound === st.round) {
      const drew = st.currentPlayer === st.mySeat &&
        ids.size === prevHand.size + 1 && [...ids].some(id => !prevHand.has(id));
      const gone = [...prevHand].filter(id => !ids.has(id));
      if (ids.size === prevHand.size - 1 && gone.length === 1) pendingGone = { id: gone[0], at: Date.now() };
      // Elden çıkan taş yere benim attığım taş olarak düştü mü (masaya işlenen taş sayılmaz).
      // El ve yer mesajları ayrı gelebildiği için birkaç saniye eşleşmeyi bekliyoruz.
      const ld = st.lastDiscard;
      const discarded = !!(pendingGone && Date.now() - pendingGone.at < 3000 &&
        ld && ld.player === st.mySeat && ld.tile && ld.tile.id === pendingGone.id);
      if (discarded) pendingGone = null;
      trigger = drew || discarded;
    }
    prevHand = ids;
    prevRound = st.round;
    if (!trigger || !autoArrange) return;
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => doArrange(true), delay);
  }
  chrome.storage.local.get('autoArrange').then(({ autoArrange: v }) => {
    autoArrange = v !== false;
    $('autoArrange').checked = autoArrange;
  });
  $('autoArrange').addEventListener('change', e => {
    autoArrange = e.target.checked;
    chrome.storage.local.set({ autoArrange });
  });
  chrome.runtime.onMessage.addListener(m => {
    if (!m || m.type !== 'arrangeResult' || !arrangeWait) return;
    const res = m.res || {};
    if (!res.ok && !m.hasRack) return; // ıstakası olmayan çerçeve; asıl cevabı bekle
    clearTimeout(arrangeWait);
    arrangeWait = null;
    ARRANGE_BTNS.forEach(b => { $(b).disabled = false; });
    const styleTxt = arrangeStyle === 'cift' ? ' (çiftler önce)' : arrangeStyle === 'seri' ? ' (seriler önce)' : '';
    $('arrangeMsg').textContent = res.ok ? (arrangeAuto ? 'Otomatik dizildi' : 'Dizildi') + styleTxt + ': ' + ($('arrangeBtn').dataset.summary || 'tamam') : res.why;
  });
  chrome.storage.local.get('turnNotify').then(({ turnNotify: v }) => { $('turnNotify').checked = v !== false; });
  $('turnNotify').addEventListener('change', e => { chrome.storage.local.set({ turnNotify: e.target.checked }); });
  chrome.storage.local.get('overlayOn').then(({ overlayOn: v }) => {
    overlayOn = v !== false;
    $('overlayOn').checked = overlayOn;
    if (last) render(last);
  });
  // Kısayollar kartı: her tuş ayrı açılıp kapanır
  const SC = { space: 'scSpace', enter: 'scEnter', shift: 'scShift' };
  function shortcutsChanged() {
    const on = Object.keys(SC).filter(k => shortcuts[k]);
    $('shortcutsSummary').textContent = on.length ? '— ' + on.map(k => k[0].toUpperCase() + k.slice(1)).join(', ') + ' açık' : '— kapalı';
    if (lastMarks) Object.assign(lastMarks.marks, { space: shortcuts.space, enter: shortcuts.enter, shift: shortcuts.shift });
    pushOverlay();
  }
  chrome.storage.local.get('shortcuts').then(({ shortcuts: v }) => {
    if (v && typeof v === 'object') shortcuts = Object.assign(shortcuts, v);
    for (const k in SC) $(SC[k]).checked = !!shortcuts[k];
    shortcutsChanged();
  });
  for (const k in SC) $(SC[k]).addEventListener('change', e => {
    shortcuts[k] = e.target.checked;
    chrome.storage.local.set({ shortcuts });
    shortcutsChanged();
  });
  // Shift ile ıstakayı düzenle: art arda basışta normal → seri önce → çift önce (8 sn basılmazsa başa döner)
  let shiftIdx = 0, shiftAt = 0;
  function shiftArrange() {
    if (!shortcuts.shift) return;
    if (Date.now() - shiftAt > 8000) shiftIdx = 0;
    shiftAt = Date.now();
    const btn = ['arrangeBtn', 'arrangeSeri', 'arrangeCift'][shiftIdx];
    shiftIdx = (shiftIdx + 1) % 3;
    if (!$(btn).disabled) $(btn).click();
  }
  // Panel odaktayken Space / Enter: oyuna ilet (panele tıklayınca kısayollar yine çalışsın).
  // Buton ya da kutu odakta kalsa bile Space/Enter onu tetiklemesin. Shift tek başına basılıp bırakılınca düzenler.
  let shiftAlone = false;
  const typing = tg => tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || '') && tg.type !== 'checkbox');
  document.addEventListener('keydown', e => {
    shiftAlone = e.key === 'Shift' && !e.repeat;
    const enter = e.code === 'Enter' || e.code === 'NumpadEnter';
    const key = e.code === 'Space' ? 'space' : enter ? 'enter' : null;
    if (!key || !shortcuts[key] || typing(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat || !last || last.tabId == null) return;
    chrome.tabs.sendMessage(last.tabId, { type: 'key', key }).catch(() => {});
  }, true);
  document.addEventListener('keyup', e => {
    if (e.key === 'Shift' && shiftAlone && !typing(e.target)) shiftArrange();
    shiftAlone = false;
  }, true);
  document.addEventListener('mousedown', () => { shiftAlone = false; }, true);
  chrome.runtime.onMessage.addListener(m => { if (m && m.type === 'keyArrange') shiftArrange(); });
  $('overlayOn').addEventListener('change', e => {
    overlayOn = e.target.checked;
    chrome.storage.local.set({ overlayOn });
    if (lastMarks) { lastMarks.marks.on = overlayOn; pushOverlay(); }
  });
  // Yenile: oyun sekmesine dinleyiciyi yeniden takar (oyun sayfası yenilenmez),
  // sonra paneli yeniden yükler. Uzantı yeniden başlatıldıktan sonra bağlantıyı geri getirir.
  $('reload').addEventListener('click', async () => {
    const btn = $('reload');
    const status = $('status');
    btn.disabled = true;
    status.textContent = 'Bağlanıyor…';
    status.className = 'status off';
    let r = null;
    try { r = await chrome.runtime.sendMessage({ type: 'reconnect' }); } catch (e) { /* yoksay */ }
    if (r && r.tabs === 0) {
      status.textContent = 'Oyun sekmesi bulunamadı';
      btn.disabled = false;
      return;
    }
    setTimeout(() => location.reload(), 400);
  });
  $('copyDebug').addEventListener('click', () => {
    const s = last || {};
    const dump = {
      samples: s.samples, indicatorLog: s.indicatorLog, indicator: s.indicator, okey: s.okey,
      tableSets: s.tableSets, openStates: s.openStates, mySeat: s.mySeat, turnOrder: s.turnOrder,
      hand: s.hand, recent: s.recent
    };
    navigator.clipboard.writeText(JSON.stringify(dump)).then(
      () => { $('copyDebug').textContent = 'Kopyalandı ✓'; setTimeout(() => { $('copyDebug').textContent = 'Hata ayıklama verisini kopyala'; }, 1500); },
      () => { $('copyDebug').textContent = 'Kopyalanamadı'; }
    );
  });
  chrome.storage.session.get('state').then(({ state }) => {
    last = state || null;
    render(last);
    if (last && last.tabId != null) chrome.runtime.sendMessage({ type: 'ping', tabId: last.tabId }).catch(() => {});
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'session' && changes.state) { last = changes.state.newValue; render(last); }
  });
  setInterval(() => render(last), 10000); // "Bağlantı yok" durumunu güncel tut
})();
