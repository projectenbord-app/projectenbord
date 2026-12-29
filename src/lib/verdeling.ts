/** Breedte van een vlak: pc (12 kolommen), tussenmaat (2 per rij) en telefoon (2 kolommen). */
export interface Breedte { pc: number; midden: 1 | 2; smal: 1 | 2 }

const herhaal = (n: number, b: number): number[] => Array.from({ length: n }, () => b);

/** Drie per rij. Een rest wordt over de laatste rijen verdeeld, zodat elke rij precies vol is. */
export function drieBreed(n: number): number[] {
  if (n <= 0) return [];
  if (n === 1) return [12];
  if (n % 3 === 0) return herhaal(n, 4);
  return n % 3 === 2 ? [...herhaal(n - 2, 4), 7, 5] : [...herhaal(n - 4, 4), 7, 5, 5, 7];
}

/** Vier per rij, met dezelfde logica voor de rest. */
export function vierBreed(n: number): number[] {
  if (n <= 0) return [];
  if (n === 1) return [12];
  const rest = n % 4;
  if (rest === 0) return herhaal(n, 3);
  if (rest === 1) return [...herhaal(n - 5, 3), 7, 5, 4, 4, 4];
  return [...herhaal(n - rest, 3), ...drieBreed(rest)];
}

/** Eén groep: elke rij vol, zonder grotere eerste plek. */
export const verdeelBlok = (n: number): Breedte[] => drieBreed(n).map((pc, i) => {
  const b = i === n - 1 && n % 2 === 1 ? 2 : 1;
  return { pc, midden: b, smal: b };
});

export interface Aantallen { nu: number; ookBezig: number; zonderStatus: number; pauze: number; ideeen: number; klaar: number }

/** Verdeelt alle vlakken, in de volgorde van het scherm, over rijen zonder gaten. */
export function verdeel(a: Aantallen): Breedte[] {
  const voorop = Math.min(a.nu, 2);
  // De eerste plek (de deadline) is altijd de grootste, daarna de tweede, welk project er ook staat.
  const pc = [
    ...(voorop === 2 ? [7, 5] : drieBreed(voorop)),
    ...drieBreed(a.nu - voorop + a.ookBezig), // het derde project van Nu hoort bij deze rijen
    ...drieBreed(a.zonderStatus), ...vierBreed(a.pauze), ...drieBreed(a.ideeen), ...vierBreed(a.klaar),
  ];
  // Telefoon: heel Nu vol. Tussenmaat: de eerste twee vol. Een oneven rest maakt het laatste vlak breed.
  const paren = (i: number, vol: number): 1 | 2 => (i < vol || (i === pc.length - 1 && (pc.length - vol) % 2 === 1) ? 2 : 1);
  return pc.map((b, i) => ({ pc: b, midden: paren(i, voorop), smal: paren(i, a.nu) }));
}
