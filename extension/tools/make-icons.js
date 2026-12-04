// Okey taşı ikonlarını üretir (bağımlılık yok). Çalıştır: node extension/tools/make-icons.js
// Çıktı: extension/icons/icon{16,32,48,128}.png
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ---- Şekiller (128x128 tasarım alanında) ----
const COLORS = {
  edge: [176, 160, 124],   // taş kenarı
  body: [248, 241, 222],   // krem gövde
  base: [214, 200, 166],   // alt kalınlık
  red: [209, 49, 44]       // sayı ve nokta
};

function roundRect(x, y, x0, y0, x1, y1, r) {
  const cx = Math.max(x0 + r, Math.min(x, x1 - r));
  const cy = Math.max(y0 + r, Math.min(y, y1 - r));
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
function segment(x, y, ax, ay, bx, by, w) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  const px = ax + t * dx, py = ay + t * dy;
  return (x - px) ** 2 + (y - py) ** 2 <= (w / 2) ** 2;
}

// Bir noktanın rengi (üstteki şekil kazanır); null = saydam
function sample(x, y) {
  if (!roundRect(x, y, 20, 6, 108, 122, 18)) return null;           // dış kenar
  if (!roundRect(x, y, 25, 11, 103, 117, 14)) return COLORS.edge;
  if (y > 102) return COLORS.base;                                   // alt kalınlık
  // "1" rakamı
  if (segment(x, y, 66, 24, 66, 68, 15)) return COLORS.red;
  if (segment(x, y, 66, 25, 50, 37, 13)) return COLORS.red;
  if (segment(x, y, 52, 70, 80, 70, 9)) return COLORS.red;   // taban
  // rakamın altındaki halka (okey taşı süsü)
  const d = (x - 64) ** 2 + (y - 89) ** 2;
  if (d <= 9.5 ** 2 && d >= 4.5 ** 2) return COLORS.red;
  return COLORS.body;
}

// ---- Rasterleştirme (süper örnekleme ile kenar yumuşatma) ----
function render(size) {
  const S = 6; // piksel başına S×S örnek
  const px = Buffer.alloc(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sj = 0; sj < S; sj++) for (let si = 0; si < S; si++) {
        const x = ((i + (si + 0.5) / S) / size) * 128;
        const y = ((j + (sj + 0.5) / S) / size) * 128;
        const c = sample(x, y);
        if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
      }
      const o = (j * size + i) * 4;
      if (a) { px[o] = r / a; px[o + 1] = g / a; px[o + 2] = b / a; }
      px[o + 3] = Math.round((a / (S * S)) * 255);
    }
  }
  return px;
}

// ---- PNG kodlayıcı ----
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bit, RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const out = path.join(__dirname, '..', 'icons');
fs.mkdirSync(out, { recursive: true });
for (const s of [16, 32, 48, 128]) {
  fs.writeFileSync(path.join(out, `icon${s}.png`), png(s, render(s)));
  console.log('icons/icon' + s + '.png');
}
