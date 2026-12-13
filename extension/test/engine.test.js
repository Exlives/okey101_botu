// Öneri motoru testi. Çalıştır: node extension/test/engine.test.js
const assert = require('assert');
const E = require('../panel/engine.js');

// Renk harfleri: S siyah, K kırmızı, M mavi, Y sarı.
// "J" = gerçek okey (sunucuda joker işaretli), "F" = sahte okey (okeyin değerinde düz taş; okey sarı 6 varsayımı)
const OKEY = { color: 3, num: 6 };
let id = 0;
const T = s => s.split(' ').map(x => {
  if (x === 'J') return { id: ++id, joker: true, color: null, num: null };
  if (x === 'F') return { id: ++id, joker: false, color: 3, num: 6 };
  return { id: ++id, joker: false, color: 'SKMY'.indexOf(x[0]), num: +x.slice(1) };
});
const melds = s => { const n = E.normalize(T(s), OKEY); return E.bestMelds(n.counts, n.wild); };
const state = (hand, extra) => Object.assign({
  hand: T(hand), okey: OKEY, indicator: { id: 999, joker: false, color: 3, num: 5 },
  mySeat: 0, turnOrder: [0, 1, 2, 3], currentPlayer: 0, phase: 'DISCARD', stackSize: 30,
  piles: {}, takenBy: {}, tableTiles: [], openStates: {}, openAmount: { normalScore: 101, sameScore: 5 }
}, extra || {});

let ok = 0;
const t = (name, fn) => { fn(); ok++; console.log('  ✓ ' + name); };

t('seri ve grup puanı', () => {
  assert.strictEqual(melds('K10 K11 K12 K13').pts, 46);
  assert.strictEqual(melds('S13 M13 Y13').pts, 39);
  assert.strictEqual(melds('K10 K11 K12 K13 S13 M13 Y13').pts, 46 + 39);
});
t('okey boşluğu doldurur', () => {
  assert.strictEqual(melds('K5 K7 J').pts, 18);
  assert.strictEqual(melds('K12 K13 J').pts, 11 + 12 + 13); // altına eklenir
});
t('sahte okey okeyin değerinde düz taştır, joker değildir', () => {
  assert.strictEqual(melds('Y4 Y5 F').pts, 15);
  assert.strictEqual(melds('K5 K7 F').pts, 0);
});
t('canlı ekran görüntüsündeki el: oyun 83/101 diyor', () => {
  // 2026-12-05 ekran görüntüsü: gösterge mavi 9 → okey mavi 10; elde 1 okey (joker)
  const hand = 'K1 M1 S12 Y12 J S1 M13 K11 M5 K10 K8 Y13 M4 Y5 Y7 Y6 K10 M6 Y8 S11 S11';
  const n = E.normalize(T(hand));
  const r = E.bestMelds(n.counts, n.wild);
  assert.ok(r.pts >= 83, 'en az 83 beklenirdi, bulunan: ' + r.pts);
});
t('1 sadece başta: 12-13-1 seri sayılmaz', () => {
  assert.strictEqual(melds('K12 K13 K1').pts, 0);
  assert.strictEqual(melds('K1 K2 K3').pts, 6);
});
t('işe yaramayan taş atılır', () => {
  const r = E.advise(state('K10 K11 K12 S13 M13 Y13 M2 M3 M4 S7 S8 S9 Y9 Y10 Y11 K1 S5 K8 M11 Y2 S1 K3'));
  const top = r.discards[0].tile;
  assert.ok([1, 2, 3].includes(top.num) || top.num === 5, 'zayıf/küçük bir taş beklenirdi, gelen: ' + JSON.stringify(top));
});
t('okey asla önerilmez', () => {
  const r = E.advise(state('J K1 S2 M3 Y4 K6 S8 M10 Y12 K13 S11 M9 Y7 K5 S3 M1 Y2 K9 S10 M12 Y11 K4'));
  assert.ok(r.discards.every(d => !d.tile.joker));
});
t('yerden alarak 101 açılabiliyorsa söyler', () => {
  const hand = 'K10 K11 K12 K13 S13 M13 Y13 M9 M10 M11 S11 S12 Y1 Y3 K2 S4 M5 K7 Y8 S6 M2';
  const r = E.advise(state(hand, { mySeat: 1, currentPlayer: 1, phase: 'TAKE', piles: { 0: [{ id: 500, joker: false, color: 1, num: 9 }] } }));
  // K9 eklenince K9-13 = 55, 13'ler grubu artık 3 renk (S M Y) = 39, M9-11 = 30 → 124
  assert.strictEqual(r.take.take, true, r.take.why);
});
t('3+ çiftte seri ve çifti birlikte tartar (karma)', () => {
  const r = E.advise(state('K3 K3 S7 S7 M9 M9 Y11 Y11 K13 S1 M2 Y4 K6 S8 M10 Y12 K5 S2 M4 Y8 K11 S9'));
  assert.strictEqual(r.mode, 'karma');
});
t('4 çift varken seri taşlarını ve çiftleri attırmaz, boştaki taşı attırır', () => {
  // 4 çift + iki seri (M4-5-6, Y1-2-3) + iki boş taş (K8, S12)
  const r = E.advise(state('K3 K3 S7 S7 M9 M9 Y11 Y11 M4 M5 M6 Y1 Y2 Y3 K8 S12'));
  const top = r.discards[0].tile;
  const name = 'SKMY'[top.color] + top.num;
  assert.ok(['K8', 'S12'].includes(name), 'boştaki taş beklenirdi, önerilen: ' + name);
  assert.ok(r.discards[0].useless);
  const names = r.uselessTiles.map(t => 'SKMY'[t.color] + t.num).sort();
  assert.deepStrictEqual(names, ['K8', 'S12']);
});
t('boş taş yoksa seri taşı yerine çift olmayan en zayıfı seçer, çifti bozmaz', () => {
  const r = E.advise(state('K3 K3 S7 S7 M9 M9 Y11 Y11 M4 M5 M6 Y1 Y2 Y3'));
  const top = r.discards[0].tile;
  const isPair = ['K3', 'S7', 'M9', 'Y11'].includes('SKMY'[top.color] + top.num);
  assert.ok(!isPair, 'çift bozulmamalı');
});
t('masadaki pere işlenen taş tehlikeli işaretlenir', () => {
  const sets = [{ tiles: [{ id: 1, joker: false, color: 2, num: 4 }, { id: 2, joker: false, color: 2, num: 5 }, { id: 3, joker: false, color: 2, num: 6 }] }];
  assert.strictEqual(E.fitsTable(E.K(2, 7), sets), true);
  assert.strictEqual(E.fitsTable(E.K(2, 3), sets), true);
  assert.strictEqual(E.fitsTable(E.K(1, 7), sets), false);
});
t('işlek: seri başı/sonu, grup, okeyin yerine', () => {
  const tl = (c, n) => ({ id: ++id, joker: false, color: c, num: n });
  const jk = () => ({ id: ++id, joker: true });
  const run = { tiles: [tl(2, 4), jk(), tl(2, 6)] };        // mavi 4-(okey)-6
  const grp = { tiles: [tl(0, 9), tl(1, 9), tl(3, 9)] };    // 9'lar: siyah kırmızı sarı
  const full = { tiles: [tl(0, 5), tl(1, 5), jk(), tl(3, 5)] }; // 4'lü grup, okeyli
  assert.strictEqual(E.fitsTableInfo(E.K(2, 3), [run]).how, 'serinin başına');
  assert.strictEqual(E.fitsTableInfo(E.K(2, 7), [run]).how, 'serinin sonuna');
  assert.strictEqual(E.fitsTableInfo(E.K(2, 5), [run]).how, 'okeyin yerine');
  assert.strictEqual(E.fitsTableInfo(E.K(2, 9), [grp]).how, 'gruba');
  assert.strictEqual(E.fitsTableInfo(E.K(0, 9), [grp]), null);          // aynı renk var
  assert.strictEqual(E.fitsTableInfo(E.K(2, 5), [full]).how, 'okeyin yerine');
  assert.strictEqual(E.fitsTableInfo(E.K(1, 12), [run, grp]), null);
});
t('işlek taş önerilmez', () => {
  const sets = [{ tiles: [{ id: 801, joker: false, color: 0, num: 10 }, { id: 802, joker: false, color: 0, num: 11 }, { id: 803, joker: false, color: 0, num: 12 }] }];
  const r = E.advise(state('K1 K2 K3 M7 M8 M9 Y4 Y5 Y6 S2 S3 S4 K10 K11 K12 M1 M12 Y9 Y10 S9 S13 K6', { tableSets: sets, tableTiles: sets[0].tiles }));
  assert.ok(r.discards.every(d => !(d.tile.color === 0 && d.tile.num === 13)), 'siyah 13 işlek, önerilmemeli');
  assert.ok(r.dangerCount >= 1);
});
t('rakip okuma: sonraki oyuncu yerden topluyorsa risk artar', () => {
  const base = state('K7 S1', { mySeat: 0, turnOrder: [0, 1, 2, 3] });
  const live = new Array(52).fill(2);
  const r0 = E.opponentRisk(E.K(1, 7), base, live);
  const r1 = E.opponentRisk(E.K(1, 7), Object.assign({}, base, { takenBy: { 1: [{ id: 1, joker: false, color: 1, num: 8 }] } }), live);
  const r2 = E.opponentRisk(E.K(1, 7), Object.assign({}, base, { piles: { 1: [{ id: 2, joker: false, color: 1, num: 7 }] } }), live);
  const r3 = E.opponentRisk(E.K(1, 7), Object.assign({}, base, { openStates: { 1: 'opened' } }), live);
  assert.ok(r1.risk > r0.risk && r1.reasons.some(x => x.includes('topluyor')));
  assert.ok(r2.risk < r0.risk && r2.reasons.includes('Aynı taşı kendisi attı'));
  assert.ok(r3.risk > r0.risk);
});
t('ölü taş (komşuları oyundan çıkmış) düşük riskli', () => {
  const live = new Array(52).fill(0);
  const r = E.opponentRisk(E.K(2, 6), state('M6'), live);
  assert.strictEqual(r.level, 'düşük');
});
t('son el: sıra gelmeyecek ve açamıyorsam sonraki oyuncunun işine yarayan taşı attırır', () => {
  const hand = 'K1 K2 K3 M7 M8 Y4 S2 S4 K10 K11 K12 M1 M12 Y9 Y10 S9 S13 K5 Y2 M3 S7 J'; // 69 puan, açamaz
  // Sonraki oyuncu (koltuk 1) yerden kırmızı 12 aldı → kırmızı 10-11-12 civarını topluyor
  const extra = { stackSize: 3, takenBy: { 1: [{ id: 700, joker: false, color: 1, num: 12 }] } };
  const normal = E.advise(state(hand, { takenBy: extra.takenBy }));
  const last = E.advise(state(hand, extra));
  assert.ok(!normal.lastTurn && last.lastTurn);
  const top = last.discards[0];
  assert.ok(!top.tile.joker && !top.danger);
  assert.ok(top.opp.risk >= Math.max(...last.discards.map(d => d.opp.risk)) - 1e-9, 'en yararlı taş önde olmalı');
  assert.ok(top.tile.color === 1 || top.tile.num === 12, 'kırmızı 12 çevresinden bir taş beklenirdi: ' + JSON.stringify(top.tile));
  assert.ok(last.reason.startsWith('Son el'));
});
t('son el: işlek taş yine önerilmez', () => {
  const sets = [{ tiles: [{ id: 801, joker: false, color: 0, num: 10 }, { id: 802, joker: false, color: 0, num: 11 }, { id: 803, joker: false, color: 0, num: 12 }] }];
  const r = E.advise(state('K1 K2 K3 M7 M8 Y4 S2 S4 K10 K11 K12 M1 M12 Y9 Y10 S9 S13 K5 Y2 M3 S7 K6',
    { stackSize: 2, tableSets: sets, tableTiles: sets[0].tiles, openStates: { 1: 'opened' } }));
  assert.ok(r.lastTurn);
  assert.ok(!r.discards[0].danger && !(r.discards[0].tile.color === 0 && r.discards[0].tile.num === 13));
});
t('son el: ortada yeterince taş varsa ya da açabiliyorsam devreye girmez', () => {
  const hand = 'K1 K2 K3 M7 M8 Y4 S2 S4 K10 K11 K12 M1 M12 Y9 Y10 S9 S13 K5 Y2 M3 S7 J';
  assert.ok(!E.advise(state(hand, { stackSize: 4 })).lastTurn);
  // sıra bende değil: koltuk 2 çekecek, sonra 3, sonra ben → 6 - 2 - 1 = 3 kalır
  const pre = E.advise(state(hand, { stackSize: 6, currentPlayer: 2, phase: 'TAKE' }));
  assert.strictEqual(pre.stackAfterMe, 3);
  const rich = 'K10 K11 K12 K13 S13 M13 Y13 M9 M10 M11 Y11 Y12 J S7 S8 S9 K1 Y2 M4 S5 K6 Y3';
  assert.ok(!E.advise(state(rich, { stackSize: 2 })).lastTurn, '101 üstü elle açabilir, son el modu olmamalı');
});
t('çift perler listelenir, okeyle yapılan çift ayrıca sayılır', () => {
  const r = E.advise(state('K5 K5 M9 M9 S13 S13 Y2 K1 S3 M7 Y10 K12 S6 M2 Y8 K9 S11 M4 Y12 S1 K3 J'));
  assert.deepStrictEqual(r.current.pairList.slice().sort((a, b) => a - b), [E.K(0, 13), E.K(1, 5), E.K(2, 9)].sort((a, b) => a - b));
  assert.strictEqual(r.current.pairWild, 1);
  assert.strictEqual(r.current.pairs, 4);
});
t('açtıktan sonra: sunucu "işlenebilir" dediği taş işlek sayılır, önerilmez', () => {
  const hand = T('K1 K2 K3 M7 M8 Y4 S2 S4 K10 K11 K12 M1 M12 Y9 Y10 S9 S13 K5 Y2 M3 S7');
  const s13 = hand.find(x => x.color === 0 && x.num === 13);
  const base = state('K1', { hand, openStates: { 0: 'normal' } });
  const before = E.advise(base);
  const r = E.advise(Object.assign({}, base, { actionHints: { [s13.id]: [{ how: 'perin sonuna', set: 7 }] } }));
  assert.ok(r.dangerTiles.some(d => d.tile.id === s13.id));
  assert.ok(r.discards[0].tile.id !== s13.id);
  assert.ok(r.layable.some(d => d.tile.id === s13.id));
  assert.ok(before.dangerCount === 0 || before.dangerCount == null);
});
t('işlek: ters sıralı seri ve tek taş + iki okeyli seri', () => {
  const tl = (c, n) => ({ id: 0, joker: false, color: c, num: n });
  const J = { id: 0, joker: true, color: null, num: null };
  const desc = [{ tiles: [tl(1, 11), J, tl(1, 9)] }];           // kırmızı 11-10-9 (okey 10)
  assert.ok(E.fitsTable(E.K(1, 12), desc) && E.fitsTable(E.K(1, 8), desc));
  assert.ok(!E.fitsTable(E.K(1, 13), desc));
  const one = [{ tiles: [tl(2, 5), J, J] }];                      // mavi 5-6-7
  assert.ok(E.fitsTable(E.K(2, 8), one), 'mavi 8 seriye işlenir');
});
t('ıstaka düzeni: perler, yarım perler gruplanır; her taş bir kez, boştakiler ayrı', () => {
  const hand = T('M9 M10 M11 S3 S4 S5 S6 K13 M13 Y13 Y8 Y8 S10 S12 S12 K5 K6 M2 Y7 K11 J');
  const st = state('K1', { hand, currentPlayer: 1, phase: 'TAKE' });
  const L = E.rackLayout(st);
  const all = L.groups.flat().concat(L.rest);
  assert.strictEqual(all.length, hand.length);
  assert.strictEqual(new Set(all).size, hand.length, 'bir taş iki kez kullanılmamalı');
  const ids = s2 => s2.split(' ').map(x => hand.find(t => !t.joker && 'SKMY'[t.color] + t.num === x).id);
  const has = g => L.groups.some(x => x.length === g.length && g.every(id => x.includes(id)));
  assert.ok(has(ids('S3 S4 S5 S6')) || L.groups.some(x => ids('S3 S4 S5 S6').every(id => x.includes(id))));
  assert.ok(L.kinds.includes('seri'));
  assert.ok(L.groups.some(g => g.includes(hand.find(t => t.joker).id)), 'okey bir gruba girmeli');
});
t('ıstaka düzeni: çift modunda çiftler önce', () => {
  const st = state('K5 K5 M9 M9 S13 S13 Y2 Y2 K1 S3 M7 Y10 K12 S6 M2 Y8 K9 S11 M4 Y12 S1', { openStates: { 0: 'same' } });
  const L = E.rackLayout(st);
  assert.strictEqual(L.kinds[0], 'cift');
  assert.ok(L.kinds.filter(k => k === 'cift').length >= 4);
});
t('çift açtıysam: yerden seri taşı değil, çift yapan taşı önerir', () => {
  // Elde K5 K6 K7 serisi var; K8 seriye girer ama çift açtım → almamalı. M9 tek → M9 gelirse çift.
  const hand = 'K5 K6 K7 M9 S2 Y11 K1 S13 Y4 M12';
  const opts = (tile) => ({ mySeat: 1, currentPlayer: 1, phase: 'TAKE', openStates: { 1: 'same' }, piles: { 0: [tile] } });
  const seriTile = E.advise(state(hand, opts({ id: 500, joker: false, color: 1, num: 8 })));
  assert.strictEqual(seriTile.mode, 'cift');
  assert.strictEqual(seriTile.take.take, false, 'seri taşı alınmamalı: ' + seriTile.take.why);
  const pairTile = E.advise(state(hand, opts({ id: 501, joker: false, color: 2, num: 9 })));
  assert.strictEqual(pairTile.take.take, true);
  assert.ok(pairTile.take.why.includes('çift'));
  assert.strictEqual(pairTile.partialOdds.length, 0, 'çift modunda yarım seri per gösterilmez');
});
t('seri açtıysam: perine giren taşı önerir', () => {
  const r = E.advise(state('K5 K6 K7 M9 S2 Y11 K1 S13 Y4 M12', { mySeat: 1, currentPlayer: 1, phase: 'TAKE', openStates: { 1: 'normal' },
    piles: { 0: [{ id: 502, joker: false, color: 1, num: 8 }] } }));
  assert.strictEqual(r.take.take, true);
});
t('perdeki taşı attırmaz: seri ve çift perleri korunur', () => {
  // seri yolu: K10-11-12-13 ve S13 M13 Y13 perde; boştakiler M2 Y5 S8 ...
  const r = E.advise(state('K10 K11 K12 K13 S13 M13 Y13 M2 M3 M4 S7 S8 S9 Y9 Y10 Y11 K1 S5 K8 M11 Y2 S1'));
  assert.ok(!r.discards[0].inMeld, 'perdeki taş önerildi: ' + JSON.stringify(r.discards[0].tile));
  // karma: çiftler ve seriler birlikte korunur
  const k = E.advise(state('K5 K5 M9 M9 S13 S13 Y2 Y2 K10 K11 K12 S3 M7 Y10 S6 M1 Y8 K3 S11 M4 Y12 K7'));
  assert.ok(!k.discards[0].inMeld, 'karma: perdeki/çiftteki taş önerildi: ' + JSON.stringify(k.discards[0].tile));
  // çift açtıysam çift bozulmaz
  const c = E.advise(state('K5 K5 M9 M9 S13 S13 Y2 Y2 K10 K11 K12 S3 M7 Y10 S6 M1 Y8 K3 S11 M4 Y12 K7', { openStates: { 0: 'same' } }));
  assert.ok(!c.discards[0].breaksPair);
});
t('ıstaka düzeni: önce seri perler, sonra kalan çiftler', () => {
  // K10-11-12-13 seri + 11'ler grubu (79 puan, seri ağır basar); kalan çiftler S5 S5 ve M7 M7
  const hand = T('K10 K11 K12 K13 S5 S5 M7 M7 S11 M11 Y11 Y2 M1 K3 S13 M4 K8 S1 Y9 M12 Y6');
  const L = E.rackLayout(state('K1', { hand, currentPlayer: 1, phase: 'TAKE' }));
  const firstCift = L.kinds.indexOf('cift');
  assert.ok(L.kinds[0] === 'seri' && firstCift > L.kinds.lastIndexOf('seri'), 'seriler önce: ' + L.kinds.join(','));
  assert.strictEqual(L.kinds.filter(k => k === 'cift').length, 2, 'S5 S5, M7 M7 kalan çiftler');
  const all = L.groups.flat().concat(L.rest);
  assert.strictEqual(new Set(all).size, hand.length);
});
t('ıstaka düzeni: 5 çift varsa çiftler önce (okey eksik çifti tamamlar)', () => {
  const hand = T('K5 K5 M9 M9 S13 S13 Y2 Y2 K10 K11 K12 S3 M7 Y10 S6 M1 Y8 K3 S11 M4 J');
  const L = E.rackLayout(state('K1', { hand, currentPlayer: 1, phase: 'TAKE' }));
  assert.ok(L.kinds.slice(0, 5).every(k => k === 'cift'), 'ilk 5 grup çift olmalı: ' + L.kinds.join(','));
  const jid = hand.find(t => t.joker).id;
  assert.ok(L.groups.slice(0, 5).some(g => g.includes(jid)), 'okey 5. çifti tamamlamalı');
});
t('seri açtıktan sonra: gelme ihtimali olan yarım peri bozmaz, ihtimali yoksa attırır', () => {
  const hand = 'K11 K12 S3 M5 Y1';
  // ortada az taş var (6) ve K10, K13'ten birer tane gitti: ihtimal düşük ama var → yine de korunmalı
  const opened = { openStates: { 0: 'normal' }, stackSize: 6 };
  const oneGone = [{ id: 950, joker: false, color: 1, num: 10 }, { id: 951, joker: false, color: 1, num: 13 }];
  const live = E.advise(state(hand, Object.assign({}, opened, { piles: { 1: oneGone } })));
  const top = live.discards[0].tile;
  assert.ok(!(top.color === 1 && (top.num === 11 || top.num === 12)), 'canlı yarım per bozuldu: ' + JSON.stringify(top));
  // K10 ve K13'lerin hepsi oyundan çıktı → K11-K12 tamamlanamaz, atılabilir
  const gone = [[1, 10], [1, 10], [1, 13], [1, 13]].map(([c, n], i) => ({ id: 900 + i, joker: false, color: c, num: n }));
  const dead = E.advise(state(hand, Object.assign({}, opened, { piles: { 1: gone } })));
  const t2 = dead.discards[0].tile;
  assert.ok(t2.color === 1 && (t2.num === 11 || t2.num === 12), 'ölü yarım per atılmalıydı: ' + JSON.stringify(t2));
  assert.ok(dead.reason.includes('ihtimali yok'));
});
t('son el: ortada 2 ya da 1 taş kalınca sonraki oyuncunun işine YARAMAYACAK taşı attırır', () => {
  const hand = 'K1 K2 K3 M7 M8 Y4 S2 S4 K10 K11 K12 M1 M12 Y9 Y10 S9 S13 K5 Y2 M3 S7 J';
  const takenBy = { 1: [{ id: 700, joker: false, color: 1, num: 12 }] };
  for (const n of [2, 1]) {
    const r = E.advise(state(hand, { stackSize: n, takenBy }));
    assert.ok(r.lastTurn && r.lastMode === 'safe', 'safe modu bekleniyordu, ortada ' + n);
    const top = r.discards[0];
    assert.ok(!top.tile.joker && !top.danger);
    assert.ok(top.opp.risk <= Math.min(...r.discards.map(d => d.opp.risk)) + 1e-9, 'en az yarayan taş önde olmalı');
    assert.ok(r.reason.includes('yaramayacak'));
  }
  assert.strictEqual(E.advise(state(hand, { stackSize: 3, takenBy })).lastMode, 'feed');
});
t('son el: perdeki / çiftteki taş attırılmaz (rakip yerden alırsa sıra geri gelir)', () => {
  // M12 sonraki oyuncunun işine yarar ama K10 K11 K12 M12 S12 içinde; perler bozulmasın
  const hand = 'K1 K2 K3 K10 K11 K12 M12 S12 M5 M5 Y4 S2 Y9 S13 K5 Y2 M3 S7 Y11 K7 M9 J';
  const takenBy = { 1: [{ id: 700, joker: false, color: 1, num: 11 }, { id: 701, joker: false, color: 1, num: 13 }] };
  for (const n of [3, 2, 1]) {
    const r = E.advise(state(hand, { stackSize: n, takenBy }));
    assert.ok(r.lastTurn, 'son el modu bekleniyordu, ortada ' + n);
    assert.ok(!r.discards[0].inMeld && !r.discards[0].tile.joker, n + ': ' + JSON.stringify(r.discards[0].tile));
  }
});
t('son el: sıra bende değilken ya da taşı çekmeden önce söylenmez', () => {
  const hand = 'K1 K2 K3 M7 M8 Y4 S2 S4 K10 K11 K12 M1 M12 Y9 Y10 S9 S13 K5 Y2 M3 S7';
  // sıra karşıdakinde, bana gelince ortada 2 kalacak
  const pre = E.advise(state(hand, { stackSize: 5, currentPlayer: 2, phase: 'TAKE' }));
  assert.ok(!pre.lastTurn && pre.lastMode == null);
  // sıra bende ama henüz çekmedim
  const take = E.advise(state(hand, { stackSize: 3, phase: 'TAKE' }));
  assert.ok(!take.lastTurn);
  // çektim → şimdi söyler
  const drawn = E.advise(state(hand + ' J', { stackSize: 2 }));
  assert.ok(drawn.lastTurn && drawn.lastMode === 'safe');
});
t('ıstaka düzeni: çiftle açma ihtimali seriden yüksekse çiftler önce', () => {
  // 3 çift, seri sadece 33 puan → çift yolu daha yakın
  const st = state('K5 K5 M9 M9 S13 S13 Y2 K10 K11 K12 S3 M7 Y10 S6 M1 Y8 K3 S11 M4 Y12 K7', { currentPlayer: 1, phase: 'TAKE' });
  const a = E.advise(st);
  assert.ok(a.pairProgress > a.seriProgress && a.preferPairs);
  assert.strictEqual(E.rackLayout(st, a).kinds[0], 'cift');
});
t('ıstaka düzeni: 101 geçiyorsa yarım per çiftten önce (çiftin taşı yarım pere gider)', () => {
  const hand = 'K10 K11 K12 K13 S10 S11 S12 S13 Y10 Y11 Y12 Y13 M5 M5 M4 Y2 S4 K7 M9 S7 Y7';
  const st = state(hand, { currentPlayer: 1, phase: 'TAKE' });
  const a = E.advise(st);
  assert.ok(a.current.pts >= a.target);
  const L = E.rackLayout(st, a);
  const nm = new Map(st.hand.map(t => [t.id, 'SKMY'[t.color] + t.num]));
  assert.ok(!L.kinds.includes('cift'), L.kinds.join(' '));
  const yg = L.groups.filter((g, i) => L.kinds[i] === 'yarim').map(g => g.map(id => nm.get(id)));
  assert.ok(yg.some(g => g.includes('M4') && g.includes('M5')), JSON.stringify(yg));
});
t('okey işlekli perdeyse işleksiz pere geçer (işlek taşlar masaya gider)', () => {
  // Masada kırmızı 7-8-9: kırmızı 10 ve ardından 11 işlenir; okey sarı 8-?-10'a geçer
  const tbl = [{ id: 1, tiles: T('K7 K8 K9') }];
  for (const open of [false, true]) {
    const st = state('S5 K5 Y5 S7 M7 Y7 S8 S9 S10 S11 S12 K10 K11 J Y3 Y4 Y5 Y8 Y10 S6 M4',
      { tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles), openStates: open ? { 0: 'normal', 1: 'normal' } : { 1: 'normal' } });
    const a = E.advise(st);
    const nm = new Map(st.hand.map(x => [x.id, x.joker ? 'J' : 'SKMY'[x.color] + x.num]));
    const L = E.rackLayout(st, a);
    const gs = L.groups.map(g => g.map(id => nm.get(id)).join(''));
    assert.ok(gs.includes('Y8JY10') && !gs.some(g => g.includes('K10') || g.includes('K11')), (open ? 'açık ' : 'kapalı ') + gs.join(' '));
    if (open) assert.strictEqual(a.finish.remaining, 2);
    else assert.ok(!E.layPlan(st, a).groups.some(g => g.some(id => ['K10', 'K11'].includes(nm.get(id)))));
  }
});
t('ıstaka düzeni: aynı taş bir yarım per grubuna iki kez girmez', () => {
  const st = state('S1 S2 S3 S7 K7 Y7 S11 S12 S13 Y4 Y5 Y6 K5 K5 Y2 Y2 Y5 J K8 Y11 M9 M10', { currentPlayer: 1, phase: 'TAKE' });
  const L = E.rackLayout(st, E.advise(st));
  const key = new Map(st.hand.map(x => [x.id, x.joker ? 'J' : x.color * 13 + x.num]));
  L.groups.forEach((g, i) => {
    if (L.kinds[i] !== 'yarim') return;
    const ks = g.map(id => key.get(id));
    const sameNum = new Set(g.map(id => st.hand.find(x => x.id === id).num)).size === 1;
    if (sameNum) assert.strictEqual(new Set(ks).size, ks.length, 'grupta aynı taş iki kez: ' + JSON.stringify(ks));
  });
});
t('ıstaka düzeni: çift açtıysam seri per kurulmaz (Seri diz seçili olsa bile)', () => {
  const st = state('K1 K2 K3 K4 M5 M5 S9 S10 S11 Y7 Y7 M12', { currentPlayer: 1, phase: 'TAKE', openStates: { 0: 'same' } });
  const a = E.advise(st);
  for (const pref of [undefined, false]) {
    const L = E.rackLayout(st, pref === undefined ? a : Object.assign({}, a, { preferPairs: pref }));
    assert.ok(!L.kinds.includes('seri') && L.kinds.filter(k => k === 'cift').length === 2, JSON.stringify(L.kinds));
  }
});
t('yandan alıp 5 çift yapabiliyorsam "yerden al" der (sıra listesi ters olsa bile)', () => {
  const side = { id: 999, joker: false, color: 1, num: 10 };
  const st = state('K5 K5 M9 M9 S13 S13 Y2 Y2 K10 S3 M7 Y10 S6 M1 Y8 K3 S11 M4 Y12 K7 M12', {
    mySeat: 1, currentPlayer: 1, phase: 'TAKE', turnOrder: [0, 3, 2, 1],
    piles: { 0: [side], 2: [{ id: 998, joker: false, color: 0, num: 1 }] }, lastDiscard: { player: 0, tile: side }
  });
  const a = E.advise(st);
  assert.strictEqual(a.take.tile.id, 999);
  assert.strictEqual(a.take.take, true, a.take.why);
  assert.ok(a.take.why.includes('5 çift'));
});
t('ıstaka düzeni: seriyle açabiliyorsam 5 çift olsa bile seriler önce', () => {
  const st = state('K10 K11 K12 K13 M11 M12 M13 S11 S12 S13 K1 K1 M2 M2 S3 S3 Y4 Y4 Y5 Y5 Y7', { currentPlayer: 1, phase: 'TAKE' });
  const a = E.advise(st);
  assert.ok(a.current.pts >= 101 && a.current.pairs >= 5, JSON.stringify(a.current.pts) + ' ' + a.current.pairs);
  assert.ok(!a.preferPairs);
  assert.strictEqual(E.rackLayout(st, a).kinds[0], 'seri');
});
t('savunma: açmış rakibin elinde az taş kaldıysa uyarır, açtıysam yüksek boş taşı attırır', () => {
  const hand = 'K1 K2 K3 M4 M5 M6 S7 S8 S9 Y10 Y11 Y12 K10 M10 S10 S2 Y13 M1 K7 Y3 S5 K12';
  const opp = { openStates: { 0: 'normal', 2: 'normal' }, laid: { 2: 18 }, laidFromStart: true };
  const r = E.advise(state(hand, opp));
  assert.ok(r.defense && r.defense.level === 2 && r.defense.left === 3 && r.defense.rel === 'karşı', JSON.stringify(r.defense));
  assert.ok(r.defense.tip.includes('yüksek'));
  const best = r.discards[0];
  assert.ok(best.defense > 0, 'savunma puanı eklenmeli');
  assert.ok(best.tile.num >= 10, 'yüksek boş taş beklenirdi: ' + JSON.stringify(best.tile));
  // el ortasında bağlandıysak (sayım eksik) uyarı verilmez
  assert.ok(!E.advise(state(hand, Object.assign({}, opp, { laidFromStart: false }))).defense);
  // az taş koymuş rakip tehdit değil
  assert.ok(!E.advise(state(hand, Object.assign({}, opp, { laid: { 2: 10 } }))).defense);
});
t('savunma: açamadıysam ve sonraki oyuncu bitişe yakınsa ona taş verme der', () => {
  const hand = 'K1 K2 K3 M7 M8 Y4 S2 S4 K10 K11 K12 M1 M12 Y9 Y10 S9 S13 K5 Y2 M3 S7 K6';
  const r = E.advise(state(hand, { openStates: { 1: 'normal' }, laid: { 1: 16 }, laidFromStart: true }));
  assert.ok(r.defense && r.defense.noFeed && r.defense.rel === 'sonraki' && r.defense.level === 1);
  assert.ok(r.defense.tip.startsWith('Açamadan'));
  const prof = E.opponentProfiles(state(hand, { openStates: { 1: 'pairs' }, laid: { 1: 12 }, laidFromStart: true }));
  const p1 = prof.find(p => p.seat === 1);
  assert.ok(p1.opened && p1.pairs && p1.left === 9 && p1.threat === 0);
  assert.deepStrictEqual(prof.map(p => p.rel), ['sonraki', 'karşı', 'önceki']);
});
t('okey: okeysiz de açabiliyorsam okeyi elde tut der, ıstakada okey bir perin içinde bekler', () => {
  const st = state('K10 K11 K12 K13 M11 M12 M13 S11 S12 S13 J S2 Y5 M1 K3 Y8 S6 M4 Y1 K7 S9', { currentPlayer: 1, phase: 'TAKE' });
  const a = E.advise(st);
  assert.strictEqual(a.keepOkey, 'seri');
  assert.ok(a.okeyNote.text.includes('Okeysiz'));
  const lay = E.rackLayout(st, a);
  const jid = st.hand.find(t => t.joker).id;
  assert.ok(!lay.kinds.includes('okey'), 'okey ayrı grupta durmamalı');
  const gi = lay.groups.findIndex(g => g.includes(jid));
  // Boştaki iki taşla yeni bir 3'lü per kurar (mevcut perin ucuna eklemek yerine)
  assert.ok(gi >= 0 && lay.kinds[gi] === 'seri' && lay.groups[gi].length === 3, JSON.stringify(lay));
  assert.ok(lay.groups[gi].every(id => !lay.rest.includes(id)));
  // Aç / İşle planı okeyi masaya koymaz
  const plan = E.layPlan(st, Object.assign({}, a, { isMyTurn: true }));
  plan.groups.forEach(g => assert.ok(!g.includes(jid), 'açarken okey elde kalmalı'));
});
t('okey: saklanan okey boştaki iki onluyla yeni per olur, 7 perine dördüncü olmaz', () => {
  // 2026-12-06 ekran görüntüsü: 7 7 7 + okey yerine mavi 10 · sarı 10 · okey
  const st = state('S7 K7 M7 S13 K13 M13 Y13 S3 M3 Y3 Y8 Y9 Y10 Y11 M10 Y10 K4 Y4 K1 Y1 S12 J', { currentPlayer: 1, phase: 'TAKE' });
  const a = E.advise(st);
  assert.ok(a.keepOkey, 'okeysiz açabiliyor');
  const lay = E.rackLayout(st, a);
  const jid = st.hand.find(t => t.joker).id;
  const g = lay.groups.find(x => x.includes(jid));
  const keys = g.filter(id => id !== jid).map(id => st.hand.find(t => t.id === id)).map(t => t.num).sort();
  assert.deepStrictEqual(keys, [10, 10], JSON.stringify(lay));
  assert.strictEqual(g.length, 3);
});
t('okey: çift açtıktan sonra yerden okey alınca en büyük tek taşla çift olur (atılacak taş hariç)', () => {
  const st = state('M3 S7 K12 Y2 J M8', { openStates: { 0: 'same' }, tableSets: [] });
  const j = st.hand.find(x => x.joker);
  st.takenBy = { 0: [{ id: j.id, joker: false, color: 1, num: 1 }] };
  const a = E.advise(st);
  assert.ok(a.okeyTaken && !a.keepOkey && a.okeyNote.text.includes('yerden'));
  const nm = new Map(st.hand.map(x => [x.id, x.joker ? 'J' : 'SKMY'[x.color] + x.num]));
  const L = E.rackLayout(st, a);
  // En büyük tek taş K12 atılacak taş olarak önerildiği için okey sıradaki en büyük taşla (M8) çift olur
  assert.strictEqual(nm.get(a.discards[0].tile.id), 'K12');
  assert.deepStrictEqual(L.groups.map(g => g.map(i => nm.get(i))), [['M8', 'J']]);
  const P = E.layPlan(st, a);
  assert.ok(P.kind === 'cift' && P.groups.some(g => g.includes(j.id)), JSON.stringify(P));
});
t('okey: 5 çiftim varken yerden okey alınca okey de çift olur ve çiftlerle birlikte açılır', () => {
  const st = state('K3 K3 M7 M7 S9 S9 Y12 Y12 S1 S1 J M5 S11 Y2 K8 M13 S4 Y9 K10 M2 S6 K13');
  const j = st.hand.find(x => x.joker);
  st.takenBy = { 0: [{ id: j.id, joker: false, color: 1, num: 1 }] };
  const a = E.advise(st);
  const L = E.rackLayout(st, a);
  const gi = L.groups.findIndex(g => g.includes(j.id));
  assert.ok(gi >= 0 && L.kinds[gi] === 'cift' && L.groups[gi].length === 2, JSON.stringify(L));
  const P = E.layPlan(st, a);
  assert.ok(P.kind === 'cift' && P.groups.length === 6 && P.groups.some(g => g.includes(j.id)), JSON.stringify(P));
});
t('okey: çift açtım, yerden okey aldım: okeyin eşi atılacak taş olmaz', () => {
  const st = state('M3 M3 S7 K12 Y2 J M8', { openStates: { 0: 'same' }, tableSets: [] });
  const j = st.hand.find(x => x.joker);
  st.takenBy = { 0: [{ id: j.id, joker: false, color: 1, num: 1 }] };
  const a = E.advise(st);
  const d = a.discards[0].tile.id;
  const L = E.rackLayout(st, a);
  const g = L.groups.find(x => x.includes(j.id));
  assert.ok(g && g.length === 2 && !g.includes(d), JSON.stringify({ L, d }));
  const P = E.layPlan(st, a);
  assert.ok(P.groups.some(x => x.includes(j.id)) && !P.groups.some(x => x.includes(d)), JSON.stringify(P));
});
t('gelirse işine yarar: yarım peri tamamlayan taşlar en önde', () => {
  // 2026-12-06 ekran görüntüsü: siyah 7 · mavi 7 yarım per, kırmızı / sarı 7 listede yoktu
  const st = state('S9 S10 S11 S12 S13 M13 K13 K10 Y10 J M2 M3 M4 Y10 Y11 Y12 S7 M7 K2 Y2 K8', { currentPlayer: 2, phase: 'TAKE' });
  const h = E.advise(st).drawOdds.helpers;
  const nm = h.map(x => 'SKMY'[Math.floor(x.key / 13)] + (x.key % 13 + 1));
  assert.deepStrictEqual(nm.slice(0, 2).sort(), ['K7', 'Y7'], nm.join(' '));
  assert.ok(h[0].partial);
});
t('çift umudu kalmadı: ortada az taş varken 3 çiftle çift yolu bırakılır, çift taşı atılabilir', () => {
  const hand = 'K5 K6 K7 M8 M9 M10 S1 S2 S3 Y13 Y13 S12 S12 K2 K2 M4 M5 Y8 Y9 K11 S10 M1';
  const early = E.advise(state(hand, { stackSize: 30 }));
  assert.ok(!early.pairDead && early.mode === 'karma');
  const late = E.advise(state(hand, { stackSize: 6 }));
  assert.ok(late.pairDead && late.mode === 'seri' && !late.preferPairs, JSON.stringify({ m: late.mode, d: late.pairDead }));
  assert.ok(late.pairNote && late.pairNote.includes('bozup'));
  // Çift taşları artık korunmaz: atılacaklar arasına girer
  const nm = late.discards.slice(0, 4).map(d => 'SKMY'[d.tile.color] + d.tile.num);
  assert.ok(nm.some(x => ['K2', 'S12', 'Y13'].includes(x)), nm.join(' '));
});
t('perin ucundaki taşla yarım per kuran boş taş, işe yaramayanlar bitmeden atılmaz', () => {
  // 2026-12-06 ekran görüntüsü: kırmızı 10-okey-12-13 perindeki 13 + sarı 13 → sarı 13 atılmasın, kırmızı 1 atılsın
  const st = state('K5 M5 Y5 K10 J K12 K13 Y8 Y9 Y10 Y11 S10 S11 S7 K7 M6 M8 M3 M4 K1 Y13');
  const a = E.advise(st);
  const nm = d => 'SKMY'[d.tile.color] + d.tile.num;
  assert.strictEqual(nm(a.discards[0]), 'K1', a.discards.slice(0, 4).map(nm).join(' '));
  const y = a.discards.find(d => nm(d) === 'Y13');
  assert.ok(y && y.meldLink && !y.useless);
  assert.ok(!a.uselessTiles.some(t => t.color === 3 && t.num === 13));
});
t('ıstakada seri perde görünen taş, okey başka pere kayınca puan düşmese de atılmaz', () => {
  // 2026-12-13 ekran görüntüsü: sarı 7-8-9-okey-11 perindeki sarı 11'i atmamı istedi
  const st = state('Y7 Y8 Y9 J Y11 K6 K7 S2 K2', { openStates: { 0: 'normal' }, tableSets: [{ tiles: T('Y4 Y5 Y3') }] });
  const a = E.advise(st);
  const nm = d => 'SKMY'[d.tile.color] + d.tile.num;
  assert.notStrictEqual(nm(a.discards[0]), 'Y11', a.discards.slice(0, 4).map(nm).join(' '));
  const y = a.discards.find(d => nm(d) === 'Y11');
  assert.ok(!y || y.inMeld);
});
t('çift açtım, yerden taş aldım: okey yerden alınan taşla çift olur, o taş elde kalmaz', () => {
  // 6000 el simülasyonu: kırmızı 9 · okey · okey + yerden mavi 5 → okey kırmızı 9 ile eşleşiyordu
  const st = state('K9 J J M5', { openStates: { 0: 'same' }, tableSets: [{ tiles: T('K6 K7 K8') }] });
  const m5 = st.hand.find(t => t.num === 5);
  st.takenBy = { 0: [m5] };
  const a = E.advise(st);
  const P = E.layPlan(st, a);
  const g = P.groups.find(x => x.includes(m5.id));
  assert.ok(g && g.length === 2 && g.some(id => st.hand.find(t => t.id === id).joker), JSON.stringify(P));
});
t('okeyi saklayınca perler 101 altında kalıyorsa okeyle açar', () => {
  // 6000 el simülasyonu: 2 okeyle 126 puan, birini saklayınca dizilen perler 99 puan ediyordu
  const st = state('S5 M9 K11 K2 K5 J S3 Y13 S8 M2 Y1 M7 M8 M11 J S4 K10 M8 M12 S4 K9 K11', { okey: { color: 0, num: 12 } });
  const a = E.advise(st);
  const P = E.layPlan(st, a);
  const byId = new Map(st.hand.map(t => [t.id, t]));
  const pts = P.groups.reduce((s, g) => {
    const ts = g.map(id => byId.get(id)); const kn = ts.map((t, i) => ({ t, i })).filter(x => !x.t.joker);
    if (kn.every(x => x.t.num === kn[0].t.num) && kn.length > 1 && kn[1].t.color !== kn[0].t.color) return s + kn[0].t.num * ts.length;
    const s0 = kn[0].t.num - kn[0].i; return s + ts.reduce((q, _, i) => q + s0 + i, 0);
  }, 0);
  assert.strictEqual(P.kind, 'seri');
  assert.ok(pts >= 101, pts + ' ' + JSON.stringify(P.groups));
});
t('okey: seri açtıktan sonra yerden okey alınca saklanmaz, seriye girer', () => {
  const st = state('K5 K6 M9 S2 Y11 J S13', { openStates: { 0: 'normal' }, tableSets: [] });
  const j = st.hand.find(x => x.joker);
  st.takenBy = { 0: [{ id: j.id, joker: false, color: 1, num: 1 }] };
  const a = E.advise(st);
  assert.ok(a.okeyTaken && !a.keepOkey);
  const L = E.rackLayout(st, a);
  assert.ok(!L.kinds.includes('okey') && L.groups.some((g, i) => L.kinds[i] === 'seri' && g.includes(j.id)), L.kinds.join(' '));
});
t('okey: son elde okey saklanmaz, perlere katılır', () => {
  // Aynı el, ama ortada 3 taş var ve taşı çektim: sıra bana bir daha gelmeyecek
  const hand = 'K10 K11 K12 K13 M11 M12 M13 S11 S12 S13 J S2 Y5 M1 K3 Y8 S6 M4 Y1 K7 S9 Y9';
  const st = state(hand, { stackSize: 3 });
  const a = E.advise(st);
  assert.ok(a.endNear && !a.keepOkey, JSON.stringify({ endNear: a.endNear, keep: a.keepOkey }));
  assert.ok(a.okeyNote && a.okeyNote.text.includes('Son el'));
  const lay = E.rackLayout(st, a);
  const jid = st.hand.find(t => t.joker).id;
  assert.ok(!lay.kinds.includes('okey') && lay.groups.some((g, i) => lay.kinds[i] === 'seri' && g.includes(jid)), lay.kinds.join(' '));
  const plan = E.layPlan(st, a);
  assert.ok(plan.groups.some(g => g.includes(jid)), 'okey açılacak perlerde olmalı');
});
t('okey: açmak için okey gerekiyorsa söyler', () => {
  const a = E.advise(state('K10 K11 K12 K13 M11 M12 M13 S8 S9 J S2 Y5 M1 K3 Y8 S6 M4 Y1 K7 Y12 K5', { currentPlayer: 1, phase: 'TAKE' }));
  assert.ok(a.current.pts >= 101);
  assert.ok(!a.keepOkey && a.okeyNote && a.okeyNote.kind === 'need', JSON.stringify(a.okeyNote));
});
t('yarım per: başka yarım pere verilen taşın diğer eşi de "işe yaramıyor" sayılmaz', () => {
  // Ekrandaki el: gösterge kırmızı 13 → okey kırmızı 1. Kırmızı 7 mavi 7 ile grup yarım perine
  // gidiyor ama kırmızı 6-7 de yarım per; kırmızı 6 atılmamalı, siyah 8 gerçekten boşta.
  const ind = { id: 999, joker: false, color: 1, num: 13 };
  const okey = { color: 1, num: 1 };
  const r = E.advise(state('M4 M4 M7 M7 Y13 Y13 S9 K9 Y9 Y1 Y2 Y3 Y4 K10 Y10 S1 S3 S8 K6 K7 M3 M6',
    { indicator: ind, okey }));
  const red6 = r.discards.find(d => d.tile.color === 1 && d.tile.num === 6);
  assert.ok(!red6 || !red6.useless, 'kırmızı 6 yarım perde');
  assert.ok(!(r.discards[0].tile.color === 1 && r.discards[0].tile.num === 6), 'kırmızı 6 önerilmemeli: ' + r.reason);
  assert.ok(r.discards[0].useless, 'gerçekten boştaki taş önerilmeli: ' + JSON.stringify(r.discards[0].tile));
});
t('ıstaka düzeni: çiftlerden sonra kalan taşlardaki yarım perler de yan yana gelir', () => {
  // Ekrandaki el: 4 çift + 11'li grup; kırmızı 6-7 ve mavi 5-6 yarım per olarak dizilmeli
  const st = state('S6 S6 S12 S12 K5 K5 M7 M7 S11 K11 Y11 K13 M13 S5 K2 K6 K7 K10 M5 M6 Y8', {
    indicator: { id: 999, joker: false, color: 0, num: 10 }, okey: { color: 0, num: 11 }, currentPlayer: 1, phase: 'TAKE'
  });
  const a = Object.assign({}, E.advise(st), { preferPairs: true }); // oyundaki gibi çiftler önce
  const lay = E.rackLayout(st, a);
  const id = (c, n) => st.hand.filter(t => t.color === c && t.num === n).map(t => t.id);
  const groupOf = x => lay.groups.findIndex(g => g.includes(x));
  const g6 = groupOf(id(1, 6)[0]);
  assert.ok(g6 >= 0 && lay.kinds[g6] === 'yarim' && lay.groups[g6].includes(id(1, 7)[0]), 'kırmızı 6-7 yan yana olmalı: ' + JSON.stringify(lay));
  const gm6 = groupOf(id(2, 6)[0]);
  assert.ok(gm6 >= 0 && lay.kinds[gm6] === 'yarim', 'mavi 6 yarım perde olmalı');
  assert.ok(!lay.rest.includes(id(1, 6)[0]) && !lay.rest.includes(id(2, 6)[0]));
  // hiçbir taş kaybolmamalı
  assert.strictEqual(lay.groups.flat().length + lay.rest.length, st.hand.length);
});
t('ıstaka düzeni: başka yarım pere giden taşın diğer eşi de yanına dizilir (siyah 7 · siyah 9 · kırmızı 9)', () => {
  const st = state('S7 S9 K9 M12 M12 Y1 Y2 Y3 K4 K5 K6 M10 S13 Y11 K1 M3 S2 K12 Y8 M6 S11', { currentPlayer: 1, phase: 'TAKE' });
  const lay = E.rackLayout(st, E.advise(st));
  const id = (c, n) => st.hand.find(t => t.color === c && t.num === n).id;
  const g = lay.groups.find(x => x.includes(id(0, 9)));
  assert.ok(g && g.includes(id(0, 7)), 'siyah 7 siyah 9 ile aynı grupta olmalı: ' + JSON.stringify(lay));
  assert.ok(g.indexOf(id(0, 7)) < g.indexOf(id(0, 9)), 'siyah 7 solda');
  assert.ok(!lay.rest.includes(id(0, 7)));
  assert.strictEqual(lay.groups.flat().length + lay.rest.length, st.hand.length);
  // eşi oyunda kalmadıysa (siyah 8'lerin ikisi de görüldü) eklenmez
  const dead = state('S7 S9 K9 M12 M12 Y1 Y2 Y3 K4 K5 K6 M10 S13 Y11 K1 M3 S2 K12 Y8 M6 S11', {
    currentPlayer: 1, phase: 'TAKE', piles: { 1: [{ id: 801, joker: false, color: 0, num: 8 }, { id: 802, joker: false, color: 0, num: 8 }] }
  });
  const lay2 = E.rackLayout(dead, E.advise(dead));
  const s7 = dead.hand.find(t => t.color === 0 && t.num === 7).id;
  assert.ok(lay2.rest.includes(s7), 'tamamlanamayan siyah 7 boş taş sayılmalı');
});
t('açtıktan sonra: gelme ihtimali olan yarım perdeki yüksek taş yerine boş taş attırır (siyah 10-12-13)', () => {
  const r = E.advise(state('S10 S12 S13 S5 K5 S2 Y1', { okey: { color: 2, num: 3 }, indicator: { id: 999, joker: false, color: 2, num: 2 },
    currentPlayer: 1, phase: 'TAKE', openStates: { 0: 'normal' } }));
  const top = r.discards[0].tile;
  assert.ok(r.discards[0].useless, 'boş taş beklenirdi: ' + JSON.stringify(top) + ' ' + r.reason);
  assert.ok(!(top.color === 0 && [10, 12, 13].includes(top.num)));
});
t('çift yolunda okeyin eşi olan taş atılmaz, ıstakada boşta duran taş önerilir', () => {
  // Ekrandaki el: 3 çift + sarı 11 okeyle çift; mavi 2 boşta (kırmızı 2'ler çift)
  const st = state('S1 S1 K2 K2 K7 K7 Y11 J S5 K5 M5 K10 M10 Y10 K8 M7 M8 Y3 S3 Y4 Y6 M2', {
    okey: { color: 0, num: 12 }, indicator: { id: 999, joker: false, color: 0, num: 11 } });
  const a = E.advise(st);
  assert.ok(a.preferPairs);
  const top = a.discards[0].tile;
  assert.ok(!(top.color === 3 && top.num === 11), 'sarı 11 okeyle çift, atılmamalı');
  assert.ok(top.color === 2 && top.num === 2, 'mavi 2 beklenirdi: ' + JSON.stringify(top) + ' ' + a.reason);
  // ıstaka dizilimi de okeyi sarı 11 ile eşler
  const lay = E.rackLayout(st, a);
  const jid = st.hand.find(t => t.joker).id, y11 = st.hand.find(t => t.color === 3 && t.num === 11).id;
  assert.ok(lay.groups.some(g => g.includes(jid) && g.includes(y11)));
  assert.ok(lay.rest.includes(top.id));
});
t('okey saklanacaksa atma önerisi okeysiz dizilime göre: sarı 8-9 yarım per, kırmızı 11 boşta', () => {
  const st = state('J S9 S10 S11 K3 M3 Y3 M9 M10 M11 Y4 Y5 Y6 Y11 Y12 Y13 Y1 Y1 Y8 Y9 K11', {
    okey: { color: 2, num: 6 }, indicator: { id: 999, joker: false, color: 2, num: 5 }, currentPlayer: 3, stackSize: 8 });
  const a = E.advise(st);
  assert.strictEqual(a.keepOkey, 'seri');
  const y8 = a.discards.find(d => d.tile.color === 3 && d.tile.num === 8);
  assert.ok(!y8 || (!y8.useless && !y8.rest), 'sarı 8 yarım perde');
  const top = a.discards[0].tile;
  assert.ok(top.color === 1 && top.num === 11, 'kırmızı 11 beklenirdi: ' + JSON.stringify(top) + ' ' + a.reason);
  const lay = E.rackLayout(st, a);
  assert.ok(lay.rest.includes(top.id));
});
t('kendi kendine oynatma: Aç bütün eli açmaz, atılacak taş elde kalır', () => {
  const st = state('S1 K1 J M1', { openStates: { 0: 'normal' }, tableSets: [{ id: 1, tiles: T('Y10 Y11 Y12 Y13') }] });
  const p = E.layPlan(st);
  const n = p.groups.reduce((x, g) => x + g.length, 0);
  assert.ok(n === 3, 'üç taş açılmalı, biri atılmalı: ' + JSON.stringify(p));
});
t('kendi kendine oynatma: atılacak taş işlek olsa bile açılacak perler 101 altına düşmez', () => {
  const tbl = [{ id: 1, tiles: T('K2 K3 K4 K5') }]; // kırmızı 6 işlek
  const st = state('Y3 K6 S7 Y7 Y1 K8 K7 Y7 Y5 S13 S11 S3 S7 K9 M3 K9 Y1 S12 M5 K5 M8 Y8', { okey: { color: 3, num: 12 },
    indicator: { id: 999, joker: false, color: 3, num: 11 }, tableSets: tbl, tableTiles: tbl[0].tiles, openStates: { 2: 'normal' } });
  const a = E.advise(st);
  assert.ok(a.current.pts >= 101);
  const p = E.layPlan(st, a);
  const byId = new Map(st.hand.map(t => [t.id, t]));
  const pts = p.groups.reduce((x, g) => x + E.bestMelds(E.normalize(g.map(id => byId.get(id))).counts, 0).pts, 0);
  assert.ok(p.kind === 'seri' && pts >= 101, 'açılan ' + pts);
});
t('kendi kendine oynatma: yerden alınan taşla "bitebilirsin" sadece elde atacak taş kalıyorsa', () => {
  const tbl = [{ id: 1, tiles: T('Y10 Y11 Y12 Y13') }];
  const st = state('J M4', { currentPlayer: 0, phase: 'TAKE', openStates: { 0: 'normal' }, tableSets: tbl, tableTiles: tbl[0].tiles,
    piles: { 3: [{ id: 700, joker: false, color: 0, num: 4 }] }, lastDiscard: { player: 3, tile: { id: 700, joker: false, color: 0, num: 4 } } });
  const a = E.advise(st);
  assert.ok(a.take && !a.take.take, 'siyah 4 alınmamalı (üçü açılırsa atacak taş kalmaz): ' + (a.take && a.take.why));
});
t('kendi kendine oynatma: aynı taştan iki tane varsa AT boştaki kopyaya, açarken yerden alınan kopya açılır', () => {
  // iki siyah 2: biri siyah 1-2-3 serisinde, diğeri boşta
  const st = state('S1 S2 S3 S2 K5 K6 K7 M9 M10 M11 Y12 Y13 K12 M4 Y7 S9 K1 M13 Y3 S11 K10', { currentPlayer: 1, phase: 'TAKE' });
  const a = E.advise(st);
  const lay = E.rackLayout(st, a);
  const s2 = st.hand.filter(t => t.color === 0 && t.num === 2).map(t => t.id);
  const best = a.discards.find(d => d.tile.color === 0 && d.tile.num === 2);
  if (best) assert.ok(lay.rest.includes(best.tile.id), 'önerilen siyah 2 boştaki kopya olmalı');
  // yerden alınan kopya pere girsin
  const st2 = Object.assign({}, st, { takenBy: { 0: [st.hand.find(t => t.id === s2[1])] } });
  const lay2 = E.rackLayout(st2, E.advise(st2));
  assert.ok(lay2.groups.some(g => g.includes(s2[1])), 'yerden alınan siyah 2 perde olmalı');
});
t('kendi kendine oynatma: tek gerçek taş + iki okey en düşük yorumla sayılır', () => {
  assert.strictEqual(melds('M10 J J').pts, 27); // en düşük yorum: 8-9-10 (10-11-12 = 33 değil)
  assert.strictEqual(melds('M2 J J').pts, 6);
});
t('kendi kendine oynatma: elde sadece okey kaldıysa okeyi attırır', () => {
  const tbl = [{ id: 1, tiles: T('Y10 Y11 Y12 Y13') }];
  const r = E.advise(state('J J', { openStates: { 0: 'normal' }, tableSets: tbl, tableTiles: tbl[0].tiles }));
  assert.ok(r.discards.length && r.discards[0].tile.joker, JSON.stringify(r.discards));
  assert.ok(r.reason.includes('okey'));
});
t('kendi kendine oynatma: yerden alınan taş sadece okeyle pere giriyorsa okey saklanmaz, taş açılır', () => {
  // okeysiz 101 var (okey saklanır) ama yerden alınan kırmızı 8 sadece kırmızı 8-okey-kırmızı 10 ile pere girer
  const k8 = { id: 900, joker: false, color: 1, num: 8 };
  const st = state('K10 K11 K12 K13 M11 M12 M13 S11 S12 S13 J S2 Y5 M1 K3 Y8 S6 M4 Y1 K6 K9', { okey: { color: 3, num: 6 } });
  st.hand.push(k8);
  st.hand = st.hand.filter(t => !(t.color === 1 && t.num === 9));
  st.takenBy = { 0: [k8] };
  const p = E.layPlan(st);
  assert.ok(p.groups.some(g => g.includes(900)), 'yerden alınan kırmızı 8 açılmalı: ' + JSON.stringify(p));
});
t('kendi kendine oynatma: çift açmışken elde taş + okey kaldıysa bitebilirsin denmez (atacak taş yok)', () => {
  const tbl = [{ id: 1, tiles: T('Y4 Y4') }, { id: 2, tiles: T('K7 K7') }];
  const r = E.advise(state('Y5 J', { openStates: { 0: 'pairs' }, tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles) }));
  assert.ok(r.finish && !r.finish.canFinishNow, JSON.stringify(r.finish));
  assert.ok(!r.reason.startsWith('Bitebilirsin'), r.reason);
});
t('kendi kendine oynatma: çift için yerden alınan taş seri açılışa girmiyorsa Aç çiftle açar', () => {
  // seriyle 101 var ama yerden alınan S2 sadece 5. çifti yapıyor
  const s2 = { id: 900, joker: false, color: 0, num: 2 };
  const st = state('S11 S12 S13 K11 K12 K13 M11 M12 M13 Y9 Y10 Y11 S2 K6 K6 M8 M8 Y1 Y1 M3 M3', {});
  st.hand.push(s2);
  st.takenBy = { 0: [s2] };
  const a = E.advise(st);
  assert.ok(a.current.pts >= 101 && a.current.pairs >= 5, JSON.stringify(a.current));
  const p = E.layPlan(st, a);
  assert.strictEqual(p.kind, 'cift');
  assert.ok(p.groups.some(g => g.includes(900)), JSON.stringify(p));
});
t('kendi kendine oynatma: çift açmışken elde sadece okey varsa yerden taş alınmaz (atacak taş kalmaz)', () => {
  const tbl = [{ id: 1, tiles: T('S8 S8') }, { id: 2, tiles: T('K6 K6') }];
  const m11 = { id: 900, joker: false, color: 2, num: 11 };
  const r = E.advise(state('J', { openStates: { 0: 'pairs' }, tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles), currentPlayer: 0, phase: 'TAKE',
    lastDiscard: { player: 3, tile: m11 } }));
  assert.ok(r.take && !r.take.take, JSON.stringify(r.take));
});
t('kendi kendine oynatma: hepsi işleniyorsa son atılacak taş yerden alınan taş olmaz', () => {
  const tbl = [{ id: 1, tiles: T('S5 S6 S7 S8') }, { id: 2, tiles: T('K6 K7 K8') }];
  const st = state('K5 S4 S3', { openStates: { 0: 'normal' }, tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles) });
  st.takenBy = { 0: [st.hand[2]] };
  const r = E.advise(st);
  assert.ok(r.finish.canFinishNow, JSON.stringify(r.finish));
  assert.notStrictEqual(r.discards[0].tile.id, st.hand[2].id, JSON.stringify(r.discards[0]));
});
t('kendi kendine oynatma: per açınca kalan taş masaya işlenecekse atacak taş bırakılır', () => {
  const tbl = [{ id: 1, tiles: T('M2 M3 M4 M5') }, { id: 2, tiles: T('K1 K2 K3') }];
  const st = state('M8 K8 J M1', { openStates: { 0: 'normal' }, tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles) });
  st.takenBy = { 0: [st.hand[3]] };
  const a = E.advise(st);
  const p = E.layPlan(st, a);
  const laid = [].concat(...p.groups);
  assert.ok(laid.length <= 2, JSON.stringify(p)); // K8-M8-okey açılırsa M1 işlenemez, atılmak zorunda kalır
});
t('kendi kendine oynatma: bitişte yerden alınan taş perle açılır, başka taş atılır', () => {
  const tbl = [{ id: 1, tiles: T('K3 M3 Y3 S3') }, { id: 2, tiles: T('M4 M5 M6') }];
  const st = state('M1 M2 J K2', { openStates: { 0: 'normal' }, tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles) });
  const k2 = st.hand[3];
  st.takenBy = { 0: [k2] };
  const a = E.advise(st);
  assert.ok(a.finish.canFinishNow, JSON.stringify(a.finish));
  assert.notStrictEqual(a.discards[0].tile.id, k2.id);
  const p = E.layPlan(st, a);
  assert.ok(p.groups.some(g => g.includes(k2.id)), JSON.stringify(p));
});
t('seri açtım, rakip çift açtı: yarım perlerle bitebilecekken çift son ele kadar elde tutulur', () => {
  const tbl = [{ id: 1, tiles: T('S2 M2 Y2') }, { id: 2, tiles: T('M11 M11') }, { id: 3, tiles: T('S5 S5') }];
  const st = state('Y12 Y12 Y2 Y3 Y5 S12', { openStates: { 0: 'normal', 1: 'pairs' }, tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles) });
  const a = E.advise(st);
  assert.ok(a.pairLayOk && a.holdPairs && a.pairNote);
  const y12 = st.hand.filter(t => t.color === 3 && t.num === 12).map(t => t.id);
  assert.ok(!a.layable.some(l => l.pair), JSON.stringify(a.layable));
  assert.ok(!(a.discards[0].tile.color === 3 && a.discards[0].tile.num === 12), 'çift atılmamalı: ' + JSON.stringify(a.discards[0]));
  assert.ok(!E.layPlan(st, a).groups.some(g => y12.every(id => g.includes(id))), 'çift açılmamalı');
});
t('seri açtım, rakip çift açtı: son elde elimdeki çift masaya işlenebilir gösterilir ve atılmaz', () => {
  const tbl = [{ id: 1, tiles: T('S2 M2 Y2') }, { id: 2, tiles: T('M11 M11') }, { id: 3, tiles: T('S5 S5') }];
  const st = state('Y12 Y12 Y2 Y3 Y5 S12', { stackSize: 3, openStates: { 0: 'normal', 1: 'pairs' }, tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles) });
  const a = E.advise(st);
  assert.ok(!a.holdPairs);
  assert.ok(a.pairLayOk);
  const y12 = st.hand.filter(t => t.color === 3 && t.num === 12).map(t => t.id);
  assert.ok(a.layable.filter(l => y12.includes(l.tile.id)).length === 2, JSON.stringify(a.layable));
  assert.ok(!(a.discards[0].tile.color === 3 && a.discards[0].tile.num === 12), JSON.stringify(a.discards[0]));
  const p = E.layPlan(st, a);
  assert.ok(p.groups.some(g => g.length === 2 && y12.every(id => g.includes(id))), JSON.stringify(p));
});
t('masada açılmış çift yoksa seri açan çiftini masaya koyamaz', () => {
  const tbl = [{ id: 1, tiles: T('S2 M2 Y2') }];
  const st = state('Y12 Y12 Y3 Y5 S12', { openStates: { 0: 'normal', 1: 'normal' }, tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles) });
  const a = E.advise(st);
  assert.ok(!a.pairLayOk);
  assert.ok(!(a.layable || []).some(l => l.pair));
  assert.ok(!E.layPlan(st, a).groups.length);
});
t('seri açtım, masada çift var: çift olarak bitiş hesaplanır', () => {
  const tbl = [{ id: 1, tiles: T('M11 M11') }];
  const st = state('Y12 Y12 K7 K7 S3', { openStates: { 0: 'normal', 1: 'pairs' }, tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles) });
  const a = E.advise(st);
  assert.ok(a.finish.canFinishNow, JSON.stringify(a.finish));
  assert.strictEqual(a.discards[0].tile.num, 3);
});
t('seri açtım, masada çift var: elimdeki tek taşın eşi yerdeyse alınır', () => {
  const tbl = [{ id: 1, tiles: T('M11 M11') }];
  const y9 = { id: 900, joker: false, color: 3, num: 9 };
  const r = E.advise(state('Y9 K2 S13', { openStates: { 0: 'normal', 1: 'pairs' }, tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles),
    phase: 'TAKE', lastDiscard: { player: 3, tile: y9 } }));
  assert.ok(r.take && r.take.take, JSON.stringify(r.take));
});
t('kazanma tahmini: bitebiliyorsam yüksek, açmamış ve uzaksam düşük', () => {
  const tbl = [{ id: 1, tiles: T('M11 M11') }];
  const hi = E.advise(state('Y12 Y12 K7 K7 S3', { openStates: { 0: 'normal', 1: 'pairs' }, tableSets: tbl, tableTiles: tbl.flatMap(x => x.tiles) }));
  const lo = E.advise(state('S1 K3 M5 Y7 S9 K11 M13 Y2 S4 K6 M8 Y10 S12 K1 M3 Y5 S7 K9 M11 Y13 S2', { stackSize: 8 }));
  assert.ok(hi.win.p > 0.7, JSON.stringify(hi.win));
  assert.ok(lo.win.p < 0.1, JSON.stringify(lo.win));
});
t('yerdeki taş: sadece benden önceki oyuncunun attığı taşa bakılır', () => {
  const hand = 'K5 K5 M9 M9 S13 S13 Y2 K10 K11 K12 S3 M7 Y10 S6 M1 Y8 K3 S11 M4 Y12 K7';
  const tile = { id: 500, joker: false, color: 2, num: 13 };
  // karşıdaki (koltuk 2) attı, sıra sonraki oyuncuda → söylenmez
  const opp = E.advise(state(hand, { currentPlayer: 3, phase: 'TAKE', piles: { 2: [tile] }, lastDiscard: { player: 2, tile } }));
  assert.ok(!opp.take);
  // önceki oyuncu (koltuk 3) attı → söylenir
  const prev = E.advise(state(hand, { currentPlayer: 0, phase: 'TAKE', piles: { 3: [tile] }, lastDiscard: { player: 3, tile } }));
  assert.ok(prev.take && prev.take.tile.id === 500);
  // sıra listesi ters ama gözlenen önceki oyuncu biliniyor (myPrev=1)
  const learned = E.advise(state(hand, { currentPlayer: 2, phase: 'DISCARD', myPrev: 1, piles: { 1: [tile] }, lastDiscard: { player: 1, tile } }));
  assert.ok(learned.take && learned.take.tile.id === 500);
  const notPrev = E.advise(state(hand, { currentPlayer: 1, phase: 'TAKE', myPrev: 1, piles: { 3: [tile] }, lastDiscard: { player: 3, tile } }));
  assert.ok(!notPrev.take);
});
t('bitiş: açtıysam ve tek boş taş kaldıysa "bitebilirsin" der, onu attırır', () => {
  const r = E.advise(state('K1 K2 K3 M4 M5 M6 S7 S8 S9 Y10 Y11 Y12 K10 M10 S10 Y1 Y2 Y3 M11 M12 M13 K7', { openStates: { 0: 'normal' } }));
  assert.ok(r.finish && r.finish.canFinishNow, JSON.stringify(r.finish));
  assert.strictEqual(r.finish.need, 0);
  const t = r.discards[0].tile;
  assert.ok(t.color === 1 && t.num === 7, 'K7 atılmalı: ' + JSON.stringify(t));
  assert.ok(r.reason.startsWith('Bitebilirsin'));
});
t('bitiş: masaya işlenen taş boşta sayılmaz', () => {
  const sets = [{ tiles: [{ id: 801, joker: false, color: 0, num: 4 }, { id: 802, joker: false, color: 0, num: 5 }, { id: 803, joker: false, color: 0, num: 6 }] }];
  // S7 masadaki S4-5-6'ya işlenir, S8 de uzayan pere işlenir → boşta sadece K7
  const r = E.advise(state('K1 K2 K3 M4 M5 M6 Y10 Y11 Y12 K10 M10 S10 Y1 Y2 Y3 M11 M12 M13 S7 S8 K7 Y8', { openStates: { 0: 'normal' }, tableSets: sets, tableTiles: sets[0].tiles }));
  assert.strictEqual(r.finish.remaining, 2, JSON.stringify(r.finish)); // K7 ve Y8
  assert.strictEqual(r.finish.need, 1);
});
t('bitiş: sonraki çekişte bitme ihtimalini artıran taşı attırır', () => {
  // boşta K5 K6 S1 M13: S1'i (ya da M13'ü) atarsam K4 ya da K7 gelince K4-5-6 / K5-6-7 olur, kalanı atıp biterim
  const r = E.advise(state('K1 K2 K3 M4 M5 M6 S7 S8 S9 Y10 Y11 Y12 K10 M10 S10 Y1 Y2 Y3 K5 K6 S1 M13', { openStates: { 0: 'normal' } }));
  const top = r.discards[0];
  assert.ok(top.finishP > 0, JSON.stringify(top.tile) + ' p=' + top.finishP);
  assert.ok(!(top.tile.color === 1 && (top.tile.num === 5 || top.tile.num === 6)));
});
t('bitiş: yerdeki taşla bitebiliyorsam "yerden al" der', () => {
  const r = E.advise(state('K1 K2 K3 M4 M5 M6 S7 S8 S9 Y10 Y11 Y12 K10 M10 S10 Y1 Y2 Y3 M11 M12 K5', {
    mySeat: 1, currentPlayer: 1, phase: 'TAKE', openStates: { 1: 'normal' },
    piles: { 0: [{ id: 990, joker: false, color: 2, num: 13 }] } }));
  assert.strictEqual(r.take.take, true, r.take.why);
  assert.ok(r.take.why.includes('bitebilirsin'));
  assert.ok(r.finish.pNext > 0);
});
t('bitiş: hesap hızlı (açmış, bitişe yakın el < 400 ms)', () => {
  const t0 = Date.now();
  E.advise(state('K1 K2 K3 M4 M5 M6 S7 S8 S9 Y10 Y11 Y12 K10 M10 S10 Y1 Y2 M11 M12 K5 K6 S1', { openStates: { 0: 'normal' } }));
  assert.ok(Date.now() - t0 < 400, (Date.now() - t0) + ' ms');
});
t('hız: 22 taş < 300 ms', () => {
  const t0 = Date.now();
  E.advise(state('K1 K2 K3 K4 K5 S5 M5 Y5 S6 S7 S8 M8 M9 M10 Y10 Y11 Y12 K12 K13 S13 J F'));
  assert.ok(Date.now() - t0 < 300);
});
t('maç sonu: puan tablosundan 1./2. olma ihtimali', () => {
  const st = { mySeat: 1, playerCount: 4, inRound: true, hand: [{}] };
  // Önde, 4 el kalmış: 1. olma ihtimali yüksek, ihtimaller toplamı ≤ 1
  const a = E.standings({ rounds: [[404, -202, 404, 404], [0, 0, 0, 0]], total: 5, me: 1 }, st, { win: { p: 0.2 }, opened: false, opponents: [] });
  assert.strictEqual(a.played, 1); assert.strictEqual(a.left, 4); assert.strictEqual(a.rank, 1);
  assert.ok(a.p1 > 0.5 && a.p1 + a.p2 <= 1, JSON.stringify(a));
  // Çok geride, son el: 1. olamaz
  const b = E.standings({ rounds: [[-202, 600, 0, 0]], total: 2, me: 1 }, st, { win: { p: 0.1 }, opened: false, opponents: [] });
  assert.ok(b.p1 === 0 && b.rank === 4, JSON.stringify(b));
  // Maç bitti: kesin sonuç
  const c = E.standings({ rounds: [[10, -5, 20, 30]], total: 1, me: 1 }, { mySeat: 1, playerCount: 4 }, null);
  assert.strictEqual(c.p1, 1);
});

console.log(`\n${ok} test geçti.`);
