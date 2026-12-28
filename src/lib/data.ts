/** Inhoud van projects.json en het samenvoegen van wijzigingen van twee apparaten. */
export type Waarde = string | string[] | boolean | null;
export type Item = Record<string, Waarde>;
export type Vak = Record<string, Item>;
export const VAKKEN = ['projecten', 'verborgen', 'groepen', 'keuzes'] as const;
export type VakNaam = (typeof VAKKEN)[number];
export type Data = { versie: 1 } & Record<VakNaam, Vak>;

/** Bij een voorstel telt de verste stap, dus daar hoeft niemand over te kiezen. */
const STAPPEN = ['geopend', 'bezig', 'niets', 'klaar'];
const stap = (x: Item) => STAPPEN.indexOf(String(x['keuze']));

export const legeData = (): Data => ({ versie: 1, projecten: {}, verborgen: {}, groepen: {}, keuzes: {} });
export const kopie = (d: Data): Data => structuredClone(d);

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isWaarde = (x: unknown): x is Waarde =>
  x === null || typeof x === 'string' || typeof x === 'boolean' || (Array.isArray(x) && x.every((y) => typeof y === 'string'));

/** null als het bestand niet te vertrouwen is. Het mag dan ook nooit worden overschreven. */
export function leesData(tekst: string): Data | null {
  let j: unknown;
  try { j = JSON.parse(tekst); } catch { return null; }
  if (!isObject(j) || j['versie'] !== 1 || Object.keys(j).some((k) => k !== 'versie' && !(VAKKEN as readonly string[]).includes(k))) return null;
  const uit = legeData();
  for (const vak of VAKKEN) {
    const v = j[vak] ?? {};
    if (!isObject(v)) return null;
    for (const [id, item] of Object.entries(v)) {
      if (id === '__proto__' || !isObject(item) || !Object.entries(item).every(([k, w]) => k !== '__proto__' && isWaarde(w))) return null;
      uit[vak][id] = item as Item;
    }
  }
  return uit;
}

const gesorteerd = (x: unknown): unknown => isObject(x)
  ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, gesorteerd(x[k])])) : x;
export const schrijfData = (d: Data): string => JSON.stringify(gesorteerd(d), null, 2) + '\n';
export const gelijk = (a: unknown, b: unknown): boolean => JSON.stringify(gesorteerd(a)) === JSON.stringify(gesorteerd(b));

export interface Conflict {
  id: string;
  vak: VakNaam;
  item: string;
  /** null: het hele item, bijvoorbeeld hier gewijzigd en daar verwijderd. */
  veld: string | null;
  onze: Item | Waarde | undefined;
  hunne: Item | Waarde | undefined;
}
export type Kant = 'onze' | 'hunne';

/**
 * Drieweg-samenvoeging. Zijn aan beide kanten verschillende dingen gewijzigd, dan blijven beide staan.
 * Is hetzelfde veld verschillend gewijzigd, dan beslist `antwoorden`; zonder antwoord is het een conflict.
 */
export function voegSamen(basis: Data, onze: Data, hunne: Data, antwoorden: Record<string, Kant> = {}): { data: Data; conflicten: Conflict[] } {
  const data = legeData();
  const conflicten: Conflict[] = [];
  const kies = <T extends Item | Waarde | undefined>(c: Omit<Conflict, 'id' | 'onze' | 'hunne'>, b: T, o: T, h: T): T => {
    if (gelijk(o, h) || gelijk(h, b)) return o;
    if (gelijk(o, b)) return h;
    const id = [c.vak, c.item, c.veld ?? ''].join('\n');
    if (!antwoorden[id]) conflicten.push({ ...c, id, onze: o, hunne: h });
    return antwoorden[id] === 'onze' ? o : h;
  };
  for (const vak of VAKKEN) {
    for (const item of new Set([...Object.keys(onze[vak]), ...Object.keys(hunne[vak])])) {
      const b = basis[vak][item], o = onze[vak][item], h = hunne[vak][item];
      let r: Item | undefined;
      // Een keuze en haar datum horen bij elkaar, dus die gaat altijd als geheel.
      if (vak === 'keuzes' && o && h && o['keuze'] === h['keuze']) r = String(o['op']) > String(h['op']) ? o : h;
      else if (item.startsWith('voorstel:') && o && h && !gelijk(o, b) && !gelijk(h, b)) r = stap(o) > stap(h) ? o : h;
      else if (vak !== 'keuzes' && o && h) {
        r = {};
        for (const veld of new Set([...Object.keys(o), ...Object.keys(h)])) {
          const w = kies({ vak, item, veld }, b?.[veld], o[veld], h[veld]);
          if (w !== undefined) r[veld] = w;
        }
      } else r = kies({ vak, item, veld: null }, b, o, h);
      if (r) data[vak][item] = r;
    }
  }
  return { data, conflicten };
}
