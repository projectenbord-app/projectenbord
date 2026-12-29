import type { Project } from '../lib/bord';
import { aanvulLink, leegLink, voorstelLink } from '../lib/claude';
import { leesbaar } from '../lib/datum';
import type { Envelop, Voorstel, Voorstelkeuze } from '../lib/voorstellen';
import { el, knop } from './dom';
import { naarClaude, promptHint } from './naarclaude';

export interface EnvelopActies {
  /** false: nu even niet, bijvoorbeeld offline. */
  kan: boolean;
  /** De privérepository met de voorstellen, als eigenaar/naam. */
  dataRepo: string | null;
  nu(): Envelop | null;
  zet(v: Voorstel, keuze: Voorstelkeuze): void;
}

const rustig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** De envelop in de details van een project. Tekent zichzelf opnieuw na elke keuze. */
export function maakEnvelop(p: Project, vandaag: string, a: EnvelopActies, uitleg?: string): HTMLElement | null {
  if (!a.nu()) return null;
  const vak = el('section', { class: 'post', 'aria-label': 'Voorstel voor dit project' });
  const kies = (tekst: string, v: Voorstel, k: Voorstelkeuze) => {
    const b = knop(tekst, () => { a.zet(v, k); teken(true); });
    b.disabled = !a.kan;
    return b;
  };

  function dicht(v: Voorstel): Node[] {
    const open = el('button', { type: 'button', class: `envelop ${v.grootte}`, 'aria-label': `Envelop openen, ${v.grootte} voorstel` },
      el('span', { class: 'brief' }), el('span', { class: 'voor' }), el('span', { class: 'klep' }), el('span', { class: 'zegel' }, '?'));
    open.disabled = !a.kan;
    open.addEventListener('click', () => {
      if (open.classList.contains('gaat-open')) return;
      open.classList.add('gaat-open');
      setTimeout(() => { a.zet(v, 'geopend'); teken(true); }, rustig() ? 0 : 750);
    });
    return [el('h3', {}, 'Er ligt een envelop'), open,
      el('p', { class: 'hint' }, a.kan ? `Een ${v.grootte === 'klein' ? 'klein' : v.grootte === 'groot' ? 'groot' : 'middelgroot'} voorstel. Tik om hem te openen.` : 'Openen kan weer zodra er verbinding is.')];
  }

  function open(v: Voorstel, bezig: boolean): Node[] {
    const url = voorstelLink(p, v, uitleg), verder = naarClaude('Verder in Claude', url, 'knop vol');
    // Pas na de klik opnieuw tekenen, anders verdwijnt de link terwijl de browser hem nog opent.
    if (!bezig && a.kan) verder.addEventListener('click', () => { setTimeout(() => { a.zet(v, 'bezig'); teken(false); }); });
    return [el('div', { class: 'brief-open' },
      el('p', { class: 'soort' }, `${bezig ? 'Hier ben je mee bezig' : 'Voorstel'}, ${v.grootte}`),
      el('h3', { tabindex: '-1' }, v.titel),
      el('p', {}, v.idee),
      el('h4', {}, 'Waarom het past'), el('p', {}, v.waarom),
      el('h4', {}, 'Wat het oplevert'), el('p', {}, v.oplevert)),
    el('div', { class: 'naast' }, verder, bezig && kies('Klaar', v, 'klaar'), kies(bezig ? 'Toch niets voor mij' : 'Niets voor mij', v, 'niets')),
    promptHint(leegLink(p), url)];
  }

  function teken(focus: boolean): void {
    const e = a.nu();
    const nieuw = e?.stand === 'op' && a.dataRepo ? aanvulLink(p, a.dataRepo, e.gehad, uitleg) : null;
    const terug = (v: Voorstel | null) => v && kies('Ongedaan maken', v, 'geopend');
    const delen = !e ? []
      : e.stand === 'dicht' ? dicht(e.voorstel)
      : e.stand === 'wacht' ? [el('p', { tabindex: '-1' }, `Maandag ${leesbaar(e.vanaf, vandaag)} ligt hier een nieuwe envelop.`), terug(e.terug)]
      : e.stand === 'op' ? [el('h3', { tabindex: '-1' }, e.gehad.length ? 'Alle enveloppen zijn open geweest' : 'Nog geen voorstellen'),
        el('div', { class: 'naast' }, nieuw && naarClaude('Nieuwe voorstellen laten schrijven', nieuw, 'knop vol'), terug(e.terug)),
        nieuw && promptHint(leegLink(p, a.dataRepo!), nieuw)]
      : open(e.voorstel, e.stand === 'bezig');
    vak.replaceChildren(...delen.filter((x) => x !== null));
    if (focus) vak.querySelector<HTMLElement>('[tabindex="-1"]')?.focus({ preventScroll: true });
  }
  teken(false);
  return vak;
}
