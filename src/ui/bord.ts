import { inBlokken, MAX_NU, maakBlokken, maakBord, past, type Project } from '../lib/bord';
import { claudeLinks, leegLink } from '../lib/claude';
import { dagenTussen, geleden, leesbaar, resterend } from '../lib/datum';
import { heeftInhoud, veiligeUrl } from '../lib/status';
import { verdeel, verdeelBlok, type Breedte } from '../lib/verdeling';
import { kleurenVoor, type Vorm } from '../lib/vormgeving';
import { laatLeven } from './beweging';
import { el, knop, kruisje } from './dom';
import { maakEnvelop, type EnvelopActies } from './envelop';
import { naarClaude, promptHint } from './naarclaude';

export interface Acties {
  /** nee: alleen-lezen. uit: nu even niet, bijvoorbeeld offline. */
  opslaan: 'ja' | 'uit' | 'nee';
  kies(p: Project, keuze: 'doorgaan' | 'pauzeren' | 'stoppen'): void;
  herstel(p: Project): void;
  bewerk(p: Project): void;
  envelop(p: Project): EnvelopActies;
}
/** Een project met de vormgeving die erbij hoort. `beeld` is een blob-adres. */
export interface Vlak extends Project { stijl: { achtergrond?: string; tekst?: string; accent?: string; vorm?: Vorm; alt?: string; uitleg?: string }; beeld: string | null; film?: { url: string; soort: string } | null;
  /** Link die op deze pc het bestand van het project opent. */
  bestand?: string | null;
  /** Gedeeld bord: alleen kijken en apps openen, zonder status of details. */
  kijk?: true }

/** Aantal tinten in stijl.css. */
const TINTEN = 6;

const hoofdletter = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function actie(a: Acties, tekst: string, p: Project, bijKlik: () => void) {
  const b = knop(tekst, bijKlik);
  b.disabled = a.opslaan === 'uit';
  b.setAttribute('aria-label', `${tekst}: ${p.naam}`);
  return b;
}
const vraagKnoppen = (p: Project, a: Acties, na: () => void = () => undefined) => (['doorgaan', 'pauzeren', 'stoppen'] as const)
  .map((k) => actie(a, hoofdletter(k), p, () => { a.kies(p, k); na(); }));

const liveApp = (p: Project) => { const l = p.links.find((x) => x.tekst.startsWith('Open')); return l ? veiligeUrl(l.url) : null; };
const foutKop = (p: Project) => (p.soort === 'eigen' ? 'Kies een status' : p.status ? 'STATUS.md klopt niet helemaal' : 'Status ontbreekt');

/** Hoogstens twee korte regels onder de naam. */
export function regels(p: Project, vandaag: string, deadlineApart = false): string[] {
  const n = dagenTussen(p.laatstGewerkt, vandaag);
  const klacht = p.problemen.length > 0 && foutKop(p);
  const eerste = p.status === 'klaar' ? (p.keuze === 'stoppen' ? 'Gestopt' : 'Klaar')
    : p.status === 'pauze' ? (n <= 0 ? 'Vandaag nog aan gewerkt' : `${n} ${n === 1 ? 'dag' : 'dagen'} stil`)
    : p.status === 'idee' ? p.omschrijving ?? (heeftInhoud(p.volgendeStap) ? p.volgendeStap : 'Nog uit te werken')
    : p.status === null ? foutKop(p)
    : heeftInhoud(p.volgendeStap) ? p.volgendeStap : hoofdletter(geleden(p.laatstGewerkt, vandaag));
  const deadline = p.status === 'bezig' && p.deadline && !deadlineApart
    && (p.deadline === vandaag ? 'Deadline vandaag' : p.deadline > vandaag && dagenTussen(vandaag, p.deadline) === 1 ? 'Deadline morgen' : hoofdletter(resterend(p.deadline, vandaag)));
  const tweede = [p.status !== null && klacht, deadline, p.status === 'bezig' && heeftInhoud(p.wachtOp) && `Wacht op: ${p.wachtOp}`].filter((x) => !!x);
  return [eerste, ...(tweede.length ? [tweede.join('. ')] : [])];
}

/** Het grote getal op het eerste vlak. */
export function aftellen(deadline: string, vandaag: string): { groot: string; tekst: string; woord: boolean } {
  const n = dagenTussen(vandaag, deadline);
  if (n === 0) return { groot: 'Vandaag', tekst: 'is de deadline', woord: true };
  const dag = Math.abs(n) === 1 ? 'dag' : 'dagen';
  return n > 0 ? { groot: String(n), tekst: `${dag} tot de deadline`, woord: false } : { groot: String(-n), tekst: `${dag} te laat`, woord: false };
}

/** Zonder gekozen vorm volgt die uit de verhouding van het beeld. */
export const vormVoor = (breedte: number, hoogte: number): Vorm => (hoogte > breedte * 1.25 ? 'telefoon' : breedte > hoogte * 1.15 ? 'venster' : 'icoon');

function maakBeeld(p: Vlak): HTMLElement {
  const letter = () => el('span', { class: 'letter', 'aria-hidden': 'true' }, [...p.naam.replace(/^[^\p{L}\p{N}]+/u, '')][0]?.toUpperCase() ?? '');
  const doos = el('div', { class: 'beeld' });
  const vorm = p.stijl.vorm ?? 'icoon';
  if (vorm === 'streepjes') doos.append(el('span', { class: 'streepjes', 'aria-hidden': 'true' }));
  else if (p.beeld) {
    const img = el('img', { src: p.beeld, alt: p.stijl.alt ?? '', decoding: 'sync', draggable: 'false' });
    const lijst = el('span', { class: `lijst ${vorm}` }, img);
    if (!p.stijl.vorm) img.addEventListener('load', () => { lijst.className = `lijst ${vormVoor(img.naturalWidth, img.naturalHeight)}`; }, { once: true });
    img.addEventListener('error', () => { doos.closest('.vlak')?.classList.remove('is-vullend'); lijst.replaceWith(letter()); }, { once: true });
    doos.append(lijst);
  } else doos.append(letter());
  return doos;
}

export interface TekenOpties {
  doel: HTMLElement; vlakken: Vlak[]; zoek: string; vandaag: string; acties: Acties; details(p: Vlak): void;
  /** Per groep een blok, in plaats van alles op status. */
  groepen?: boolean;
}

function maakVlak(p: Vlak, b: Breedte, plek: 'eerste' | 'tweede' | 'gewoon', o: TekenOpties): HTMLElement {
  const { vandaag, acties } = o;
  const idee = p.status === 'idee';
  const aftel = plek === 'eerste' && p.deadline ? aftellen(p.deadline, vandaag) : null;
  const live = liveApp(p), url = live ?? p.bestand;
  const open = !url && p.kijk ? null : url
    ? el('a', { class: 'naar', href: url, ...(live ? { target: '_blank', rel: 'noopener noreferrer' } : {}), 'aria-label': `${p.naam}, ${live ? 'app' : 'bestand'} openen` }, p.naam)
    : knop('', () => o.details(p), 'naar dek'); // los over het vlak: tekst in een knop loopt niet netjes om
  if (!url) open?.setAttribute('aria-label', `${p.naam}, details openen`);
  const meer = p.kijk ? null : knop('', () => o.details(p), 'meer');
  meer?.setAttribute('aria-label', `Details van ${p.naam}`);
  meer?.append(el('span', { 'aria-hidden': 'true' }));

  const vlak = el('article', {
    class: ['vlak', plek, `pc${b.pc}`, `midden${b.midden}`, `smal${b.smal}`, idee && 'idee', !meer && 'zonder-knop', p.beeld && p.stijl.vorm === 'vullend' && !idee && 'is-vullend'].filter(Boolean).join(' '),
    'data-id': p.id,
  },
    el('div', { class: 'binnen' },
      el('div', { class: 'tekst' },
        el('div', { class: 'woorden' },
          el('h3', {}, url ? open : p.naam),
          ...(p.kijk ? [p.stijl.uitleg && el('p', { class: 'regel uitleg' }, p.stijl.uitleg)] : regels(p, vandaag, aftel !== null).map((r) => el('p', { class: 'regel' }, r)))),
        aftel && el('p', { class: aftel.woord ? 'aftel woord' : 'aftel' }, el('b', {}, aftel.groot), ' ', el('span', {}, aftel.tekst)),
        p.vraag && el('div', { class: 'vraag', role: 'group', 'aria-label': `Doorgaan, pauzeren of stoppen: ${p.naam}` },
          el('p', {}, 'Doorgaan, pauzeren of stoppen?'),
          acties.opslaan !== 'nee' && el('div', { class: 'knoppen' }, ...vraagKnoppen(p, acties)))),
      !idee && maakBeeld(p)),
    !url && open, meer);
  // Een lang woord maakt de naam kleiner in plaats van af te breken.
  const letters = Math.max(...p.naam.split(/[\s-]+/).map((w) => w.length));
  vlak.style.setProperty('--letters', String(letters));
  vlak.classList.toggle('lang-woord', letters > 20);
  if (!idee) {
    const k = kleurenVoor(p.id, p.stijl);
    // Via CSSOM: de CSP blokkeert style-attributen.
    vlak.style.setProperty('--vlak', k.achtergrond);
    vlak.style.setProperty('--tekst', k.tekst);
    vlak.style.setProperty('--accent', k.accent);
    laatLeven(vlak, p.beeld && p.stijl.vorm !== 'streepjes' ? p.film ?? null : null);
  }
  return vlak;
}

/** Zet de focus op dezelfde knop in het vlak van een project, of anders op de naam. */
export function focusOp(doel: HTMLElement, id: string, label: string | null): void {
  const vlak = [...doel.querySelectorAll<HTMLElement>('[data-id]')].find((e) => e.dataset['id'] === id);
  const zelfde = [...(vlak?.querySelectorAll<HTMLElement>('[aria-label]') ?? [])].find((e) => e.getAttribute('aria-label') === label);
  (zelfde ?? vlak?.querySelector<HTMLElement>('.naar'))?.focus({ preventScroll: true });
}

/** Na opnieuw tekenen blijft de focus op dezelfde knop, of anders bij hetzelfde project. */
export function tekenBord(o: TekenOpties): void {
  const actief = document.activeElement instanceof HTMLElement && o.doel.contains(document.activeElement) ? document.activeElement : null;
  const id = actief?.closest<HTMLElement>('[data-id]')?.dataset['id'];
  const label = actief?.getAttribute('aria-label') ?? null;
  teken(o);
  if (id) focusOp(o.doel, id, label);
}

function teken(o: TekenOpties): void {
  const zoekt = o.zoek.trim() !== '';
  if (zoekt && !o.vlakken.some((p) => past(p, o.zoek))) {
    o.doel.replaceChildren(el('p', { class: 'leeg-bord' }, `Geen project gevonden voor “${o.zoek.trim()}”.`));
    return;
  }
  const f = (l: Vlak[]) => l.filter((p) => past(p, o.zoek));
  // Een gedeeld bord houdt de volgorde van de afzender en kent geen statussen.
  const kijk = o.vlakken.length > 0 && o.vlakken.every((p) => p.kijk);
  if (o.groepen) {
    const blokken = (kijk ? inBlokken : maakBlokken)(o.vlakken);
    // Op alfabet, zodat een groep zijn tint houdt als de volgorde op het bord verandert.
    const tinten = blokken.filter((b) => b.id).map((b) => b.naam).sort((a, b) => a.localeCompare(b, 'nl'));
    o.doel.replaceChildren(el('div', { class: 'blokken' }, ...blokken.map((b) => ({ ...b, leden: f(b.leden) })).filter((b) => b.leden.length > 0).map((b) => {
      const breedtes = verdeelBlok(b.leden.length);
      return el('section', { class: b.id ? `blok tint${tinten.indexOf(b.naam) % TINTEN}` : 'blok' }, el('h2', {}, b.naam), el('div', { class: 'raster' }, ...b.leden.map((p, i) => maakVlak(p, breedtes[i]!, 'gewoon', o))));
    })));
    return;
  }
  const heel = maakBord(o.vlakken);
  const groepen: [string, Vlak[]][] = kijk ? [['Projecten', o.vlakken.slice(0, MAX_NU)], ['Meer projecten', o.vlakken.slice(MAX_NU)], ['', []], ['', []], ['', []], ['', []]] : [
    ['Nu', f(heel.nu)], ['Ook bezig', f(heel.ookBezig)], ['Status ontbreekt', f(heel.zonderStatus)],
    ['Pauze', f(heel.pauze)], ['Ideeën', f(heel.ideeen)], ['Klaar', f(heel.klaar)],
  ];
  const [nu, ookBezig, zonderStatus, pauze, ideeen, klaar] = groepen.map(([, l]) => l.length) as [number, number, number, number, number, number];
  const breedtes = verdeel({ nu, ookBezig, zonderStatus, pauze, ideeen, klaar });
  let n = 0;
  const delen = groepen.map(([naam, lijst], g) => (lijst.length > 0 || (g === 0 && !zoekt)) && el('section', {},
    el('h2', { class: 'alleen-voorlezen' }, naam),
    lijst.length === 0 && el('p', { class: 'niets' }, `Geen projecten met status bezig. Hier staan er straks hoogstens ${MAX_NU}.`),
    ...lijst.map((p, i) => maakVlak(p, breedtes[n++]!, g === 0 && i === 0 ? 'eerste' : g === 0 && i === 1 ? 'tweede' : 'gewoon', o))));
  o.doel.replaceChildren(el('div', { class: 'raster' }, ...delen));
}

export function openDetails(dialoog: HTMLDialogElement, p: Vlak, vandaag: string, a: Acties): void {
  const sluit = () => dialoog.close(), bestand = p.bestand && el('a', { class: 'knop', href: p.bestand }, 'Open bestand');
  const rij = (kop: string, tekst: string | null | false) => (tekst ? [el('dt', {}, kop), el('dd', {}, tekst)] : []);
  const STAND = { bezig: 'Bezig', pauze: 'Pauze', idee: 'Idee', klaar: 'Klaar' };
  const links = p.links.map((l) => {
    const url = veiligeUrl(l.url);
    return url && el('a', { class: 'knop', href: url, target: '_blank', rel: 'noopener noreferrer' }, l.tekst);
  });
  const claude = claudeLinks(p, p.stijl.uitleg);
  const knoppen = a.opslaan === 'nee' ? [] : [
    ...(p.vraag ? vraagKnoppen(p, a, sluit) : []),
    p.keuze && actie(a, p.keuze === 'stoppen' ? 'Toch doorgaan' : 'Weer oppakken', p, () => { a.herstel(p); sluit(); }),
    p.soort === 'eigen' && actie(a, 'Bewerken', p, () => a.bewerk(p)),
  ];
  const post = a.opslaan === 'nee' || p.keuze === 'stoppen' ? null : maakEnvelop(p, vandaag, a.envelop(p), p.stijl.uitleg);
  if (post) {
    const k = kleurenVoor(p.id, p.stijl);
    post.style.setProperty('--vlak', k.achtergrond);
    post.style.setProperty('--tekst', k.tekst);
  }
  dialoog.replaceChildren(kruisje(dialoog), el('div', { class: 'stapel' },
    el('h2', { id: 'dialoog-titel' }, p.naam),
    p.omschrijving && el('p', {}, p.omschrijving),
    p.problemen.length > 0 && el('div', { class: 'probleem' }, el('p', {}, el('b', {}, foutKop(p))), ...p.problemen.map((t) => el('p', {}, `${t}.`))),
    el('dl', {},
      ...rij('Status', p.keuze === 'stoppen' ? 'Gestopt' : p.status && STAND[p.status]),
      ...rij('Volgende stap', heeftInhoud(p.volgendeStap) && p.volgendeStap),
      ...rij('Laatste resultaat', heeftInhoud(p.resultaat) && p.resultaat),
      ...rij('Wacht op', heeftInhoud(p.wachtOp) && p.wachtOp),
      ...rij('Deadline', p.deadline && `${leesbaar(p.deadline, vandaag)}${p.status === 'klaar' ? '' : `, ${resterend(p.deadline, vandaag)}`}`),
      ...rij('Laatst gewerkt', `${hoofdletter(geleden(p.laatstGewerkt, vandaag))} (${leesbaar(p.laatstGewerkt, vandaag)})`)),
    (claude.stap || claude.wacht) && el('div', { class: 'claude' },
      el('h3', {}, 'Oppakken met Claude'),
      el('div', { class: 'naast' }, claude.stap && naarClaude('Volgende stap', claude.stap), claude.wacht && naarClaude('Wacht op', claude.wacht)),
      promptHint(leegLink(p), (claude.stap ?? claude.wacht)!, claude.stap && claude.wacht)),
    post,
    knoppen.some(Boolean) && el('div', { class: 'naast' }, ...knoppen),
    (bestand || links.some(Boolean)) && el('div', { class: 'naast onder' }, bestand, ...links)));
  if (!dialoog.open) dialoog.showModal();
  dialoog.scrollTop = 0;
}
