import { beeldsoort, MAX_BEELD, type Beeld, type Beelden, type Kast } from './beelden';
import { vraag, type Haal } from './github';

/** Staat dit bestand in de hoofdmap van een project, dan gaat het voor op het beeld uit projectenbord-data. */
export const EIGEN_BESTAND = 'bord.webp';
/** Beweging bij aanwijzen: een filmpje of een bewegende tekening. Het eerste dat bestaat telt. */
export const BEWEGING = ['bord.webm', 'bord.svg'] as const;
export const MAX_FILM = 4_000_000;
const MAX_TEKENING = 100_000;
const VOOR = 'eigen:';
/** De dubbele punt kan niet in een gewone beeldnaam, dus deze sleutels botsen nooit. */
export const eigenSleutel = (volledigeNaam: string): string => VOOR + volledigeNaam;
export const filmSleutel = (volledigeNaam: string): string => `${VOOR}${volledigeNaam}|film`;
export const isEigenSleutel = (sleutel: string): boolean => sleutel.startsWith(VOOR);

/** Per repository de laatst bekeken push. Zonder nieuwe push hoeven we niets te vragen. */
export type EigenStaat = Record<string, { push: string; sha: string | null; mis?: true; film?: string | null }>;

/** Hoort dit bewaarde bestand nog bij wat we het laatst zagen? */
export function isActueel(staat: EigenStaat, sleutel: string, sha: string): boolean {
  if (!isEigenSleutel(sleutel)) return false;
  const [naam = '', film] = sleutel.slice(VOOR.length).split('|');
  return (film ? staat[naam]?.film : staat[naam]?.sha) === sha;
}

interface Bestand { sha: string; bytes: Uint8Array | null; los?: true }
function leesBestand(json: unknown, max = MAX_BEELD): Bestand | null {
  const j = json as Record<string, unknown> | null;
  if (!j || j['type'] !== 'file' || typeof j['sha'] !== 'string') return null;
  // Boven 1 MB geeft GitHub alleen de gegevens; de inhoud komt dan uit een tweede vraag.
  if (typeof j['size'] === 'number' && j['size'] <= max && j['encoding'] === 'none') return { sha: j['sha'], bytes: null, los: true };
  if (typeof j['size'] !== 'number' || j['size'] > max || j['encoding'] !== 'base64' || typeof j['content'] !== 'string') return { sha: j['sha'], bytes: null };
  try { return { sha: j['sha'], bytes: Uint8Array.from(atob(j['content'].replace(/\s/g, '')), (c) => c.charCodeAt(0)) }; } catch { return { sha: j['sha'], bytes: null }; }
}

/** Een svg wordt alleen als `<img>` getoond; scripts en verwijzingen naar buiten werken daar niet. */
export function filmsoort(bestand: string, b: Uint8Array): string | null {
  if (bestand.endsWith('.webm')) return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 && b.length <= MAX_FILM ? 'video/webm' : null;
  return b.length <= MAX_TEKENING && new TextDecoder().decode(b.subarray(0, 100)).trimStart().startsWith('<svg') ? 'image/svg+xml' : null;
}

export async function haalEigenBeelden(o: {
  token: string; repos: { naam: string; pushedAt: string }[]; oud: EigenStaat; kast: Kast; geldig?: () => boolean; haal?: Haal;
}): Promise<{ staat: EigenStaat; beelden: Beelden; melding: string | null }> {
  const haal: Haal = o.haal ?? ((...a) => fetch(...a));
  const geldig = o.geldig ?? (() => true);
  const kast = await o.kast.alles().catch((): Beelden => new Map());
  const staat: EigenStaat = {};
  const beelden: Beelden = new Map();
  const rij = [...o.repos];

  const bewaar = async (sleutel: string, b: Beeld) => {
    beelden.set(sleutel, b);
    if (geldig()) await o.kast.zet(sleutel, b).catch(() => undefined); // geen ruimte: dan alleen nu
  };
  const haalFilm = async (naam: string, pad: string, had: Beeld | undefined, oud: string | null | undefined): Promise<{ film?: string | null; mis?: true; push?: string }> => {
    const sleutel = filmSleutel(naam);
    const opnieuw = () => { // het plaatje is er wel; de beweging volgende keer opnieuw
      if (had && oud === had.sha) beelden.set(sleutel, had);
      return { push: '', ...(oud === undefined ? {} : { film: oud }) };
    };
    for (const bestand of BEWEGING) {
      const r = await vraag(haal, o.token, `/repos/${pad}/contents/${bestand}`);
      if (r.status === 404) continue;
      if (!r.ok) return opnieuw();
      const b = leesBestand(await r.json().catch(() => null), MAX_FILM);
      if (b?.los) {
        if (had?.sha === b.sha) { beelden.set(sleutel, had); return { film: b.sha }; }
        const vol = await vraag(haal, o.token, `/repos/${pad}/git/blobs/${encodeURIComponent(b.sha)}`, { accept: 'application/vnd.github.raw+json' });
        if (!vol.ok) return opnieuw();
        b.bytes = new Uint8Array(await vol.arrayBuffer());
      }
      const soort = b?.bytes ? filmsoort(bestand, b.bytes) : null;
      if (!b?.bytes || !soort) return { film: null, mis: true };
      if (had?.sha === b.sha) beelden.set(sleutel, had);
      else await bewaar(sleutel, { sha: b.sha, blob: new Blob([b.bytes as Uint8Array<ArrayBuffer>], { type: soort }) });
      return { film: b.sha };
    }
    return { film: null };
  };

  const werker = async () => {
    for (let repo = rij.shift(); repo; repo = rij.shift()) {
      const sleutel = eigenSleutel(repo.naam), oud = o.oud[repo.naam], had = kast.get(sleutel), hadFilm = kast.get(filmSleutel(repo.naam));
      const houd = () => {
        if (oud) staat[repo.naam] = oud;
        if (had && oud?.sha === had.sha) beelden.set(sleutel, had);
        if (hadFilm && oud?.film === hadFilm.sha) beelden.set(filmSleutel(repo.naam), hadFilm);
      };
      if (oud?.push === repo.pushedAt && oud.film !== undefined && (oud.sha === null || oud.sha === had?.sha) && (oud.film === null || oud.film === hadFilm?.sha)) { houd(); continue; }
      const pad = repo.naam.split('/').map(encodeURIComponent).join('/');
      const r = await vraag(haal, o.token, `/repos/${pad}/contents/${EIGEN_BESTAND}`);
      if (r.status === 404) { staat[repo.naam] = { push: repo.pushedAt, sha: null, film: null }; continue; }
      const b = r.ok ? leesBestand(await r.json().catch(() => null)) : null;
      if (!r.ok) { houd(); if (staat[repo.naam]) staat[repo.naam] = { ...staat[repo.naam]!, push: '' }; continue; } // volgende keer opnieuw
      const soort = b?.bytes && b.bytes.length <= MAX_BEELD ? beeldsoort(b.bytes) : null;
      if (!b?.bytes || !soort) { staat[repo.naam] = { push: repo.pushedAt, sha: null, mis: true, film: null }; continue; }
      if (had?.sha === b.sha) beelden.set(sleutel, had);
      else await bewaar(sleutel, { sha: b.sha, blob: new Blob([b.bytes as Uint8Array<ArrayBuffer>], { type: soort }) });
      staat[repo.naam] = { push: repo.pushedAt, sha: b.sha, ...(await haalFilm(repo.naam, pad, hadFilm, oud?.film)) };
    }
  };
  await Promise.all(Array.from({ length: 4 }, werker));
  if (geldig()) for (const s of kast.keys()) if (isEigenSleutel(s) && !beelden.has(s)) await o.kast.weg(s).catch(() => undefined);

  const mis = Object.keys(staat).filter((n) => staat[n]!.mis).map((n) => n.split('/').pop()).sort();
  return { staat, beelden, melding: mis.length ? `Het plaatje of de beweging (${[EIGEN_BESTAND, ...BEWEGING].join(', ')}) is te groot of ongeldig bij: ${mis.join(', ')}.` : null };
}
