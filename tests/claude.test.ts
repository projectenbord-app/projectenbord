import { describe, expect, it } from 'vitest';
import type { Project } from '../src/lib/bord';
import { appLink, claudeLinks, reposVan } from '../src/lib/claude';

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
    expect(l.stap).toMatch(/^https:\/\/claude\.ai\/code\/new\?/);
    expect(lees(l.stap).get('repo')).toBe('voorbeeld/weerstation');
    expect(lees(l.stap).get('q')).toContain('De volgende stap is: Grafiek tekenen');
  });
  it('noemt bij de volgende stap ook waarop gewacht wordt', () => {
    const l = claudeLinks(p({ volgendeStap: 'Grafiek tekenen', wachtOp: 'Nieuwe sensor' }));
    expect(lees(l.stap).get('q')).toContain('wacht nog op: Nieuwe sensor');
    expect(lees(l.wacht).get('q')).toContain('Het project wacht op: Nieuwe sensor');
    expect(lees(l.wacht).get('q')).not.toContain('Grafiek');
  });
  it('laat tekst geen andere velden van de link veranderen', () => {
    const l = claudeLinks(p({ volgendeStap: 'A & B?&repo=iemand/anders#x + 100% “klaar”' }));
    expect(lees(l.stap).getAll('repo')).toEqual(['voorbeeld/weerstation']);
    expect(lees(l.stap).has('repositories')).toBe(false);
    expect(lees(l.stap).get('q')).toContain('A & B?&repo=iemand/anders#x + 100% “klaar”');
    expect(new URL(l.stap!).hash).toBe('');
  });
  it('neemt bij een groep alle repositories mee, in de browser', () => {
    const links = ['een', 'twee', 'een'].map((n) => ({ tekst: n, url: `https://github.com/voorbeeld/${n}` }));
    const { stap } = claudeLinks(p({ links, volgendeStap: 'Samenvoegen' }));
    expect(stap).toMatch(/^https:\/\/claude\.ai\/code\?/);
    expect(lees(stap).get('repositories')).toBe('voorbeeld/een,voorbeeld/twee');
  });
  it('maakt een link die de app zelf opent', () => {
    const { stap } = claudeLinks(p({ volgendeStap: 'A;end & #x (é)' }));
    const pc = appLink(stap!, 'pc')!, android = appLink(stap!, 'android')!;
    expect(pc).toMatch(/^claude:\/\/code\/new\?repo=/);
    expect(lees(pc).get('q')).toBe(lees(stap).get('q'));
    expect(lees(pc).get('q')).toContain('Repository: voorbeeld/weerstation');
    const [adres, opties] = android.split('#');
    expect(adres).toBe(pc.replace('claude:', 'intent:'));
    expect(opties!.split(';')).toEqual(['Intent', 'scheme=claude', 'package=com.anthropic.claude', `S.browser_fallback_url=${encodeURIComponent(stap!)}`, 'end']);
  });
  it('laat een link die de app niet kent met rust', () => {
    expect(appLink('https://claude.ai/code?prompt=x&repositories=a/b,a/c', 'android')).toBeNull();
  });
  it('werkt ook zonder GitHub', () => {
    const l = claudeLinks(p({ soort: 'eigen', links: [], omschrijving: 'Werkmap voor het buurtfeest.', volgendeStap: 'Totalen nakijken' }));
    expect(lees(l.stap).has('repo')).toBe(false);
    expect(lees(l.stap).get('q')).toContain('Waar het over gaat: Werkmap voor het buurtfeest.');
    expect(lees(l.stap).get('q')).not.toContain('STATUS.md');
  });
  it('herkent alleen echte GitHub-adressen', () => {
    const f = (url: string) => reposVan(p({ links: [{ tekst: 'x', url }] }));
    expect(f('https://github.com.example.com/a/b')).toEqual([]);
    expect(f('https://github.com/a/b/issues')).toEqual([]);
    expect(f('https://github.com/a/b.c/')).toEqual(['a/b.c']);
  });
});
