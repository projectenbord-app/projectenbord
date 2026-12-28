import { maakBord, past, type Project } from '../lib/bord';
import { geleden, leesbaar, resterend } from '../lib/datum';
import { heeftInhoud, veiligeUrl } from '../lib/status';
import { el, knop } from './dom';

export interface Acties {
  /** nee: alleen-lezen. uit: nu even niet, bijvoorbeeld offline. */
  opslaan: 'ja' | 'uit' | 'nee';
  kies(p: Project, keuze: 'doorgaan' | 'pauzeren' | 'stoppen'): void;
  herstel(p: Project): void;
  bewerk(p: Project): void;
}
let acties: Acties;

function actie(tekst: string, naam: string, bijKlik: () => void) {
  const b = knop(tekst, bijKlik);
  b.disabled = acties.opslaan === 'uit';
  b.setAttribute('aria-label', `${tekst}: ${naam}`);
  return b;
}

function link(tekst: string, naam: string, adres: string) {
  const url = veiligeUrl(adres);
  return url === null ? null : el('a', { class: 'knop', href: url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${tekst}: ${naam}` }, tekst);
}

function stap(p: Project) {
  return heeftInhoud(p.volgendeStap)
    ? el('p', { class: 'stap' }, p.volgendeStap)
    : p.status !== 'klaar' && !p.omschrijving && el('p', { class: 'stap leeg' }, 'Volgende stap nog bepalen');
}

function vlag(p: Project, vandaag: string) {
  if (!p.deadline || p.status === 'klaar') return null;
  return el('p', { class: p.deadline < vandaag ? 'vlag laat' : 'vlag' },
    `Deadline ${leesbaar(p.deadline, vandaag)}, ${resterend(p.deadline, vandaag)}`);
}

const gewerkt = (p: Project, vandaag: string) => el('p', { class: 'feiten' }, `Laatst gewerkt: ${geleden(p.laatstGewerkt, vandaag)}`);
const wacht = (p: Project) => heeftInhoud(p.wachtOp) && el('p', { class: 'wacht' }, el('b', {}, 'Wacht op: '), p.wachtOp);
const resultaat = (p: Project) => heeftInhoud(p.resultaat) && el('p', { class: 'resultaat' }, p.resultaat);

function knoppen(p: Project) {
  const l: (Node | null)[] = p.links.map((x) => link(x.tekst, p.naam, x.url));
  if (acties.opslaan !== 'nee') {
    if (p.soort === 'eigen') l.push(actie('Bewerken', p.naam, () => acties.bewerk(p)));
    if (p.keuze) l.push(actie(p.keuze === 'stoppen' ? 'Toch doorgaan' : 'Weer oppakken', p.naam, () => acties.herstel(p)));
  }
  return l.some(Boolean) && el('div', { class: 'knoppen' }, ...l);
}

function vraag(p: Project) {
  if (!p.vraag) return null;
  const k = (tekst: string, keuze: 'doorgaan' | 'pauzeren' | 'stoppen') => actie(tekst, p.naam, () => acties.kies(p, keuze));
  return el('div', { class: 'vraag', role: 'group', 'aria-label': `Doorgaan, pauzeren of stoppen: ${p.naam}` },
    el('p', {}, 'Doorgaan, pauzeren of stoppen?'),
    acties.opslaan !== 'nee' && el('div', { class: 'knoppen' }, k('Doorgaan', 'doorgaan'), k('Pauzeren', 'pauzeren'), k('Stoppen', 'stoppen')));
}

const titel = (p: Project) => el('h3', {}, p.naam, p.keuze === 'stoppen' && ' ', p.keuze === 'stoppen' && el('span', { class: 'label' }, 'gestopt'));
const zin = (p: Project) => p.omschrijving && el('p', { class: 'omschrijving' }, p.omschrijving);

function melding(p: Project) {
  if (!p.problemen.length) return [];
  return [el('p', { class: 'probleem' }, p.status ? 'STATUS.md klopt niet helemaal' : 'Status ontbreekt'),
    el('p', { class: 'uitleg' }, `${p.problemen.join('. ')}.`)];
}

const groot = (p: Project, v: string) => el('article', { class: 'project', 'data-id': p.id },
  titel(p), stap(p), zin(p), resultaat(p), vlag(p, v), wacht(p), gewerkt(p, v), vraag(p), ...melding(p), knoppen(p));

const breed = (p: Project, v: string) => el('article', { class: 'project', 'data-id': p.id },
  el('div', { class: 'kant' }, titel(p), gewerkt(p, v)),
  el('div', { class: 'midden' }, p.status && stap(p), zin(p), resultaat(p), vlag(p, v), wacht(p), vraag(p), ...melding(p), knoppen(p)));

const compact = (p: Project, v: string) => el('article', { class: 'project', 'data-id': p.id },
  titel(p), stap(p), zin(p), p.status === 'klaar' && resultaat(p), vlag(p, v), wacht(p), gewerkt(p, v), ...melding(p), knoppen(p));

const kop = (tekst: string, n: number) => el('h2', {}, tekst, ' ', el('span', { class: 'aantal' }, String(n)));

function vak(naam: string, lijst: Project[], v: string, vorm: typeof breed, klasse: string) {
  return lijst.length > 0 && el('section', { class: `vak ${klasse}` }, kop(naam, lijst.length), ...lijst.map((p) => vorm(p, v)));
}

/** Na opnieuw tekenen blijft de focus op dezelfde knop, of anders bij hetzelfde project. */
export function tekenBord(...a: Parameters<typeof teken>): void {
  const [doel] = a;
  const actief = document.activeElement instanceof HTMLElement && doel.contains(document.activeElement) ? document.activeElement : null;
  const id = actief?.closest<HTMLElement>('[data-id]')?.dataset['id'];
  const label = actief?.getAttribute('aria-label');
  const opSamenvatting = actief?.tagName === 'SUMMARY';
  teken(...a);
  if (opSamenvatting) doel.querySelector('summary')?.focus();
  if (!id) return;
  const project = [...doel.querySelectorAll<HTMLElement>('[data-id]')].find((e) => e.dataset['id'] === id);
  const zelfde = [...(project?.querySelectorAll<HTMLElement>('[aria-label]') ?? [])].find((e) => e.getAttribute('aria-label') === label);
  const kop = project?.querySelector('h3');
  kop?.setAttribute('tabindex', '-1');
  (zelfde ?? kop)?.focus({ preventScroll: true });
}

function teken(doel: HTMLElement, alle: Project[], zoek: string, vandaag: string, a: Acties): void {
  acties = a;
  const klaarOpen = doel.querySelector<HTMLDetailsElement>('details.klaar')?.open ?? false;
  const wasZoeken = doel.dataset['zoek'] === 'ja';
  const zoekt = zoek.trim() !== '';
  const heel = maakBord(alle);
  const f = (l: Project[]) => l.filter((p) => past(p, zoek));
  const nu = f(heel.nu);
  doel.dataset['zoek'] = zoekt ? 'ja' : 'nee';
  if (!zoekt && !wasZoeken) doel.dataset['klaar'] = klaarOpen ? 'open' : 'dicht';

  if (zoekt && !alle.some((p) => past(p, zoek))) {
    doel.replaceChildren(el('p', { class: 'leeg-bord' }, `Geen project gevonden voor “${zoek.trim()}”.`));
    return;
  }

  const links = [vak('Ook bezig', f(heel.ookBezig), vandaag, breed, 'breed'), vak('Status ontbreekt', f(heel.zonderStatus), vandaag, breed, 'breed')].filter((x) => !!x);
  const klaar = f(heel.klaar);
  const rechts = [
    vak('Pauze', f(heel.pauze), vandaag, compact, 'compact'),
    vak('Ideeën', f(heel.ideeen), vandaag, compact, 'compact'),
    klaar.length > 0 && el('details', { class: 'vak compact klaar', open: zoekt || doel.dataset['klaar'] === 'open' },
      el('summary', {}, kop('Klaar', klaar.length)), ...klaar.map((p) => compact(p, vandaag))),
  ].filter((x) => !!x);

  const delen: Node[] = [];
  if (nu.length || !zoekt) {
    delen.push(el('section', { class: 'nu' }, el('h2', {}, 'Nu'),
      nu.length ? el('div', { class: nu.length === 3 ? 'rij drie' : 'rij' }, ...nu.map((p) => groot(p, vandaag)))
        : el('p', { class: 'niets' }, 'Geen projecten met status bezig.')));
  }
  delen.push(el('div', { class: links.length && rechts.length ? 'rest' : 'rest enkel' },
    links.length > 0 && el('div', {}, ...links), rechts.length > 0 && el('div', {}, ...rechts)));
  doel.replaceChildren(...delen);
}
