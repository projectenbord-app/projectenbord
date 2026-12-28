import type { Conflict, Data, Item, Kant, Waarde } from '../lib/data';
import { isDatum, lokaleDatum } from '../lib/datum';
import { STATUSSEN, veiligeUrl } from '../lib/status';
import { el, knop } from './dom';

type Wijzig = (mutatie: (d: Data) => void) => void;
const nieuwId = (soort: string) => `${soort}:${crypto.randomUUID()}`;

function toon(dialoog: HTMLDialogElement, titel: string, ...inhoud: (Node | false)[]): void {
  dialoog.replaceChildren(el('div', { class: 'stapel' }, el('h2', { id: 'dialoog-titel' }, titel), ...inhoud));
  if (!dialoog.open) dialoog.showModal();
  dialoog.scrollTop = 0;
}

function veld(id: string, label: string, soort: HTMLInputElement | HTMLSelectElement) {
  soort.id = id;
  return el('div', { class: 'veld' }, el('label', { for: id }, label), soort);
}
const invoer = (waarde: string, extra: Record<string, string | boolean> = {}) => {
  const i = el('input', { type: 'text', maxlength: '300', autocomplete: 'off', ...extra });
  i.value = waarde;
  return i;
};

function formulier(velden: Node[], tekst: string, opslaan: () => string | null, ...meer: Node[]) {
  const fout = el('p', { class: 'fout', role: 'alert' });
  const f = el('form', { novalidate: true }, ...velden, fout, el('div', { class: 'naast' }, el('button', { type: 'submit', class: 'hoofd' }, tekst), ...meer));
  f.addEventListener('submit', (e) => { e.preventDefault(); fout.textContent = opslaan() ?? ''; });
  return f;
}

function verwijderKnop(tekst: string, doe: () => void) {
  let zeker = false;
  const b = knop(tekst, () => { if (zeker) doe(); else { zeker = true; b.textContent = 'Ja, verwijderen'; } });
  return b;
}

export function openIdee(dialoog: HTMLDialogElement, wijzig: Wijzig, ander: () => void): void {
  const naam = invoer('', { maxlength: '80', enterkeyhint: 'next', autofocus: true });
  const zin = invoer('', { enterkeyhint: 'done' });
  toon(dialoog, 'Nieuw idee',
    formulier([veld('idee-titel', 'Titel', naam), veld('idee-zin', 'In één zin', zin)], 'Bewaren', () => {
      const n = naam.value.trim(), z = zin.value.trim();
      if (!n) { naam.focus(); return 'Geef het idee een titel.'; }
      wijzig((d) => { d.projecten[nieuwId('eigen')] = { naam: n, ...(z ? { omschrijving: z } : {}), status: 'idee', laatstGewerkt: lokaleDatum(new Date()) }; });
      dialoog.close();
      return null;
    }, knop('Annuleren', () => dialoog.close())),
    el('section', {}, knop('Project zonder GitHub toevoegen', ander)));
  naam.focus();
}

export function openEigenProject(dialoog: HTMLDialogElement, data: Data, id: string | null, wijzig: Wijzig): void {
  const oud: Item = (id && data.projecten[id]) || {};
  const t = (k: string) => (typeof oud[k] === 'string' ? (oud[k] as string) : '');
  const status = el('select', {}, ...STATUSSEN.map((s) => el('option', { value: s }, s)));
  status.value = t('status') || 'bezig';
  const f = {
    naam: invoer(t('naam'), { maxlength: '80' }), omschrijving: invoer(t('omschrijving')), status,
    volgendeStap: invoer(t('volgendeStap')), resultaat: invoer(t('resultaat')), wachtOp: invoer(t('wachtOp')),
    laatstGewerkt: invoer(t('laatstGewerkt') || lokaleDatum(new Date()), { type: 'date' }), deadline: invoer(t('deadline'), { type: 'date' }),
    liveUrl: invoer(t('liveUrl'), { type: 'url', placeholder: 'https://', maxlength: '500' }),
  };
  const v = (k: keyof typeof f, label: string) => veld(`p-${k}`, label, f[k]);
  toon(dialoog, id ? 'Project bewerken' : 'Project zonder GitHub',
    formulier([
      v('naam', 'Naam'), v('omschrijving', 'In één zin'), v('status', 'Status'), v('volgendeStap', 'Volgende stap'),
      v('resultaat', 'Laatste resultaat'), v('wachtOp', 'Wacht op'),
      el('div', { class: 'duo' }, v('laatstGewerkt', 'Laatst gewerkt'), v('deadline', 'Deadline (optioneel)')), v('liveUrl', 'Link (optioneel)'),
    ], 'Opslaan', () => {
      const w = Object.fromEntries(Object.entries(f).map(([k, i]) => [k, i.value.trim()])) as Record<keyof typeof f, string>;
      if (!w.naam) { f.naam.focus(); return 'Geef het project een naam.'; }
      if (!isDatum(w.laatstGewerkt)) { f.laatstGewerkt.focus(); return 'Vul een geldige datum in bij Laatst gewerkt.'; }
      if (w.deadline && !isDatum(w.deadline)) { f.deadline.focus(); return 'De deadline is geen geldige datum.'; }
      if (w.liveUrl && !veiligeUrl(w.liveUrl)) { f.liveUrl.focus(); return 'De link moet beginnen met https://.'; }
      const doel = id ?? nieuwId('eigen');
      // Alleen gewijzigde velden, zodat wijzigingen van een ander apparaat blijven staan.
      const anders = Object.entries(w).filter(([k, x]) => x !== t(k));
      wijzig((d) => {
        const p = (d.projecten[doel] ??= {});
        for (const [k, x] of anders) if (x) p[k] = x; else delete p[k];
        if (anders.some(([k]) => k === 'status' || k === 'laatstGewerkt')) delete d.keuzes[doel];
      });
      dialoog.close();
      return null;
    }, knop('Annuleren', () => dialoog.close()),
    ...(id ? [verwijderKnop('Verwijderen', () => { wijzig((d) => { delete d.projecten[id]; delete d.keuzes[id]; }); dialoog.close(); })] : [])));
}

const vinkje = (naam: string, aan: boolean, uit = false, extra = '') => {
  const i = el('input', { type: 'checkbox', value: naam, checked: aan, disabled: uit });
  return { i, rij: el('label', { class: 'vinkje' }, i, el('span', {}, naam, extra)) };
};

function openGroep(dialoog: HTMLDialogElement, repos: string[], data: Data, id: string | null, wijzig: Wijzig, terug: () => void): void {
  const oud = id ? data.groepen[id] : undefined;
  const leden = Array.isArray(oud?.['repos']) ? oud['repos'] : [];
  const naam = invoer(typeof oud?.['naam'] === 'string' ? oud['naam'] : '', { maxlength: '80' });
  const elders = new Map(Object.entries(data.groepen).filter(([g]) => g !== id)
    .flatMap(([, g]) => (Array.isArray(g['repos']) ? g['repos'] : []).map((r) => [r, String(g['naam'] ?? '')] as const)));
  const vinkjes = repos.map((r) => vinkje(r, leden.includes(r), elders.has(r), elders.has(r) ? ` (zit in ${elders.get(r)})` : ''));
  toon(dialoog, id ? 'Groep bewerken' : 'Nieuwe groep',
    formulier([veld('groep-naam', 'Naam', naam), el('fieldset', {}, el('legend', {}, 'Repositories in deze groep'), ...vinkjes.map((x) => x.rij))], 'Opslaan', () => {
      const n = naam.value.trim();
      const gekozen = vinkjes.filter((x) => x.i.checked).map((x) => x.i.value);
      if (!n) { naam.focus(); return 'Geef de groep een naam.'; }
      if (gekozen.length < 2) return 'Kies minstens twee repositories.';
      // Leden die dit apparaat nu niet ziet, blijven in de groep.
      const alle = [...leden.filter((r) => !repos.includes(r)), ...gekozen];
      wijzig((d) => { d.groepen[id ?? nieuwId('groep')] = { naam: n, repos: alle }; });
      terug();
      return null;
    }, knop('Terug', terug),
    ...(id ? [verwijderKnop('Groep opheffen', () => { wijzig((d) => { delete d.groepen[id]; delete d.keuzes[id]; }); terug(); })] : [])));
}

export function openBeheer(dialoog: HTMLDialogElement, repos: string[], lees: () => Data, wijzig: Wijzig): void {
  const data = lees();
  const terug = () => openBeheer(dialoog, repos, lees, wijzig);
  const zichtbaar = (r: string) => data.verborgen[r]?.['verborgen'] !== true;
  const vinkjes = repos.map((r) => vinkje(r, zichtbaar(r)));
  toon(dialoog, 'Beheren',
    el('section', { class: 'stapel' }, el('h3', {}, 'Projecten zonder GitHub'),
      el('p', { class: 'hint' }, 'Bijvoorbeeld een Excel-werkmap. Bewerken doe je bij het project op het bord.'),
      knop('Project toevoegen', () => openEigenProject(dialoog, data, null, wijzig))),
    el('section', { class: 'stapel' }, el('h3', {}, 'Groepen'),
      el('p', { class: 'hint' }, 'Toon meerdere repositories als één project.'),
      el('div', { class: 'naast' },
        ...Object.entries(data.groepen).map(([id, g]) => knop(`${String(g['naam'] ?? 'Groep')} bewerken`, () => openGroep(dialoog, repos, data, id, wijzig, terug))),
        knop('Groep maken', () => openGroep(dialoog, repos, data, null, wijzig, terug)))),
    el('section', { class: 'stapel' },
      formulier([el('fieldset', {}, el('legend', {}, 'Repositories op het bord'), ...vinkjes.map((x) => x.rij))], 'Zichtbaarheid opslaan', () => {
        const anders = vinkjes.filter((x) => x.i.checked !== zichtbaar(x.i.value)).map((x) => [x.i.value, x.i.checked] as const);
        if (anders.length) wijzig((d) => { for (const [r, aan] of anders) if (aan) delete d.verborgen[r]; else d.verborgen[r] = { verborgen: true }; });
        dialoog.close();
        return null;
      })),
    knop('Sluiten', () => dialoog.close()));
}

const VELDEN: Record<string, string> = { naam: 'naam', omschrijving: 'zin', status: 'status', volgendeStap: 'volgende stap', resultaat: 'laatste resultaat', wachtOp: 'wacht op', laatstGewerkt: 'laatst gewerkt', deadline: 'deadline', liveUrl: 'link', repos: 'repositories' };

function beschrijf(w: Item | Waarde | undefined): string {
  if (w === undefined || w === null) return 'verwijderd of leeg';
  if (Array.isArray(w)) return w.join(', ');
  if (typeof w === 'object') return w['keuze'] ? String(w['keuze']) : w['naam'] ? `behouden: ${Object.entries(w).map(([k, x]) => `${VELDEN[k] ?? k}: ${String(x)}`).join('; ')}` : 'behouden';
  return String(w);
}

/** Vraagt per conflict welke versie blijft. Sluiten zonder keuze geeft null: er gaat dan niets verloren. */
export function vraagConflicten(dialoog: HTMLDialogElement, conflicten: Conflict[], hunne: Data, onze: Data): Promise<Record<string, Kant> | null> {
  return new Promise((klaar) => {
    // Niet wachten op het close-event: dat komt pas als de browser weer tekent, en dan zou opslaan blijven hangen.
    const stop = new AbortController();
    const af = (antwoord: Record<string, Kant> | null) => {
      stop.abort();
      if (dialoog.open) dialoog.close();
      klaar(antwoord);
    };
    const naam = (c: Conflict) => String((onze[c.vak][c.item] ?? hunne[c.vak][c.item])?.['naam'] ?? onze.projecten[c.item]?.['naam'] ?? onze.groepen[c.item]?.['naam'] ?? c.item.replace(/^repo:/, ''));
    const blokken = conflicten.map((c, n) => {
      const optie = (kant: Kant, label: string, w: Item | Waarde | undefined) =>
        el('label', { class: 'vinkje' }, el('input', { type: 'radio', name: `c${n}`, value: kant }), el('span', {}, el('b', {}, `${label}: `), beschrijf(w)));
      return el('fieldset', { class: 'conflict' }, el('legend', {}, c.veld ? `${naam(c)}, ${VELDEN[c.veld] ?? c.veld}` : naam(c)),
        optie('onze', 'Dit apparaat', c.onze), optie('hunne', 'Ander apparaat', c.hunne));
    });
    const f = formulier(blokken, 'Keuze opslaan', () => {
      const kanten = blokken.map((b) => b.querySelector<HTMLInputElement>('input:checked')?.value as Kant | undefined);
      if (kanten.some((k) => !k)) return 'Kies bij elk onderdeel welke versie blijft.';
      af(Object.fromEntries(conflicten.map((c, i) => [c.id, kanten[i]!])));
      return null;
    }, knop('Later beslissen', () => af(null)));
    dialoog.replaceChildren(el('div', { class: 'stapel' },
      el('h2', { id: 'conflict-titel' }, 'Welke versie blijft?'),
      el('p', {}, 'Hetzelfde is op twee apparaten verschillend gewijzigd. Al het andere is samengevoegd.'), f));
    dialoog.addEventListener('cancel', () => af(null), { signal: stop.signal });
    // Een laat close-event van een vorig venster telt niet mee.
    dialoog.addEventListener('close', () => { if (!dialoog.open) af(null); }, { signal: stop.signal });
    dialoog.showModal();
  });
}
