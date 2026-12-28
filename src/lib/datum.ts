/** Datums zonder tijd zijn altijd tekst in de vorm JJJJ-MM-DD. */
const DAG = 86_400_000;

const alsUtc = (d: string): number => {
  const [j = 0, m = 1, dag = 1] = d.split('-').map(Number);
  return Date.UTC(j, m - 1, dag);
};

export function isDatum(tekst: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tekst)) return false;
  const t = alsUtc(tekst);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === tekst;
}

/** Kalenderdag op dit apparaat. */
export function lokaleDatum(moment: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${moment.getFullYear()}-${p(moment.getMonth() + 1)}-${p(moment.getDate())}`;
}

export const dagenTussen = (van: string, tot: string): number => Math.round((alsUtc(tot) - alsUtc(van)) / DAG);

export function geleden(datum: string, vandaag: string): string {
  const n = dagenTussen(datum, vandaag);
  if (n <= 0) return 'vandaag';
  if (n === 1) return 'gisteren';
  if (n < 14) return `${n} dagen geleden`;
  if (n < 60) return `${Math.floor(n / 7)} weken geleden`;
  if (n < 365) return `${Math.floor(n / 30.44)} maanden geleden`;
  const j = Math.floor(n / 365);
  return `${j} jaar geleden`;
}

export function resterend(deadline: string, vandaag: string): string {
  const n = dagenTussen(vandaag, deadline);
  if (n === 0) return 'vandaag';
  if (n === 1) return 'morgen';
  if (n > 1) return `nog ${n} dagen`;
  return n === -1 ? '1 dag te laat' : `${-n} dagen te laat`;
}

export function leesbaar(datum: string, vandaag: string): string {
  const zelfdeJaar = datum.slice(0, 4) === vandaag.slice(0, 4);
  return new Intl.DateTimeFormat('nl-NL', {
    day: 'numeric',
    month: 'long',
    ...(zelfdeJaar ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(alsUtc(datum));
}
