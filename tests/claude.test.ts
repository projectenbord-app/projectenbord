import { describe, expect, it } from 'vitest';
import type { Project } from '../src/lib/bord';
import { claudeLinks, reposVan } from '../src/lib/claude';

const p = (extra: Partial<Project> = {}): Project => ({
  id: 'repo:weerstation', naam: 'Weerstation', omschrijving: null, status: 'bezig', deadline: null, laatstGewerkt: '2026-12-01',
  links: [{ tekst: 'Open app', url: 'https://example.com/app' }, { tekst: 'GitHub', url: 'https://github.com/voorbeeld/weerstation' }],
  resultaat: null, volgendeStap: null, wachtOp: null, problemen: [], soort: 'github', keuze: null, vraag: false, ...extra,
});
const lees = (l: string | null) => new URL(l!).searchParams;

describe('claudeLinks', () => {
  it('geeft geen link zonder volgende stap of wacht op', () => {
    expect(claudeLinks(p({ volgendeStap: 'Nog bepalen', wachtOp: 'niets' }))).toEqual({ stap: null, wacht: null });
  });
  it('zet de volgende stap en de repository klaar', () => {
    const l = claudeLinks(p({ volgendeStap: 'Grafiek tekenen' }));
    expect(l.wacht).toBeNull();
    expect(l.stap).toMatch(/^https:\/\/claude\.ai\/code\?/);
    expect(lees(l.stap).get('repositories')).toBe('voorbeeld/weerstation');
    expect(lees(l.stap).get('prompt')).toContain('De volgende stap is: Grafiek tekenen');
  });
  it('noemt bij de volgende stap ook waarop gewacht wordt', () => {
    const l = claudeLinks(p({ volgendeStap: 'Grafiek tekenen', wachtOp: 'Nieuwe sensor' }));
    expect(lees(l.stap).get('prompt')).toContain('wacht nog op: Nieuwe sensor');
    expect(lees(l.wacht).get('prompt')).toContain('Het project wacht op: Nieuwe sensor');
    expect(lees(l.wacht).get('prompt')).not.toContain('Grafiek');
  });
  it('laat tekst geen andere velden van de link veranderen', () => {
    const l = claudeLinks(p({ volgendeStap: 'A & B?&repositories=iemand/anders#x + 100% “klaar”' }));
    expect(lees(l.stap).getAll('repositories')).toEqual(['voorbeeld/weerstation']);
    expect(lees(l.stap).get('prompt')).toContain('A & B?&repositories=iemand/anders#x + 100% “klaar”');
    expect(new URL(l.stap!).hash).toBe('');
  });
  it('neemt bij een groep alle repositories mee', () => {
    const links = ['een', 'twee', 'een'].map((n) => ({ tekst: n, url: `https://github.com/voorbeeld/${n}` }));
    expect(lees(claudeLinks(p({ links, volgendeStap: 'Samenvoegen' })).stap).get('repositories')).toBe('voorbeeld/een,voorbeeld/twee');
  });
  it('werkt ook zonder GitHub', () => {
    const l = claudeLinks(p({ soort: 'eigen', links: [], omschrijving: 'Werkmap voor het buurtfeest.', volgendeStap: 'Totalen nakijken' }));
    expect(lees(l.stap).has('repositories')).toBe(false);
    expect(lees(l.stap).get('prompt')).toContain('Waar het over gaat: Werkmap voor het buurtfeest.');
    expect(lees(l.stap).get('prompt')).not.toContain('STATUS.md');
  });
  it('herkent alleen echte GitHub-adressen', () => {
    const f = (url: string) => reposVan(p({ links: [{ tekst: 'x', url }] }));
    expect(f('https://github.com.example.com/a/b')).toEqual([]);
    expect(f('https://github.com/a/b/issues')).toEqual([]);
    expect(f('https://github.com/a/b.c/')).toEqual(['a/b.c']);
  });
});
