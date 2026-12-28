import { isDatum } from './datum';

export const STATUSSEN = ['bezig', 'pauze', 'idee', 'klaar'] as const;
export type Status = (typeof STATUSSEN)[number];

export interface StatusBestand {
  /** null: bestand ontbreekt of is onbruikbaar. */
  status: Status | null;
  deadline: string | null;
  laatstGewerkt: string | null;
  liveUrl: string | null;
  resultaat: string | null;
  volgendeStap: string | null;
  wachtOp: string | null;
  /** Wat er niet klopt aan het bestand, in gewone taal. */
  problemen: string[];
}

const MAX_TEKST = 500;

/** Alleen volledige https-adressen zonder inloggegevens. */
export function veiligeUrl(tekst: string): string | null {
  try {
    const u = new URL(tekst);
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}

const zonderAanhaling = (t: string) => t.replace(/^(["'])(.*)\1$/, '$2').trim();

function velden(regels: string[]): Map<string, string> {
  const uit = new Map<string, string>();
  for (const regel of regels) {
    const m = /^\s*([^:#]+?)\s*:\s*(.*?)\s*$/.exec(regel);
    if (m) {
      const sleutel = m[1]!.toLowerCase();
      if (!uit.has(sleutel)) uit.set(sleutel, zonderAanhaling(m[2]!));
    }
  }
  return uit;
}

/** Leest STATUS.md. Gooit nooit een fout; wat niet klopt, komt in `problemen`. */
export function leesStatus(tekst: string | null): StatusBestand {
  const uit: StatusBestand = {
    status: null, deadline: null, laatstGewerkt: null, liveUrl: null,
    resultaat: null, volgendeStap: null, wachtOp: null, problemen: [],
  };
  if (tekst === null) {
    uit.problemen.push('STATUS.md ontbreekt');
    return uit;
  }

  const regels = tekst.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const begin = regels.findIndex((r) => r.trim() !== '');
  const eind = regels.findIndex((r, i) => i > begin && r.trim() === '---');
  if (begin < 0 || regels[begin]!.trim() !== '---' || eind < 0) {
    uit.problemen.push('STATUS.md heeft geen geldige kop tussen twee regels met ---');
    return uit;
  }

  const kop = velden(regels.slice(begin + 1, eind));
  const status = (kop.get('status') ?? '').toLowerCase();
  if ((STATUSSEN as readonly string[]).includes(status)) uit.status = status as Status;
  else uit.problemen.push('De status is niet bezig, pauze, idee of klaar');

  const laatst = kop.get('laatst_gewerkt') ?? '';
  if (isDatum(laatst)) uit.laatstGewerkt = laatst;
  else uit.problemen.push('laatst_gewerkt is geen datum als 2027-03-05');

  const deadline = kop.get('deadline') ?? '';
  if (isDatum(deadline)) uit.deadline = deadline;
  else if (deadline) uit.problemen.push('deadline is geen datum als 2027-03-05');

  const url = kop.get('live_url') ?? '';
  uit.liveUrl = url ? veiligeUrl(url) : null;
  if (url && !uit.liveUrl) uit.problemen.push('live_url is geen geldig https-adres');

  const inhoud = velden(regels.slice(eind + 1));
  const lees = (naam: string) => inhoud.get(naam)?.slice(0, MAX_TEKST) || null;
  uit.resultaat = lees('laatste resultaat');
  uit.volgendeStap = lees('volgende stap');
  uit.wachtOp = lees('wacht op');
  return uit;
}

/** "Nog bepalen", "niets" en lege velden zijn geen echte inhoud. */
export const heeftInhoud = (t: string | null): t is string =>
  t !== null && !/^(nog (te )?bepalen|niets|geen|-)\.?$/i.test(t.trim());
