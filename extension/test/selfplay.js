// Kendi kendine oynatma: dört bot, öneri motoruyla 101 Okey oynar; her hamlede motorun
// önerilerinde tutarsızlık arar (işlek önerme, perdeki taşı attırma, ıstaka dizilimiyle
// çelişme, açabilecekken açamama, motorla gerçek kuralların çelişmesi...).
//
// Çalıştır: node extension/test/selfplay.js [el sayısı] [tohum]
// Bulunan her sorunun bir örneği (o anki el + masa) ayrıntılı yazdırılır.
'use strict';
const E = require('../panel/engine.js');

const GAMES = +process.argv[2] || 200;
const SEED0 = +process.argv[3] || 1;
const VERBOSE = process.env.VERBOSE === '1';

// ---------- Rastgele (tohumlu) ----------
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- Kurallar: per doğrulama ----------
const CN = ['S', 'K', 'M', 'Y'];
const nm = t => (t.joker ? 'J' : CN[t.color] + t.num);
// Taş dizisini (verilen sırayla) seri ya da grup olarak doğrula. Döner: { type, pts, values } | null
function validSet(tiles) {
  if (tiles.length < 3) return null;
  const real = tiles.filter(t => !t.joker);
  if (!real.length) return null;
  if (real.length === 1) { // belirsiz: grup ve seri yorumlarından düşük puanlı olanı (motorla aynı)
    const g = groupOf(tiles, real), r = runOf(tiles, real);
    if (g && r) return g.pts <= r.pts ? g : r;
    return g || r;
  }
  return groupOf(tiles, real) || runOf(tiles, real);
}
function groupOf(tiles, real) {
  if (tiles.length <= 4 && real.every(t => t.num === real[0].num) && new Set(real.map(t => t.color)).size === real.length) {
    return { type: 'group', pts: real[0].num * tiles.length, values: tiles.map(t => (t.joker ? { color: null, num: real[0].num, joker: true } : t)) };
  }
  return null;
}
function runOf(tiles, real) { // seri (artan sırada)
  if (!real.every(t => t.color === real[0].color)) return null;
  const i0 = tiles.findIndex(t => !t.joker);
  const start = tiles[i0].num - i0;
  if (start < 1 || start + tiles.length - 1 > 13) return null;
  for (let i = 0; i < tiles.length; i++) if (!tiles[i].joker && tiles[i].num !== start + i) return null;
  let pts = 0;
  const values = tiles.map((t, i) => { pts += start + i; return t.joker ? { color: real[0].color, num: start + i, joker: true } : t; });
  return { type: 'run', pts, values };
}
const validPair = ts => ts.length === 2 && (ts[0].joker || ts[1].joker || (ts[0].color === ts[1].color && ts[0].num === ts[1].num));

// Gerçek kurala göre bu taş masadaki bir pere işlenebilir mi (motorla karşılaştırmak için)
function realFit(tile, tableSets) {
  // Masadaki perin türü ve okeylerin değeri açılınca sabitlenir (oyunda da öyle)
  for (const s of tableSets) {
    if (s.pair) continue;
    const vals = s.values;
    if (s.type === 'group') {
      const num = vals.find(v => v.num != null).num;
      if (tile.num !== num) continue;
      const realColors = s.tiles.filter(t => !t.joker).map(t => t.color);
      if (realColors.includes(tile.color)) continue;
      if (s.tiles.length < 4) return { set: s, how: 'end' };
      const i = s.tiles.findIndex(t => t.joker);
      if (i >= 0) return { set: s, how: 'joker', i };
    } else {
      const color = vals.find(v => v.color != null).color;
      if (tile.color !== color) continue;
      const lo = vals[0].num, hi = vals[vals.length - 1].num;
      if (tile.num === lo - 1 && lo > 1) return { set: s, how: 'start' };
      if (tile.num === hi + 1 && hi < 13) return { set: s, how: 'end' };
      const i = tile.num - lo;
      if (i >= 0 && i < s.tiles.length && s.tiles[i].joker) return { set: s, how: 'joker', i };
    }
  }
  return null;
}

// ---------- Oyun ----------
function newGame(seed) {
  const R = rng(seed);
  let id = 0;
  const all = [];
  for (let c = 0; c < 4; c++) for (let n = 1; n <= 13; n++) for (let k = 0; k < 2; k++) all.push({ id: ++id, joker: false, color: c, num: n });
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const indicator = all.pop();
  const okey = { color: indicator.color, num: indicator.num === 13 ? 1 : indicator.num + 1 };
  // gerçek okeyler (okeyin değerindeki iki taş) joker olur; iki sahte okey okeyin değerinde düz taş
  for (const t of all) if (t.color === okey.color && t.num === okey.num) { t.joker = true; t.color = null; t.num = null; }
  // gösterge de okeyin değerindeyse (olmaz) atla; sahte okeyler
  all.push({ id: ++id, joker: false, color: okey.color, num: okey.num }, { id: ++id, joker: false, color: okey.color, num: okey.num });
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const hands = [[], [], [], []];
  for (let p = 0; p < 4; p++) for (let i = 0; i < (p === 0 ? 22 : 21); i++) hands[p].push(all.pop());
  return {
    R, seed, okey, indicator, stack: all, hands, piles: { 0: [], 1: [], 2: [], 3: [] }, takenBy: { 0: [], 1: [], 2: [], 3: [] },
    tableSets: [], setId: 0, openStates: { 0: 'not-opened', 1: 'not-opened', 2: 'not-opened', 3: 'not-opened' },
    laid: { 0: 0, 1: 0, 2: 0, 3: 0 }, cur: 0, phase: 'DISCARD', lastDiscard: null, turn: 0, over: false, winner: null
  };
}
function view(g, seat) {
  return {
    hand: g.hands[seat].slice(), okey: g.okey, indicator: g.indicator, mySeat: seat, myPrev: (seat + 3) % 4,
    turnOrder: [0, 1, 2, 3], playerCount: 4, currentPlayer: g.cur, phase: g.phase, stackSize: g.stack.length,
    piles: g.piles, takenBy: g.takenBy, lastDiscard: g.lastDiscard,
    tableSets: g.tableSets.map(s => ({ id: s.id, creator: s.creator, tiles: s.tiles, values: s.values, state: 'existing' })),
    tableTiles: [].concat(...g.tableSets.map(s => s.tiles)), openStates: g.openStates,
    openAmount: { normalScore: 101, sameScore: 5 }, laid: g.laid, laidFromStart: true, actionHints: {}, names: {}
  };
}

// ---------- Sorun kaydı ----------
const issues = new Map(); // tür -> { count, example }
let checks = 0;
function issue(kind, g, seat, detail, extra) {
  const it = issues.get(kind) || { count: 0, example: null };
  it.count++;
  if (!it.example) {
    it.example = {
      seed: g.seed, turn: g.turn, seat, detail,
      hand: g.hands[seat].map(nm).join(' '), okey: CN[g.okey.color] + g.okey.num,
      table: g.tableSets.map(s => s.tiles.map(nm).join('')).join(' '), opened: g.openStates[seat], stack: g.stack.length,
      ...(extra || {})
    };
  }
  issues.set(kind, it);
}

// ---------- Hamleler ----------
function removeIds(hand, ids) {
  const set = new Set(ids);
  const out = [];
  for (const t of hand) if (set.has(t.id)) out.push(t);
  for (let i = hand.length - 1; i >= 0; i--) if (set.has(hand[i].id)) hand.splice(i, 1);
  return out;
}
const setsToLay = (st, a) => E.layPlan(st, a); // panelin "Aç" butonuyla aynı seçim
function putSets(g, seat, groups, kind) {
  const hand = g.hands[seat];
  const byId = new Map(hand.map(t => [t.id, t]));
  const tilesets = groups.map(gr => gr.map(id => byId.get(id)));
  // doğrula
  let pts = 0;
  for (const ts of tilesets) {
    if (ts.some(t => !t)) return { ok: false, why: 'taş elde yok' };
    if (kind === 'cift') { if (!validPair(ts)) return { ok: false, why: 'geçersiz çift ' + ts.map(nm).join('') }; continue; }
    const v = validSet(ts);
    if (!v) return { ok: false, why: 'geçersiz per ' + ts.map(nm).join('') };
    pts += v.pts;
  }
  return { ok: true, pts, tilesets };
}
function applySets(g, seat, tilesets, kind) {
  for (const ts of tilesets) {
    removeIds(g.hands[seat], ts.map(t => t.id));
    const v = kind === 'cift' ? { values: ts.map(t => (t.joker ? { joker: true, color: (ts.find(x => !x.joker) || {}).color, num: (ts.find(x => !x.joker) || {}).num } : t)) } : validSet(ts);
    g.tableSets.push({ id: ++g.setId, creator: seat, tiles: ts.slice(), values: v.values, type: v.type, pair: kind === 'cift' });
    g.laid[seat] += ts.length;
  }
}

// İşle: açmış oyuncu gerçek kurala göre işlenebilen taşları koyar (okey hariç, en az 1 taş kalsın)
function workTiles(g, seat, keep, first) {
  let n = 0;
  for (let guard = 0; guard < 30; guard++) {
    const hand = g.hands[seat];
    if (hand.length <= 1) break;
    let did = false;
    const ord = hand.filter(t => (first || []).includes(t.id)).concat(hand.filter(t => !(first || []).includes(t.id)));
    for (const t of ord) {
      if (t.joker || t.id === keep) continue;
      const f = realFit(t, g.tableSets);
      if (!f) continue;
      removeIds(hand, [t.id]);
      const s = f.set;
      if (f.how === 'end') { s.tiles.push(t); s.values.push(t); }
      else if (f.how === 'start') { s.tiles.unshift(t); s.values.unshift(t); }
      else { const j = s.tiles[f.i]; s.tiles[f.i] = t; s.values[f.i] = t; hand.push(j); }
      g.laid[seat]++;
      n++; did = true;
      break;
    }
    if (!did) break;
  }
  return n;
}

function turnTake(g) {
  const seat = g.cur;
  const st = view(g, seat);
  let a;
  try { a = E.advise(st); } catch (e) { issue('advise hata (TAKE)', g, seat, e.stack.split('\n').slice(0, 3).join(' | ')); }
  const prev = (seat + 3) % 4;
  const pile = g.piles[prev];
  const top = pile[pile.length - 1];
  let took = null;
  if (a && a.take && a.take.take && top && g.lastDiscard && g.lastDiscard.player === prev) {
    if (a.take.tile.id !== top.id) issue('yerden alma: yanlış taş', g, seat, 'önerilen ' + nm(a.take.tile) + ', yerdeki ' + nm(top));
    pile.pop();
    g.takenBy[seat].push(top);
    g.hands[seat].push(top);
    took = { tile: top, why: a.take.why };
  } else if (a && a.take && a.take.take && !(top && g.lastDiscard && g.lastDiscard.player === prev)) {
    issue('yerden alma: alınamayacak taşı önerdi', g, seat, nm(a.take.tile));
  }
  if (!took) {
    if (!g.stack.length) { g.over = true; return; }
    g.hands[seat].push(g.stack.pop());
  }
  g.lastDiscard = null;
  g.phase = 'DISCARD';
  g.took = took;
}

function turnDiscard(g) {
  const seat = g.cur;
  let st = view(g, seat);
  g.before = { hand: g.hands[seat].map(nm).join(' '), table: g.tableSets.map(s => s.tiles.map(nm).join('')).join(' '), opened: g.openStates[seat] };
  let a;
  const t0 = Date.now();
  try { a = E.advise(st); } catch (e) { issue('advise hata (DISCARD)', g, seat, e.stack.split('\n').slice(0, 3).join(' | ')); return endTurnRandom(g); }
  const dt = Date.now() - t0;
  if (dt > 400) issue('yavaş advise (>400 ms)', g, seat, dt + ' ms');

  // 1) Aç / yeni per aç
  const opened = g.openStates[seat] !== 'not-opened';
  const seriOk = a.mode !== 'cift' && a.current.pts >= a.target;
  const pairsOk = a.mode !== 'seri' && a.current.pairs >= a.pairTarget;
  if (!opened && (seriOk || pairsOk)) {
    const { kind, groups } = setsToLay(st, a);
    const r = putSets(g, seat, groups, kind);
    if (!r.ok) issue('Aç: geçersiz per', g, seat, r.why, { groups: groups.map(gr => gr.map(id => nm(g.hands[seat].find(t => t.id === id) || { joker: true })).join('')) });
    else if (kind === 'seri' && r.pts < 101) issue('Aç: 101 altı', g, seat, 'açılan ' + r.pts + ' puan, panel ' + a.current.pts + ' diyor', { groups: r.tilesets.map(ts => ts.map(nm).join('')).join(' ') });
    else if (kind === 'cift' && groups.length < 5) issue('Aç: 5 çiftten az', g, seat, groups.length + ' çift, panel ' + a.current.pairs + ' diyor', { groups: r.tilesets.map(ts => ts.map(nm).join('')).join(' ') });
    else if (g.hands[seat].length - [].concat(...groups).length < 1) issue('Aç: elde taş kalmıyor', g, seat, '');
    else {
      applySets(g, seat, r.tilesets, kind);
      g.openStates[seat] = kind === 'cift' ? 'pairs' : 'normal';
      stats.opens++; if (kind === 'cift') stats.pairOpens++;
    }
  } else if (opened) {
    const { kind, groups } = setsToLay(st, a);
    if (groups.length) {
      const r = putSets(g, seat, groups, kind);
      if (!r.ok) issue('Açtıktan sonra: geçersiz yeni per', g, seat, r.why);
      else if (g.hands[seat].length - [].concat(...groups).length >= 1) applySets(g, seat, r.tilesets, kind);
    }
  }
  if (g.openStates[seat] !== 'not-opened') workTiles(g, seat, a.discards && a.discards[0] && (!a.discards[0].danger || a.discards[0].finishLast) ? a.discards[0].tile.id : null, g.took ? [g.took.tile.id] : []);

  // Yerden aldıysa kullanmış olmalı (101 kuralı)
  if (g.took && g.hands[seat].some(t => t.id === g.took.tile.id)) {
    issue('yerden aldı ama kullanamadı', g, seat, nm(g.took.tile) + ' — sebep: ' + g.took.why, { before: g.before });
  }

  // 2) Atılacak taş + kontroller
  st = view(g, seat);
  try { a = E.advise(st); } catch (e) { issue('advise hata (atma)', g, seat, e.stack.split('\n').slice(0, 3).join(' | ')); return endTurnRandom(g); }
  checks++;
  const hand = g.hands[seat];
  if (!a.discards || !a.discards.length) {
    if (hand.length === 1 && hand[0].joker) { return finishWith(g, seat, hand[0]); }
    issue('öneri yok', g, seat, 'el: ' + hand.length + ' taş');
    return endTurnRandom(g);
  }
  const best = a.discards[0];
  const isOpened = g.openStates[seat] !== 'not-opened';
  // motorun işlek tespiti gerçek kuralla aynı mı
  for (const t of hand) {
    if (t.joker) continue;
    const real = realFit(t, g.tableSets);
    const eng = E.fitsTableInfo(E.K(t.color, t.num), view(g, seat).tableSets);
    if (real && !eng) issue('işlek kaçırıldı (motor görmüyor)', g, seat, nm(t) + ' → ' + real.set.tiles.map(nm).join('') + ' (' + real.how + ')');
    if (!real && eng) issue('yanlış işlek (motor var sanıyor)', g, seat, nm(t) + ' → ' + eng.set.tiles.map(nm).join('') + ' (' + eng.how + ')');
  }
  // işlek önerme
  if (realFit(best.tile, g.tableSets)) {
    const alt = hand.some(t => !t.joker && !realFit(t, g.tableSets));
    if (alt && !best.finishLast) issue('işlek taş önerdi (başka seçenek varken)', g, seat, nm(best.tile));
  }
  // ıstaka dizilimiyle tutarlılık (açmadan önce)
  let lay = null;
  try { lay = E.rackLayout(st, a); } catch (e) { issue('rackLayout hata', g, seat, e.message); }
  if (lay) {
    const ids = new Set([].concat(...lay.groups, lay.rest));
    if (ids.size !== hand.length) issue('rackLayout taş kaybetti', g, seat, ids.size + ' / ' + hand.length);
    const kindOf = id => { const i = lay.groups.findIndex(gr => gr.includes(id)); return i < 0 ? 'boş' : lay.kinds[i]; };
    const k = kindOf(best.tile.id);
    const restOk = lay.rest.filter(id => { const t = hand.find(x => x.id === id); return t && !t.joker && !realFit(t, g.tableSets); });
    if (!isOpened && !a.lastTurn && k !== 'boş' && restOk.length) {
      issue('boş taş varken ' + k + ' taşı önerdi', g, seat, nm(best.tile) + ' (' + k + '), boşta: ' + restOk.map(id => nm(hand.find(x => x.id === id))).join(' '), { reason: a.reason });
    }
    if (best.useless && /İşine yaramıyor/.test(a.reason || '') && !a.lastTurn && k !== 'boş' && k !== 'okey') issue('"işine yaramıyor" dedi ama ıstakada ' + k, g, seat, nm(best.tile), { reason: a.reason });
  }
  // gerekçe ile kendi bayrakları
  if (/İşine yaramıyor/.test(a.reason || '') && !best.useless) issue('gerekçe "işine yaramıyor" ama taş boş değil', g, seat, nm(best.tile), { reason: a.reason });

  const tile = hand.find(t => t.id === best.tile.id);
  if (!tile) { issue('önerilen taş elde yok', g, seat, nm(best.tile)); return endTurnRandom(g); }
  if (realFit(tile, g.tableSets)) stats.islekDiscards++;
  doDiscard(g, seat, tile);
}

function doDiscard(g, seat, tile) {
  removeIds(g.hands[seat], [tile.id]);
  g.piles[seat].push(tile);
  g.lastDiscard = { player: seat, tile };
  if (!g.hands[seat].length) { g.over = true; g.winner = seat; return; }
  g.cur = (seat + 1) % 4;
  g.phase = 'TAKE';
  g.took = null;
  g.turn++;
}
function finishWith(g, seat, tile) { doDiscard(g, seat, tile); }
function endTurnRandom(g) {
  const hand = g.hands[g.cur];
  const t = hand.find(x => !x.joker) || hand[0];
  doDiscard(g, g.cur, t);
}

const stats = { games: 0, finished: 0, opens: 0, pairOpens: 0, islekDiscards: 0, turns: 0 };
const T0 = Date.now();
for (let gi = 0; gi < GAMES; gi++) {
  const g = newGame(SEED0 + gi);
  stats.games++;
  for (let guard = 0; guard < 400 && !g.over; guard++) {
    if (g.phase === 'TAKE') turnTake(g);
    if (g.over) break;
    turnDiscard(g);
    stats.turns++;
  }
  if (g.winner != null) stats.finished++;
  if (VERBOSE) console.log('el', gi, 'bitti:', g.winner, 'tur', g.turn);
}
console.log(`\n${stats.games} el, ${stats.turns} hamle, ${checks} kontrol, ${((Date.now() - T0) / 1000).toFixed(1)} sn`);
console.log(`biten el: ${stats.finished}, açılış: ${stats.opens} (çift: ${stats.pairOpens}), işlek atılan: ${stats.islekDiscards}`);
if (!issues.size) console.log('Sorun bulunamadı.');
for (const [kind, it] of [...issues].sort((a, b) => b[1].count - a[1].count)) {
  console.log(`\n■ ${kind} — ${it.count} kez`);
  console.log('  ' + JSON.stringify(it.example));
}
process.exitCode = issues.size ? 1 : 0;
