import { tokenProbleem } from '../lib/opslag';
import { el, knop } from './dom';

const FOUT_OPSLAAN = 'Deze browser staat opslaan niet toe. Gebruik geen privévenster.';

/** `opslaan` mag een fout gooien; de melding daarvan komt bij het veld te staan. */
export function tokenFormulier(id: string, label: string, hint: string, opslaan: (token: string) => void | Promise<void>): HTMLFormElement {
  const veld = el('input', { id, type: 'password', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', 'aria-describedby': `${id}-hint ${id}-fout` });
  const fout = el('p', { id: `${id}-fout`, class: 'fout', role: 'alert' });
  const verstuur = el('button', { type: 'submit', class: 'hoofd' }, `${label} opslaan`);
  const form = el('form', { novalidate: true },
    el('label', { for: id }, label), veld, el('p', { id: `${id}-hint`, class: 'hint' }, hint), fout, verstuur);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const token = veld.value.trim();
    const probleem = tokenProbleem(token);
    fout.textContent = probleem ?? '';
    veld.toggleAttribute('aria-invalid', !!probleem);
    if (probleem) { veld.focus(); return; }
    verstuur.disabled = true;
    void (async () => {
      try { await opslaan(token); veld.value = ''; }
      catch (f) { fout.textContent = f instanceof DOMException || !(f instanceof Error) ? FOUT_OPSLAAN : f.message; }
      finally { verstuur.disabled = false; }
    })();
  });
  return form;
}

export const leesFormulier = (opslaan: (t: string) => void) => tokenFormulier('leestoken', 'Leestoken',
  'Een fine-grained token met alleen Contents: read en Metadata: read. Het blijft op dit apparaat.', opslaan);

export function tekenWelkom(doel: HTMLElement, opslaan: (t: string) => void, voorbeeld: () => void): void {
  doel.replaceChildren(el('div', { class: 'welkom stapel' },
    el('h2', {}, 'Koppel je projecten'),
    el('p', {}, 'Het bord leest de STATUS.md van je eigen repositories, rechtstreeks vanuit deze browser. Daarvoor is eenmalig een leestoken van GitHub nodig.'),
    leesFormulier(opslaan),
    el('p', {}, 'Eerst rondkijken kan ook, met verzonnen projecten.'),
    knop('Voorbeeld bekijken', voorbeeld)));
}

export interface InstellingenOpties {
  leestoken: boolean;
  schrijftoken: boolean;
  /** Er staan wijzigingen klaar die nog niet op GitHub staan. */
  wachtend: boolean;
  /** Wat er met vormgeving.json aan de hand is. */
  vormgeving: string | null;
  bewaarLees(t: string): void;
  bewaarSchrijf(t: string): Promise<void>;
  vergeet(): void;
}

export function openInstellingen(dialoog: HTMLDialogElement, o: InstellingenOpties): void {
  let zeker = false;
  const wis = knop('Vergeet dit apparaat', () => {
    if (!zeker) { zeker = true; wis.textContent = o.wachtend ? 'Ja, wis alles, ook wat nog niet is opgeslagen' : 'Ja, wis alles op dit apparaat'; return; }
    dialoog.close();
    o.vergeet();
  });
  const stand = (er: boolean, wat: string) => el('p', {}, er ? `Er staat een ${wat} op dit apparaat. Vul een nieuw token in om het te vervangen.` : `Er staat nog geen ${wat} op dit apparaat.`);
  dialoog.replaceChildren(el('div', { class: 'stapel' },
    el('h2', { id: 'dialoog-titel' }, 'Instellingen'),
    stand(o.leestoken, 'leestoken'), leesFormulier((t) => { o.bewaarLees(t); dialoog.close(); }),
    o.leestoken && el('section', { class: 'stapel' },
      el('h3', {}, 'Bewerken aanzetten'), stand(o.schrijftoken, 'schrijftoken'),
      tokenFormulier('schrijftoken', 'Schrijftoken', 'Optioneel. Alleen voor projectenbord-data, met Contents: read and write.', async (t) => { await o.bewaarSchrijf(t); dialoog.close(); })),
    o.leestoken && el('section', { class: 'stapel' },
      el('h3', {}, 'Vormgeving'), el('p', {}, o.vormgeving ?? 'De kleuren en beelden uit projectenbord-data zijn geladen.')),
    el('section', { class: 'stapel' },
      el('h3', {}, 'Dit apparaat vergeten'),
      el('p', { class: 'hint' }, 'Wist de tokens, projectgegevens en beelden uit deze browser. De tokens zelf trek je in op GitHub.'), wis),
    knop('Sluiten', () => dialoog.close())));
  dialoog.showModal();
}
