import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Kast } from '../src/lib/beelden';
import type { Codes, Kluis } from '../src/lib/kluis';

const A = `github_pat_${'a'.repeat(30)}`, B = `github_pat_${'b'.repeat(30)}`, C = `github_pat_${'c'.repeat(30)}`;
const LEES = 'projectenbord:leestoken', SCHRIJF = 'projectenbord:schrijftoken';
let ls: Record<string, string>;
let kopie: Codes | null, stuk: boolean;
const kluis: Kluis = {
  lees: async () => { if (stuk) throw new Error(); return kopie; },
  zet: async (c) => { if (stuk) throw new Error(); kopie = c; },
  wis: async () => { if (stuk) throw new Error(); kopie = null; },
};
const kast = { wis: async () => undefined } as unknown as Kast;
const ja = () => true;

beforeEach(() => {
  ls = {}; kopie = null; stuk = false;
  const opslag = { getItem: (k: string) => ls[k] ?? null, setItem: (k: string, v: string) => { ls[k] = v; }, removeItem: (k: string) => { delete ls[k]; } };
  vi.stubGlobal('localStorage', new Proxy(opslag, { ownKeys: () => Object.keys(ls), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }));
});
const lib = () => import('../src/lib/opslag');

describe('tweede plek voor de tokens', () => {
  it('herstelt beide tokens als de gewone opslag leeg is', async () => {
    kopie = { lees: A, schrijf: B };
    expect(await (await lib()).herstelCodes(kluis, ja)).toEqual({ lees: A, schrijf: B });
    expect(ls).toEqual({ [LEES]: A, [SCHRIJF]: B });
  });
  it('maakt een kopie van tokens die er al stonden en meldt dan geen herstel', async () => {
    ls = { [LEES]: A, [SCHRIJF]: B };
    expect(await (await lib()).herstelCodes(kluis, ja)).toBeNull();
    expect(kopie).toEqual({ lees: A, schrijf: B });
  });
  it('laat een nieuwer token in de gewone opslag voorgaan', async () => {
    ls = { [LEES]: C }; kopie = { lees: A, schrijf: B };
    expect(await (await lib()).herstelCodes(kluis, ja)).toEqual({ lees: C, schrijf: B });
    expect(kopie).toEqual({ lees: C, schrijf: B });
  });
  it('doet niets zonder kopie, met een kapotte kopie of zonder IndexedDB', async () => {
    const { herstelCodes } = await lib();
    expect(await herstelCodes(kluis, ja)).toBeNull();
    kopie = { lees: 'onzin', schrijf: null };
    expect(await herstelCodes(kluis, ja)).toBeNull();
    stuk = true;
    expect(await herstelCodes(kluis, ja)).toBeNull();
    expect(ls).toEqual({});
  });
  it('zet niets terug als er tijdens het lezen iets is ingevoerd of gewist', async () => {
    kopie = { lees: A, schrijf: B };
    expect(await (await lib()).herstelCodes(kluis, () => false)).toBeNull();
    expect(ls).toEqual({});
  });
  it('wist beide plekken bij vergeten', async () => {
    ls = { [LEES]: A, [SCHRIJF]: B, 'andere-site': 'x' }; kopie = { lees: A, schrijf: B };
    const { vergeetApparaat, herstelCodes } = await lib();
    expect(await vergeetApparaat(kast, kluis)).toBe(true);
    expect(kopie).toBeNull();
    expect(ls).toEqual({ 'andere-site': 'x' });
    expect(await herstelCodes(kluis, ja)).toBeNull();
  });
  it('haalt vergeten tokens nooit terug, ook niet als het wissen eerst mislukte', async () => {
    ls = { [LEES]: A }; kopie = { lees: A, schrijf: B };
    const { vergeetApparaat, herstelCodes } = await lib();
    stuk = true;
    expect(await vergeetApparaat(kast, kluis)).toBe(false);
    stuk = false;
    expect(await herstelCodes(kluis, ja)).toBeNull();
    expect(kopie).toBeNull();
    expect(ls).toEqual({});
  });
  it('bewaart een nieuw token na vergeten weer dubbel', async () => {
    const { vergeetApparaat, bewaarToken, bewaarKopie, herstelCodes } = await lib();
    stuk = true; await vergeetApparaat(kast, kluis); stuk = false;
    bewaarToken(C, kast); await bewaarKopie(kluis);
    ls = {};
    expect(await herstelCodes(kluis, ja)).toEqual({ lees: C, schrijf: null });
  });
});
