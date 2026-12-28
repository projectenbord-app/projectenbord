import { describe, expect, it } from 'vitest';
import { GithubFout, haalAlles, reposUitCache } from '../src/lib/github';
import { tokenProbleem } from '../src/lib/opslag';

const TOKEN = 'github_pat_' + 'x'.repeat(30);
const repo = (name: string, extra = {}) => ({ name, full_name: `iemand/${name}`, html_url: `https://github.com/iemand/${name}`, pushed_at: '2026-12-01T10:00:00Z', fork: false, archived: false, ...extra });
type Antwoord = [number, unknown, Record<string, string>?];

function nep(routes: (pad: string, h: Record<string, string>) => Antwoord) {
  const gezien: { url: string; h: Record<string, string> }[] = [];
  const haal = (async (url: string, init: RequestInit) => {
    const h = init.headers as Record<string, string>;
    gezien.push({ url, h });
    const [status, body, headers] = routes(url.replace('https://api.github.com', ''), h);
    return new Response(status === 304 ? null : typeof body === 'string' ? body : JSON.stringify(body), { status, headers: headers ?? {} });
  }) as unknown as typeof fetch;
  return { haal, gezien };
}
const fout = async (a: Antwoord) => haalAlles(TOKEN, null, nep(() => a).haal).then(() => null, (e: unknown) => e as GithubFout);

describe('haalAlles', () => {
  it('haalt projecten op en slaat forks, archief en de dataopslag over', async () => {
    const { haal, gezien } = nep((pad) => pad.startsWith('/user/repos')
      ? [200, [repo('a'), repo('b'), repo('f', { fork: true }), repo('g', { archived: true }), repo('projectenbord-data')], { etag: '"l"' }]
      : pad.includes('/a/') ? [200, '---\nstatus: bezig\n---', { etag: '"a"' }] : [404, {}]);
    const c = await haalAlles(TOKEN, null, haal);
    expect(reposUitCache(c).map((r) => [r.naam, r.statusTekst])).toEqual([['a', '---\nstatus: bezig\n---'], ['b', null]]);
    expect(gezien.every((g) => !g.url.includes(TOKEN))).toBe(true);

    const tweede = nep((_, h) => [h['If-None-Match'] ? 304 : 404, null]);
    expect(reposUitCache(await haalAlles(TOKEN, c, tweede.haal))).toEqual(reposUitCache(c));
    expect(tweede.gezien.map((g) => g.h['If-None-Match'])).toEqual(['"l"', '"a"', undefined]);
  });
  it('leest meer dan 100 repositories', async () => {
    const { haal } = nep((pad) => !pad.startsWith('/user') ? [404, {}]
      : [200, pad.endsWith('page=1') ? Array.from({ length: 100 }, (_, i) => repo(`r${i}`)) : [repo('laatste')]]);
    expect(reposUitCache(await haalAlles(TOKEN, null, haal))).toHaveLength(101);
  });
  it('markeert een repository zonder leesrecht en gaat door', async () => {
    const { haal } = nep((pad) => pad.startsWith('/user') ? [200, [repo('a')]] : [403, {}, { 'x-ratelimit-remaining': '4000' }]);
    expect(reposUitCache(await haalAlles(TOKEN, null, haal))[0]).toMatchObject({ geenToegang: true });
  });
  it('geeft duidelijke fouten zonder token erin', async () => {
    const straks = String(Math.floor(Date.now() / 1000) + 600);
    const gevallen: [Antwoord, string][] = [
      [[401, {}], 'token'], [[403, {}], 'rechten'], [[500, {}], 'overig'], [[200, { geen: 'lijst' }], 'overig'],
      [[403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': straks }], 'limiet'], [[429, {}, { 'retry-after': '30' }], 'limiet'],
    ];
    for (const [a, soort] of gevallen) {
      const e = await fout(a);
      expect(e).toBeInstanceOf(GithubFout);
      expect(e?.soort).toBe(soort);
      expect(String(e)).not.toContain(TOKEN);
      if (soort === 'limiet') expect(e!.totEnMet).toBeGreaterThan(Date.now());
    }
    const offline = (async () => { throw new TypeError(TOKEN); }) as unknown as typeof fetch;
    await expect(haalAlles(TOKEN, null, offline)).rejects.toMatchObject({ soort: 'netwerk' });
  });
});

it('herkent verkeerde tokens', () => {
  expect(tokenProbleem(TOKEN)).toBeNull();
  expect(tokenProbleem('ghp_' + 'x'.repeat(36))).toMatch(/fine-grained/);
  expect(tokenProbleem('hallo')).not.toBeNull();
});
