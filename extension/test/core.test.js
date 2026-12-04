// Çekirdek testi — 2026-12-05'te canlı masadan yakalanan gerçek mesaj baytlarıyla.
// Çalıştır: node extension/test/core.test.js
const assert = require('assert');
const core = require('../src/core.js');

const hex = h => Uint8Array.from(h.trim().split(/\s+/).map(x => parseInt(x, 16)));

// Test için küçük kodlayıcı (yalnızca yakalanmamış mesajları üretmek için)
function enc(v) {
  const out = [];
  const u16 = n => out.push((n >> 8) & 255, n & 255);
  const u32 = n => out.push((n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255);
  (function w(x) {
    out.push(0x87);
    if (x === null) out.push(0);
    else if (typeof x === 'boolean') out.push(0x0a, x ? 1 : 0);
    else if (typeof x === 'number') { out.push(5); u32(x); }
    else if (typeof x === 'string') { const b = Buffer.from(x); out.push(9); u32(b.length); out.push(...b); }
    else if (Array.isArray(x)) { out.push(6); u16(x.length); x.forEach(w); }
    else { const k = Object.keys(x); out.push(7); u16(k.length); k.forEach(kk => { w(kk); w(x[kk]); }); }
  })(v);
  return Uint8Array.from(out);
}
// Sunucu bildirimi zarfı: dizi(3) [ küçükInt 3, null, [komut, veri] ]
const push = (cmd, arg) =>
  Uint8Array.from([0x87, 0x06, 0x00, 0x03, 0x87, 0x08, 0x03, ...enc(null), ...enc([cmd, arg])]);

const REAL = {
  myId: hex('87 06 00 03 87 08 02 87 05 00 00 00 00 87 06 00 02 87 0a 01 87 07 00 02 87 09 00 00 00 0b 70 6c 61 79 65 72 43 6f 75 6e 74 87 05 00 00 00 04 87 09 00 00 00 08 70 6c 61 79 65 72 49 64 87 05 00 00 00 02'),
  round: hex('87 06 00 03 87 08 03 87 00 87 06 00 02 87 09 00 00 00 0f 73 65 74 43 75 72 72 65 6e 74 52 6f 75 6e 64 87 07 00 02 87 09 00 00 00 06 6e 75 6d 62 65 72 87 05 00 00 00 00 87 09 00 00 00 09 74 75 72 6e 4f 72 64 65 72 87 06 00 04 87 05 00 00 00 00 87 05 00 00 00 02 87 05 00 00 00 01 87 05 00 00 00 03'),
  stack: hex('87 06 00 03 87 08 03 87 00 87 06 00 02 87 09 00 00 00 0c 73 65 74 53 74 61 63 6b 53 69 7a 65 87 05 00 00 00 14'),
  first: hex('87 06 00 03 87 08 03 87 00 87 06 00 02 87 09 00 00 00 0c 73 65 74 46 69 72 73 74 54 69 6c 65 87 0c 00 12 61 6c 74 69 6e 73 74 61 72 2e 54 69 6c 65 44 65 73 63 00 00 00 0b 00 00 00 56 00 00 00 00 02 03 05'),
  tiles: core.b64('hwYAA4cIA4cAhwYAAocJAAAACHNldFRpbGVzhwYAFYcMABJhbHRpbnN0YXIuVGlsZURlc2MAAAALAAAALAAAAAACAgWHDAASYWx0aW5zdGFyLlRpbGVEZXNjAAAACwAAAC0AAAAAAgIChwwAEmFsdGluc3Rhci5UaWxlRGVzYwAAAAsAAAAuAAAAAAICC4cMABJhbHRpbnN0YXIuVGlsZURlc2MAAAALAAAALwAAAAACAwiHDAASYWx0aW5zdGFyLlRpbGVEZXNjAAAACwAAADAAAAAAAgEBhwwAEmFsdGluc3Rhci5UaWxlRGVzYwAAAAsAAAAxAAAAAAIBB4cMABJhbHRpbnN0YXIuVGlsZURlc2MAAAALAAAAMgAAAAACAguHDAASYWx0aW5zdGFyLlRpbGVEZXNjAAAACwAAADMAAAAAAgELhwwAEmFsdGluc3Rhci5UaWxlRGVzYwAAAAsAAAA0AAAAAAIDDIcMABJhbHRpbnN0YXIuVGlsZURlc2MAAAALAAAANQAAAAACAgeHDAASYWx0aW5zdGFyLlRpbGVEZXNjAAAACQAAADYBAAAAAIcMABJhbHRpbnN0YXIuVGlsZURlc2MAAAALAAAANwAAAAACAgiHDAASYWx0aW5zdGFyLlRpbGVEZXNjAAAACwAAADgAAAAAAgAGhwwAEmFsdGluc3Rhci5UaWxlRGVzYwAAAAsAAAA5AAAAAAICB4cMABJhbHRpbnN0YXIuVGlsZURlc2MAAAALAAAAOgAAAAACAgaHDAASYWx0aW5zdGFyLlRpbGVEZXNjAAAACwAAADsAAAAAAgEDhwwAEmFsdGluc3Rhci5UaWxlRGVzYwAAAAsAAAA8AAAAAAIBDYcMABJhbHRpbnN0YXIuVGlsZURlc2MAAAALAAAAPQAAAAACAQWHDAASYWx0aW5zdGFyLlRpbGVEZXNjAAAACwAAAD4AAAAAAgEMhwwAEmFsdGluc3Rhci5UaWxlRGVzYwAAAAsAAAA/AAAAAAIABYcMABJhbHRpbnN0YXIuVGlsZURlc2MAAAALAAAAQAAAAAACAQI='),
  discardNull: hex('87 06 00 03 87 08 03 87 00 87 06 00 02 87 09 00 00 00 10 73 65 74 44 69 73 63 61 72 64 65 64 54 69 6c 65 87 07 00 02 87 09 00 00 00 06 70 6c 61 79 65 72 87 05 00 00 00 00 87 09 00 00 00 04 74 69 6c 65 87 00'),
  discard0: hex('87 06 00 03 87 08 03 87 00 87 06 00 02 87 09 00 00 00 10 73 65 74 44 69 73 63 61 72 64 65 64 54 69 6c 65 87 07 00 02 87 09 00 00 00 06 70 6c 61 79 65 72 87 05 00 00 00 00 87 09 00 00 00 04 74 69 6c 65 87 0c 00 12 61 6c 74 69 6e 73 74 61 72 2e 54 69 6c 65 44 65 73 63 00 00 00 0b 00 00 00 11 00 00 00 00 02 00 01'),
  curPlayer2: hex('87 06 00 03 87 08 03 87 00 87 06 00 02 87 09 00 00 00 10 73 65 74 43 75 72 72 65 6e 74 50 6c 61 79 65 72 87 07 00 03 87 09 00 00 00 06 70 6c 61 79 65 72 87 05 00 00 00 02 87 09 00 00 00 04 74 75 72 6e 87 05 00 00 00 01 87 09 00 00 00 04 74 6f 75 72 87 05 00 00 00 00'),
  phaseTake: hex('87 06 00 03 87 08 03 87 00 87 06 00 02 87 09 00 00 00 0c 73 65 74 54 75 72 6e 50 68 61 73 65 87 07 00 01 87 09 00 00 00 05 70 68 61 73 65 87 09 00 00 00 04 54 41 4b 45'),
  openAmount: hex('87 06 00 03 87 08 03 87 00 87 06 00 02 87 09 00 00 00 0d 73 65 74 4f 70 65 6e 41 6d 6f 75 6e 74 87 07 00 02 87 09 00 00 00 0b 6e 6f 72 6d 61 6c 53 63 6f 72 65 87 05 00 00 00 65 87 09 00 00 00 09 73 61 6d 65 53 63 6f 72 65 87 05 00 00 00 05'),
  hints: hex('87 06 00 03 87 08 03 87 00 87 06 00 02 87 09 00 00 00 0e 73 65 74 41 63 74 69 6f 6e 48 69 6e 74 73 87 0c 00 19 61 6c 74 69 6e 73 74 61 72 2e 4f 6b 65 79 41 63 74 69 6f 6e 48 69 6e 74 73 00 00 00 17 00 00 00 13 7b 22 66 6f 72 52 61 63 6b 54 69 6c 65 73 22 3a 7b 7d 7d'),
  heartbeat: core.b64('hwYAA4cIA4cAhwYAAocJAAAAD3NlcnZlckhlYXJ0QmVhdIcA'),
  lobbyAck: core.b64('hwYAA4cIAocFAAAAAIcGAAKHCgGHAA==')
};

let ok = 0;
const t = (name, fn) => { fn(); ok++; console.log('  ✓ ' + name); };

const st = core.createState();
t('benim koltuğum yanıttan okunur', () => { core.feed(st, REAL.myId); assert.strictEqual(st.mySeat, 2); assert.strictEqual(st.playerCount, 4); });
t('el sırası', () => { core.feed(st, REAL.round); assert.deepStrictEqual(st.turnOrder, [0, 2, 1, 3]); });
t('roundBegin eli sıfırlar', () => { core.feed(st, push('roundBegin', null)); assert.strictEqual(st.inRound, true); });
t('ortadaki taş sayısı', () => { core.feed(st, REAL.stack); assert.strictEqual(st.stackSize, 20); });
t('gösterge sarı 5 → okey sarı 6', () => {
  core.feed(st, REAL.first);
  assert.deepStrictEqual(st.indicator, { id: 0x56, joker: false, color: 3, num: 5 });
  assert.deepStrictEqual(st.okey, { color: 3, num: 6 });
});
t('el: 21 taş, ekrandaki ıstakayla aynı', () => {
  core.feed(st, REAL.tiles);
  assert.strictEqual(st.hand.length, 21);
  const s = st.hand.map(x => x.joker ? 'J' : 'SKMY'[x.color] + x.num).join(' ');
  assert.strictEqual(s, 'M5 M2 M11 Y8 K1 K7 M11 K11 Y12 M7 J M8 S6 M7 M6 K3 K13 K5 K12 S5 K2');
});
t('boş yer temizleme taş eklemez', () => { core.feed(st, REAL.discardNull); assert.deepStrictEqual(st.piles[0], []); });
t('rakip siyah 1 attı', () => {
  core.feed(st, REAL.discard0);
  assert.deepStrictEqual(st.piles[0].map(x => [x.color, x.num]), [[0, 1]]);
  assert.ok(st.seen[0x11]);
});
t('sıra bende, taş çekme aşaması', () => { core.feed(st, REAL.curPlayer2); core.feed(st, REAL.phaseTake); assert.strictEqual(st.currentPlayer, 2); assert.strictEqual(st.phase, 'TAKE'); });
t('açma eşiği 101 / 5 çift', () => { core.feed(st, REAL.openAmount); assert.deepStrictEqual(st.openAmount, { normalScore: 101, sameScore: 5 }); });
t('ipuçları JSON olarak çözülür', () => { assert.deepStrictEqual(core.decode(REAL.hints)[2][1].value, { forRackTiles: {} }); });
t('kalp atışı / lobi onayı durumu bozmaz', () => {
  const before = JSON.stringify({ ...st, recent: 0, updatedAt: 0 });
  assert.strictEqual(core.feed(st, REAL.heartbeat), false);
  core.feed(st, REAL.lobbyAck);
  assert.strictEqual(JSON.stringify({ ...st, recent: 0, updatedAt: 0 }), before);
});
t('setTookDiscardedTile false hiçbir şey almaz', () => {
  core.feed(st, push('setTookDiscardedTile', false));
  assert.strictEqual(st.piles[0].length, 1);
});
t('yerden alma (true): sıradaki oyuncu önceki yığının üstünü alır', () => {
  core.feed(st, push('setTookDiscardedTile', true));
  assert.deepStrictEqual(st.piles[0], []);
  assert.strictEqual(st.takenBy[2].length, 1);
  assert.strictEqual(st.seen[0x11].taken, true);
});
t('yerdeki taş elime geçerse (setTiles) yığından düşer', () => {
  const s2 = core.createState();
  core.feed(s2, REAL.myId); core.feed(s2, REAL.round); core.feed(s2, REAL.discard0);
  assert.strictEqual(s2.piles[0].length, 1);
  core.applyCommand(s2, 'setTiles', [{ id: 0x11, joker: false, color: 0, num: 1 }]);
  assert.strictEqual(s2.piles[0].length, 0);
  assert.strictEqual(s2.takenBy[2][0].id, 0x11);
  core.feed(s2, REAL.discard0); // sunucu aynı taşı tekrar bildirirse geri eklenmez
  assert.strictEqual(s2.piles[0].length, 0);
});
t('null gösterge okeyi silmez', () => {
  core.applyCommand(st, 'setFirstTile', null);
  assert.deepStrictEqual(st.okey, { color: 3, num: 6 });
});
t('TableSetDesc oyunun formatıyla çözülür', () => {
  // Oyunun okuyucusu: int id, string state, list tiles, list originalValue, int creator
  const u32 = n => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const obj = (name, body) => [0x87, 0x0c, 0, name.length, ...Buffer.from(name), ...u32(body.length), ...body];
  const tile = (id, c, n) => obj('altinstar.TileDesc', [...u32(id), 0, ...u32(2), c, n]);
  const joker = id => obj('altinstar.TileDesc', [...u32(id), 1, ...u32(0)]);
  const set = (id, tiles, creator) => obj('altinstar.TableSetDesc', [
    ...u32(id), ...u32(3), ...Buffer.from('new'),
    0, tiles.length, ...[].concat(...tiles),
    0, 0,
    ...u32(creator)
  ]);
  const msg = Uint8Array.from([0x87, 0x06, 0, 3, 0x87, 0x08, 3, 0x87, 0,
    0x87, 0x06, 0, 2, ...enc('setTableSets'),
    0x87, 0x06, 0, 2,
    ...set(7, [tile(1, 1, 4), tile(2, 1, 5), tile(3, 1, 6)], 1),
    ...set(8, [tile(4, 0, 9), joker(5), tile(6, 2, 9)], 3)]);
  core.feed(st, msg);
  assert.strictEqual(st.tableSets.length, 2);
  assert.deepStrictEqual(st.tableSets[0].tiles.map(t => t.num), [4, 5, 6]);
  assert.strictEqual(st.tableSets[0].creator, 1);
  assert.strictEqual(st.tableSets[1].tiles[1].joker, true);
  assert.strictEqual(st.tableTiles.length, 6);
});
t('NormalTile / JokerTile doğrudan da çözülür', () => {
  const u32 = n => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const nt = Uint8Array.from([0x87, 0x0c, 0, 20, ...Buffer.from('altinstar.NormalTile'), ...u32(2), 3, 12]);
  assert.deepStrictEqual(core.decode(nt), { color: 3, num: 12 });
});
t('el ortasında bağlanınca koltuk ve sıra tahmin edilir', () => {
  const s3 = core.createState();
  core.applyCommand(s3, 'setTiles', [{ id: 50, joker: false, color: 1, num: 9 }, { id: 51, joker: false, color: 2, num: 4 }]);
  for (const p of [1, 3, 0, 2]) core.applyCommand(s3, 'setCurrentPlayer', { player: p });
  assert.deepStrictEqual(s3.turnOrder, [1, 3, 0, 2]);
  core.applyCommand(s3, 'setTiles', [{ id: 51, joker: false, color: 2, num: 4 }]); // 50'yi attım
  core.applyCommand(s3, 'setDiscardedTile', { player: 2, tile: { id: 50, joker: false, color: 1, num: 9 } });
  assert.strictEqual(s3.mySeat, 2);
});
t('bozuk mesaj çökertmez', () => { assert.strictEqual(core.feed(st, Uint8Array.from([1, 2, 3])), false); assert.strictEqual(st.errors, 1); });

t('sunucu ipuçları: masaya işlenebilecek taşlar okunur', () => {
  const s4 = core.createState();
  const arg = { $type: 'altinstar.OkeyActionHints', value: { forRackTiles: {
    '17': [['AddToTableSet', { target: 3, position: 'Tail' }]],
    '22': [['ReplaceJoker', { targetSet: 5, joker: 90 }]],
    '30': []
  } } };
  assert.strictEqual(core.applyCommand(s4, 'setActionHints', arg), true);
  assert.deepStrictEqual(s4.actionHints, { 17: [{ how: 'perin sonuna', set: 3 }], 22: [{ how: 'okeyin yerine', set: 5 }] });
  assert.strictEqual(core.applyCommand(s4, 'setActionHints', arg), false); // değişmedi
  core.applyCommand(s4, 'setActionHints', { $type: 'altinstar.OkeyActionHints', value: {} });
  assert.deepStrictEqual(s4.actionHints, {});
});

t('yerden alınacak taş: en son atılan taş izlenir (sıra listesi yanlış olsa bile)', () => {
  const s5 = core.createState();
  s5.turnOrder = [0, 3, 2, 1]; // ters yön: listeye göre 1'in öncesi 2 olurdu
  s5.mySeat = 1;
  const tile = { id: 77, joker: false, color: 2, num: 9 };
  core.applyCommand(s5, 'setDiscardedTile', { player: 0, tile });
  assert.deepStrictEqual(s5.lastDiscard, { player: 0, tile });
  s5.currentPlayer = 1;
  core.applyCommand(s5, 'setTookDiscardedTile', true);
  assert.strictEqual(s5.lastDiscard, null);
  assert.strictEqual(s5.piles[0].length, 0, 'alınan taş yığından düşmeli');
  assert.ok((s5.takenBy[1] || []).some(t => t.id === 77), 'alan oyuncuya yazılmalı');
});
t('masaya koyulan taşlar oyunculara yazılır', () => {
  const s7 = core.createState();
  core.applyCommand(s7, 'roundBegin', null);
  const tl = (id, c, n) => ({ id, joker: false, color: c, num: n });
  s7.currentPlayer = 2;
  core.applyCommand(s7, 'setTableSets', [{ id: 1, state: 'new', creator: 2, tiles: [tl(1, 0, 1), tl(2, 0, 2), tl(3, 0, 3)] }]);
  assert.deepStrictEqual(s7.laid, { 2: 3 });
  assert.strictEqual(s7.laidFromStart, true);
  // koltuk 3 sırasında 2'nin perine işledi
  s7.currentPlayer = 3;
  core.applyCommand(s7, 'setTableSets', [{ id: 1, state: 'new', creator: 2, tiles: [tl(1, 0, 1), tl(2, 0, 2), tl(3, 0, 3), tl(4, 0, 4)] }]);
  assert.deepStrictEqual(s7.laid, { 2: 3, 3: 1 });
  core.applyCommand(s7, 'roundBegin', null);
  assert.deepStrictEqual(s7.laid, {});
});
t('oyuncu adları setPlayerData mesajından okunur', () => {
  const s8 = core.createState();
  // RoomPlayerData gövdesi: long id, int puan, string ad, string avatar ...
  const name = Buffer.from('Tuba Su');
  const body = [0, 0, 0, 0, 0, 0, 0, 42, 0, 0, 3, 232, 0, 0, 0, name.length, ...name, 0, 0, 0, 2, 0x50, 0x42];
  const type = Buffer.from('altinstar.RoomPlayerData');
  const obj = [0x87, 0x0c, 0, type.length, ...type, 0, 0, 0, body.length, ...body];
  const argMap = [0x87, 0x07, 0, 2, ...enc('player'), ...enc(2), ...enc('data'), ...obj];
  const msg = Uint8Array.from([0x87, 0x06, 0x00, 0x03, 0x87, 0x08, 0x03, ...enc(null),
    0x87, 0x06, 0, 2, ...enc('setPlayerData'), ...argMap]);
  assert.strictEqual(core.feed(s8, msg), true);
  assert.deepStrictEqual(s8.names, { 2: 'Tuba Su' });
  // yeni el adları silmez; koltuk boşalınca silinir
  core.applyCommand(s8, 'roundBegin', null);
  assert.strictEqual(s8.names[2], 'Tuba Su');
  core.applyCommand(s8, 'setPlayerData', { player: 2, data: null });
  assert.deepStrictEqual(s8.names, {});
});
t('benden önceki oyuncu sıra değişiminden öğrenilir', () => {
  const s6 = core.createState();
  s6.mySeat = 1;
  core.applyCommand(s6, 'setCurrentPlayer', { player: 3 });
  core.applyCommand(s6, 'setCurrentPlayer', { player: 2 });
  assert.strictEqual(s6.myPrev, null);
  core.applyCommand(s6, 'setCurrentPlayer', { player: 1 });
  assert.strictEqual(s6.myPrev, 2);
});
console.log(`\n${ok} test geçti.`);

// Panel önizlemesi için örnek durum: DUMP=dosya.json node core.test.js
if (process.env.DUMP) {
  core.feed(st, push('setDiscardedTile', { player: 1, tile: null }));
  require('fs').writeFileSync(process.env.DUMP, JSON.stringify({ ...core.snapshot(st), receivedAt: Date.now() }));
}
