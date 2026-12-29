import type { Haal } from './github';
import { beeldsoort, MAX_BEELD } from './beelden';
import { EIGEN_BESTAND, filmsoort, MAX_FILM } from './eigenbeeld';
import { veiligeUrl } from './status';
import { leesVormgeving, type Stijl } from './vormgeving';

/** Een gedeeld bord zit helemaal in de link, achter het hekje. Dat deel stuurt een browser nooit naar een server. */
export const DEEL = '#deel=';
const MAX_PROJECTEN = 60;
/** Veel berichtenapps knippen een tekst van meer dan 65.000 tekens af. */
export const MAX_LINK = 60_000;
const MAX_TEKST = 200_000;
const MAX_MEE = 40_000;

export interface Gedeeld {
  naam: string;
  stijl: Pick<Stijl, 'achtergrond' | 'tekst' | 'vorm' | 'alt' | 'uitleg'>;
  /** De app zelf. */
  url: string | null;
  /** Openbare repository waar het plaatje uit komt, met het bestand voor de beweging. */
  repo: string | null;
  film: 'webm' | 'svg' | null;
  /** Verkleind plaatje in de link zelf, voor wat niet uit een openbare repository kan komen. */
  mee: Uint8Array<ArrayBuffer> | null;
  /** Naam van de groep, als de afzender die laat zien. */
  groep: string | null;
}
export interface GedeeldBord { titel: string | null; projecten: Gedeeld[] }

const naarTekst = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const naarBytes = (t: string) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function maakDeel(b: GedeeldBord): Promise<string> {
  const json = JSON.stringify({ v: 1, t: b.titel, p: b.projecten.map((p) => ({ n: p.naam, a: p.stijl.achtergrond, k: p.stijl.tekst, w: p.stijl.vorm, o: p.stijl.alt, i: p.stijl.uitleg, u: p.url ?? undefined, r: p.repo ?? undefined, f: p.film ?? undefined, b: p.mee && !p.repo ? naarTekst(p.mee) : undefined, g: p.groep ?? undefined })) });
  const klein = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return DEEL + naarTekst(new Uint8Array(await new Response(klein).arrayBuffer()));
}

async function pakUit(b: Uint8Array<ArrayBuffer>): Promise<string> {
  const lezer = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const uit = new TextDecoder();
  let tekst = '';
  for (;;) {
    const { done, value } = await lezer.read();
    if (done) return tekst + uit.decode();
    tekst += uit.decode(value, { stream: true });
    if (tekst.length > MAX_TEKST) { void lezer.cancel(); throw new Error('te groot'); }
  }
}

function leesMee(t: unknown): Gedeeld['mee'] {
  if (typeof t !== 'string' || t.length > MAX_MEE * 1.4) return null;
  try {
    const b = naarBytes(t);
    return b.length <= MAX_MEE && beeldsoort(b) ? b : null;
  } catch {
    return null;
  }
}

/** null als de link niet klopt. De inhoud is onbetrouwbaar: iedereen kan zo'n link maken. */
export async function leesDeel(hash: string): Promise<GedeeldBord | null> {
  if (!hash.startsWith(DEEL) || hash.length > MAX_LINK) return null;
  try {
    const j = JSON.parse(await pakUit(naarBytes(hash.slice(DEEL.length)))) as Record<string, unknown> | null;
    if (j?.['v'] !== 1 || !Array.isArray(j['p'])) return null;
    const rijen = (j['p'] as unknown[]).slice(0, MAX_PROJECTEN).filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null);
    // Dezelfde controle als voor een echt vormgevingsbestand.
    const vorm = leesVormgeving(JSON.stringify({ versie: 1, titel: j['t'] ?? undefined, projecten: Object.fromEntries(rijen.map((r, i) => [`p${i}`, { naam: r['n'], achtergrond: r['a'], tekst: r['k'], vorm: r['w'], alt: r['o'], uitleg: r['i'] }])) }));
    if (!vorm) return null;
    const projecten = rijen.flatMap((r, i): Gedeeld[] => {
      const { naam, achtergrond, tekst, vorm: w, alt, uitleg } = vorm.projecten.get(`p${i}`) ?? {};
      if (!naam) return [];
      const repo = typeof r['r'] === 'string' && /^[\w-]{1,40}\/[\w.-]{1,100}$/.test(r['r']) && !/\/\.+$/.test(r['r']) ? r['r'] : null;
      return [{
        naam, stijl: { ...(achtergrond && { achtergrond }), ...(tekst && { tekst }), ...(w && { vorm: w }), ...(alt && { alt }), ...(uitleg && { uitleg }) },
        url: typeof r['u'] === 'string' ? veiligeUrl(r['u']) : null, repo, film: repo && (r['f'] === 'webm' || r['f'] === 'svg') ? r['f'] : null,
        mee: repo ? null : leesMee(r['b']),
        groep: typeof r['g'] === 'string' ? r['g'].trim().slice(0, 60) || null : null,
      }];
    });
    return projecten.length ? { titel: vorm.titel, projecten } : null;
  } catch {
    return null;
  }
}

/** Haalt een plaatje of beweging uit een openbare repository, zonder token. null: niet gevonden of ongeldig. */
export async function haalOpenbaar(repo: string, film: Gedeeld['film'], haal: Haal = (...a) => fetch(...a)): Promise<Blob | null> {
  try {
    const bestand = film ? `bord.${film}` : EIGEN_BESTAND;
    const r = await haal(`https://raw.githubusercontent.com/${repo}/HEAD/${bestand}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    const max = film ? MAX_FILM : MAX_BEELD;
    if (!r.ok || Number(r.headers.get('content-length')) > max) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    const soort = b.length > max ? null : film ? filmsoort(bestand, b) : beeldsoort(b);
    return soort ? new Blob([b], { type: soort }) : null;
  } catch {
    return null;
  }
}
