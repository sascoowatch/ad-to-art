// Draws extension/icons/{16,48,128}.png: a gilt picture frame around a small landscape. No dependencies (own PNG encoder, 4x4 supersampling).
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const hex = (h) => [h >> 16 & 255, h >> 8 & 255, h & 255];
// Returns [r,g,b,a] for a point in 0..1 icon space, or null for transparent.
function shade(x, y) {
  const rr = (cx, cy, hw, hh, r) => { const dx = Math.max(Math.abs(x - cx) - (hw - r), 0), dy = Math.max(Math.abs(y - cy) - (hh - r), 0); return dx * dx + dy * dy <= r * r; };
  if (!rr(.5, .5, .5, .5, .18)) return null;                 // tile
  if (!rr(.5, .5, .40, .40, .03)) return [...hex(0x2b2d42), 255]; // dark background
  if (!rr(.5, .5, .31, .31, .01)) return [...hex(0xd4a73c), 255]; // gold frame
  if (Math.hypot(x - .66, y - .38) < .075) return [...hex(0xf6e7a8), 255]; // sun
  const ridge = .62 - .12 * Math.sin((x - .15) * 5.2);       // far hills
  if (y > ridge && y > .55 + .05 * Math.cos(x * 9)) return [...hex(0x3d6b5a), 255];
  if (y > ridge) return [...hex(0x5b8f7a), 255];
  return [...hex(0x9fc5d9), 255];                             // sky
}
function png(n) {
  const S = 4, raw = Buffer.alloc((n * 4 + 1) * n);
  for (let j = 0; j < n; j++) {
    raw[j * (n * 4 + 1)] = 0;
    for (let i = 0; i < n; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sj = 0; sj < S; sj++) for (let si = 0; si < S; si++) {
        const c = shade((i + (si + .5) / S) / n, (j + (sj + .5) / S) / n);
        if (c) { r += c[0]; g += c[1]; b += c[2]; a += 255; }
      }
      const k = S * S, o = j * (n * 4 + 1) + 1 + i * 4, cnt = a / 255;
      raw.set(cnt ? [r / cnt, g / cnt, b / cnt, a / k] : [0, 0, 0, 0], o);
    }
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = ~0; for (const v of b) c = crcT[(c ^ v) & 255] ^ c >>> 8; return ~c >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const dir = new URL('../extension/icons/', import.meta.url);
mkdirSync(dir, { recursive: true });
for (const n of [16, 48, 128]) writeFileSync(new URL(`${n}.png`, dir), png(n));
console.log('icons written');
