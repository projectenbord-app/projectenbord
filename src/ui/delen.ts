import type { Project } from '../lib/bord';
import { haalOpenbaar, maakDeel, type Gedeeld, type GedeeldBord } from '../lib/deel';
import type { Vlak } from './bord';
import { el, knop } from './dom';

export interface Deelbaar extends Gedeeld { id: string; aan: boolean; prive: boolean }

/** Kiezen wat je deelt en de link versturen. `onthoud` krijgt de gekozen projecten. */
export function openDelen(dialoog: HTMLDialogElement, titel: string, lijst: Deelbaar[], onthoud: (ids: string[]) => void): void {
  const veld = el('input', { id: 'deel-titel', value: titel, maxlength: '60', autocomplete: 'off' });
  const vinkjes = lijst.map((p) => {
    const i = el('input', { type: 'checkbox', checked: p.aan });
    return { p, i, rij: el('label', { class: 'vinkje' }, i, el('span', {}, p.naam, p.prive ? ' (privé, zonder plaatje)' : '')) };
  });
  const stand = el('p', { class: 'hint', role: 'status' });
  const maak = async (): Promise<{ titel: string; url: string } | null> => {
    const gekozen = vinkjes.filter((x) => x.i.checked).map((x) => x.p);
    if (!gekozen.length) { stand.textContent = 'Kies minstens één project.'; return null; }
    onthoud(gekozen.map((p) => p.id));
    const t = veld.value.trim() || 'Mijn projecten';
    return { titel: t, url: `${location.origin}${location.pathname}${await maakDeel({ titel: t, projecten: gekozen })}` };
  };
  const kopieer = async () => {
    const d = await maak();
    if (!d) return;
    try { await navigator.clipboard.writeText(d.url); stand.textContent = 'De link is gekopieerd.'; }
    catch { stand.textContent = 'Kopiëren is niet gelukt. Probeer het opnieuw.'; }
  };
  const deel = async () => {
    const d = await maak();
    if (!d) return;
    try { await navigator.share({ title: d.titel, url: d.url }); dialoog.close(); }
    catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) stand.textContent = 'Delen is niet gelukt. Kopieer de link.'; }
  };
  const bekijk = async () => { const d = await maak(); if (d) { dialoog.close(); location.hash = new URL(d.url).hash; } };
  const kanDelen = typeof navigator.share === 'function';
  dialoog.replaceChildren(el('div', { class: 'stapel' },
    el('h2', { id: 'dialoog-titel' }, 'Delen'),
    el('p', {}, 'Je stuurt een link waarmee iedereen de gekozen projecten ziet en de apps kan openen. Je token, status, volgende stap en wat je afwacht gaan niet mee.'),
    el('label', { for: 'deel-titel' }, 'Titel'), veld,
    el('fieldset', {}, el('legend', {}, 'Projecten'), ...vinkjes.map((x) => x.rij)),
    el('p', { class: 'hint' }, 'De link is een momentopname. Een link die je hebt verstuurd, kun je niet intrekken.'),
    el('div', { class: 'naast' },
      kanDelen && knop('Delen', () => void deel(), 'hoofd'),
      knop('Link kopiëren', () => void kopieer(), kanDelen ? '' : 'hoofd'),
      knop('Eerst bekijken', () => void bekijk())),
    stand,
    knop('Sluiten', () => dialoog.close())));
  dialoog.showModal();
}

/** Maakt vlakken van een gedeeld bord. Plaatjes en beweging komen later binnen; `bij` tekent dan opnieuw. */
export function gedeeldeVlakken(b: GedeeldBord, bij: () => void): Vlak[] {
  const vlakken = b.projecten.map((g): Vlak => ({
    id: `deel:${g.naam}`, naam: g.naam, omschrijving: null, deadline: null, resultaat: null, volgendeStap: null, wachtOp: null, problemen: [],
    status: 'bezig', laatstGewerkt: '',
    links: g.url ? [{ tekst: 'Open app', url: g.url }] : [], soort: 'eigen' satisfies Project['soort'], keuze: null, vraag: false,
    stijl: g.stijl, beeld: null, film: null, kijk: true,
  }));
  const adres = (x: Blob | null) => x && { url: URL.createObjectURL(x), soort: x.type };
  void (async () => {
    await Promise.all(b.projecten.map(async (g, i) => { if (g.repo && g.stijl.vorm !== 'streepjes') vlakken[i]!.beeld = adres(await haalOpenbaar(g.repo, null))?.url ?? null; }));
    bij();
    await Promise.all(b.projecten.map(async (g, i) => { if (g.repo && g.film && vlakken[i]!.beeld) vlakken[i]!.film = adres(await haalOpenbaar(g.repo, g.film)); }));
    bij();
  })();
  return vlakken;
}
