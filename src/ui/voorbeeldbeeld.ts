import type { Beelden } from '../lib/beelden';

type Teken = (rechthoek: (x: number, y: number, b: number, h: number, kleur: string, straal?: number) => void, c: CanvasRenderingContext2D) => void;

const BEELDEN: Record<string, [number, number, Teken]> = {
  'telefoon.png': [640, 1300, (r) => {
    r(0, 0, 640, 1300, '#f4f1ea'); r(0, 0, 640, 210, '#2f6f63'); r(48, 96, 300, 48, '#ffffff', 10);
    for (let i = 0; i < 6; i++) {
      const y = 250 + i * 170;
      r(32, y, 576, 146, '#ffffff', 24); r(60, y + 32, 82, 82, ['#f2b544', '#e4735b', '#6fa8c9'][i % 3]!, 20);
      r(170, y + 40, 260 + (i % 3) * 50, 24, '#3b4744', 8); r(170, y + 82, 200, 18, '#b5bfbb', 8);
    }
  }],
  'venster.png': [1200, 800, (r) => {
    r(0, 0, 1200, 800, '#ffffff'); r(0, 0, 1200, 72, '#e6e8ee'); r(0, 72, 250, 728, '#f3f4f8');
    for (let i = 0; i < 3; i++) r(28 + i * 36, 26, 20, 20, '#b3b8c6', 10);
    for (let i = 0; i < 5; i++) r(36, 120 + i * 60, 160, 20, i === 1 ? '#5a62d8' : '#c3c8d6', 8);
    r(300, 116, 380, 40, '#262a3b', 10);
    for (let i = 0; i < 8; i++) { r(300, 210 + i * 68, 840, 2, '#dfe2ea'); r(300, 234 + i * 68, 200 + (i % 4) * 60, 20, '#8a90a3', 8); r(1010, 230 + i * 68, 120, 28, i % 3 ? '#cfe9d6' : '#ffdca8', 14); }
  }],
  'icoon.png': [320, 320, (r) => { r(0, 0, 320, 320, '#ffffff'); r(70, 70, 50, 180, '#c2410c', 6); r(132, 90, 50, 160, '#f59e0b', 6); r(194, 60, 56, 190, '#0f766e', 6); }],
  'landschap.png': [1200, 800, (r, c) => {
    r(0, 0, 1200, 800, '#9fd3dd'); r(860, 110, 150, 150, '#ffe08a', 75);
    ([['#5e9c8f', 430, 90], ['#3b7a6b', 540, 70], ['#1f5448', 660, 50]] as const).forEach(([kleur, y, h], i) => {
      c.fillStyle = kleur; c.beginPath(); c.moveTo(0, 800);
      for (let x = 0; x <= 1200; x += 20) c.lineTo(x, y + Math.sin(x / 150 + i * 2) * h);
      c.lineTo(1200, 800); c.fill();
    });
  }],
};

/** Tekent neutrale beelden, zodat er geen afbeeldingen in de code of build hoeven. */
export async function maakVoorbeeldbeelden(): Promise<Beelden> {
  const uit: Beelden = new Map();
  for (const [naam, [b, h, teken]] of Object.entries(BEELDEN)) {
    const doek = document.createElement('canvas');
    doek.width = b; doek.height = h;
    const c = doek.getContext('2d');
    if (!c) return uit;
    teken((x, y, br, ho, kleur, straal = 0) => { c.fillStyle = kleur; c.beginPath(); c.roundRect(x, y, br, ho, straal); c.fill(); }, c);
    const blob = await new Promise<Blob | null>((klaar) => { doek.toBlob(klaar); });
    if (blob) uit.set(naam, { sha: naam, blob });
  }
  return uit;
}
