import { describe, expect, it } from 'vitest';
import { leesData, legeData, schrijfData, voegSamen, type Data } from '../src/lib/data';
import { Dataopslag, type Staat, type VraagConflicten } from '../src/lib/dataopslag';

const met = (f: (d: Data) => void): Data => { const d = legeData(); f(d); return d; };
const basis = met((d) => { d.projecten['a'] = { naam: 'A', status: 'idee' }; });

it('leest wat het schrijft en weigert onbekende of kapotte inhoud', () => {
  expect(leesData(schrijfData(basis))).toEqual(basis);
  for (const t of ['', '[]', '{"versie":2}', '{"versie":1,"nieuw":{}}', '{"versie":1,"projecten":{"a":5}}', '{"versie":1,"projecten":{"__proto__":{}}}', '{"versie":1,"projecten":{"a":{"x":{}}}}']) expect(leesData(t)).toBeNull();
});

describe('voegSamen', () => {
  const v = (f: (d: Data) => void) => { const d = structuredClone(basis); f(d); return d; };
  it('houdt verschillende wijzigingen allebei', () => {
    const r = voegSamen(basis, v((d) => { d.projecten['a']!['naam'] = 'A2'; d.projecten['b'] = { naam: 'B' }; }), v((d) => { d.projecten['a']!['status'] = 'bezig'; d.projecten['c'] = { naam: 'C' }; }));
    expect(r.conflicten).toEqual([]);
    expect(r.data.projecten).toEqual({ a: { naam: 'A2', status: 'bezig' }, b: { naam: 'B' }, c: { naam: 'C' } });
  });
  it('neemt een verwijdering over als de ander niets wijzigde', () => {
    const weg = v((d) => { delete d.projecten['a']; });
    expect(voegSamen(basis, weg, basis).data.projecten).toEqual({});
    expect(voegSamen(basis, basis, weg).data.projecten).toEqual({});
  });
  it('vraagt bij hetzelfde veld en volgt het antwoord', () => {
    const o = v((d) => { d.projecten['a']!['naam'] = 'Onze'; }), h = v((d) => { d.projecten['a']!['naam'] = 'Hunne'; });
    const [c] = voegSamen(basis, o, h).conflicten;
    expect(c).toMatchObject({ item: 'a', veld: 'naam', onze: 'Onze', hunne: 'Hunne' });
    expect(voegSamen(basis, o, h, { [c!.id]: 'onze' }).data.projecten['a']!['naam']).toBe('Onze');
    expect(voegSamen(basis, o, h, { [c!.id]: 'hunne' }).data.projecten['a']!['naam']).toBe('Hunne');
  });
  it('vraagt bij hier wijzigen en daar verwijderen', () => {
    expect(voegSamen(basis, v((d) => { d.projecten['a']!['naam'] = 'x'; }), v((d) => { delete d.projecten['a']; })).conflicten).toMatchObject([{ veld: null, hunne: undefined }]);
  });
  it('behandelt een keuze als geheel', () => {
    const k = (keuze: string, op: string) => met((d) => { d.keuzes['a'] = { keuze, op }; });
    expect(voegSamen(legeData(), k('pauzeren', '2026-12-01'), k('pauzeren', '2026-12-05')).data.keuzes['a']!['op']).toBe('2026-12-05');
    expect(voegSamen(legeData(), k('pauzeren', '2026-12-01'), k('stoppen', '2026-12-05')).conflicten).toMatchObject([{ vak: 'keuzes', veld: null }]);
  });
});

/** Nagebootst GitHub met één bestand en controle op de sha. */
class NepServer {
  inhoud: string | null = null; versie = 0; puts = 0; status = 0; bijPut: (() => void) | null = null;
  zet(d: Data) { this.inhoud = schrijfData(d); this.versie++; }
  haal = (async (url: string, init: RequestInit) => {
    const j = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s });
    if (this.status) return j(this.status, {});
    if (!url.includes('/contents/')) return j(200, {});
    if (init.method === 'PUT') {
      this.puts++;
      this.bijPut?.();
      const b = JSON.parse(String(init.body)) as { sha?: string; content: string };
      if (this.inhoud !== null && b.sha !== `s${this.versie}`) return j(b.sha ? 409 : 422, {});
      this.zet(leesData(Buffer.from(b.content, 'base64').toString('utf8'))!);
      return j(200, { content: { sha: `s${this.versie}` } });
    }
    if (this.inhoud === null) return j(404, {});
    return j(200, { sha: `s${this.versie}`, encoding: 'base64', content: Buffer.from(this.inhoud).toString('base64').replace(/(.{60})/g, '$1\n') });
  }) as unknown as typeof fetch;
  get data() { return leesData(this.inhoud!)!; }
}
const apparaat = (s: NepServer, conflict: VraagConflicten = async () => null, schrijf: string | null = 'w', staat: Staat = { server: null, wachtend: null }) =>
  new Dataopslag(staat, { eigenaar: () => 'iemand', schrijftoken: () => schrijf, leestoken: () => 'l', gewijzigd: () => undefined, conflict, haal: s.haal });
const idee = (id: string, naam = id) => (d: Data) => { d.projecten[id] = { naam }; };

describe('Dataopslag', () => {
  it('maakt het bestand aan en bewaart bijzondere tekens', async () => {
    const s = new NepServer(), a = apparaat(s);
    await a.ververs();
    await a.wijzig(idee('x', 'Ideeën 🌊 “één”'));
    expect(s.data.projecten['x']!['naam']).toBe('Ideeën 🌊 “één”');
    expect(a.staat.wachtend).toBeNull();
  });
  it('voegt pc en telefoon samen in plaats van te overschrijven', async () => {
    const s = new NepServer(); s.zet(basis);
    const pc = apparaat(s), tel = apparaat(s);
    await Promise.all([pc.ververs(), tel.ververs()]);
    await pc.wijzig(idee('pc'));
    await tel.wijzig(idee('tel'));
    expect(Object.keys(s.data.projecten).sort()).toEqual(['a', 'pc', 'tel']);
    expect(tel.data).toEqual(s.data);
  });
  it('gooit niets weg als je een conflict uitstelt, en slaat later op', async () => {
    const s = new NepServer(); s.zet(basis);
    let antwoord = false;
    const pc = apparaat(s), tel = apparaat(s, async (c) => antwoord ? Object.fromEntries(c.map((x) => [x.id, 'onze' as const])) : null);
    await Promise.all([pc.ververs(), tel.ververs()]);
    await pc.wijzig(idee('a', 'pc'));
    await expect(tel.wijzig(idee('a', 'tel'))).rejects.toMatchObject({ soort: 'conflict' });
    expect(s.data.projecten['a']!['naam']).toBe('pc');
    expect(tel.data.projecten['a']!['naam']).toBe('tel');
    antwoord = true;
    await tel.verstuur();
    expect(s.data.projecten['a']!['naam']).toBe('tel');
  });
  it('bewaart de wijziging bij een storing en stuurt haar later na een herstart', async () => {
    const s = new NepServer(); s.zet(basis);
    const a = apparaat(s); await a.ververs();
    s.status = 500;
    await expect(a.wijzig(idee('x'))).rejects.toMatchObject({ soort: 'overig' });
    s.status = 0;
    const na = apparaat(s, undefined, 'w', JSON.parse(JSON.stringify(a.staat)) as Staat);
    await na.verstuur();
    expect(Object.keys(s.data.projecten)).toEqual(['a', 'x']);
  });
  it('neemt een wijziging tijdens het versturen mee', async () => {
    const s = new NepServer(); s.zet(basis);
    const a = apparaat(s); await a.ververs();
    let tweede: Promise<void> | null = null;
    s.bijPut = () => { tweede ??= a.wijzig(idee('y')); };
    await a.wijzig(idee('x')); await tweede;
    expect(Object.keys(s.data.projecten).sort()).toEqual(['a', 'x', 'y']);
  });
  it('overschrijft geen onleesbaar bestand', async () => {
    const s = new NepServer(); s.inhoud = '{kapot'; s.versie = 1;
    const a = apparaat(s);
    await expect(a.ververs()).rejects.toMatchObject({ soort: 'data' });
    await expect(a.wijzig(idee('x'))).rejects.toMatchObject({ soort: 'data' });
    expect([s.puts, s.inhoud]).toEqual([0, '{kapot']);
  });
  it('werkt zonder schrijftoken alleen-lezen', async () => {
    const s = new NepServer(); s.zet(basis);
    const a = apparaat(s, undefined, null); await a.ververs();
    expect(a.data).toEqual(basis);
    await expect(a.verstuur()).resolves.toBeUndefined();
    await expect(a.wijzig(idee('x'))).rejects.toMatchObject({ soort: 'token' });
    expect(s.puts).toBe(0);
  });
});
