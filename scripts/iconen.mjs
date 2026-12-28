// Maakt de iconen in public/. Draaien na een wijziging: node scripts/iconen.mjs
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

// Een mini-showroom op een vlak van 64 bij 64: [x, y, breedte, hoogte, straal, kleur, afgekapt binnen vlak n]
const GROND = '101018';
const VLAKKEN = [
  [9, 9, 27, 46, 7, 'ffd34d'],
  [39, 9, 16, 21.5, 6, 'ff6b4a'],
  [39, 33.5, 16, 21.5, 6, '28c1e0'],
  // Telefoon die onder uit het grote vlak steekt
  [15, 22, 15, 40, 4, '101018', 0],
  [16.8, 23.8, 11.4, 40, 2.4, 'ffffff', 0],
  [18.6, 27, 7.8, 7.8, 1.8, 'f0567f', 0],
  [18.6, 37.4, 7.8, 2.6, 1.3, '101018', 0],
  [18.6, 42.2, 5, 2.6, 1.3, 'a9a9b8', 0],
];
const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));

function binnen([x, y, b, h, r], px, py) {
  const dx = Math.max(x + r - px, px - (x + b - r), 0), dy = Math.max(y + r - py, py - (y + h - r), 0);
  return px >= x && px <= x + b && py >= y && py <= y + h && dx * dx + dy * dy <= r * r;
}
function kleurOp(px, py) {
  for (let i = VLAKKEN.length - 1; i >= 0; i--) {
    const v = VLAKKEN[i];
    if (binnen(v, px, py) && (v[6] === undefined || binnen(VLAKKEN[v[6]], px, py))) return rgb(v[5]);
  }
  return rgb(GROND);
}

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
  const rij = maat * 3 + 1, N = 4; // 4 x 4 metingen per beeldpunt voor gladde randen
  const p = Buffer.alloc(rij * maat);
  for (let j = 0; j < maat; j++) for (let i = 0; i < maat; i++) {
    const som = [0, 0, 0];
    for (let a = 0; a < N * N; a++) {
      const f = (v) => 32 + ((v * 64) / maat - 32) / schaal;
      const k = kleurOp(f(i + ((a % N) + 0.5) / N), f(j + (Math.floor(a / N) + 0.5) / N));
      for (let c = 0; c < 3; c++) som[c] += k[c];
    }
    for (let c = 0; c < 3; c++) p[j * rij + 1 + i * 3 + c] = Math.round(som[c] / (N * N));
  }
  const kop = Buffer.alloc(13);
  kop.writeUInt32BE(maat, 0);
  kop.writeUInt32BE(maat, 4);
  kop.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), blok('IHDR', kop), blok('IDAT', deflateSync(p, { level: 9 })), blok('IEND', Buffer.alloc(0))]);
}

const uit = (naam, inhoud) => writeFileSync(new URL(`../public/${naam}`, import.meta.url), inhoud);
for (const [naam, maat, schaal] of [['app-192', 192, 1.06], ['app-512', 512, 1.06], ['app-masker-512', 512, 0.84], ['app-apple-180', 180, 1.04]]) uit(`${naam}.png`, png(maat, schaal));

const rechthoek = ([x, y, b, h, r, k]) => `<rect x="${x}" y="${y}" width="${b}" height="${h}" rx="${r}" fill="#${k}"/>`;
const [g] = VLAKKEN;
uit('app.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 4 56 56"><clipPath id="g">${rechthoek(g)}</clipPath><rect x="4" y="4" width="56" height="56" rx="12" fill="#${GROND}"/>${VLAKKEN.filter((v) => v[6] === undefined).map(rechthoek).join('')}<g clip-path="url(#g)">${VLAKKEN.filter((v) => v[6] === 0).map(rechthoek).join('')}</g></svg>\n`);
