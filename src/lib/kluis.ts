/** Tweede bewaarplek voor de tokens. Raakt de browser localStorage kwijt, dan herstelt het bord ze hiervandaan. */
export interface Codes { lees: string | null; schrijf: string | null }

export interface Kluis {
  lees(): Promise<Codes | null>;
  zet(c: Codes): Promise<void>;
  wis(): Promise<void>;
}

/** Een eigen database, zodat het wissen van beelden de tokens niet raakt. */
export function indexedDbKluis(): Kluis {
  const NAAM = 'projectenbord-codes', VAK = 'codes', SLEUTEL = 'nu';
  let open: Promise<IDBDatabase> | null = null;
  const db = () => (open ??= new Promise<IDBDatabase>((klaar, fout) => {
    const v = indexedDB.open(NAAM, 1);
    v.onupgradeneeded = () => v.result.createObjectStore(VAK);
    v.onsuccess = () => klaar(v.result);
    v.onerror = () => fout(v.error);
  }).catch((e: unknown) => { open = null; throw e; }));
  const doe = async <T>(soort: IDBTransactionMode, f: (s: IDBObjectStore) => T): Promise<T> => {
    // strict: pas klaar als het echt op de schijf staat, ook als de browser daarna vastloopt.
    const t = (await db()).transaction(VAK, soort, { durability: 'strict' });
    const uit = f(t.objectStore(VAK));
    await new Promise<void>((klaar, fout) => { t.oncomplete = () => klaar(); t.onerror = t.onabort = () => fout(t.error); });
    return uit;
  };
  return {
    async lees() { return (await doe('readonly', (s) => s.get(SLEUTEL) as IDBRequest<Codes | undefined>)).result ?? null; },
    async zet(c) { await doe('readwrite', (s) => s.put(c, SLEUTEL)); },
    async wis() { await doe('readwrite', (s) => s.clear()); },
  };
}

/** Vult aan wat in de gewone opslag ontbreekt. Wat daar wel staat, gaat altijd voor. */
export function vulAan(nu: Codes, kopie: Codes | null, geldig: (t: string) => boolean): Codes {
  const kies = (a: string | null, b: unknown) => a ?? (typeof b === 'string' && geldig(b) ? b : null);
  return { lees: kies(nu.lees, kopie?.lees), schrijf: kies(nu.schrijf, kopie?.schrijf) };
}
