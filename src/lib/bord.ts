import type { Data, Item } from './data';
import { dagenTussen, isDatum, lokaleDatum } from './datum';
import { leesStatus, STATUSSEN, veiligeUrl, type Status } from './status';

export interface Project {
  id: string;
  naam: string;
  /** Oorspronkelijke naam als de vormgeving een andere naam geeft; zoeken vindt beide. */
  zoeknaam?: string;
  /** Eén zin bij een idee of eigen project. */
  omschrijving: string | null;
  status: Status | null;
  deadline: string | null;
  laatstGewerkt: string;
  links: { tekst: string; url: string }[];
  resultaat: string | null;
  volgendeStap: string | null;
  wachtOp: string | null;
  problemen: string[];
  soort: 'github' | 'eigen';
  /** De groep waar het project bij hoort. */
  groep?: { id: string; naam: string };
  /** De gemaakte keuze die nu voorgaat op de status. */
  keuze: 'pauzeren' | 'stoppen' | null;
  /** Lang niet aan gewerkt: vraag "Doorgaan, pauzeren of stoppen?". */
  vraag: boolean;
}

export interface Bord<P extends Project = Project> {
  nu: P[];
  ookBezig: P[];
  zonderStatus: P[];
  pauze: P[];
  ideeen: P[];
  klaar: P[];
}

export interface RepoGegevens {
  naam: string;
  url: string;
  pushedAt: string;
  /** null: geen STATUS.md. */
  statusTekst: string | null;
  geenToegang?: boolean;
}

export const MAX_NU = 3;

export function projectVanRepo(repo: RepoGegevens): Project {
  const s = leesStatus(repo.statusTekst);
  const pushed = new Date(repo.pushedAt);
  return {
    id: `repo:${repo.naam}`,
    naam: repo.naam,
    omschrijving: null,
    status: s.status,
    deadline: s.deadline,
    laatstGewerkt: s.laatstGewerkt ?? lokaleDatum(Number.isNaN(pushed.getTime()) ? new Date(0) : pushed),
    links: [...(s.liveUrl ? [{ tekst: 'Open app', url: s.liveUrl }] : []), { tekst: 'GitHub', url: repo.url }],
    resultaat: s.resultaat,
    volgendeStap: s.volgendeStap,
    wachtOp: s.wachtOp,
    problemen: repo.geenToegang ? ['Het leestoken mag de inhoud van deze repository niet lezen'] : s.problemen,
    soort: 'github',
    keuze: null,
    vraag: false,
  };
}

const tekst = (i: Item, veld: string): string | null => {
  const w = i[veld];
  return typeof w === 'string' && w.trim() ? w.trim().slice(0, 500) : null;
};
const datum = (i: Item, veld: string): string | null => {
  const w = tekst(i, veld);
  return w && isDatum(w) ? w : null;
};

function eigenProject(id: string, i: Item): Project {
  const status = tekst(i, 'status');
  const url = veiligeUrl(tekst(i, 'liveUrl') ?? '');
  return {
    id, naam: tekst(i, 'naam') ?? 'Zonder naam', omschrijving: tekst(i, 'omschrijving'),
    status: (STATUSSEN as readonly string[]).includes(status ?? '') ? (status as Status) : null,
    deadline: datum(i, 'deadline'), laatstGewerkt: datum(i, 'laatstGewerkt') ?? '1970-01-01',
    links: url ? [{ tekst: 'Open', url }] : [],
    resultaat: tekst(i, 'resultaat'), volgendeStap: tekst(i, 'volgendeStap'), wachtOp: tekst(i, 'wachtOp'),
    problemen: status && (STATUSSEN as readonly string[]).includes(status) ? [] : ['Kies een status via Bewerken'],
    soort: 'eigen', keuze: null, vraag: false,
  };
}

export const DAGEN_STIL = 30;

/** Pauzeren en stoppen gaan voor op de status, totdat er na die keuze weer is gewerkt. */
export function pasKeuzeToe(p: Project, k: Item | undefined, vandaag: string): Project {
  const keuze = k?.['keuze'], op = k ? datum(k, 'op') : null;
  if (op && (keuze === 'pauzeren' || keuze === 'stoppen') && p.laatstGewerkt <= op) {
    return { ...p, keuze, status: keuze === 'pauzeren' ? 'pauze' : 'klaar', vraag: false };
  }
  const verborgen = op !== null && keuze === 'doorgaan' && dagenTussen(op, vandaag) < DAGEN_STIL;
  return { ...p, vraag: p.status === 'bezig' && dagenTussen(p.laatstGewerkt, vandaag) >= DAGEN_STIL && !verborgen };
}

/** Voegt repositories, groepen, eigen projecten, verborgen projecten en keuzes samen tot wat het bord toont. */
export function maakProjecten(repos: RepoGegevens[], data: Data, vandaag: string): Project[] {
  const los = new Map(repos.map((r) => [r.naam, projectVanRepo(r)]));
  const uit: Project[] = [];
  for (const naam of Object.keys(data.verborgen)) if (data.verborgen[naam]!['verborgen'] === true) los.delete(naam);
  for (const [id, g] of Object.entries(data.groepen).sort(([a], [b]) => a.localeCompare(b))) {
    const repoNamen = Array.isArray(g['repos']) ? g['repos'] : [];
    const leden = [...new Set(repoNamen)].map((n) => los.get(n)).filter((p) => p !== undefined);
    if (!leden.length) continue;
    const groep = { id, naam: tekst(g, 'naam') ?? leden[0]!.naam };
    for (const p of leden) { los.delete(p.naam); uit.push({ ...p, groep }); } // een project zit in hoogstens één groep
  }
  uit.push(...los.values());
  for (const [id, i] of Object.entries(data.projecten)) uit.push(eigenProject(id, i));
  return uit.map((p) => pasKeuzeToe(p, data.keuzes[p.id], vandaag));
}

const opNaam = (a: Project, b: Project) => a.naam.localeCompare(b.naam, 'nl');
const opRecent = (a: Project, b: Project) => b.laatstGewerkt.localeCompare(a.laatstGewerkt) || opNaam(a, b);

/** Dichtstbijzijnde deadline eerst (te laat dus bovenaan), daarna laatst gewerkt. */
export function opUrgentie(a: Project, b: Project): number {
  if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline) || opRecent(a, b);
  if (a.deadline || b.deadline) return a.deadline ? -1 : 1;
  return opRecent(a, b);
}

export function maakBord<P extends Project>(projecten: P[]): Bord<P> {
  const met = (s: Status | null) => projecten.filter((p) => p.status === s);
  const bezig = met('bezig').sort(opUrgentie);
  return {
    nu: bezig.slice(0, MAX_NU),
    ookBezig: bezig.slice(MAX_NU),
    zonderStatus: met(null).sort(opRecent),
    pauze: met('pauze').sort(opRecent),
    ideeen: met('idee').sort(opRecent),
    klaar: met('klaar').sort(opRecent),
  };
}

export interface Blok<P extends Project = Project> { id: string; naam: string; leden: P[] }

/** Zet bij elkaar wat bij elkaar hoort en houdt de volgorde aan. Wat geen groep heeft, staat achteraan. */
export function inBlokken<P extends Project>(rij: P[]): Blok<P>[] {
  const blokken = new Map<string, Blok<P>>(), rest: Blok<P> = { id: '', naam: 'Overig', leden: [] };
  for (const p of rij) {
    if (!p.groep) { rest.leden.push(p); continue; }
    const blok = blokken.get(p.groep.id) ?? { ...p.groep, leden: [] };
    blok.leden.push(p);
    blokken.set(blok.id, blok);
  }
  return [...blokken.values(), ...(rest.leden.length ? [rest] : [])];
}

/** Blokken in de volgorde van het bord: de groep met het urgentste project staat voorop. */
export const maakBlokken = <P extends Project>(projecten: P[]): Blok<P>[] => inBlokken((Object.values(maakBord(projecten)) as P[][]).flat());

const plat = (t: string) => t.normalize('NFD').replace(/[\p{M}'’‘]/gu, '').toLowerCase();

/** Alle woorden moeten ergens in het project voorkomen. */
export function past(p: Project, zoek: string): boolean {
  const tekst = plat([p.naam, p.zoeknaam, p.omschrijving, p.volgendeStap, p.resultaat, p.wachtOp].filter(Boolean).join(' '));
  return plat(zoek).split(/\s+/).filter(Boolean).every((w) => tekst.includes(w));
}
