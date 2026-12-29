import { describe, expect, it } from 'vitest';
import { aanvulLink, appLink, leegLink, voorstelLink } from '../src/lib/claude';
import { legeData, leesData, schrijfData, voegSamen, type Vak } from '../src/lib/data';
import type { Project } from '../src/lib/bord';
import { envelopVoor, haalVoorstellen, leesVoorstellen, maandagNa, voorstelSleutel, type Voorstel } from '../src/lib/voorstellen';

const v = (id: string): Voorstel => ({ id, grootte: 'klein', titel: `Titel ${id}`, idee: 'Idee', waarom: 'Waarom', oplevert: 'Oplevert' });
const P = 'repo:weerstation';
const lijst = [v('een'), v('twee'), v('drie')];
const k = (...r: [string, string, string][]): Vak => Object.fromEntries(r.map(([id, keuze, op]) => [voorstelSleutel(P, id), { keuze, op }]));

describe('maandagNa', () => {
  it('geeft altijd een latere maandag', () => {
    expect(maandagNa('2026-12-28')).toBe('2027-01-04'); // zelf maandag
    expect(maandagNa('2026-12-29')).toBe('2027-01-04');
    expect(maandagNa('2027-01-03')).toBe('2027-01-04'); // zondag
    expect(maandagNa('2027-03-27')).toBe('2027-03-29'); // zomertijd
  });
});

describe('envelopVoor', () => {
  it('begint met de eerste, ook weken later', () => {
    expect(envelopVoor(P, lijst, {}, '2026-12-30')).toEqual({ stand: 'dicht', voorstel: lijst[0] });
    expect(envelopVoor(P, lijst, {}, '2027-06-01')).toEqual({ stand: 'dicht', voorstel: lijst[0] });
  });
  it('blijft bij hetzelfde voorstel zolang het open is of loopt', () => {
    expect(envelopVoor(P, lijst, k(['een', 'geopend', '2026-12-28']), '2027-02-01')).toMatchObject({ stand: 'geopend', voorstel: { id: 'een' } });
    expect(envelopVoor(P, lijst, k(['een', 'bezig', '2026-12-28']), '2027-02-01')).toMatchObject({ stand: 'bezig', voorstel: { id: 'een' } });
  });
  it.each(['niets', 'klaar'])('geeft na %s pas de maandag erna de volgende', (keuze) => {
    const keuzes = k(['een', keuze, '2026-12-30']);
    expect(envelopVoor(P, lijst, keuzes, '2026-12-30')).toMatchObject({ stand: 'wacht', vanaf: '2027-01-04', terug: { id: 'een' } });
    expect(envelopVoor(P, lijst, keuzes, '2027-01-03')).toEqual({ stand: 'wacht', vanaf: '2027-01-04', terug: null });
    expect(envelopVoor(P, lijst, keuzes, '2027-01-04')).toMatchObject({ stand: 'dicht', voorstel: { id: 'twee' } });
  });
  it('stapelt niets op en is na de laatste op', () => {
    expect(envelopVoor(P, lijst, k(['een', 'niets', '2026-12-28']), '2027-03-01')).toMatchObject({ voorstel: { id: 'twee' } });
    const alles = k(['een', 'niets', '2026-12-28'], ['twee', 'klaar', '2027-01-04'], ['drie', 'niets', '2027-01-11']);
    expect(envelopVoor(P, lijst, alles, '2027-01-12')).toEqual({ stand: 'op', terug: null, gehad: ['Titel een', 'Titel twee', 'Titel drie'] });
    expect(envelopVoor(P, [...lijst, v('vier')], alles, '2027-01-12')).toMatchObject({ stand: 'wacht', vanaf: '2027-01-18' });
    expect(envelopVoor(P, [], {}, '2027-01-12')).toEqual({ stand: 'op', terug: null, gehad: [] });
  });
  it('houdt projecten uit elkaar', () => {
    expect(envelopVoor('repo:ander', lijst, k(['een', 'niets', '2026-12-28']), '2026-12-28')).toMatchObject({ stand: 'dicht', voorstel: { id: 'een' } });
  });
});

describe('leesVoorstellen', () => {
  it('slaat voorstellen over die niet kloppen', () => {
    const uit = leesVoorstellen(JSON.stringify({ versie: 1, projecten: { [P]: [v('een'), v('een'), { ...v('x'), grootte: 'reus' }, { ...v('y'), idee: '' }, { ...v('z'), titel: 'a'.repeat(81) }, { ...v('FOUT') }, null, v('twee')], kapot: 'tekst' } }));
    expect(uit?.get(P)?.map((x) => x.id)).toEqual(['een', 'twee']);
    expect(uit?.has('kapot')).toBe(false);
  });
  it('weigert een ander bestand', () => {
    for (const t of ['', 'x', '[]', '{"versie":2,"projecten":{}}', '{"versie":1}']) expect(leesVoorstellen(t)).toBeNull();
  });
});

describe('keuzes over voorstellen bewaren', () => {
  const met = (keuze: string) => { const d = legeData(); d.keuzes[voorstelSleutel(P, 'een')] = { keuze, op: '2026-12-28' }; return d; };
  it('blijft leesbaar voor het bord', () => { expect(leesData(schrijfData(met('bezig')))).toEqual(met('bezig')); });
  it('kiest bij twee apparaten de verste stap, zonder vraag', () => {
    expect(voegSamen(legeData(), met('geopend'), met('niets'))).toEqual({ data: met('niets'), conflicten: [] });
    expect(voegSamen(met('geopend'), met('klaar'), met('bezig'))).toEqual({ data: met('klaar'), conflicten: [] });
  });
  it('laat ongedaan maken staan', () => {
    expect(voegSamen(met('niets'), met('geopend'), met('niets')).data).toEqual(met('geopend'));
  });
});

describe('haalVoorstellen', () => {
  const doe = (status: number, tekst = '') => haalVoorstellen({ token: 't', wat: 'leestoken', eigenaar: 'voorbeeld', oud: { etag: 'a', tekst: 'oud' },
    haal: () => Promise.resolve(new Response(status === 304 ? null : tekst, { status, headers: { etag: 'b' } })) });
  it('leest nieuw, houdt oud en kan zonder', async () => {
    expect(await doe(200, 'nieuw')).toEqual({ etag: 'b', tekst: 'nieuw' });
    expect(await doe(304)).toEqual({ etag: 'a', tekst: 'oud' });
    expect(await doe(404)).toEqual({ etag: null, tekst: null });
    await expect(doe(500)).rejects.toThrow('code 500');
  });
});

describe('links voor voorstellen', () => {
  const p = { resultaat: null, volgendeStap: 'Regenmeter ijken', wachtOp: 'Nog bepalen', id: P, naam: 'Weerstation', omschrijving: null, links: [{ tekst: 'GitHub', url: 'https://github.com/voorbeeld/weerstation' }] } as unknown as Project;
  const lees = (l: string) => new URL(l).searchParams;
  it('zet het voorstel in de opdracht', () => {
    const l = voorstelLink(p, v('een'), 'Meet de regen.'), q = lees(l).get('q')!;
    expect(l).toMatch(/^https:\/\/claude\.ai\/new\?q=/);
    expect(q).toMatch(/^Schrijf een prompt voor Claude Code om dit voorstel uit te werken/);
    for (const t of ['Titel een', 'Over het project: Meet de regen.', 'Repository: voorbeeld/weerstation', 'Volgende stap: Regenmeter ijken', 'zet niets online zonder mijn akkoord']) expect(q).toContain(t);
    expect(q).not.toContain('Wacht op:');
  });
  it('opent de chat in de app en Claude Code met het project', () => {
    const l = voorstelLink(p, v('een')), android = appLink(l, 'android')!;
    expect(appLink(l, 'pc')).toBe(l.replace('https://', 'claude://'));
    expect(android.split('#')[0]).toBe(l.replace('https:', 'intent:'));
    expect(android).toContain('#Intent;scheme=https;package=com.anthropic.claude;');
    expect(appLink(l, 'ios')).toBeNull();
    expect(appLink(leegLink(p), 'pc')).toBe('claude://code/new?repo=voorbeeld%2Fweerstation');
  });
  it('vraagt om nieuwe zonder de oude te herhalen', () => {
    const l = aanvulLink(p, 'voorbeeld/projectenbord-data', ['Titel een']), q = lees(l).get('q')!;
    expect(l).toMatch(/^https:\/\/claude\.ai\/new\?q=/);
    for (const t of ['kom daar niet mee terug: Titel een.', 'voorstellen.json in de repository voorbeeld/projectenbord-data', 'onder "repo:weerstation"', 'tot 700 tekens']) expect(q).toContain(t);
    expect(q).not.toContain('werk STATUS.md bij');
  });
  it('opent Claude Code voor nieuwe voorstellen met beide repositories, in de browser', () => {
    const l = leegLink(p, 'voorbeeld/projectenbord-data');
    expect(lees(l).get('repositories')).toBe('voorbeeld/weerstation,voorbeeld/projectenbord-data');
    expect(appLink(l, 'android')).toBeNull();
    expect(leegLink({ ...p, links: [] }, 'voorbeeld/projectenbord-data')).toBe('https://claude.ai/code/new?repo=voorbeeld%2Fprojectenbord-data');
  });
});
