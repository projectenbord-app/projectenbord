/** Leest vormgeving.json. De inhoud is onbetrouwbaar: wat niet precies klopt, valt weg. */
export const VORMEN = ['telefoon', 'venster', 'icoon', 'vullend', 'streepjes'] as const;
export type Vorm = (typeof VORMEN)[number];
export interface Stijl { naam?: string; achtergrond?: string; tekst?: string; accent?: string; beeld?: string; vorm?: Vorm; alt?: string;
  /** Eén zin over het project, voor op een gedeeld bord. */
  uitleg?: string }
export interface Vormgeving {
  titel: string | null;
  projecten: Map<string, Stijl>;
  /** Aantal waarden dat is overgeslagen. */
  overgeslagen: number;
}
export interface Kleuren { achtergrond: string; tekst: string; accent: string }

export const legeVormgeving = (): Vormgeving => ({ titel: null, projecten: new Map(), overgeslagen: 0 });
export const isBeeldnaam = (n: string): boolean => /^[A-Za-z0-9_-]{1,80}\.(png|jpe?g|webp)$/i.test(n);

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const zin = (max: number) => (w: unknown) => (typeof w === 'string' && w.trim() ? w.trim().slice(0, max) : null);
const kleur = (w: unknown) => (typeof w === 'string' && /^#[0-9a-f]{6}$/i.test(w) ? w.toLowerCase() : null);

const VELDEN: { [K in keyof Stijl]-?: (w: unknown) => NonNullable<Stijl[K]> | null } = {
  naam: zin(80), alt: zin(200), uitleg: zin(160), achtergrond: kleur, tekst: kleur, accent: kleur,
  beeld: (w) => (typeof w === 'string' && isBeeldnaam(w) ? w : null),
  vorm: (w) => VORMEN.find((v) => v === w) ?? null,
};

/** null als het hele bestand onbruikbaar is. */
export function leesVormgeving(tekst: string): Vormgeving | null {
  let j: unknown;
  try { j = JSON.parse(tekst); } catch { return null; }
  if (!isObject(j) || j['versie'] !== 1 || !isObject(j['projecten'] ?? {})) return null;
  const uit = legeVormgeving();
  uit.titel = zin(60)(j['titel']);
  if (j['titel'] !== undefined && !uit.titel) uit.overgeslagen++;
  for (const [id, ruw] of Object.entries(j['projecten'] ?? {})) {
    if (!isObject(ruw)) { uit.overgeslagen++; continue; }
    const s: Record<string, string> = {};
    for (const [veld, w] of Object.entries(ruw)) {
      const goed = Object.hasOwn(VELDEN, veld) ? VELDEN[veld as keyof Stijl](w) : null;
      if (goed) s[veld] = goed; else uit.overgeslagen++;
    }
    uit.projecten.set(id, s as Stijl);
  }
  return uit;
}

function helderheid(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const k = parseInt(hex.slice(i, i + 2), 16) / 255;
    return k <= 0.04045 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const x = helderheid(a), y = helderheid(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const zwartOfWit = (vlak: string) => (contrast('#000000', vlak) >= contrast('#ffffff', vlak) ? '#000000' : '#ffffff');

const PALET = ['#ff6b4a', '#1f3fd6', '#f7c600', '#0b6b5b', '#f7a8cf', '#5a1238', '#8fd3f4', '#b8e04a', '#2b2b38', '#ffb27a', '#7a2ff0', '#d9d4c5'];

/** Vast per id: hetzelfde project houdt altijd dezelfde kleur. */
export function paletkleur(id: string): string {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  // Goed mengen, anders krijgen veel namen dezelfde kleur.
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return PALET[(h >>> 0) % PALET.length]!;
}

export function kleurenVoor(id: string, s: Stijl = {}): Kleuren {
  const achtergrond = s.achtergrond ?? paletkleur(id);
  const tekst = s.tekst && contrast(s.tekst, achtergrond) >= 4.5 ? s.tekst : zwartOfWit(achtergrond);
  // Het accent staat alleen op heel grote cijfers; daarvoor is 3:1 genoeg.
  const accent = s.accent && contrast(s.accent, achtergrond) >= 3 ? s.accent : tekst;
  return { achtergrond, tekst, accent };
}
