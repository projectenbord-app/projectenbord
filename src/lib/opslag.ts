import type { Staat } from './dataopslag';
import { leesData, schrijfData } from './data';
import type { Cache } from './github';
import type { EigenStaat } from './eigenbeeld';
import { legeVormStaat, type Kast, type VormStaat } from './beelden';
import { vulAan, type Codes, type Kluis } from './kluis';
import { legeVoorstelStaat, type VoorstelStaat } from './voorstellen';

// Andere sites op hetzelfde adres delen deze opslag. Gebruik daarom altijd het voorvoegsel.
const VOOR = 'projectenbord:';
const LEESTOKEN = `${VOOR}leestoken`;
const SCHRIJFTOKEN = `${VOOR}schrijftoken`;
/** Staat er zolang de tweede kopie na 'Vergeet dit apparaat' nog niet zeker gewist is. */
const VERGETEN = `${VOOR}vergeten`;
const DATA = `${VOOR}data:1:`;
const CACHE = `${VOOR}cache:1`;
const VORM = `${VOOR}vorm:1`;
const EIGEN = `${VOOR}eigen:2`; // 2: filmpjes boven 1 MB
try { localStorage.removeItem(`${VOOR}eigen:1`); } catch { /* geen opslag */ }

const VOORSTELLEN = `${VOOR}voorstellen:1`;
const PCBESTANDEN = `${VOOR}pc:1`;
const GEDEELD = `${VOOR}gedeeld:1`;
const INDELING = `${VOOR}indeling:1`;

const lees = (k: string): string | null => {
  try { return localStorage.getItem(k); } catch { return null; }
};

export const leesToken = () => lees(LEESTOKEN);

export const leesSchrijftoken = () => lees(SCHRIJFTOKEN);
export const bewaarSchrijftoken = (t: string) => localStorage.setItem(SCHRIJFTOKEN, t);

/** Een ander token kan een ander account zijn, dus de cache, vormgeving en beelden gaan mee weg. */
export function bewaarToken(token: string, kast: Kast): void {
  localStorage.setItem(LEESTOKEN, token);
  localStorage.removeItem(CACHE);
  localStorage.removeItem(VORM);
  localStorage.removeItem(EIGEN);
  localStorage.removeItem(VOORSTELLEN);
  void kast.wis().catch(() => undefined);
}

export function leesVormStaat(): VormStaat {
  try {
    const s = JSON.parse(lees(VORM) ?? 'null') as VormStaat | null;
    return s && typeof s.lijst === 'object' && s.lijst ? { ...legeVormStaat(), ...s } : legeVormStaat();
  } catch {
    return legeVormStaat();
  }
}
export function bewaarVormStaat(s: VormStaat): void {
  try { localStorage.setItem(VORM, JSON.stringify(s)); } catch { /* vol: de volgende keer opnieuw ophalen */ }
}

export function leesVoorstelStaat(): VoorstelStaat {
  try {
    const s = JSON.parse(lees(VOORSTELLEN) ?? 'null') as VoorstelStaat | null;
    return s && typeof s.tekst === 'string' ? { tekst: s.tekst, etag: typeof s.etag === 'string' ? s.etag : null } : legeVoorstelStaat();
  } catch {
    return legeVoorstelStaat();
  }
}
export function bewaarVoorstelStaat(s: VoorstelStaat): void {
  try { localStorage.setItem(VOORSTELLEN, JSON.stringify(s)); } catch { /* vol: de volgende keer opnieuw ophalen */ }
}

export function leesEigenStaat(): EigenStaat {
  try {
    const s = JSON.parse(lees(EIGEN) ?? 'null') as EigenStaat | null;
    return s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  } catch {
    return {};
  }
}
export function bewaarEigenStaat(s: EigenStaat): void {
  try { localStorage.setItem(EIGEN, JSON.stringify(s)); } catch { /* vol: de volgende keer opnieuw ophalen */ }
}

/** Welke projecten je de vorige keer deelde. null: nog nooit gedeeld. */
export function leesGedeeld(): string[] | null {
  try {
    const l = JSON.parse(lees(GEDEELD) ?? 'null') as unknown;
    return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : null;
  } catch {
    return null;
  }
}
export function bewaarGedeeld(ids: string[]): void {
  try { localStorage.setItem(GEDEELD, JSON.stringify(ids)); } catch { /* niet erg: volgende keer opnieuw kiezen */ }
}

/** Groepen bij elkaar, of de normale indeling. Wie groepen heeft gemaakt, ziet ze tot je wisselt. */
export const leesGroepsweergave = () => lees(INDELING) !== 'normaal';
export function bewaarGroepsweergave(aan: boolean): void {
  try { localStorage.setItem(INDELING, aan ? 'groepen' : 'normaal'); } catch { /* dan alleen deze keer */ }
}

/** Projecten waarvan deze pc het bestand kan openen. */
export function leesPcBestanden(): string[] {
  try {
    const l = JSON.parse(lees(PCBESTANDEN) ?? '[]') as unknown;
    return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
export function bewaarPcBestanden(ids: string[]): void {
  try { localStorage.setItem(PCBESTANDEN, JSON.stringify(ids)); } catch { /* dan alleen deze keer */ }
}

export function leesCache(): Cache | null {
  try {
    const c = JSON.parse(lees(CACHE) ?? 'null') as Cache | null;
    return c && Array.isArray(c.paginas) && c.paginas.every((p) => Array.isArray(p.rijen)) && c.statussen ? c : null;
  } catch {
    return null;
  }
}

export function bewaarCache(c: Cache): void {
  try { localStorage.setItem(CACHE, JSON.stringify(c)); } catch { /* vol: het bord werkt dan zonder cache */ }
}

/** Per account, zodat wachtende wijzigingen een nieuw token overleven. */
export function leesStaat(eigenaar: string): Staat {
  const leeg: Staat = { server: null, wachtend: null };
  try {
    const s = JSON.parse(lees(DATA + eigenaar) ?? 'null') as { server?: { sha: string | null; etag: string | null; data: string }; basis?: string; onze?: string } | null;
    if (!s) return leeg;
    const d = s.server && leesData(s.server.data), basis = s.basis && leesData(s.basis), onze = s.onze && leesData(s.onze);
    return { server: d ? { sha: s.server!.sha, etag: s.server!.etag, data: d } : null, wachtend: basis && onze ? { basis, onze } : null };
  } catch {
    return leeg;
  }
}

/** false als de browser het niet kon bewaren. */
export function bewaarStaat(eigenaar: string, s: Staat): boolean {
  try {
    localStorage.setItem(DATA + eigenaar, JSON.stringify({
      ...(s.server ? { server: { ...s.server, data: schrijfData(s.server.data) } } : {}),
      ...(s.wachtend ? { basis: schrijfData(s.wachtend.basis), onze: schrijfData(s.wachtend.onze) } : {}),
    }));
    return true;
  } catch {
    return false;
  }
}

/** false als de beelden of de tweede kopie van de tokens niet gewist konden worden. */
export async function vergeetApparaat(kast: Kast, kluis: Kluis): Promise<boolean> {
  for (const k of Object.keys(localStorage)) if (k.startsWith(VOOR)) localStorage.removeItem(k);
  try { localStorage.setItem(VERGETEN, '1'); } catch { /* dan alleen het wissen zelf */ }
  const [beelden, codes] = await Promise.all([kast.wis().then(() => true, () => false), wisKopie(kluis)]);
  return beelden && codes;
}

async function wisKopie(kluis: Kluis): Promise<boolean> {
  try { await kluis.wis(); } catch { return false; }
  localStorage.removeItem(VERGETEN);
  return true;
}

/** Zet de tokens van nu ook op de tweede plek. Lukt dat niet, dan werkt het bord gewoon door. */
export async function bewaarKopie(kluis: Kluis): Promise<void> {
  const c: Codes = { lees: leesToken(), schrijf: leesSchrijftoken() };
  if (!c.lees) return;
  await kluis.zet(c).then(() => localStorage.removeItem(VERGETEN)).catch(() => undefined);
}

/** Bij het openen: ontbrekende tokens terughalen en de kopie bijwerken. `geldig` wordt false als er intussen iets is ingevoerd of gewist. */
export async function herstelCodes(kluis: Kluis, geldig: () => boolean): Promise<Codes | null> {
  if (lees(VERGETEN)) { await wisKopie(kluis); if (geldig()) await bewaarKopie(kluis); return null; }
  const kopie = await kluis.lees().catch(() => null);
  if (!geldig() || lees(VERGETEN)) return null;
  const nu: Codes = { lees: leesToken(), schrijf: leesSchrijftoken() };
  const heel = vulAan(nu, kopie, (t) => !tokenProbleem(t));
  const hersteld = heel.lees !== nu.lees || heel.schrijf !== nu.schrijf;
  try {
    if (heel.lees && !nu.lees) localStorage.setItem(LEESTOKEN, heel.lees);
    if (heel.schrijf && !nu.schrijf) localStorage.setItem(SCHRIJFTOKEN, heel.schrijf);
  } catch { /* dan alleen deze keer */ }
  if (heel.lees && (heel.lees !== kopie?.lees || heel.schrijf !== kopie.schrijf)) await kluis.zet(heel).catch(() => undefined);
  return hersteld && geldig() ? heel : null;
}

/** null als het goed is, anders wat er mis is. */
export function tokenProbleem(t: string): string | null {
  if (/^gh[pousr]_/.test(t)) return 'Dit is geen fine-grained token. Maak een fine-grained token aan; dat begint met github_pat_.';
  if (!/^github_pat_[A-Za-z0-9_]{20,}$/.test(t)) return 'Dit lijkt geen volledig token. Een fine-grained token begint met github_pat_.';
  return null;
}
