/** Voorstellen om een project verder te brengen: hooguit één nieuwe envelop per week, op maandag. */
import type { Vak } from './data';
import { DATA_REPO, GithubFout, vraag, type Haal } from './github';

export const GROOTTES = ['klein', 'middel', 'groot'] as const;
export type Grootte = (typeof GROOTTES)[number];
export interface Voorstel { id: string; grootte: Grootte; titel: string; idee: string; waarom: string; oplevert: string }
export type Voorstellen = Map<string, Voorstel[]>;

/** Een voorstel zonder keuze zit nog dicht. */
export const VOORSTELKEUZES = ['geopend', 'bezig', 'niets', 'klaar'] as const;
export type Voorstelkeuze = (typeof VOORSTELKEUZES)[number];
export const VOORSTEL = 'voorstel:';
/** De keuzes staan tussen de andere keuzes in projects.json, zodat ook een oudere versie van het bord het bestand kan lezen. */
export const voorstelSleutel = (project: string, voorstel: string): string => `${VOORSTEL}${project}:${voorstel}`;

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const zin = (x: unknown, max: number): string | null => {
  const t = typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : '';
  return t && t.length <= max ? t : null;
};

/** null als het bestand niet klopt. Een los voorstel dat niet klopt, wordt overgeslagen. */
export function leesVoorstellen(tekst: string): Voorstellen | null {
  let j: unknown;
  try { j = JSON.parse(tekst); } catch { return null; }
  if (!isObject(j) || j['versie'] !== 1 || !isObject(j['projecten'])) return null;
  const uit: Voorstellen = new Map();
  for (const [project, lijst] of Object.entries(j['projecten'])) {
    if (!Array.isArray(lijst)) continue;
    const goed: Voorstel[] = [];
    for (const x of lijst as unknown[]) {
      if (!isObject(x)) continue;
      const id = x['id'], grootte = GROOTTES.find((g) => g === x['grootte']);
      const titel = zin(x['titel'], 80), idee = zin(x['idee'], 700), waarom = zin(x['waarom'], 700), oplevert = zin(x['oplevert'], 700);
      if (typeof id !== 'string' || !/^[a-z0-9-]{1,50}$/.test(id) || goed.some((g) => g.id === id)) continue;
      if (grootte && titel && idee && waarom && oplevert) goed.push({ id, grootte, titel, idee, waarom, oplevert });
    }
    uit.set(project, goed);
  }
  return uit;
}

/** De eerste maandag na deze dag. Is het zelf maandag, dan een week later. */
export function maandagNa(datum: string): string {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7));
  return d.toISOString().slice(0, 10);
}

export type Envelop =
  | { stand: 'dicht' | 'geopend' | 'bezig'; voorstel: Voorstel }
  /** `terug`: het voorstel dat vandaag is afgesloten; dat kan nog ongedaan worden gemaakt. */
  | { stand: 'wacht'; vanaf: string; terug: Voorstel | null }
  | { stand: 'op'; terug: Voorstel | null; gehad: string[] };

/** Welke envelop er nu ligt. Na "klaar" of "niets voor mij" komt de volgende op de eerstvolgende maandag. */
export function envelopVoor(project: string, lijst: Voorstel[], keuzes: Vak, vandaag: string): Envelop {
  const keuze = (v: Voorstel) => keuzes[voorstelSleutel(project, v.id)];
  const stand = (v: Voorstel) => VOORSTELKEUZES.find((k) => k === keuze(v)?.['keuze']);
  const lopend = lijst.find((v) => stand(v) === 'bezig') ?? lijst.find((v) => stand(v) === 'geopend');
  if (lopend) return { stand: stand(lopend) as 'bezig' | 'geopend', voorstel: lopend };
  let laatst = '', laatste: Voorstel | null = null;
  for (const v of lijst) {
    const op = stand(v) ? String(keuze(v)?.['op'] ?? '') : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(op) && op >= laatst) { laatst = op; laatste = v; }
  }
  const terug = laatst === vandaag ? laatste : null;
  const volgende = lijst.find((v) => !stand(v));
  if (!volgende) return { stand: 'op', terug, gehad: lijst.map((v) => v.titel) };
  const vanaf = laatst && maandagNa(laatst);
  return vanaf > vandaag ? { stand: 'wacht', vanaf, terug } : { stand: 'dicht', voorstel: volgende };
}

export interface VoorstelStaat { etag: string | null; tekst: string | null }
export const legeVoorstelStaat = (): VoorstelStaat => ({ etag: null, tekst: null });

/** Haalt voorstellen.json op. Bestaat het niet, dan zijn er gewoon geen enveloppen. */
export async function haalVoorstellen(o: { token: string; wat: 'leestoken' | 'schrijftoken'; eigenaar: string; oud: VoorstelStaat; haal?: Haal }): Promise<VoorstelStaat> {
  const haal: Haal = o.haal ?? ((...a) => fetch(...a));
  const r = await vraag(haal, o.token, `/repos/${encodeURIComponent(o.eigenaar)}/${DATA_REPO}/contents/voorstellen.json`,
    { etag: o.oud.etag, accept: 'application/vnd.github.raw+json', wat: o.wat });
  if (r.status === 304) return o.oud;
  if (r.status === 404 || r.status === 403) return legeVoorstelStaat();
  if (!r.ok) throw new GithubFout('overig', `De voorstellen ophalen lukte niet (code ${r.status}).`);
  return { tekst: await r.text(), etag: r.headers.get('etag') };
}
