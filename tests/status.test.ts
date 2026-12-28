import { describe, expect, it } from 'vitest';
import { heeftInhoud, leesStatus, veiligeUrl } from '../src/lib/status';

const goed = `---
status: bezig
deadline: 2027-03-05
laatst_gewerkt: 2026-12-28
live_url: https://voorbeeld.nl
---
Laatste resultaat: één zin
Volgende stap: één concrete stap: met dubbele punt
Wacht op: niets
`;

describe('leesStatus', () => {
  it('leest het afgesproken formaat', () => {
    expect(leesStatus(goed)).toEqual({
      status: 'bezig', deadline: '2027-03-05', laatstGewerkt: '2026-12-28', liveUrl: 'https://voorbeeld.nl/',
      resultaat: 'één zin', volgendeStap: 'één concrete stap: met dubbele punt', wachtOp: 'niets', problemen: [],
    });
  });
  it('kan tegen Windows-regeleinden, BOM en aanhalingstekens', () => {
    const s = leesStatus('\uFEFF' + goed.replace('bezig', '"Bezig"').replaceAll('\n', '\r\n'));
    expect(s.status).toBe('bezig');
    expect(s.problemen).toEqual([]);
  });
  it('mag zonder deadline en live_url', () => {
    const s = leesStatus('---\nstatus: klaar\nlaatst_gewerkt: 2026-01-02\n---\n');
    expect(s).toMatchObject({ status: 'klaar', deadline: null, liveUrl: null, volgendeStap: null, problemen: [] });
  });
  it.each([
    ['ontbrekend', null], ['leeg', ''], ['zonder kop', 'Volgende stap: iets'], ['kop niet gesloten', '---\nstatus: bezig\n'],
    ['onbekende status', '---\nstatus: druk\nlaatst_gewerkt: 2026-01-02\n---'], ['rommel', '\u0000{{<x>'],
  ])('%s geeft geen status, maar ook geen fout', (_, tekst) => {
    const s = leesStatus(tekst);
    expect(s.status).toBeNull();
    expect(s.problemen.length).toBeGreaterThan(0);
  });
  it('negeert onmogelijke datums maar houdt de rest', () => {
    const s = leesStatus('---\nstatus: pauze\ndeadline: 2027-02-30\nlaatst_gewerkt: gisteren\n---\nVolgende stap: x');
    expect(s).toMatchObject({ status: 'pauze', deadline: null, laatstGewerkt: null, volgendeStap: 'x' });
    expect(s.problemen).toHaveLength(2);
  });
});

it('staat alleen https-links toe', () => {
  for (const u of ['http://a.nl', 'javascript:alert(1)', 'data:text/html,x', '//a.nl', 'https://ik:geheim@a.nl', '']) expect(veiligeUrl(u)).toBeNull();
  expect(veiligeUrl('https://a.nl/b')).toBe('https://a.nl/b');
});

it('herkent lege invulling', () => {
  for (const t of [null, 'niets', 'Nog bepalen', 'Nog te bepalen.', '']) expect(heeftInhoud(t || null)).toBe(false);
  expect(heeftInhoud('Akkoord van Sam')).toBe(true);
});
