import { describe, expect, test } from 'vitest';
import { haalVormgeving, legeVormStaat, MAX_BEELD, type Beelden, type Kast } from '../src/lib/beelden';
import { eigenSleutel, filmSleutel, haalEigenBeelden, isActueel, MAX_FILM } from '../src/lib/eigenbeeld';
import { vormVoor } from '../src/ui/bord';

const PNG = [0x89, 0x50, 0x4e, 0x47, 1, 2];
const bestand = (sha: string, bytes = PNG, extra = {}) => ({ type: 'file', sha, size: bytes.length, encoding: 'base64', content: `${btoa(String.fromCharCode(...bytes))}\n`, ...extra });
function maakKast(): Kast & { inhoud: Beelden } {
  const inhoud: Beelden = new Map();
  return { inhoud, alles: async () => new Map(inhoud), zet: async (n, b) => { inhoud.set(n, b); }, weg: async (n) => { inhoud.delete(n); }, wis: async () => { inhoud.clear(); } };
}
function server(antwoorden: Record<string, unknown>) {
  const gevraagd: string[] = [];
  const haal = (async (u: string | URL | Request) => {
    if (String(u).includes('/git/blobs/')) { const b = antwoorden[String(u).split('/').pop()!]; return b ? new Response(Uint8Array.from(b as number[])) : new Response('{}', { status: 502 }); }
    const [repo, pad] = String(u).split('/repos/')[1]!.split('/contents/') as [string, string];
    const naam = pad === 'bord.webp' ? repo : `${repo}:${pad.split('.')[1]}`;
    if (pad === 'bord.webp') gevraagd.push(naam);
    const a = antwoorden[naam];
    return typeof a === 'number' ? new Response('{}', { status: a }) : a ? new Response(JSON.stringify(a)) : new Response('{}', { status: 404 });
  }) as typeof fetch;
  return { haal, gevraagd };
}
const repo = (naam: string, pushedAt = '1') => ({ naam: `ik/${naam}`, pushedAt });
const K = (n: string) => eigenSleutel(`ik/${n}`);

describe('beeld uit het project zelf', () => {
  test('vraagt pas opnieuw na een nieuwe push en vervangt dan het beeld', async () => {
    const kast = maakKast();
    const s1 = server({ 'ik/a': bestand('s1') });
    const een = await haalEigenBeelden({ token: 't', repos: [repo('a'), repo('b')], oud: {}, kast, haal: s1.haal });
    expect(s1.gevraagd.sort()).toEqual(['ik/a', 'ik/b']);
    expect([...een.beelden.keys()]).toEqual([K('a')]);
    const s2 = server({});
    const twee = await haalEigenBeelden({ token: 't', repos: [repo('a'), repo('b')], oud: een.staat, kast, haal: s2.haal });
    expect(s2.gevraagd).toEqual([]);
    expect(twee.beelden.get(K('a'))?.sha).toBe('s1');
    const s3 = server({ 'ik/a': bestand('s2') });
    const drie = await haalEigenBeelden({ token: 't', repos: [repo('a', '2'), repo('b')], oud: twee.staat, kast, haal: s3.haal });
    expect(s3.gevraagd).toEqual(['ik/a']);
    expect(drie.beelden.get(K('a'))?.sha).toBe('s2');
    expect(kast.inhoud.get(K('a'))?.sha).toBe('s2');
  });
  test('weggehaald bestand of project verdwijnt, gewone beelden blijven', async () => {
    const kast = maakKast();
    const een = await haalEigenBeelden({ token: 't', repos: [repo('a'), repo('b')], oud: {}, kast, haal: server({ 'ik/a': bestand('1'), 'ik/b': bestand('1') }).haal });
    kast.inhoud.set('gewoon.png', { sha: '1', blob: new Blob([]) });
    const twee = await haalEigenBeelden({ token: 't', repos: [repo('a', '2')], oud: een.staat, kast, haal: server({}).haal });
    expect(twee.beelden.size).toBe(0);
    expect([...kast.inhoud.keys()]).toEqual(['gewoon.png']);
  });
  test('de vormgeving ruimt eigen beelden niet op', async () => {
    const kast = maakKast();
    kast.inhoud.set(K('a'), { sha: '1', blob: new Blob([]) });
    await haalVormgeving({ token: 't', wat: 'leestoken', eigenaar: 'ik', oud: legeVormStaat(), kast, haal: (async () => new Response('{"versie":1}')) as typeof fetch });
    expect(kast.inhoud.has(K('a'))).toBe(true);
  });
  test('te groot of geen beeld: overgeslagen en gemeld, ook de volgende keer', async () => {
    const kast = maakKast();
    const s = server({ 'ik/groot': bestand('1', PNG, { size: MAX_BEELD + 1 }), 'ik/svg': bestand('1', [...'<svg onload=x>'].map((c) => c.charCodeAt(0))), 'ik/map': [{ name: 'x' }], 'ik/kapot': bestand('1', PNG, { content: '***' }) });
    const repos = ['groot', 'svg', 'map', 'kapot'].map((n) => repo(n));
    const een = await haalEigenBeelden({ token: 't', repos, oud: {}, kast, haal: s.haal });
    expect(een.beelden.size).toBe(0);
    for (const n of ['groot', 'svg', 'map', 'kapot']) expect(een.melding).toContain(n);
    const twee = await haalEigenBeelden({ token: 't', repos, oud: een.staat, kast, haal: server({}).haal });
    expect(twee.melding).toBe(een.melding);
  });
  test('bij een storing blijft het oude beeld staan en volgt later een nieuwe poging', async () => {
    const kast = maakKast();
    const een = await haalEigenBeelden({ token: 't', repos: [repo('a')], oud: {}, kast, haal: server({ 'ik/a': bestand('1') }).haal });
    const twee = await haalEigenBeelden({ token: 't', repos: [repo('a', '2')], oud: een.staat, kast, haal: server({ 'ik/a': 500 }).haal });
    expect(twee.beelden.get(K('a'))?.sha).toBe('1');
    const s = server({ 'ik/a': bestand('2') });
    const drie = await haalEigenBeelden({ token: 't', repos: [repo('a', '2')], oud: twee.staat, kast, haal: s.haal });
    expect(drie.beelden.get(K('a'))?.sha).toBe('2');
  });
  test('na wissen komt er niets terug in de kast', async () => {
    const kast = maakKast();
    await haalEigenBeelden({ token: 't', repos: [repo('a')], oud: {}, kast, geldig: () => false, haal: server({ 'ik/a': bestand('1') }).haal });
    expect(kast.inhoud.size).toBe(0);
  });
  describe('beweging', () => {
    const WEBM = [0x1a, 0x45, 0xdf, 0xa3, 1];
    const svg = (t: string) => [...t].map((c) => c.charCodeAt(0));
    const F = (n: string) => filmSleutel(`ik/${n}`);
    test('haalt een filmpje of tekening naast het plaatje op en bewaart die', async () => {
      const kast = maakKast();
      const s = server({ 'ik/a': bestand('1'), 'ik/a:webm': bestand('f1', WEBM), 'ik/b': bestand('1'), 'ik/b:svg': bestand('f2', svg('<svg xmlns=""/>')), 'ik/c:webm': bestand('f3', WEBM) });
      const u = await haalEigenBeelden({ token: 't', repos: [repo('a'), repo('b'), repo('c')], oud: {}, kast, haal: s.haal });
      expect(u.beelden.get(F('a'))?.blob.type).toBe('video/webm');
      expect(u.beelden.get(F('b'))?.blob.type).toBe('image/svg+xml');
      expect(u.beelden.has(F('c'))).toBe(false); // zonder plaatje geen beweging
      expect(u.melding).toBeNull();
      expect([isActueel(u.staat, F('a'), 'f1'), isActueel(u.staat, F('a'), 'oud'), isActueel(u.staat, K('a'), '1'), isActueel(u.staat, 'a.png', '1')]).toEqual([true, false, true, false]);
      const twee = await haalEigenBeelden({ token: 't', repos: [repo('a')], oud: u.staat, kast, haal: server({}).haal });
      expect(twee.beelden.get(F('a'))?.sha).toBe('f1');
      expect(kast.inhoud.has(F('b'))).toBe(false);
    });
    test('een groot filmpje komt uit een tweede vraag', async () => {
      const kast = maakKast(), groot = bestand('groot1', [], { size: 2_500_000, encoding: 'none', content: '' });
      const mis = await haalEigenBeelden({ token: 't', repos: [repo('a')], oud: {}, kast, haal: server({ 'ik/a': bestand('1'), 'ik/a:webm': groot }).haal });
      expect([mis.beelden.has(F('a')), mis.melding]).toEqual([false, null]);
      const u = await haalEigenBeelden({ token: 't', repos: [repo('a')], oud: mis.staat, kast, haal: server({ 'ik/a': bestand('1'), 'ik/a:webm': groot, groot1: WEBM }).haal });
      expect(u.beelden.get(F('a'))?.blob.size).toBe(WEBM.length);
      const drie = await haalEigenBeelden({ token: 't', repos: [repo('a', '2')], oud: u.staat, kast, haal: server({ 'ik/a': bestand('1'), 'ik/a:webm': groot }).haal });
      expect(drie.beelden.get(F('a'))?.sha).toBe('groot1'); // zelfde filmpje: niet nog eens ophalen
    });
    test('kijkt één keer opnieuw als een oudere versie nog geen beweging kende', async () => {
      const kast = maakKast();
      kast.inhoud.set(K('a'), { sha: '1', blob: new Blob([]) });
      const u = await haalEigenBeelden({ token: 't', repos: [repo('a')], oud: { 'ik/a': { push: '1', sha: '1' } }, kast, haal: server({ 'ik/a': bestand('1'), 'ik/a:webm': bestand('f1', WEBM) }).haal });
      expect(u.beelden.get(F('a'))?.sha).toBe('f1');
    });
    test('ongeldige beweging: het plaatje blijft en er komt een melding', async () => {
      const s = server({ 'ik/a': bestand('1'), 'ik/a:webm': bestand('f', svg('<html>')), 'ik/b': bestand('1'), 'ik/b:svg': bestand('f', svg('<html>')), 'ik/c': bestand('1'), 'ik/c:webm': bestand('f', WEBM, { size: MAX_FILM + 1 }) });
      const u = await haalEigenBeelden({ token: 't', repos: [repo('a'), repo('b'), repo('c')], oud: {}, kast: maakKast(), haal: s.haal });
      expect([...u.beelden.keys()].sort()).toEqual([K('a'), K('b'), K('c')]);
      expect(u.melding).toContain('a, b, c');
    });
    test('storing bij de beweging: de oude blijft en later volgt een nieuwe poging', async () => {
      const kast = maakKast();
      const een = await haalEigenBeelden({ token: 't', repos: [repo('a')], oud: {}, kast, haal: server({ 'ik/a': bestand('1'), 'ik/a:webm': bestand('f1', WEBM) }).haal });
      const twee = await haalEigenBeelden({ token: 't', repos: [repo('a', '2')], oud: een.staat, kast, haal: server({ 'ik/a': bestand('1'), 'ik/a:webm': 500 }).haal });
      expect(twee.beelden.get(F('a'))?.sha).toBe('f1');
      const drie = await haalEigenBeelden({ token: 't', repos: [repo('a', '2')], oud: twee.staat, kast, haal: server({ 'ik/a': bestand('1') }).haal });
      expect(drie.beelden.has(F('a'))).toBe(false);
      expect(kast.inhoud.has(F('a'))).toBe(false);
    });
  });
  test('vorm volgt uit de verhouding', () => {
    expect([vormVoor(640, 1385), vormVoor(1200, 750), vormVoor(320, 320)]).toEqual(['telefoon', 'venster', 'icoon']);
  });
});
