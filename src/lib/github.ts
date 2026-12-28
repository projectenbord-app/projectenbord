import type { RepoGegevens } from './bord';
import { veiligeUrl } from './status';

const API = 'https://api.github.com';
export const DATA_REPO = 'projectenbord-data';

export type FoutSoort = 'token' | 'rechten' | 'limiet' | 'netwerk' | 'data' | 'conflict' | 'overig';

/** Meldingen bevatten nooit het token, adressen of antwoorden van GitHub. */
export class GithubFout extends Error {
  constructor(readonly soort: FoutSoort, melding: string, readonly totEnMet: number | null = null) {
    super(melding);
    this.name = 'GithubFout';
  }
}

interface RepoRij { naam: string; url: string; pushedAt: string; prive?: boolean }

/** Antwoorden met ETag, zodat een ongewijzigd antwoord (304) de limiet niet raakt. */
export interface Cache {
  opgehaaldOp: number;
  paginas: { etag: string | null; rijen: RepoRij[]; vol: boolean }[];
  statussen: Record<string, { etag: string | null; tekst: string | null; geenToegang?: boolean }>;
}

export type Haal = typeof fetch;
const PER_PAGINA = 100;
const TEGELIJK = 6;

interface Vraag {
  etag?: string | null | undefined;
  accept?: string;
  methode?: 'GET' | 'PUT';
  inhoud?: unknown;
  wat?: 'leestoken' | 'schrijftoken';
}

export async function vraag(haal: Haal, token: string, pad: string, v: Vraag = {}): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: v.accept ?? 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (v.etag) headers['If-None-Match'] = v.etag;
  if (v.inhoud !== undefined) headers['Content-Type'] = 'application/json';
  let r: Response;
  try {
    r = await haal(API + pad, {
      method: v.methode ?? 'GET', headers, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      ...(v.inhoud === undefined ? {} : { body: JSON.stringify(v.inhoud) }),
    });
  } catch {
    throw new GithubFout('netwerk', 'GitHub is niet bereikbaar. Controleer je internetverbinding.');
  }
  if (r.status === 401) {
    throw new GithubFout('token', `Je ${v.wat ?? 'leestoken'} is verlopen of ongeldig. Maak een nieuw token aan en voer het in bij Instellingen.`);
  }
  const wacht = Number(r.headers.get('retry-after'));
  if (r.status === 429 || (r.status === 403 && (wacht > 0 || r.headers.get('x-ratelimit-remaining') === '0'))) {
    const reset = Number(r.headers.get('x-ratelimit-reset')) * 1000;
    const tot = wacht > 0 ? Date.now() + wacht * 1000 : reset > 0 ? reset : Date.now() + 60_000;
    const uur = new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit' }).format(tot);
    throw new GithubFout('limiet', `GitHub laat even geen verzoeken meer toe. Vernieuwen kan weer na ${uur}.`, tot);
  }
  return r;
}

function leesRijen(json: unknown): RepoRij[] {
  if (!Array.isArray(json)) throw new GithubFout('overig', 'GitHub gaf een onverwacht antwoord.');
  const rijen: RepoRij[] = [];
  for (const r of json as Record<string, unknown>[]) {
    const url = typeof r['html_url'] === 'string' ? veiligeUrl(r['html_url']) : null;
    if (typeof r['name'] !== 'string' || typeof r['full_name'] !== 'string' || !url) continue;
    if (r['fork'] === true || r['archived'] === true || r['name'] === DATA_REPO) continue;
    rijen.push({ naam: r['full_name'], url, pushedAt: String(r['pushed_at'] ?? ''), prive: r['private'] !== false });
  }
  return rijen;
}

async function haalPaginas(haal: Haal, token: string, oud: Cache | null): Promise<Cache['paginas']> {
  const paginas: Cache['paginas'] = [];
  for (let n = 1; n <= 10; n++) {
    const vorige = oud?.paginas[n - 1];
    const r = await vraag(haal, token, `/user/repos?affiliation=owner&sort=full_name&per_page=${PER_PAGINA}&page=${n}`,
      { etag: vorige?.rijen.every((x) => x.prive !== undefined) ? vorige.etag : null }); // oudere versies bewaarden niet of iets privé is
    let pagina: Cache['paginas'][number];
    if (r.status === 304 && vorige) pagina = vorige;
    else if (r.status === 403 || r.status === 404) {
      throw new GithubFout('rechten', 'Je leestoken heeft te weinig rechten. Nodig zijn Metadata: read en Contents: read.');
    } else if (!r.ok) throw new GithubFout('overig', `GitHub gaf een fout (code ${r.status}). Probeer het later opnieuw.`);
    else {
      const json: unknown = await r.json();
      pagina = { etag: r.headers.get('etag'), rijen: leesRijen(json), vol: (json as unknown[]).length === PER_PAGINA };
    }
    paginas.push(pagina);
    if (!pagina.vol) break;
  }
  return paginas;
}

export async function haalAlles(token: string, oud: Cache | null, haal: Haal = (...a) => fetch(...a)): Promise<Cache> {
  const paginas = await haalPaginas(haal, token, oud);
  const wachtrij = paginas.flatMap((p) => p.rijen);
  const statussen: Cache['statussen'] = {};
  const werker = async () => {
    for (let rij = wachtrij.shift(); rij; rij = wachtrij.shift()) {
      const vorige = oud?.statussen[rij.naam];
      const pad = rij.naam.split('/').map(encodeURIComponent).join('/');
      const r = await vraag(haal, token, `/repos/${pad}/contents/STATUS.md`, { etag: vorige?.etag, accept: 'application/vnd.github.raw+json' });
      if (r.status === 304 && vorige) statussen[rij.naam] = vorige;
      else if (r.status === 404) statussen[rij.naam] = { etag: null, tekst: null };
      else if (r.status === 403) statussen[rij.naam] = { etag: null, tekst: null, geenToegang: true };
      else if (r.ok) statussen[rij.naam] = { etag: r.headers.get('etag'), tekst: await r.text() };
      else throw new GithubFout('overig', `GitHub gaf een fout (code ${r.status}). Probeer het later opnieuw.`);
    }
  };
  await Promise.all(Array.from({ length: TEGELIJK }, werker));
  return { opgehaaldOp: Date.now(), paginas, statussen };
}

export const eigenaarUitCache = (c: Cache | null): string | null => c?.paginas[0]?.rijen[0]?.naam.split('/')[0] ?? null;

export const rijenUitCache = (c: Cache | null): RepoRij[] => c?.paginas.flatMap((p) => p.rijen) ?? [];

export const reposUitCache = (c: Cache): RepoGegevens[] =>
  c.paginas.flatMap((p) => p.rijen).map((r) => {
    const s = c.statussen[r.naam];
    return {
      naam: r.naam.split('/').pop() ?? r.naam,
      url: r.url,
      pushedAt: r.pushedAt,
      statusTekst: s?.tekst ?? null,
      ...(s?.geenToegang ? { geenToegang: true } : {}),
    };
  });
