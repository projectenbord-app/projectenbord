import { describe, expect, test } from 'vitest';
import { drieBreed, vierBreed, verdeel, type Aantallen, verdeelBlok } from '../src/lib/verdeling';

/** Vult rijen van links naar rechts en geeft de breedte van elke rij. */
function rijen(b: number[], vol: number): number[] {
  const uit: number[] = [];
  let nu = 0;
  for (const x of b) { if (nu + x > vol) { uit.push(nu); nu = 0; } nu += x; }
  return nu ? [...uit, nu] : uit;
}
const nul: Aantallen = { nu: 0, ookBezig: 0, zonderStatus: 0, pauze: 0, ideeen: 0, klaar: 0 };

describe('rijverdeling', () => {
  test('de afgesproken verdelingen', () => {
    expect([1, 2, 3, 4, 5].map(drieBreed)).toEqual([[12], [7, 5], [4, 4, 4], [7, 5, 5, 7], [4, 4, 4, 7, 5]]);
    expect([1, 2, 3, 4, 5].map(vierBreed)).toEqual([[12], [7, 5], [4, 4, 4], [3, 3, 3, 3], [7, 5, 4, 4, 4]]);
  });
  test('0 tot en met 13 projecten vullen elke rij precies', () => {
    for (let n = 0; n <= 13; n++) {
      for (const f of [drieBreed, vierBreed]) {
        expect(f(n)).toHaveLength(n);
        expect(rijen(f(n), 12).every((r) => r === 12)).toBe(true);
      }
    }
  });
  test('een blok heeft geen gaten', () => {
    for (let n = 0; n <= 13; n++) {
      const b = verdeelBlok(n);
      expect(b).toHaveLength(n);
      expect(rijen(b.map((x) => x.pc), 12).every((r) => r === 12)).toBe(true);
      for (const k of ['midden', 'smal'] as const) expect(rijen(b.map((x) => x[k]), 2).every((r) => r === 2)).toBe(true);
    }
  });
  test('geen gaten, hoe de projecten ook over de groepen zijn verdeeld', () => {
    for (let n = 0; n <= 13; n++) {
      for (let nu = 0; nu <= Math.min(3, n); nu++) {
        for (let bezig = 0; bezig <= (nu === 3 ? n - nu : 0); bezig++) {
          for (let pauze = 0; pauze <= n - nu - bezig; pauze++) {
            const rest = n - nu - bezig - pauze;
            for (const a of [{ klaar: rest }, { ideeen: rest }, { zonderStatus: rest }, { ideeen: rest >> 1, klaar: rest - (rest >> 1) }]) {
              const b = verdeel({ ...nul, nu, ookBezig: bezig, pauze, ...a });
              expect(b).toHaveLength(n);
              expect(rijen(b.map((x) => x.pc), 12).every((r) => r === 12)).toBe(true);
              expect(rijen(b.map((x) => x.midden), 2).every((r) => r === 2)).toBe(true);
              expect(rijen(b.map((x) => x.smal), 2).every((r) => r === 2)).toBe(true);
            }
          }
        }
      }
    }
  });
  test('Nu is op de telefoon altijd vol en het derde project staat bij Ook bezig', () => {
    const b = verdeel({ ...nul, nu: 3, ookBezig: 2 });
    expect(b.map((x) => x.pc)).toEqual([7, 5, 4, 4, 4]);
    expect(b.map((x) => x.midden)).toEqual([2, 2, 1, 1, 2]);
    expect(b.map((x) => x.smal)).toEqual([2, 2, 2, 1, 1]);
  });
});
