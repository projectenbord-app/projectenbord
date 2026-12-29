import { afterEach, describe, expect, test, vi } from 'vitest';
import { Beeldadressen, beeldsoort, haalVormgeving, legeVormStaat, MAX_BEELD, type Beelden, type Kast } from '../src/lib/beelden';
import { maakBord, past, type Project } from '../src/lib/bord';
import { bewaarToken, bewaarVormStaat, leesVormStaat, vergeetApparaat } from '../src/lib/opslag';
import { contrast, isBeeldnaam, kleurenVoor, leesVormgeving, paletkleur } from '../src/lib/vormgeving';
import { voorbeeldVorm } from '../src/lib/voorbeeld';
import { aftellen, regels } from '../src/ui/bord';

const vorm = (projecten: unknown, extra = {}) => JSON.stringify({ versie: 1, projecten, ...extra });

describe('vormgeving.json lezen', () => {
  test('goed bestand', () => {
    const v = leesVormgeving(vorm({ 'repo:a': { naam: 'A', achtergrond: '#14005F', beeld: 'a-1.webp', vorm: 'telefoon' } }, { titel: 'Mijn showroom' }))!;
    expect(v.titel).toBe('Mijn showroom');
    expect(v.projecten.get('repo:a')).toEqual({ naam: 'A', achtergrond: '#14005f', beeld: 'a-1.webp', vorm: 'telefoon' });
    expect(v.overgeslagen).toBe(0);
  });
  test('alles behalve versie is optioneel', () => {
    expect(leesVormgeving('{"versie":1}')).toEqual({ titel: null, projecten: new Map(), overgeslagen: 0 });
  });
  test('onbruikbaar bestand geeft null', () => {
    for (const t of ['', 'x', '[]', 'null', '{}', '{"versie":2}', '{"versie":1,"projecten":[]}', '{"versie":1,"projecten":"a"}']) expect(leesVormgeving(t)).toBeNull();
  });
  test('gevaarlijke waarden vallen weg, de rest blijft', () => {
    const v = leesVormgeving(vorm({
      a: { naam: 'Goed', achtergrond: 'red;background:url(https://x.nl)', tekst: '#fff', accent: '#12345g', beeld: '../geheim.png', vorm: 'script', onbekend: 1, constructor: 'x' },
      b: 'tekst', c: { beeld: 'x.svg', alt: 5 },
    }, { titel: 7 }))!;
    expect(v.projecten.get('a')).toEqual({ naam: 'Goed' });
    expect(v.projecten.has('b')).toBe(false);
    expect(v.overgeslagen).toBe(11);
    expect(v.titel).toBeNull();
  });
  test('__proto__ verandert niets', () => {
    const v = leesVormgeving('{"versie":1,"projecten":{"__proto__":{"naam":"x"},"a":{"__proto__":{"naam":"y"}}}}')!;
    expect(v.projecten.get('a')?.naam).toBeUndefined();
    expect(({} as { naam?: string }).naam).toBeUndefined();
  });
  test('bestandsnamen', () => {
    for (const n of ['a.png', 'A_b-1.JPG', 'x.jpeg', 'x.webp']) expect(isBeeldnaam(n)).toBe(true);
    for (const n of ['a.svg', '../a.png', 'a/b.png', 'a b.png', '.png', 'a.png.exe', 'a.b.png', 'a.png?x', '']) expect(isBeeldnaam(n)).toBe(false);
  });
  test('het voorbeeld gaat door dezelfde controle', () => { expect(voorbeeldVorm().overgeslagen).toBe(0); });
});

describe('kleuren', () => {
  test('contrast', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
  });
  test('te weinig contrast wordt zwart of wit', () => {
    expect(kleurenVoor('a', { achtergrond: '#ffffff', tekst: '#777777' }).tekst).toBe('#000000');
    expect(kleurenVoor('a', { achtergrond: '#14005f', tekst: '#222222' }).tekst).toBe('#ffffff');
    expect(kleurenVoor('a', { achtergrond: '#ffffff', tekst: '#14005f' }).tekst).toBe('#14005f');
  });
  test('een onleesbaar accent wordt de tekstkleur', () => {
    expect(kleurenVoor('a', { achtergrond: '#ffffff', tekst: '#000000', accent: '#ffff00' }).accent).toBe('#000000');
    expect(kleurenVoor('a', { achtergrond: '#14005f', accent: '#28c1e0' }).accent).toBe('#28c1e0');
  });
  test('standaardkleur is vast, gespreid en altijd leesbaar', () => {
    const kleuren = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const k = kleurenVoor(`repo:proef-${i}`);
      expect(k.achtergrond).toBe(paletkleur(`repo:proef-${i}`));
      expect(contrast(k.tekst, k.achtergrond)).toBeGreaterThanOrEqual(4.5);
      kleuren.add(k.achtergrond);
    }
    expect(kleuren.size).toBe(12);
  });
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
function maakKast(begin: Beelden = new Map()): Kast & { inhoud: Beelden } {
  const inhoud = new Map(begin);
  return { inhoud, alles: async () => new Map(inhoud), zet: async (n, b) => { inhoud.set(n, b); }, weg: async (n) => { inhoud.delete(n); }, wis: async () => { inhoud.clear(); } };
}
function server(o: { json?: string | null; lijst?: { name: string; sha: string; size?: number; type?: string }[]; inhoud?: Record<string, Uint8Array>; code?: number }) {
  const paden: string[] = [];
  const haal = (async (u: string | URL | Request) => {
    const pad = String(u).split('/contents/')[1]!;
    paden.push(pad);
    if (o.code) return new Response('{}', { status: o.code });
    if (pad === 'vormgeving.json') return o.json == null ? new Response('{}', { status: 404 }) : new Response(o.json, { headers: { etag: '"v"' } });
    if (pad === 'beelden') return new Response(JSON.stringify((o.lijst ?? []).map((x) => ({ type: 'file', size: 7, ...x }))));
    return new Response(new Uint8Array(o.inhoud?.[pad] ?? PNG));
  }) as typeof fetch;
  return { haal, paden };
}
const basis = { token: 't', wat: 'leestoken' as const, eigenaar: 'iemand', oud: legeVormStaat() };

describe('beelden ophalen', () => {
  const json = vorm({ a: { beeld: 'a.png' }, b: { beeld: 'b.png' } });
  test('downloadt alleen wat een andere sha heeft', async () => {
    const kast = maakKast();
    const s1 = server({ json, lijst: [{ name: 'a.png', sha: '1' }, { name: 'b.png', sha: '1' }, { name: 'ongebruikt.png', sha: '1' }] });
    const een = await haalVormgeving({ ...basis, kast, haal: s1.haal });
    expect(s1.paden.sort()).toEqual(['beelden', 'beelden/a.png', 'beelden/b.png', 'vormgeving.json']);
    expect(een.melding).toBeNull();
    const s2 = server({ json, lijst: [{ name: 'a.png', sha: '1' }, { name: 'b.png', sha: '2' }] });
    const twee = await haalVormgeving({ ...basis, oud: een.staat, kast, haal: s2.haal });
    expect(s2.paden).toEqual(['vormgeving.json', 'beelden', 'beelden/b.png']);
    expect(twee.beelden.get('b.png')?.sha).toBe('2');
    expect(kast.inhoud.get('b.png')?.sha).toBe('2');
  });
  test('ongewijzigd (304) hergebruikt alles', async () => {
    const kast = maakKast();
    const een = await haalVormgeving({ ...basis, kast, haal: server({ json, lijst: [{ name: 'a.png', sha: '1' }, { name: 'b.png', sha: '1' }] }).haal });
    const twee = await haalVormgeving({ ...basis, oud: een.staat, kast, haal: (async () => new Response(null, { status: 304 })) as typeof fetch });
    expect([...twee.beelden.keys()].sort()).toEqual(['a.png', 'b.png']);
  });
  test('beelden die niet meer nodig zijn verdwijnen uit de kast', async () => {
    const kast = maakKast(new Map([['oud.png', { sha: '1', blob: new Blob([]) }]]));
    await haalVormgeving({ ...basis, kast, haal: server({ json, lijst: [] }).haal });
    expect(kast.inhoud.has('oud.png')).toBe(false);
  });
  test('te groot, ontbrekend of geen echt beeld wordt overgeslagen en gemeld', async () => {
    const drie = vorm({ a: { beeld: 'groot.png' }, b: { beeld: 'nep.png' }, c: { beeld: 'weg.png' } });
    const s = server({ json: drie, lijst: [{ name: 'groot.png', sha: '1', size: MAX_BEELD + 1 }, { name: 'nep.png', sha: '1' }], inhoud: { 'beelden/nep.png': new TextEncoder().encode('<svg onload=alert(1)>') } });
    const u = await haalVormgeving({ ...basis, kast: maakKast(), haal: s.haal });
    expect(u.beelden.size).toBe(0);
    expect(u.melding).toContain('3 beelden');
    expect(s.paden).not.toContain('beelden/groot.png');
  });
  test('ontbrekend, geweigerd of ongeldig bestand geeft standaardkleuren met een melding', async () => {
    for (const s of [server({ json: null }), server({ code: 403 }), server({ json: '{kapot' })]) {
      const u = await haalVormgeving({ ...basis, kast: maakKast(), haal: s.haal });
      expect(u.beelden.size).toBe(0);
      expect(u.melding).toBeTruthy();
    }
  });
  test('na wissen tijdens het ophalen komt er niets terug in de kast', async () => {
    const kast = maakKast();
    await haalVormgeving({ ...basis, kast, geldig: () => false, haal: server({ json, lijst: [{ name: 'a.png', sha: '1' }] }).haal });
    expect(kast.inhoud.size).toBe(0);
  });
  test('een volle kast houdt het tonen niet tegen', async () => {
    const kast = { ...maakKast(), zet: async () => { throw new Error('vol'); } };
    const u = await haalVormgeving({ ...basis, kast, haal: server({ json, lijst: [{ name: 'a.png', sha: '1' }] }).haal });
    expect(u.beelden.has('a.png')).toBe(true);
  });
  test('beeldsoort kijkt naar de inhoud', () => {
    expect(beeldsoort(PNG)).toBe('image/png');
    expect(beeldsoort(new Uint8Array([0xff, 0xd8, 0xff]))).toBe('image/jpeg');
    expect(beeldsoort(new TextEncoder().encode('RIFFxxxxWEBP'))).toBe('image/webp');
    expect(beeldsoort(new TextEncoder().encode('<svg>'))).toBeNull();
  });
  test('adressen: zelfde sha houdt zijn adres, oude worden vrijgegeven', () => {
    let n = 0;
    const vrij: string[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++n}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => { vrij.push(u); });
    const a = new Beeldadressen(), blob = new Blob([]);
    a.zet(new Map([['a.png', { sha: '1', blob }], ['b.png', { sha: '1', blob }]]));
    a.zet(new Map([['a.png', { sha: '1', blob }], ['b.png', { sha: '2', blob }]]));
    expect([a.van('a.png'), a.van('b.png'), a.van('c.png'), a.van(undefined)]).toEqual(['blob:1', 'blob:3', null, null]);
    expect(vrij).toEqual([]);
    a.ruimOp();
    expect(vrij).toEqual(['blob:2']);
    vi.restoreAllMocks();
  });
});

describe('apparaat wissen', () => {
  const nepOpslag = () => {
    const doel: Record<string, unknown> = {};
    for (const [k, f] of Object.entries({
      getItem: (x: string) => doel[x] ?? null, setItem: (x: string, w: string) => { doel[x] = w; }, removeItem: (x: string) => { delete doel[x]; },
    })) Object.defineProperty(doel, k, { value: f, enumerable: false });
    vi.stubGlobal('localStorage', doel);
    return doel;
  };
  afterEach(() => { vi.unstubAllGlobals(); });
  const vol = () => maakKast(new Map([['a.png', { sha: '1', blob: new Blob([]) }]]));

  const geenKopie = { lees: async () => null, zet: async () => undefined, wis: async () => undefined };

  test('wist tokens, vormgeving en beelden, maar niets van andere apps', async () => {
    const doel = nepOpslag(), kast = vol();
    doel['andere-app'] = 'blijft';
    bewaarToken('github_pat_x', kast);
    bewaarVormStaat({ ...legeVormStaat(), tekst: '{}' });
    kast.inhoud.set('b.png', { sha: '1', blob: new Blob([]) });
    expect(await vergeetApparaat(kast, geenKopie)).toBe(true);
    expect(Object.keys(doel)).toEqual(['andere-app']);
    expect(kast.inhoud.size).toBe(0);
  });
  test('een ander leestoken wist vormgeving en beelden', () => {
    nepOpslag();
    const kast = vol();
    bewaarVormStaat({ ...legeVormStaat(), tekst: 'oud' });
    bewaarToken('github_pat_y', kast);
    expect(leesVormStaat()).toEqual(legeVormStaat());
    expect(kast.inhoud.size).toBe(0);
  });
  test('meldt het als de beelden niet gewist konden worden', async () => {
    nepOpslag();
    expect(await vergeetApparaat({ ...maakKast(), wis: async () => { throw new Error(); } }, geenKopie)).toBe(false);
  });
});

describe('tekst op een vlak', () => {
  const V = '2027-01-10';
  const p = (x: Partial<Project>): Project => ({ id: 'a', naam: 'A', omschrijving: null, status: 'bezig', deadline: null, laatstGewerkt: '2027-01-06', links: [], resultaat: null, volgendeStap: null, wachtOp: null, problemen: [], soort: 'github', keuze: null, vraag: false, ...x });
  test('hoogstens twee regels', () => {
    expect(regels(p({ volgendeStap: 'Doen' }), V)).toEqual(['Doen']);
    expect(regels(p({}), V)).toEqual(['4 dagen geleden']);
    expect(regels(p({ volgendeStap: 'Doen', deadline: '2027-01-15', wachtOp: 'post' }), V)).toEqual(['Doen', 'Nog 5 dagen. Wacht op: post']);
    expect(regels(p({ volgendeStap: 'Doen', deadline: '2027-01-15' }), V, true)).toEqual(['Doen']);
    expect(regels(p({ status: 'pauze', laatstGewerkt: '2026-11-26' }), V)).toEqual(['45 dagen stil']);
    expect(regels(p({ status: 'klaar' }), V)).toEqual(['Klaar']);
    expect(regels(p({ status: 'klaar', keuze: 'stoppen' }), V)).toEqual(['Gestopt']);
    expect(regels(p({ status: 'idee', omschrijving: 'Een plan' }), V)).toEqual(['Een plan']);
    expect(regels(p({ status: null, problemen: ['x'] }), V)).toEqual(['Status ontbreekt']);
  });
  test('aftellen: morgen, vandaag en te laat', () => {
    expect(aftellen('2027-01-20', V)).toEqual({ groot: '10', tekst: 'dagen tot de deadline', woord: false });
    expect(aftellen('2027-01-11', V)).toEqual({ groot: '1', tekst: 'dag tot de deadline', woord: false });
    expect(aftellen(V, V)).toEqual({ groot: 'Vandaag', tekst: 'is de deadline', woord: true });
    expect(aftellen('2027-01-09', V)).toEqual({ groot: '1', tekst: 'dag te laat', woord: false });
  });
  test('zoeken vindt de nieuwe en de oorspronkelijke naam', () => {
    const q = p({ naam: 'Mooie naam', zoeknaam: 'code-naam' });
    expect([past(q, 'mooie'), past(q, 'code-naam'), past(q, 'anders')]).toEqual([true, true, false]);
    expect(maakBord([q]).nu[0]).toBe(q);
  });
});
