import {deflateSync} from 'node:zlib';
import {mkdirSync, writeFileSync} from 'node:fs';

const directory = new URL('../public/icons/', import.meta.url);
mkdirSync(directory, {recursive: true});
const checksums = Array.from({length: 256}, (_, value) => {
  for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value >>> 0;
});
const u32 = (value) => { const bytes = Buffer.alloc(4); bytes.writeUInt32BE(value); return bytes; };
const chunk = (type, data) => {
  const content = Buffer.concat([Buffer.from(type), data]);
  let crc = 0xffffffff;
  for (const byte of content) crc = (crc >>> 8) ^ checksums[(crc ^ byte) & 255];
  return Buffer.concat([u32(data.length), content, u32((crc ^ 0xffffffff) >>> 0)]);
};
const sCurve = (x) => Math.max(0, Math.min(1, x));
const seg = (x, y, a, b, c, d) => {
  const t = sCurve(((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2));
  return Math.hypot(x - a - t * (c - a), y - b - t * (d - b));
};
function icon(size, maskable = false) {
  const image = Buffer.alloc(size * (1 + size * 4));
  const width = 0.74 / size;
  const bg = [16, 24, 38], fg = [129, 229, 212];
  const weight = maskable ? .041 : .045;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = (col + .5) / size, y = (row + .5) / size;
      const radius = Math.hypot(x - .5, y - .5);
      const glow = Math.max(0, 1 - radius * 2.66);
      const branch = Math.min(seg(x, y, .31, .62, .43, .62), seg(x, y, .43, .62, .53, .43), seg(x, y, .53, .43, .67, .43));
      const dot = Math.hypot(x - .68, y - .615);
      const shape = sCurve((weight + width - Math.min(branch, dot + .009)) / (2 * width));
      const offset = row * (1 + size * 4) + 1 + col * 4;
      for (let channel = 0; channel < 3; channel++) {
        const base = bg[channel] + [6, 26, 28][channel] * glow;
        image[offset + channel] = Math.round(base * (1 - shape) + fg[channel] * shape);
      }
      image[offset + 3] = 255;
    }
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.concat([u32(size), u32(size), Buffer.from([8, 6, 0, 0, 0])])), chunk('IDAT', deflateSync(image)), chunk('IEND', Buffer.alloc(0))]);
}
for (const [name, size, maskable] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['maskable-512.png', 512, true]]) {
  writeFileSync(new URL(name, directory), icon(size, maskable));
}
