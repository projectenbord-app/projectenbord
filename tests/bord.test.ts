import { describe, expect, it } from 'vitest';
import { maakBlokken, maakBord, maakProjecten, past, pasKeuzeToe, projectVanRepo, type Project, type RepoGegevens } from '../src/lib/bord';
import { legeData } from '../src/lib/data';
import { geleden, isDatum, resterend } from '../src/lib/datum';

const p = (naam: string, extra: Partial<Project> = {}): Project => ({
  id: naam, naam, omschrijving: null, status: 'bezig', deadline: null, laatstGewerkt: '2026-12-01', links: [],
  resultaat: null, volgendeStap: null, wachtOp: null, problemen: [], soort: 'github', keuze: null, vraag: false, ...extra,
});
const namen = (l: Project[]) => l.map((x) => x.naam);

describe('maakBord', () => {
  it('zet deadlines voorop en vult aan met laatst gewerkt', () => {
    const b = maakBord([
      p('oud'), p('recent', { laatstGewerkt: '2026-12-20' }), p('ver', { deadline: '2027-06-01' }),
      p('telaat', { deadline: '2026-12-01' }), p('dichtbij', { deadline: '2027-01-10' }),
    ]);
    expect(namen(b.nu)).toEqual(['telaat', 'dichtbij', 'ver']);
    expect(namen(b.ookBezig)).toEqual(['recent', 'oud']);
  });
  it('breekt gelijke deadlines op laatst gewerkt en dan naam', () => {
    const d = { deadline: '2027-01-10' };
    expect(namen(maakBord([p('b', d), p('a', d), p('c', { ...d, laatstGewerkt: '2026-12-09' })]).nu)).toEqual(['c', 'a', 'b']);
  });
  it('verdeelt over de andere vakken', () => {
    const b = maakBord([p('i', { status: 'idee' }), p('k', { status: 'klaar' }), p('z', { status: null }), p('w', { status: 'pauze' })]);
    expect([b.nu, b.ideeen, b.klaar, b.zonderStatus, b.pauze].map(namen)).toEqual([[], ['i'], ['k'], ['z'], ['w']]);
  });
});

it('gebruikt pushed_at als STATUS.md ontbreekt of geen datum heeft', () => {
  const r = { naam: 'x', url: 'https://a.nl/', pushedAt: '2026-11-13T12:00:00Z' };
  expect(projectVanRepo({ ...r, statusTekst: null })).toMatchObject({ status: null, laatstGewerkt: '2026-11-13' });
  expect(projectVanRepo({ ...r, statusTekst: '---\nstatus: bezig\n---' })).toMatchObject({ status: 'bezig', laatstGewerkt: '2026-11-13' });
  expect(projectVanRepo({ ...r, pushedAt: 'null', statusTekst: null }).laatstGewerkt).toMatch(/^19(69|70)/);
});

it('zoekt op alle woorden, zonder op accenten te letten', () => {
  const x = p('tuin', { volgendeStap: 'Ideeën ordenen' });
  expect(past(x, 'ideeen TUIN')).toBe(true);
  expect(past(p('album', { volgendeStap: 'Foto’s van oma' }), 'fotos oma')).toBe(true);
  expect(past(x, 'tuin fiets')).toBe(false);
  expect(past(x, '  ')).toBe(true);
});

it('schrijft datums in gewone taal', () => {
  const v = '2026-12-28';
  expect(['2026-12-28', '2026-12-27', '2026-12-24', '2026-12-07', '2026-10-01', '2025-06-01', '2026-12-30'].map((d) => geleden(d, v)))
    .toEqual(['vandaag', 'gisteren', '4 dagen geleden', '3 weken geleden', '2 maanden geleden', '1 jaar geleden', 'vandaag']);
  expect(['2026-12-28', '2026-12-29', '2027-03-05', '2026-12-27', '2026-12-20'].map((d) => resterend(d, v)))
    .toEqual(['vandaag', 'morgen', 'nog 67 dagen', '1 dag te laat', '8 dagen te laat']);
  expect([isDatum('2028-02-29'), isDatum('2027-02-29'), isDatum('2027-13-01')]).toEqual([true, false, false]);
});

describe('30 dagen niet gewerkt', () => {
  const v = '2026-12-31';
  const vraag = (extra: Partial<Project>, k?: { keuze: string; op: string }) => pasKeuzeToe(p('x', extra), k, v);
  it('vraagt vanaf precies 30 dagen, alleen bij bezig', () => {
    expect(vraag({ laatstGewerkt: '2026-12-02' }).vraag).toBe(false);
    expect(vraag({ laatstGewerkt: '2026-12-01' }).vraag).toBe(true);
    for (const status of ['pauze', 'idee', 'klaar', null] as const) expect(vraag({ status, laatstGewerkt: '2026-01-01' }).vraag).toBe(false);
  });
  it('verbergt de vraag 30 dagen na doorgaan', () => {
    const w = { laatstGewerkt: '2026-10-01' };
    expect(vraag(w, { keuze: 'doorgaan', op: '2026-12-02' })).toMatchObject({ vraag: false, status: 'bezig' });
    expect(vraag(w, { keuze: 'doorgaan', op: '2026-12-01' }).vraag).toBe(true);
  });
});

describe('voorrang van een keuze', () => {
  const k = (keuze: string) => ({ keuze, op: '2026-12-10' });
  const na = (laatstGewerkt: string, keuze: string) => pasKeuzeToe(p('x', { laatstGewerkt }), k(keuze), '2026-12-31');
  it('gaat voor op STATUS.md tot er na de keuze is gewerkt', () => {
    expect(na('2026-11-01', 'pauzeren')).toMatchObject({ status: 'pauze', keuze: 'pauzeren', vraag: false });
    expect(na('2026-12-10', 'stoppen')).toMatchObject({ status: 'klaar', keuze: 'stoppen' });
    expect(na('2026-12-11', 'stoppen')).toMatchObject({ status: 'bezig', keuze: null });
  });
  it('negeert een kapotte keuze', () => {
    expect(pasKeuzeToe(p('x'), { keuze: 'stoppen', op: 'ooit' }, '2026-12-02').status).toBe('bezig');
    expect(na('2026-12-05', 'iets').status).toBe('bezig');
  });
});

describe('maakProjecten', () => {
  const repo = (naam: string, status: string, gewerkt: string, extra = ''): RepoGegevens => ({ naam, url: `https://github.com/i/${naam}`, pushedAt: '2026-01-01T00:00:00Z', statusTekst: `---\nstatus: ${status}\nlaatst_gewerkt: ${gewerkt}\n${extra}---\nVolgende stap: stap ${naam}` });
  const repos = [repo('a', 'klaar', '2026-12-20'), repo('b', 'bezig', '2026-12-10', 'deadline: 2027-02-01\n'), repo('c', 'bezig', '2026-12-05', 'deadline: 2027-01-01\n'), repo('d', 'pauze', '2026-12-01')];
  it('groepeert, verbergt en voegt eigen projecten toe', () => {
    const d = legeData();
    d.groepen['groep:1'] = { naam: 'Samen', repos: ['a', 'b', 'c', 'bestaat-niet'] };
    d.groepen['groep:2'] = { naam: 'Dubbel', repos: ['a'] };
    d.verborgen['d'] = { verborgen: true };
    d.projecten['eigen:1'] = { naam: 'Werkmap', status: 'bezig', laatstGewerkt: '2026-12-30', liveUrl: 'http://onveilig.nl' };
    d.keuzes['repo:b'] = { keuze: 'pauzeren', op: '2026-12-25' };
    const uit = maakProjecten(repos, d, '2026-12-31');
    expect(namen(uit)).toEqual(['a', 'b', 'c', 'Werkmap']);
    expect(uit.map((p) => p.groep?.naam)).toEqual(['Samen', 'Samen', 'Samen', undefined]);
    expect(uit[1]).toMatchObject({ id: 'repo:b', status: 'pauze', keuze: 'pauzeren', volgendeStap: 'stap b' });
    expect(uit[3]!.links).toEqual([]);
  });
  it('zet groepen in blokken: urgentste eerst, de rest achteraan', () => {
    const d = legeData();
    d.groepen['groep:1'] = { naam: 'Rustig', repos: ['a', 'd'] };
    d.groepen['groep:2'] = { naam: 'Druk', repos: ['b', 'c'] };
    d.groepen['groep:3'] = { naam: 'Leeg', repos: ['bestaat-niet'] };
    d.projecten['eigen:1'] = { naam: 'Werkmap', status: 'bezig', laatstGewerkt: '2026-12-30' };
    const blokken = maakBlokken(maakProjecten(repos, d, '2026-12-31'));
    expect(blokken.map((b) => [b.naam, namen(b.leden)])).toEqual([['Druk', ['c', 'b']], ['Rustig', ['d', 'a']], ['Overig', ['Werkmap']]]);
  });
  it('toont alles als er geen projects.json is', () => {
    expect(namen(maakProjecten(repos, legeData(), '2026-12-31'))).toEqual(['a', 'b', 'c', 'd']);
  });
});
