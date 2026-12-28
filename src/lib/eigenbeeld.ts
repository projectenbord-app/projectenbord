import { beeldsoort, MAX_BEELD, type Beelden, type Kast } from './beelden';
import { vraag, type Haal } from './github';

/** Staat dit bestand in de hoofdmap van een project, dan gaat het voor op het beeld uit projectenbord-data. */
export const EIGEN_BESTAND = 'bord.webp';
const VOOR = 'eigen:';
/** De dubbele punt kan niet in een gewone beeldnaam, dus deze sleutels botsen nooit. */
export const eigenSleutel = (volledigeNaam: string): string => VOOR + volledigeNaam;
export const isEigenSleutel = (sleutel: string): boolean => sleutel.startsWith(VOOR);

/** Per repository de laatst bekeken push. Zonder nieuwe push hoeven we niets te vragen. */
export type EigenStaat = Record<string, { push: string; sha: string | null; mis?: true }>;

interface Bestand { sha: string; bytes: Uint8Array | null }
function leesBestand(json: unknown): Bestand | null {
  const j = json as Record<string, unknown> | null;
  if (!j || j['type'] !== 'file' || typeof j['sha'] !== 'string') return null;
  if (typeof j['size'] !== 'number' || j['size'] > MAX_BEELD || j['encoding'] !== 'base64' || typeof j['content'] !== 'string') return { sha: j['sha'], bytes: null };
  try { return { sha: j['sha'], bytes: Uint8Array.from(atob(j['content'].replace(/\s/g, '')), (c) => c.charCodeAt(0)) }; } catch { return { sha: j['sha'], bytes: null }; }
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

  const werker = async () => {
    for (let repo = rij.shift(); repo; repo = rij.shift()) {
      const sleutel = eigenSleutel(repo.naam), oud = o.oud[repo.naam], had = kast.get(sleutel);
      const houd = () => {
        if (oud) staat[repo.naam] = oud;
        if (had && oud?.sha === had.sha) beelden.set(sleutel, had);
      };
      if (oud?.push === repo.pushedAt && (oud.sha === null || oud.sha === had?.sha)) { houd(); continue; }
      const pad = repo.naam.split('/').map(encodeURIComponent).join('/');
      const r = await vraag(haal, o.token, `/repos/${pad}/contents/${EIGEN_BESTAND}`);
      if (r.status === 404) { staat[repo.naam] = { push: repo.pushedAt, sha: null }; continue; }
      const b = r.ok ? leesBestand(await r.json().catch(() => null)) : null;
      if (!r.ok) { houd(); if (staat[repo.naam]) staat[repo.naam] = { ...staat[repo.naam]!, push: '' }; continue; } // volgende keer opnieuw
      if (b && had?.sha === b.sha) { staat[repo.naam] = { push: repo.pushedAt, sha: b.sha }; beelden.set(sleutel, had); continue; }
      const soort = b?.bytes && b.bytes.length <= MAX_BEELD ? beeldsoort(b.bytes) : null;
      if (!b?.bytes || !soort) { staat[repo.naam] = { push: repo.pushedAt, sha: null, mis: true }; continue; }
      const nieuw = { sha: b.sha, blob: new Blob([b.bytes as Uint8Array<ArrayBuffer>], { type: soort }) };
      staat[repo.naam] = { push: repo.pushedAt, sha: b.sha };
      beelden.set(sleutel, nieuw);
      if (geldig()) await o.kast.zet(sleutel, nieuw).catch(() => undefined); // geen ruimte: dan alleen nu
    }
  };
  await Promise.all(Array.from({ length: 4 }, werker));
  if (geldig()) for (const s of kast.keys()) if (isEigenSleutel(s) && !beelden.has(s)) await o.kast.weg(s).catch(() => undefined);

  const mis = Object.keys(staat).filter((n) => staat[n]!.mis).map((n) => n.split('/').pop());
  return { staat, beelden, melding: mis.length ? `${EIGEN_BESTAND} is geen webp, png of jpg tot 500 kB bij: ${mis.join(', ')}.` : null };
}
