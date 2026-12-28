import { describe, expect, it } from 'vitest';
import { DEEL, haalOpenbaar, leesDeel, maakDeel, type GedeeldBord } from '../src/lib/deel';

const bord: GedeeldBord = { titel: 'Proefbord ë 🙂', projecten: [
  { naam: 'Weerstation', stijl: { achtergrond: '#112233', tekst: '#ffffff', vorm: 'vullend', alt: 'Een wolk' }, url: 'https://example.com/app', repo: 'voorbeeld/weerstation', film: 'webm' },
  { naam: 'Kasboek', stijl: {}, url: null, repo: null, film: null },
] };
const ruw = async (j: unknown) => {
  const b = new Uint8Array(await new Response(new Blob([JSON.stringify(j)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  return DEEL + btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

describe('delen', () => {
  it('komt er precies zo uit als het erin ging', async () => {
    const h = await maakDeel(bord);
    expect(h).toMatch(/^#deel=[\w-]+$/);
    expect(await leesDeel(h)).toEqual(bord);
  });
  it('laat onveilige waarden vallen', async () => {
    const b = await leesDeel(await ruw({ v: 1, p: [
      { n: 'A', u: 'javascript:alert(1)', r: '../../x', a: 'red;}', w: 'raar', f: 'webm' }, { n: 'B', u: 'http://example.com', r: 'a/..', f: 'exe' }, { n: '' }, null, 'x',
    ] }));
    expect(b).toEqual({ titel: null, projecten: ['A', 'B'].map((naam) => ({ naam, stijl: {}, url: null, repo: null, film: null })) });
  });
  it('geeft null bij een kapotte, lege of te grote link', async () => {
    const goed = await maakDeel(bord);
    for (const h of ['', '#voorbeeld', DEEL, `${DEEL}%%%`, goed.slice(0, -12), await ruw({ v: 2, p: [] }), await ruw({ v: 1, p: [] }), await ruw({ v: 1, p: [{ n: 'x'.repeat(300_000) }] })]) expect(await leesDeel(h)).toBeNull();
  });
  it('haalt openbare plaatjes zonder token en controleert de inhoud', async () => {
    const gevraagd: [string, RequestInit | undefined][] = [];
    const server = (b: number[]) => (async (u: string, i?: RequestInit) => { gevraagd.push([u, i]); return new Response(Uint8Array.from(b)); }) as typeof fetch;
    expect((await haalOpenbaar('a/b', null, server([0x89, 0x50, 0x4e, 0x47])))?.type).toBe('image/png');
    expect(await haalOpenbaar('a/b', 'svg', server([1, 2, 3]))).toBeNull();
    expect(gevraagd.map(([u]) => u)).toEqual(['https://raw.githubusercontent.com/a/b/HEAD/bord.webp', 'https://raw.githubusercontent.com/a/b/HEAD/bord.svg']);
    expect(gevraagd[0]![1]?.headers).toBeUndefined();
  });
});
