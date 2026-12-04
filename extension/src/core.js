// Okey Asistan — çekirdek: Altınstar ikili mesaj çözücü + masa durumu.
// Hem tarayıcıda (MAIN world, hook.js'den önce) hem Node'da (testler) çalışır.
(function (root) {
  'use strict';

  const td = new TextDecoder('utf-8');
  const COLORS = ['siyah', 'kirmizi', 'mavi', 'sari']; // 0..3

  // ---------- İkili çözücü ----------
  // Oyunun kendi okuyucusunun (dashboard-app bundle'ı) birebir karşılığı. Big-endian.
  // Her "any" değeri 0x87 başlığı + tür baytıyla başlar. Bkz. docs/protokol-notlari.md
  const T = { NULL: 0, LONG: 1, FLOAT: 2, DOUBLE: 3, BYTES: 4, INT: 5, LIST: 6, MAP: 7, BYTE: 8, STRING: 9, BOOL: 10, OBJECT: 12, DATE: 13 };

  function Reader(bytes) {
    this.b = bytes;
    this.dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.p = 0;
  }
  Reader.prototype = {
    byte() { return this.dv.getInt8(this.p++); },
    ubyte() { return this.b[this.p++]; },
    bool() { return this.b[this.p++] !== 0; },
    short() { const v = this.dv.getInt16(this.p); this.p += 2; return v; },
    int() { const v = this.dv.getInt32(this.p); this.p += 4; return v; },
    long() { const hi = this.int(), lo = this.dv.getUint32(this.p); this.p += 4; return hi * 4294967296 + lo; },
    bytes(n) { const s = this.b.subarray(this.p, this.p + n); this.p += n; return s; },
    strData(n) { return n === -1 ? null : td.decode(this.bytes(n)); },
    str() { return this.strData(this.int()); },
    list() {
      const n = this.short();
      if (n === -1) return null;
      const a = new Array(n);
      for (let i = 0; i < n; i++) a[i] = this.any();
      return a;
    },
    map() {
      const n = this.short();
      if (n === -1) return null;
      const o = {};
      for (let i = 0; i < n; i++) { const k = this.any(); o[k] = this.any(); }
      return o;
    },
    // readObjectData: int uzunluk + gövde (−1 = null)
    objData(name) {
      const n = this.int();
      if (n === -1) return null;
      return typed(name, this.bytes(n));
    },
    any() {
      if (this.b[this.p] !== 0x87) throw new Error('ANY başlığı bekleniyordu @' + this.p);
      this.p++;
      const t = this.ubyte();
      switch (t) {
        case T.NULL: return null;
        case T.BYTE: return this.byte();
        case T.BOOL: return this.bool();
        case T.MAP: return this.map();
        case T.LIST: return this.list();
        case T.INT: return this.int();
        case T.LONG: return this.long();
        case T.FLOAT: { const v = this.dv.getFloat32(this.p); this.p += 4; return v; }
        case T.DOUBLE: { const v = this.dv.getFloat64(this.p); this.p += 8; return v; }
        case T.BYTES: { let n = this.short(); if (n === -1) return null; if (n === -2) n = this.int(); return { $bytes: this.bytes(n).length }; }
        case T.STRING: return this.str();
        case T.OBJECT: { const name = this.strData(this.short()); return name ? this.objData(name) : null; }
        case T.DATE: return this.long();
        default: throw new Error('bilinmeyen tür ' + t + ' @' + (this.p - 1));
      }
    }
  };

  function decode(bytes) {
    return new Reader(bytes).any();
  }

  // Tipli nesneler — oyunun unserialize() fonksiyonlarına göre
  function typed(name, body) {
    const r = new Reader(body);
    switch (name) {
      case 'altinstar.NormalTile':
        return { color: r.byte(), num: r.byte() };
      case 'altinstar.JokerTile':
        return { joker: true };
      case 'altinstar.TileDesc': {
        // readInt id, readBoolean joker, readKnownObject(joker ? JokerTile : NormalTile)
        const id = r.int();
        const joker = r.bool();
        const t = r.objData(joker ? 'altinstar.JokerTile' : 'altinstar.NormalTile');
        if (joker || !t) return { id, joker: true, color: null, num: null };
        return { id, joker: false, color: t.color, num: t.num };
      }
      case 'altinstar.RoomPlayerData': {
        // readLong id, readInt points, readString name, readString activeAvatar, ...
        const id = r.long();
        const points = r.int();
        const name = r.str() || '';
        return { $type: 'RoomPlayerData', id, points, name };
      }
      case 'altinstar.TableSetDesc': {
        // readInt id, readString state, readList tiles, readList originalValue, readInt creator
        const id = r.int();
        const state = r.str() || 'new';
        const tiles = (r.list() || []).filter(Boolean);
        const originalValue = r.list() || [];
        const creator = r.int();
        return { $type: 'TableSet', id, state, tiles, originalValue, creator };
      }
    }
    // Gövdesi "u32 uzunluk + metin" olanlar (ActionHints, PlayerTransaction ...)
    if (body.length >= 4 && r.dv.getUint32(0) === body.length - 4) {
      const s = td.decode(body.subarray(4));
      try { return { $type: name, value: JSON.parse(s) }; } catch (e) { return { $type: name, value: s }; }
    }
    // Bilinmeyen yapı: ham baytı sakla (panelden kopyalanabilsin)
    return { $type: name, raw: body.length, hex: toHex(body) };
  }

  function toHex(b) {
    let s = '';
    for (let i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }

  function b64(s) {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // ---------- Masa durumu ----------
  function createState() {
    return {
      mySeat: null,
      playerCount: 4,
      turnOrder: null,
      myPrev: null,   // benden hemen önce oynayan koltuk (sıra değişiminden öğrenilir)
      names: {},      // koltuk -> oyuncu adı (setPlayerData)
      round: null,
      inRound: false,
      currentPlayer: null,
      phase: null,
      stackSize: null,
      indicator: null,
      okey: null,
      hand: [],
      piles: {},        // koltuk -> o oyuncunun attığı taşlar (en üstteki sonda)
      seen: {},         // taş id -> { tile, by, taken } — yere atılmış her taş
      takenBy: {},      // koltuk -> yerden aldığı taşlar (rakibin elinde olduğu bilinen)
      tableSets: null,
      actionHints: {},   // sunucunun ipuçları: { taşId: [{ how, set }] } — elimdeki taş masaya işlenebilir
      lastDiscard: null, // { player, tile } — en son atılan, henüz alınmamış taş
      tableTiles: [],   // masaya açılmış perlerdeki tüm taşlar (taranmış)
      laid: {},         // koltuk -> bu elde masaya koyduğu taş sayısı (elinde kaç taş kaldığını tahmin için)
      laidFromStart: false, // eli baştan izledik mi (değilse laid eksik olabilir)
      openAmount: null,
      openStates: {},
      indicatorLog: [], // gösterge değişim geçmişi (okey hatasını ayıklamak için)
      samples: {},      // çözülemeyen tipli nesnelerden ham örnekler
      recent: [],
      errors: 0,
      updatedAt: 0
    };
  }

  function okeyFrom(ind) {
    if (!ind || ind.joker) return null;
    return { color: ind.color, num: ind.num === 13 ? 1 : ind.num + 1 };
  }

  function prevSeat(st, seat) {
    const o = st.turnOrder;
    if (!o) return null;
    const i = o.indexOf(seat);
    return i < 0 ? null : o[(i - 1 + o.length) % o.length];
  }

  // Not: göstergeyi burada silmiyoruz; her el setFirstTile ile yeniden geliyor
  // ve sıra garantili değil (roundBegin'den önce gelirse silinmesin).
  function resetRound(st) {
    st.hand = [];
    st.piles = {};
    st.seen = {};
    st.takenBy = {};
    st.tableSets = null;
    st.tableTiles = [];
    st.openStates = {};
    st.actionHints = {};
    st.lastDiscard = null;
    st.laid = {};
    st.laidFromStart = false;
  }

  // Masaya yeni giren taşları koyan oyuncuya yaz: yeni bir perse onu açan (creator),
  // var olan pere eklendiyse sırası olan oyuncu. Masadan geri alınan taş (okeyin yerine
  // taş koyup okeyi almak) sırası olan oyuncunun eline döner.
  function countLaid(st, sets) {
    const laid = st.laid || (st.laid = {});
    const prevIds = new Set((st.tableTiles || []).map(t => t.id));
    const prevSets = new Set((st.tableSets || []).map(s => s.id));
    const nowIds = new Set();
    const n = st.playerCount || 4;
    const seatOk = x => typeof x === 'number' && x >= 0 && x < n;
    const add = (seat, d) => { if (seatOk(seat)) laid[seat] = Math.max(0, (laid[seat] || 0) + d); };
    for (const s of sets) {
      const owner = !prevSets.has(s.id) && seatOk(s.creator) ? s.creator : st.currentPlayer;
      for (const t of s.tiles) {
        nowIds.add(t.id);
        if (!prevIds.has(t.id)) add(owner, 1);
      }
    }
    let back = 0;
    for (const id of prevIds) if (!nowIds.has(id)) back++;
    if (back) add(st.currentPlayer, -back);
  }

  // Yerdeki bir taş başka yerde (elimde / masada) görünürse yığından düşür.
  function claimFromPiles(st, ids, taker) {
    for (const seat of Object.keys(st.piles)) {
      const pile = st.piles[seat];
      for (let i = pile.length - 1; i >= 0; i--) {
        if (ids.has(pile[i].id)) {
          const [t] = pile.splice(i, 1);
          if (st.seen[t.id]) st.seen[t.id].taken = true;
          if (taker != null) (st.takenBy[taker] || (st.takenBy[taker] = [])).push(t);
        }
      }
    }
  }

  // Bilinmeyen tipli nesnelerden birkaç ham örnek sakla (panelden kopyalanabilsin)
  function collectSamples(st, v, depth) {
    if (!v || typeof v !== 'object' || depth > 4) return;
    if (v.$type && v.hex) {
      const list = st.samples[v.$type] || (st.samples[v.$type] = []);
      if (list.length < 4 && !list.includes(v.hex)) list.push(v.hex);
    }
    for (const k in v) if (k !== 'hex') collectSamples(st, v[k], depth + 1);
  }

  function stripHex(v, depth) {
    if (!v || typeof v !== 'object' || depth > 6) return v;
    if (Array.isArray(v)) return v.map(x => stripHex(x, depth + 1));
    const o = {};
    for (const k in v) if (k !== 'hex') o[k] = stripHex(v[k], depth + 1);
    return o;
  }

  function short(v) {
    try {
      const s = JSON.stringify(v);
      return s && s.length > 120 ? s.slice(0, 117) + '...' : s;
    } catch (e) { return '?'; }
  }

  function applyCommand(st, cmd, arg) {
    switch (cmd) {
      case 'setCurrentRound':
        if (arg) {
          st.round = arg.number;
          st.seatSeq = [];
          if (Array.isArray(arg.turnOrder)) {
            st.turnOrder = arg.turnOrder;
            st.playerCount = arg.turnOrder.length;
          }
        }
        return true;
      case 'roundBegin':
        resetRound(st);
        st.inRound = true;
        st.laidFromStart = true;
        return true;
      case 'roundEnd':
        st.inRound = false;
        return true;
      case 'setTiles':
        if (Array.isArray(arg)) {
          // Önceki elin id'leri (taş atınca yeni setTiles'dan önce/sonra gelebilir)
          const prev = (st.hand || []).filter(Boolean).map(t => t.id);
          const now = arg.filter(Boolean).map(t => t.id);
          st.lastHandIds = Array.from(new Set(prev.concat(now))).slice(-40);
          st.hand = arg;
          claimFromPiles(st, new Set(arg.filter(Boolean).map(t => t.id)), st.mySeat);
        }
        return true;
      case 'setFirstTile':
        st.indicatorLog.push({ tile: arg, round: st.round, at: Date.now() });
        if (st.indicatorLog.length > 10) st.indicatorLog.shift();
        if (arg && !arg.joker) {
          st.indicator = arg;
          st.okey = okeyFrom(arg);
        }
        return true;
      case 'setStackSize':
        st.stackSize = arg;
        return true;
      case 'setCurrentPlayer':
        if (arg) {
          // Sıra bana geçtiyse az önce oynayan, benden önceki oyuncudur
          if (st.mySeat != null && arg.player === st.mySeat && st.currentPlayer != null && st.currentPlayer !== st.mySeat) {
            st.myPrev = st.currentPlayer;
          }
          st.currentPlayer = arg.player;
          // El ortasında bağlandıysak sırayı oyuncu değişimlerinden çıkar
          if (!st.turnOrder && typeof arg.player === 'number') {
            const seq = st.seatSeq || (st.seatSeq = []);
            if (seq[seq.length - 1] !== arg.player) {
              seq.push(arg.player);
              if (seq.length > 12) seq.shift();
            }
            // Art arda farklı oyuncular kadar sıra görünce sırayı biliriz (başlangıç noktası önemsiz)
            const tail = seq.slice(-st.playerCount);
            if (tail.length === st.playerCount && new Set(tail).size === st.playerCount) st.turnOrder = tail;
          }
        }
        return true;
      case 'setTurnPhase':
        if (arg) st.phase = arg.phase;
        return true;
      case 'setDiscardedTile': {
        if (!arg) return false;
        const seat = arg.player;
        const pile = st.piles[seat] || (st.piles[seat] = []);
        const tile = arg.tile;
        if (!tile) { // temizleme / alttaki yok
          if (st.lastDiscard && st.lastDiscard.player === seat) st.lastDiscard = null;
          return true;
        }
        if (st.seen[tile.id] && st.seen[tile.id].taken) return true; // zaten alınmış, tekrar ekleme
        // Koltuğumu bilmiyorsam: elimde olan bir taşı ilk kez atan koltuk benim
        if (st.mySeat == null && !st.seen[tile.id] && st.lastHandIds && st.lastHandIds.includes(tile.id)) st.mySeat = seat;
        const at = pile.findIndex(t => t.id === tile.id);
        if (at >= 0) { // üstteki alındı, bu tekrar en üste geldi
          pile.length = at + 1;
          if (st.lastDiscard && st.lastDiscard.player === seat) st.lastDiscard = null;
        } else {
          pile.push(tile);
          // Yerden alınabilecek taş: masada en son atılan taş (oyun sırası listesine güvenmeden)
          st.lastDiscard = { player: seat, tile };
        }
        if (!st.seen[tile.id]) st.seen[tile.id] = { tile, by: seat, taken: false };
        return true;
      }
      case 'setTookDiscardedTile': {
        // Canlıda görüldü: değer true/false — sıradaki oyuncu yerden aldı mı.
        // true ise önceki oyuncunun yığınının üstü sıradaki oyuncuya geçer.
        if (arg !== true) return true;
        const taker = st.currentPlayer;
        const ld = st.lastDiscard;
        if (ld && ld.player !== taker) {
          claimFromPiles(st, new Set([ld.tile.id]), taker);
          st.lastDiscard = null;
          return true;
        }
        const from = prevSeat(st, taker);
        const pile = from != null ? st.piles[from] : null;
        if (pile && pile.length) claimFromPiles(st, new Set([pile[pile.length - 1].id]), taker);
        return true;
      }
      case 'setTableSets': {
        collectSamples(st, arg, 0);
        const sets = (Array.isArray(arg) ? arg : []).filter(s => s && Array.isArray(s.tiles));
        countLaid(st, sets);
        st.tableSets = sets.map(s => {
          // originalValue: jokerin yerine geçtiği değer olabilir (aynı uzunluktaysa çözümlenmiş halini sakla)
          const ov = Array.isArray(s.originalValue) ? s.originalValue : [];
          const values = s.tiles.map((t, i) => {
            const v = ov.length === s.tiles.length ? ov[i] : null;
            return t.joker && v && typeof v.num === 'number' ? { color: v.color, num: v.num, joker: true } : t;
          });
          return { id: s.id, state: s.state, creator: s.creator, tiles: s.tiles, values };
        });
        st.tableTiles = [].concat(...sets.map(s => s.tiles));
        claimFromPiles(st, new Set(st.tableTiles.map(t => t.id)), null);
        return true;
      }
      case 'setActionHints': {
        // OkeyActionHints JSON: { forRackTiles: { taşId: [["AddToTableSet", {target, position}],
        //                                                 ["ReplaceJoker", {targetSet, joker}]] } }
        // Sunucu "bu taş masadaki şu pere işlenebilir" diyor: atarsan işlek olur.
        const v = arg && typeof arg === 'object' ? (arg.value !== undefined ? arg.value : arg) : null;
        const fr = v && typeof v === 'object' ? v.forRackTiles : null;
        const hints = {};
        if (fr && typeof fr === 'object') {
          for (const [id, list] of Object.entries(fr)) {
            const out = [];
            for (const h of Array.isArray(list) ? list : []) {
              if (!Array.isArray(h) || !h[1]) continue;
              if (h[0] === 'AddToTableSet') out.push({ how: h[1].position === 'Head' ? 'perin başına' : 'perin sonuna', set: h[1].target });
              else if (h[0] === 'ReplaceJoker') out.push({ how: 'okeyin yerine', set: h[1].targetSet });
            }
            if (out.length) hints[id] = out;
          }
        }
        const changed = JSON.stringify(hints) !== JSON.stringify(st.actionHints || {});
        st.actionHints = hints;
        return changed;
      }
      case 'setOpenAmount':
        st.openAmount = arg;
        return true;
      case 'setPlayerData': {
        // { player: koltuk, data: RoomPlayerData } — koltuk boşalınca data null gelebilir
        if (!arg || typeof arg.player !== 'number') return false;
        const names = st.names || (st.names = {});
        const name = arg.data && typeof arg.data.name === 'string' ? arg.data.name.trim() : '';
        if (names[arg.player] === (name || undefined)) return false;
        if (name) names[arg.player] = name; else delete names[arg.player];
        return true;
      }
      case 'setPlayerOpenState':
        if (arg) st.openStates[arg.player] = arg.openState;
        return true;
      default:
        return false;
    }
  }

  const QUIET = /^(serverHeartBeat|setTurnTimeLeft|setTimeUntilSitOut|pointTransaction|roomInfoChanged)$/;

  // Bir WebSocket mesajını işler; durum değiştiyse true döner.
  function feed(st, bytes) {
    let msg;
    try { msg = decode(bytes); } catch (e) { st.errors++; return false; }
    if (!Array.isArray(msg) || msg.length < 3) return false;
    const kind = msg[0];
    const payload = msg[2];
    if (kind === 3 && Array.isArray(payload)) {
      const cmd = payload[0];
      const arg = payload[1];
      if (typeof cmd !== 'string') return false;
      if (!QUIET.test(cmd) && cmd !== 'setActionHints') {
        st.recent.push({ cmd, arg: short(stripHex(arg, 0)), at: Date.now() });
        if (st.recent.length > 40) st.recent.shift();
      }
      const changed = applyCommand(st, cmd, arg);
      if (changed) st.updatedAt = Date.now();
      return changed || !QUIET.test(cmd);
    }
    if (kind === 2 && Array.isArray(payload)) {
      const res = payload[1];
      if (res && typeof res === 'object' && 'playerId' in res) {
        st.mySeat = res.playerId;
        if (typeof res.playerCount === 'number') st.playerCount = res.playerCount;
        st.updatedAt = Date.now();
        return true;
      }
    }
    return false;
  }

  function snapshot(st) {
    return JSON.parse(JSON.stringify(st));
  }

  const api = { decode, b64, createState, feed, applyCommand, snapshot, okeyFrom, COLORS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.__okeyCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
