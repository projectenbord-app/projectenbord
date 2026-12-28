// Maakt de PNG-iconen in public/. Draaien na een wijziging: node scripts/iconen.mjs
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const VLAK = [[0, 0, 64, 64, '0b2533'], [10, 11, 44, 20, 'ffc917'], [10, 38, 26, 5, 'e8eef0'], [10, 48, 17, 5, 'e8eef0']];
const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const blok = (soort, data) => {
  const t = Buffer.concat([Buffer.from(soort), data]);
  const uit = Buffer.alloc(t.length + 8);
  uit.writeUInt32BE(data.length);
  t.copy(uit, 4);
  uit.writeUInt32BE(crc32(t), t.length + 4);
  return uit;
};

/** schaal < 1 laat rand over, zodat een rond masker niets afsnijdt. */
function png(maat, schaal = 1) {
  const rij = maat * 3 + 1;
  const p = Buffer.alloc(rij * maat);
  VLAK.forEach(([x, y, b, h, kleur], n) => {
    const f = (v) => Math.round((n ? 32 + (v - 32) * schaal : v) * maat / 64);
    for (let j = f(y); j < f(y + h); j++) for (let i = f(x); i < f(x + b); i++) p.set(rgb(kleur), j * rij + 1 + i * 3);
  });
  const kop = Buffer.alloc(13);
  kop.writeUInt32BE(maat, 0);
  kop.writeUInt32BE(maat, 4);
  kop.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), blok('IHDR', kop), blok('IDAT', deflateSync(p, { level: 9 })), blok('IEND', Buffer.alloc(0))]);
}

for (const [naam, maat, schaal] of [['icoon-192', 192], ['icoon-512', 512], ['icoon-masker-512', 512, 0.74], ['icoon-apple-180', 180, 0.9]]) {
  writeFileSync(new URL(`../public/${naam}.png`, import.meta.url), png(maat, schaal));
}
