import type { Project } from '../lib/bord';
import { beeldsoort } from '../lib/beelden';
import { haalOpenbaar, maakDeel, MAX_LINK, type Gedeeld, type GedeeldBord } from '../lib/deel';
import type { Vlak } from './bord';
import { el, knop } from './dom';

/** `beeld` is het adres van het plaatje dat mee moet in de link. */
export interface Deelbaar extends Gedeeld { id: string; aan: boolean; beeld: string | null }

/** Ruimte voor alle meegestuurde plaatjes samen, en de grenzen per plaatje, in bytes. */
const RUIMTE = 30_000, KLEINST = 3_000, GROOTST = 9_000;
/** Breedte en kwaliteit, van mooi naar klein. Kwaliteit 1 is zonder kleurverlies: goed voor een icoon in één kleur. */
const STAPPEN = [[320, 1], [480, 0.7], [400, 0.6], [320, 0.6], [320, 0.45], [240, 0.45], [180, 0.4]] as const;

/** Verkleint een plaatje tot het in `max` bytes past. null als dat niet lukt. */
async function krimp(url: string, max: number, grond: string): Promise<Gedeeld['mee']> {
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [breed, kwaliteit] of STAPPEN) {
      const schaal = Math.min(1, breed / img.naturalWidth);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * schaal));
      c.height = Math.max(1, Math.round(img.naturalHeight * schaal));
      const x = c.getContext('2d')!;
      const als = (soort: string) => new Promise<Blob | null>((klaar) => { c.toBlob(klaar, soort, kwaliteit); });
      x.drawImage(img, 0, 0, c.width, c.height);
      let b = await als('image/webp');
      if (b?.type !== 'image/webp') { // Safari kan geen webp maken; jpeg kent geen doorzichtig
        x.globalCompositeOperation = 'destination-over';
        x.fillStyle = grond;
        x.fillRect(0, 0, c.width, c.height);
        b = await als('image/jpeg');
      }
      if (b && b.size <= max) return new Uint8Array(await b.arrayBuffer());
    }
  } catch { /* dan zonder plaatje */ }
  return null;
}

/** Kiezen wat je deelt en de link versturen. `inGroepen`: hoe het vinkje voor groepen begint. `onthoud` krijgt de gekozen projecten. */
export function openDelen(dialoog: HTMLDialogElement, titel: string, lijst: Deelbaar[], inGroepen: boolean, onthoud: (ids: string[]) => void): void {
  const veld = el('input', { id: 'deel-titel', value: titel, maxlength: '60', autocomplete: 'off' });
  const vinkjes = lijst.map((p) => {
    const i = el('input', { type: 'checkbox', checked: p.aan });
    return { p, i, rij: el('label', { class: 'vinkje' }, i, el('span', {}, p.naam)) };
  });
  const groepen = el('input', { type: 'checkbox', checked: inGroepen });
  const stand = el('p', { class: 'hint', role: 'status' });
  // Meteen beginnen: kopiëren en delen moeten kort na de klik gebeuren.
  const mee = lijst.filter((p) => p.beeld && !p.repo), max = Math.max(KLEINST, Math.min(GROOTST, RUIMTE / mee.length));
  const plaatjes = new Map(mee.map((p) => [p.id, krimp(p.beeld!, max, p.stijl.achtergrond ?? '#ffffff')]));
  const maak = async (): Promise<{ titel: string; url: string } | null> => {
    const gekozen = vinkjes.filter((x) => x.i.checked).map((x) => x.p);
    if (!gekozen.length) { stand.textContent = 'Kies minstens één project.'; return null; }
    onthoud(gekozen.map((p) => p.id));
    const t = veld.value.trim() || 'Mijn projecten';
    const projecten = await Promise.all(gekozen.map(async (p) => ({ ...p, mee: await plaatjes.get(p.id) ?? null, groep: groepen.checked ? p.groep : null })));
    const deel = await maakDeel({ titel: t, projecten });
    if (deel.length > MAX_LINK) { stand.textContent = 'De link wordt te lang door de plaatjes. Kies minder projecten.'; return null; }
    return { titel: t, url: `${location.origin}${location.pathname}${deel}` };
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
    el('p', {}, 'Je stuurt een link waarmee iedereen de gekozen projecten met hun uitleg ziet en de apps kan openen. Je token, status, volgende stap en wat je afwacht gaan niet mee.'),
    el('label', { for: 'deel-titel' }, 'Titel'), veld,
    el('fieldset', {}, el('legend', {}, 'Projecten'), ...vinkjes.map((x) => x.rij)),
    lijst.some((p) => p.groep) && el('label', { class: 'vinkje' }, groepen, el('span', {}, 'Groepen laten zien')),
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
    ...(g.groep ? { groep: { id: g.groep, naam: g.groep } } : {}),
    stijl: g.stijl, beeld: null, film: null, kijk: true,
  }));
  const adres = (x: Blob | null) => x && { url: URL.createObjectURL(x), soort: x.type };
  void (async () => {
    await Promise.all(b.projecten.map(async (g, i) => {
      if (g.stijl.vorm === 'streepjes') return;
      const b = g.mee ? new Blob([g.mee], { type: beeldsoort(g.mee) ?? '' }) : g.repo ? await haalOpenbaar(g.repo, null) : null;
      vlakken[i]!.beeld = adres(b)?.url ?? null;
    }));
    bij();
    await Promise.all(b.projecten.map(async (g, i) => { if (g.repo && g.film && vlakken[i]!.beeld) vlakken[i]!.film = adres(await haalOpenbaar(g.repo, g.film)); }));
    bij();
  })();
  return vlakken;
}
