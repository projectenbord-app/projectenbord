import { DATA_REPO, GithubFout, vraag, type Haal } from './github';
import { isBeeldnaam, leesVormgeving } from './vormgeving';

export const MAX_BEELD = 500_000;
export interface Beeld { sha: string; blob: Blob }
export type Beelden = Map<string, Beeld>;

/** Wat er van projectenbord-data bekend is; de beelden zelf staan in de kast. */
export interface VormStaat {
  etag: string | null;
  tekst: string | null;
  lijstEtag: string | null;
  lijst: Record<string, { sha: string; grootte: number }>;
}
export const legeVormStaat = (): VormStaat => ({ etag: null, tekst: null, lijstEtag: null, lijst: {} });

export interface Kast {
  alles(): Promise<Beelden>;
  zet(naam: string, b: Beeld): Promise<void>;
  weg(naam: string): Promise<void>;
  wis(): Promise<void>;
}

/** Bewaart de beelden in IndexedDB, zodat ze ook offline werken. */
export function indexedDbKast(): Kast {
  const NAAM = 'projectenbord', VAK = 'beelden';
  let open: Promise<IDBDatabase> | null = null;
  const db = () => (open ??= new Promise<IDBDatabase>((klaar, fout) => {
    const v = indexedDB.open(NAAM, 1);
    v.onupgradeneeded = () => v.result.createObjectStore(VAK);
    v.onsuccess = () => klaar(v.result);
    v.onerror = () => fout(v.error);
  }).catch((e: unknown) => { open = null; throw e; }));
  const doe = async <T>(soort: IDBTransactionMode, f: (s: IDBObjectStore) => T): Promise<T> => {
    const t = (await db()).transaction(VAK, soort);
    const uit = f(t.objectStore(VAK));
    await new Promise<void>((klaar, fout) => { t.oncomplete = () => klaar(); t.onerror = t.onabort = () => fout(t.error); });
    return uit;
  };
  return {
    async alles() {
      const [k, w] = await doe('readonly', (s) => [s.getAllKeys(), s.getAll() as IDBRequest<Beeld[]>] as const);
      return new Map(k.result.map((naam, i) => [String(naam), w.result[i]!]));
    },
    async zet(naam, b) { await doe('readwrite', (s) => s.put(b, naam)); },
    async weg(naam) { await doe('readwrite', (s) => s.delete(naam)); },
    async wis() { await doe('readwrite', (s) => s.clear()); },
  };
}

/** Kijkt naar de inhoud, niet naar de naam. null: geen png, jpg of webp. */
export function beeldsoort(b: Uint8Array): string | null {
  const tekst = (van: number, tot: number) => String.fromCharCode(...b.subarray(van, tot));
  if (b[0] === 0x89 && tekst(1, 4) === 'PNG') return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  return tekst(0, 4) === 'RIFF' && tekst(8, 12) === 'WEBP' ? 'image/webp' : null;
}

export interface VormUitkomst { staat: VormStaat; beelden: Beelden; melding: string | null }

/** Haalt vormgeving en gewijzigde beelden op. `geldig` wordt false als het token intussen is gewist of vervangen. */
export async function haalVormgeving(o: {
  token: string; wat: 'leestoken' | 'schrijftoken'; eigenaar: string; oud: VormStaat; kast: Kast; geldig?: () => boolean; haal?: Haal;
}): Promise<VormUitkomst> {
  const haal: Haal = o.haal ?? ((...a) => fetch(...a));
  const geldig = o.geldig ?? (() => true);
  const basis = `/repos/${encodeURIComponent(o.eigenaar)}/${DATA_REPO}/contents/`;
  const RAUW = 'application/vnd.github.raw+json';
  const fout = (code: number) => new GithubFout('overig', `De vormgeving ophalen lukte niet (code ${code}).`);
  const zonder = (melding: string, staat = legeVormStaat()): VormUitkomst => ({ staat, beelden: new Map(), melding });

  const r = await vraag(haal, o.token, `${basis}vormgeving.json`, { etag: o.oud.etag, accept: RAUW, wat: o.wat });
  if (r.status === 404 || r.status === 403) {
    return zonder(`Geen vormgeving gevonden. Staat vormgeving.json in ${DATA_REPO}, en heeft je ${o.wat} toegang tot die repository? Tot die tijd kiest het bord zelf kleuren.`);
  }
  if (!r.ok && r.status !== 304) throw fout(r.status);
  const staat: VormStaat = { ...o.oud };
  if (r.status !== 304) { staat.tekst = await r.text(); staat.etag = r.headers.get('etag'); }
  const vorm = leesVormgeving(staat.tekst ?? '');
  if (!vorm) return zonder('vormgeving.json is ongeldig. Het bord kiest nu zelf kleuren.', { ...staat, lijstEtag: null, lijst: {} });

  const nodig = new Set([...vorm.projecten.values()].flatMap((s) => (s.beeld ? [s.beeld] : [])));
  if (nodig.size) {
    const l = await vraag(haal, o.token, `${basis}beelden`, { etag: o.oud.lijstEtag, wat: o.wat });
    if (l.status === 404) { staat.lijst = {}; staat.lijstEtag = null; }
    else if (l.ok) {
      const rijen: unknown = await l.json();
      staat.lijst = {};
      for (const x of Array.isArray(rijen) ? (rijen as Record<string, unknown>[]) : []) {
        const { name, sha, size, type } = x;
        if (type === 'file' && typeof name === 'string' && isBeeldnaam(name) && typeof sha === 'string' && typeof size === 'number') staat.lijst[name] = { sha, grootte: size };
      }
      staat.lijstEtag = l.headers.get('etag');
    } else if (l.status !== 304) throw fout(l.status);
  }

  const kast = await o.kast.alles().catch((): Beelden => new Map());
  const beelden: Beelden = new Map();
  let mis = 0;
  const rij = [...nodig];
  const werker = async () => {
    for (let naam = rij.shift(); naam; naam = rij.shift()) {
      const info = staat.lijst[naam], had = kast.get(naam);
      if (!info || info.grootte > MAX_BEELD) { mis++; continue; }
      if (had?.sha === info.sha) { beelden.set(naam, had); continue; }
      const b = await vraag(haal, o.token, `${basis}beelden/${encodeURIComponent(naam)}`, { accept: RAUW, wat: o.wat });
      if (!b.ok) { mis++; continue; }
      const bytes = new Uint8Array(await b.arrayBuffer());
      const soort = beeldsoort(bytes);
      if (!soort || bytes.length > MAX_BEELD) { mis++; continue; }
      const nieuw = { sha: info.sha, blob: new Blob([bytes], { type: soort }) };
      beelden.set(naam, nieuw);
      if (geldig()) await o.kast.zet(naam, nieuw).catch(() => undefined); // geen ruimte: dan alleen nu
    }
  };
  await Promise.all(Array.from({ length: 4 }, werker));
  if (geldig()) for (const naam of kast.keys()) if (isBeeldnaam(naam) && !nodig.has(naam)) await o.kast.weg(naam).catch(() => undefined);

  const punten = [
    vorm.overgeslagen > 0 && `${vorm.overgeslagen} ${vorm.overgeslagen === 1 ? 'waarde' : 'waarden'} in vormgeving.json ${vorm.overgeslagen === 1 ? 'klopt' : 'kloppen'} niet en ${vorm.overgeslagen === 1 ? 'is' : 'zijn'} overgeslagen.`,
    mis > 0 && `${mis} ${mis === 1 ? 'beeld ontbreekt' : 'beelden ontbreken'} in de map beelden, of ${mis === 1 ? 'is' : 'zijn'} geen png, jpg of webp tot 500 kB.`,
  ].filter(Boolean);
  return { staat, beelden, melding: punten.join(' ') || null };
}

/** Houdt per beeld één adres bij. `ruimOp` geeft oude adressen pas vrij nadat het bord opnieuw is getekend. */
export class Beeldadressen {
  private nu = new Map<string, { sha: string; url: string; soort: string }>();
  private oud: string[] = [];
  zet(beelden: Beelden): void {
    const nieuw: typeof this.nu = new Map();
    for (const [naam, b] of beelden) {
      const had = this.nu.get(naam);
      nieuw.set(naam, had?.sha === b.sha ? had : { sha: b.sha, url: URL.createObjectURL(b.blob), soort: b.blob.type });
    }
    for (const [naam, h] of this.nu) if (nieuw.get(naam) !== h) this.oud.push(h.url);
    this.nu = nieuw;
  }
  /** Voor de bewaarde beelden bij het starten: overschrijft niets wat al nieuwer is. */
  vul(beelden: Beelden): void { if (!this.nu.size) this.zet(beelden); }
  ruimOp(): void { for (const u of this.oud.splice(0)) URL.revokeObjectURL(u); }
  met(naam: string): { url: string; soort: string } | null { return this.nu.get(naam) ?? null; }
  van(naam: string | undefined): string | null { return (naam && this.nu.get(naam)?.url) || null; }
}
