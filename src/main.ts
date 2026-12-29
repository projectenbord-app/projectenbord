import { maakBord, maakProjecten, type Project } from './lib/bord';
import { Beeldadressen, haalVormgeving, indexedDbKast, legeVormStaat } from './lib/beelden';
import { DEEL, leesDeel, type GedeeldBord } from './lib/deel';
import { eigenSleutel, filmSleutel, haalEigenBeelden, isActueel } from './lib/eigenbeeld';
import type { Data } from './lib/data';
import { controleerDataRepo, Dataopslag } from './lib/dataopslag';
import { lokaleDatum } from './lib/datum';
import { DATA_REPO, eigenaarUitCache, GithubFout, haalAlles, reposUitCache, rijenUitCache, type Cache } from './lib/github';
import { bewaarCache, bewaarEigenStaat, bewaarGedeeld, bewaarGroepsweergave, bewaarKopie, bewaarPcBestanden, bewaarSchrijftoken, bewaarStaat, bewaarToken, bewaarVoorstelStaat, bewaarVormStaat, herstelCodes, leesCache, leesEigenStaat, leesGedeeld, leesGroepsweergave, leesPcBestanden, leesSchrijftoken, leesStaat, leesToken, leesVoorstelStaat, leesVormStaat, vergeetApparaat } from './lib/opslag';
import { indexedDbKluis } from './lib/kluis';
import { bestandLink, leesPcLink } from './lib/pcbestand';
import { houdBij } from './ui/bijwerken';
import { bijIngedrukt } from './ui/ingedrukt';
import { houdSchermAan } from './ui/scherm';
import { voorbeeldData, voorbeeldRepos, voorbeeldVoorstellen, voorbeeldVorm } from './lib/voorbeeld';
import { legeVormgeving, leesVormgeving, type Vormgeving } from './lib/vormgeving';
import { envelopVoor, haalVoorstellen, leesVoorstellen, legeVoorstelStaat, voorstelSleutel, type Voorstellen } from './lib/voorstellen';
import { openBeheer, openEigenProject, openIdee, vraagConflicten } from './ui/beheer';
import { focusOp, openDetails, tekenBord, type Acties, type Vlak } from './ui/bord';
import { gedeeldeVlakken, openDelen, type Deelbaar } from './ui/delen';
import { openInstellingen, tekenWelkom } from './ui/instellingen';
import { volgBeweging } from './ui/beweging';
import { maakVoorbeeldbeelden } from './ui/voorbeeldbeeld';

const id = <T extends HTMLElement>(naam: string) => document.getElementById(naam) as T;
const bord = id('bord');
const melding = id('melding');
const bijgewerkt = id('bijgewerkt');
const vernieuwKnop = id<HTMLButtonElement>('vernieuw');
const zoekveld = id<HTMLInputElement>('zoek');
const dialoog = id<HTMLDialogElement>('dialoog');
const ideeKnop = id<HTMLButtonElement>('nieuw-idee');
const beheerKnop = id<HTMLButtonElement>('beheren');
const menuKnop = id<HTMLButtonElement>('menu');
const gereedschap = id('gereedschap');
const deelKnop = id<HTMLButtonElement>('delen');
const indelingKnop = id<HTMLButtonElement>('indeling');
const naarBord = id<HTMLButtonElement>('naar-bord');

const VOORBEELD = '#voorbeeld';
let token = leesToken();
let schrijftoken = leesSchrijftoken();
let cache: Cache | null = leesCache();
let bezig = false;
let slaatOp = 0;
let limietTot = 0;
let info: string | null = null;
let haalFout: string | null = null;
let opslagFout: string | null = null;
/** Verandert bij een ander token of wissen, zodat een laat antwoord niets terugzet. */
let ronde = 0;
let opslag: Dataopslag | null = null;
let opslagVan: string | null = null;
let proefData: Data | null = null;
const kast = indexedDbKast();
const kluis = indexedDbKluis();
const adressen = new Beeldadressen();
const eigenAdressen = new Beeldadressen();
const proefAdressen = new Beeldadressen();
let vormStaat = leesVormStaat();
let vorm: Vormgeving = leesVormgeving(vormStaat.tekst ?? '') ?? legeVormgeving();
let vormMelding: string | null = vormStaat.tekst ? null : 'De vormgeving is nog niet opgehaald.';
let vormBezig = -1;
let voorstelStaat = leesVoorstelStaat();
let voorstellen: Voorstellen | null = leesVoorstellen(voorstelStaat.tekst ?? '');
let voorstelBezig = -1;
let eigenStaat = leesEigenStaat();
let eigenMelding: string | null = null;
let eigenBezig = -1;
let pcBestanden = leesPcBestanden();
let groepsweergave = leesGroepsweergave();
let proefBeelden = false;
/** Menu en bijwerktijd staan pas in beeld als je de titel 3 seconden ingedrukt houdt, tot je dat nog eens doet of de app opnieuw opent. */
let bediening = false;
/** Van welk project de details open staan, om de focus daar terug te zetten. */
let detailVan: string | null = null;

const inVoorbeeld = () => location.hash === VOORBEELD;
const inDeel = () => location.hash.startsWith(DEEL);
/** Het gedeelde bord dat nu open staat; `bord` is null zolang de link wordt gelezen of als die niet klopt. */
let gedeeld: { hash: string; klaar: boolean; bord: GedeeldBord | null; vlakken: Vlak[] } | null = null;
const proef = () => (proefData ??= voorbeeldData());
const offline = () => !navigator.onLine;
const uitleg = (e: unknown, anders: string) => (e instanceof GithubFout ? e.message : anders);

function zorgVoorOpslag(): Dataopslag | null {
  const eigenaar = eigenaarUitCache(cache);
  if (!eigenaar) return null;
  if (!opslag || opslagVan !== eigenaar) {
    const mijn = ronde;
    opslagVan = eigenaar;
    opslag = new Dataopslag(leesStaat(eigenaar), {
      eigenaar: () => eigenaar,
      schrijftoken: () => (mijn === ronde ? schrijftoken : null),
      leestoken: () => (mijn === ronde ? token : null),
      gewijzigd: (s) => {
        if (mijn !== ronde) return;
        if (!bewaarStaat(eigenaar, s) && s.wachtend) info = 'Deze browser kan je wijziging niet tijdelijk bewaren. Sluit het bord pas als alles is opgeslagen.';
        teken();
      },
      conflict: (c, hunne, onze) => vraagConflicten(id<HTMLDialogElement>('conflict'), c, hunne, onze),
    });
  }
  return opslag;
}

const leesData = (): Data | null => (inVoorbeeld() ? proef() : (zorgVoorOpslag()?.data ?? null));

function wijzig(mutatie: (d: Data) => void): void {
  info = null;
  if (inVoorbeeld()) { mutatie(proef()); teken(); return; }
  const o = zorgVoorOpslag();
  if (o) void metOpslag(() => o.wijzig(mutatie));
}

async function metOpslag(taak: () => Promise<void>): Promise<void> {
  const mijn = ronde;
  slaatOp++;
  try {
    const klaar = taak();
    teken();
    await klaar;
    if (mijn === ronde) opslagFout = null;
  } catch (e) {
    if (mijn === ronde) opslagFout = uitleg(e, 'Opslaan is niet gelukt.') + (e instanceof GithubFout && e.soort === 'netwerk' ? ' Je wijziging staat nog op dit apparaat.' : '');
  } finally {
    slaatOp--;
    teken();
  }
}

const vandaag = () => lokaleDatum(new Date());
const acties = (): Acties => ({
  opslaan: inVoorbeeld() ? 'ja' : !schrijftoken || !opslag ? 'nee' : offline() ? 'uit' : 'ja',
  kies: (p, keuze) => wijzig((d) => { d.keuzes[p.id] = { keuze, op: vandaag() }; }),
  herstel: (p) => wijzig((d) => { d.keuzes[p.id] = { keuze: 'doorgaan', op: vandaag() }; }),
  bewerk: (p) => { const d = leesData(); if (d) openEigenProject(dialoog, d, p.id, wijzig); },
  envelop: (p) => {
    const eigenaar = inVoorbeeld() ? 'voorbeeld' : eigenaarUitCache(cache);
    return {
      kan: acties().opslaan === 'ja',
      dataRepo: eigenaar && `${eigenaar}/${DATA_REPO}`,
      nu: () => {
        const v = inVoorbeeld() ? voorbeeldVoorstellen() : voorstellen, d = leesData();
        return v && d && envelopVoor(p.id, v.get(p.id) ?? [], d.keuzes, vandaag());
      },
      zet: (v, keuze) => wijzig((d) => { d.keuzes[voorstelSleutel(p.id, v.id)] = { keuze, op: vandaag() }; }),
    };
  },
});

function tijdstip(ms: number): string {
  const d = new Date(ms);
  const tijd = new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit' }).format(d);
  if (lokaleDatum(d) === vandaag()) return `vandaag om ${tijd}`;
  return `${new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long' }).format(d)} om ${tijd}`;
}

function tekenMelding(): void {
  const oud = cache ? ` Je ziet de gegevens van ${tijdstip(cache.opgehaaldOp)}.` : '';
  const regels = inVoorbeeld() ? [info]
    : [info, offline() && token ? `Je bent offline.${oud}${schrijftoken ? ' Opslaan kan weer zodra er verbinding is.' : ''}` : haalFout && haalFout + oud, opslagFout];
  const tekst = regels.filter(Boolean).join(' ');
  if (melding.textContent !== tekst) melding.textContent = tekst;
  melding.hidden = !tekst;
}

/** Geeft elk project zijn naam, kleuren en beeld. */
function metVorm(projecten: Project[]): Vlak[] {
  const v = inVoorbeeld() ? voorbeeldVorm() : vorm;
  const a = inVoorbeeld() ? proefAdressen : adressen;
  const eigenaar = inVoorbeeld() ? null : eigenaarUitCache(cache);
  return projecten.map((p) => {
    const { naam, beeld, ...stijl } = v.projecten.get(p.id) ?? {};
    const repo = eigenaar && p.id.startsWith('repo:') ? `${eigenaar}/${p.id.slice(5)}` : null;
    return { ...p, ...(naam ? { naam, zoeknaam: p.naam } : {}), stijl, beeld: (repo && eigenAdressen.van(eigenSleutel(repo))) || a.van(beeld), film: repo ? eigenAdressen.met(filmSleutel(repo)) : null,
      bestand: !inVoorbeeld() && pcBestanden.includes(p.id) ? bestandLink(p.id) : null };
  });
}

function toonDetails(p: Vlak): void {
  detailVan = p.id;
  openDetails(dialoog, p, vandaag(), acties());
}
// Is het bord intussen opnieuw getekend, dan bestaat de knop waar de focus vandaan kwam niet meer.
dialoog.addEventListener('close', () => {
  if (detailVan && (document.activeElement === document.body || !document.activeElement)) focusOp(bord, detailVan, null);
  detailVan = null;
});

async function verversVorm(): Promise<void> {
  const mijn = ronde, eigenaar = eigenaarUitCache(cache), t = schrijftoken ?? token;
  if (!eigenaar || !t || vormBezig === mijn) return;
  vormBezig = mijn;
  try {
    const u = await haalVormgeving({ token: t, wat: schrijftoken ? 'schrijftoken' : 'leestoken', eigenaar, oud: vormStaat, kast, geldig: () => mijn === ronde });
    if (mijn !== ronde) return;
    vormStaat = u.staat;
    bewaarVormStaat(vormStaat);
    vorm = leesVormgeving(vormStaat.tekst ?? '') ?? legeVormgeving();
    vormMelding = u.melding;
    adressen.zet(u.beelden);
    teken();
    adressen.ruimOp();
  } catch (e) {
    if (mijn === ronde) vormMelding = uitleg(e, 'De vormgeving ophalen is niet gelukt.');
  } finally {
    if (vormBezig === mijn) vormBezig = -1;
  }
}

/** Mislukt dit, dan blijven de voorstellen van de vorige keer staan. */
async function verversVoorstellen(): Promise<void> {
  const mijn = ronde, eigenaar = eigenaarUitCache(cache), t = schrijftoken ?? token;
  if (!eigenaar || !t || voorstelBezig === mijn) return;
  voorstelBezig = mijn;
  try {
    const s = await haalVoorstellen({ token: t, wat: schrijftoken ? 'schrijftoken' : 'leestoken', eigenaar, oud: voorstelStaat });
    if (mijn !== ronde) return;
    voorstelStaat = s;
    bewaarVoorstelStaat(s);
    voorstellen = leesVoorstellen(s.tekst ?? '');
  } catch { /* de volgende keer opnieuw */ } finally {
    if (voorstelBezig === mijn) voorstelBezig = -1;
  }
}

/** Beelden uit de projecten zelf. Alleen het leestoken kan daarbij. */
async function verversEigen(): Promise<void> {
  const mijn = ronde;
  if (!token || eigenBezig === mijn) return;
  eigenBezig = mijn;
  try {
    const u = await haalEigenBeelden({ token, repos: rijenUitCache(cache), oud: eigenStaat, kast, geldig: () => mijn === ronde });
    if (mijn !== ronde) return;
    eigenStaat = u.staat;
    bewaarEigenStaat(eigenStaat);
    eigenMelding = u.melding;
    eigenAdressen.zet(u.beelden);
    teken();
    eigenAdressen.ruimOp();
  } catch (e) {
    if (mijn === ronde) eigenMelding = uitleg(e, 'De beelden uit je projecten ophalen is niet gelukt.');
  } finally {
    if (eigenBezig === mijn) eigenBezig = -1;
  }
}

function tekenKop(): void {
  const titel = (inVoorbeeld() ? voorbeeldVorm() : vorm).titel ?? 'Projectenbord';
  const h1 = id('titel');
  if (h1.textContent !== titel) h1.textContent = titel;
  const open = menuKnop.getAttribute('aria-expanded') === 'true';
  menuKnop.textContent = open ? 'Menu sluiten' : zoekveld.value.trim() ? 'Menu, zoeken staat aan' : 'Menu';
}

/** Kijkversie voor wie een link kreeg. Leest of toont niets van dit apparaat. */
function tekenDeel(): void {
  const hash = location.hash;
  if (gedeeld?.hash !== hash) {
    for (const v of gedeeld?.vlakken ?? []) for (const u of [v.beeld, v.film?.url]) if (u) URL.revokeObjectURL(u);
    const mijn: NonNullable<typeof gedeeld> = (gedeeld = { hash, klaar: false, bord: null, vlakken: [] });
    const bij = () => { if (gedeeld === mijn && inDeel()) teken(); };
    void leesDeel(hash).then((b) => { mijn.klaar = true; mijn.bord = b; mijn.vlakken = b ? gedeeldeVlakken(b, bij) : []; bij(); });
  }
  const titel = gedeeld.bord?.titel ?? 'Projectenbord';
  id('titel').textContent = titel;
  melding.hidden = true;
  bijgewerkt.textContent = '';
  if (gedeeld.vlakken.length) { tekenBord({ doel: bord, vlakken: gedeeld.vlakken, zoek: '', vandaag: vandaag(), acties: { ...acties(), opslaan: 'nee' }, details: () => undefined, groepen: gedeeld.vlakken.some((p) => p.groep) }); return; }
  const p = document.createElement('p');
  p.className = 'leeg-bord';
  p.textContent = gedeeld.klaar ? 'Deze link klopt niet of is niet helemaal gekopieerd. Vraag de afzender om een nieuwe.' : 'Bord openen…';
  bord.replaceChildren(p);
}

function deelbaar(): Deelbaar[] {
  const repos = cache ? reposUitCache(cache) : null, data = leesData(), eigenaar = eigenaarUitCache(cache);
  if (!repos || !data || !eigenaar) return [];
  const eerder = leesGedeeld(), openbaar = new Set(rijenUitCache(cache).filter((r) => r.prive === false).map((r) => r.naam));
  return Object.values(maakBord(metVorm(maakProjecten(repos, data, vandaag())))).flat().map((v: Vlak): Deelbaar => {
    const naam = v.id.startsWith('repo:') ? `${eigenaar}/${v.id.slice(5)}` : null, repo = naam && openbaar.has(naam) && eigenAdressen.van(eigenSleutel(naam)) ? naam : null;
    const app = v.links.find((l) => l.tekst.startsWith('Open')) ?? null, { accent: _, ...stijl } = v.stijl;
    return {
      id: v.id, naam: v.naam, stijl, url: app?.url ?? null, repo, film: repo && v.film ? (v.film.soort.startsWith('video/') ? 'webm' : 'svg') : null,
      mee: null, groep: v.groep?.naam ?? null, beeld: repo || v.stijl.vorm === 'streepjes' ? null : v.beeld, aan: eerder ? eerder.includes(v.id) || (!!v.groep && eerder.includes(v.groep.id)) : !!(naam && openbaar.has(naam) && app),
    };
  });
}

function teken(): void {
  const kijk = inDeel();
  // Zonder token, en in het voorbeeld, moet je er altijd bij kunnen.
  const toon = bediening || !token || inVoorbeeld();
  for (const n of ['gereedschap', 'menu']) id(n).hidden = kijk || !toon;
  naarBord.hidden = !kijk || !token;
  if (kijk) { ideeKnop.hidden = true; tekenDeel(); return; }
  const voorbeeld = inVoorbeeld();
  const repos = voorbeeld ? voorbeeldRepos() : cache ? reposUitCache(cache) : null;
  const data = leesData();
  const projecten: Project[] | null = repos && data ? maakProjecten(repos, data, vandaag()) : null;
  const a = acties();
  id('zoekvak').hidden = !projecten;
  deelKnop.hidden = voorbeeld || !projecten?.length;
  const groepen = !!projecten?.some((p) => p.groep);
  indelingKnop.hidden = !groepen;
  indelingKnop.textContent = groepsweergave ? 'Normale indeling' : 'Groepen';
  ideeKnop.hidden = beheerKnop.hidden = a.opslaan === 'nee';
  ideeKnop.disabled = beheerKnop.disabled = a.opslaan === 'uit';
  vernieuwKnop.hidden = !voorbeeld && !token;
  vernieuwKnop.disabled = bezig && !voorbeeld;
  vernieuwKnop.textContent = voorbeeld ? 'Voorbeeld sluiten' : bezig ? 'Bezig…' : 'Vernieuwen';
  bijgewerkt.textContent = voorbeeld ? 'Verzonnen voorbeelden' : slaatOp ? 'Opslaan…' : opslag?.staat.wachtend ? 'Nog niet opgeslagen'
    : cache && toon ? `Bijgewerkt ${tijdstip(cache.opgehaaldOp)}` : '';
  tekenKop();
  tekenMelding();
  if (projecten?.length) tekenBord({ doel: bord, vlakken: metVorm(projecten), zoek: zoekveld.value, vandaag: vandaag(), acties: a, details: toonDetails, groepen: groepen && groepsweergave });
  else if (!token) { if (!bord.querySelector('.welkom')) tekenWelkom(bord, nieuwToken, () => { location.hash = VOORBEELD; }); }
  else {
    const p = document.createElement('p');
    p.className = 'leeg-bord';
    p.textContent = repos?.length ? 'Alle projecten zijn verborgen. Zet ze weer aan bij Beheren.'
      : repos ? 'Dit token geeft geen toegang tot repositories. Controleer bij GitHub welke repositories je hebt gekozen.'
      : bezig ? 'Projecten ophalen…' : 'Nog geen projecten opgehaald.';
    bord.replaceChildren(p);
  }
}

async function ververs(): Promise<void> {
  if (!token || bezig || inVoorbeeld() || inDeel() || offline() || Date.now() < limietTot) return;
  const mijn = ronde;
  bezig = true;
  info = null;
  teken();
  try {
    const nieuw = await haalAlles(token, cache);
    if (mijn !== ronde) return;
    cache = nieuw;
    bewaarCache(nieuw);
    void verversVorm();
    void verversEigen();
    void verversVoorstellen();
    await zorgVoorOpslag()?.ververs();
    if (mijn !== ronde) return;
    haalFout = null;
  } catch (e) {
    if (mijn !== ronde) return;
    if (e instanceof GithubFout && e.totEnMet) limietTot = e.totEnMet;
    haalFout = uitleg(e, 'Vernieuwen is niet gelukt. Probeer het opnieuw.');
  } finally {
    if (mijn === ronde) { bezig = false; teken(); }
  }
  const o = opslag;
  if (o?.staat.wachtend && schrijftoken && !haalFout) void metOpslag(() => o.verstuur());
}

function opnieuw(): void {
  ronde++;
  bezig = false;
  limietTot = 0;
  cache = null;
  opslag = null;
  vormStaat = legeVormStaat();
  vorm = legeVormgeving();
  vormMelding = 'De vormgeving is nog niet opgehaald.';
  adressen.zet(new Map());
  voorstelStaat = legeVoorstelStaat();
  voorstellen = null;
  eigenStaat = {};
  eigenMelding = null;
  eigenAdressen.zet(new Map());
  info = haalFout = opslagFout = null;
  if (inVoorbeeld()) history.replaceState(null, '', location.pathname);
}

/** Chrome kan dit eerst weigeren en later wel toestaan, dus het bord vraagt het elke keer opnieuw. */
function vraagBlijvend(): void { void navigator.storage?.persist?.().catch(() => false); }

function nieuwToken(t: string): void {
  bewaarToken(t, kast);
  void bewaarKopie(kluis);
  vraagBlijvend();
  token = t;
  bediening = true; // meteen verder kunnen met Instellingen
  opnieuw();
  void ververs();
}

async function nieuwSchrijftoken(t: string): Promise<void> {
  const eigenaar = eigenaarUitCache(cache);
  if (!eigenaar) throw new Error('Haal eerst je projecten op met het leestoken.');
  await controleerDataRepo(t, eigenaar);
  bewaarSchrijftoken(t);
  void bewaarKopie(kluis);
  schrijftoken = t;
  opslagFout = null;
  teken();
  void ververs();
}

function vergeet(): void {
  const gewist = vergeetApparaat(kast, kluis);
  token = schrijftoken = null;
  zoekveld.value = '';
  opnieuw();
  info = 'De tokens en de opgeslagen gegevens zijn van dit apparaat gewist.';
  teken();
  adressen.ruimOp();
  eigenAdressen.ruimOp();
  void gewist.then((goed) => {
    if (goed) return;
    info = 'Niet alles kon worden gewist. Wis de sitegegevens in je browser.';
    teken();
  });
}

const verversGedeeld = () => { if (inDeel() && !slaatOp && !opslag?.staat.wachtend) location.reload(); };
const nieuweVersie = import.meta.env.PROD ? houdBij(verversGedeeld) : () => false;
window.addEventListener('hashchange', () => { if (nieuweVersie()) verversGedeeld(); });
vernieuwKnop.addEventListener('click', () => {
  if (inVoorbeeld()) location.hash = '';
  else if (nieuweVersie() && !slaatOp && !opslag?.staat.wachtend) location.reload(); // haalt ook de gegevens op
  else void ververs();
});
id('open-instellingen').addEventListener('click', () => openInstellingen(dialoog, {
  leestoken: token !== null, schrijftoken: schrijftoken !== null, wachtend: !!opslag?.staat.wachtend,
  vormgeving: [vormMelding, eigenMelding].filter(Boolean).join(' ') || null, bewaarLees: nieuwToken, bewaarSchrijf: nieuwSchrijftoken, vergeet,
}));
deelKnop.addEventListener('click', () => openDelen(dialoog, vorm.titel ?? 'Mijn projecten', deelbaar(), groepsweergave, bewaarGedeeld));
indelingKnop.addEventListener('click', () => { bewaarGroepsweergave(groepsweergave = !groepsweergave); teken(); });
naarBord.addEventListener('click', () => { location.hash = ''; });
const eigenProject = () => { const d = leesData(); if (d) openEigenProject(dialoog, d, null, wijzig); };
ideeKnop.addEventListener('click', () => openIdee(dialoog, wijzig, eigenProject));
beheerKnop.addEventListener('click', () => {
  const repos = inVoorbeeld() ? voorbeeldRepos() : cache ? reposUitCache(cache) : [];
  openBeheer(dialoog, repos.map((r) => r.naam), () => leesData()!, wijzig);
});
zoekveld.addEventListener('input', teken);
// Lang indrukken toont anders een menu met "Link kopiëren". Rechtsklikken met de muis en plakken in een veld blijven werken.
document.addEventListener('contextmenu', (e) => {
  if ((e as PointerEvent).pointerType === 'touch' && !(e.target as Element).closest('input, select')) e.preventDefault();
});
document.addEventListener('dragstart', (e) => { if (!(e.target instanceof Element && e.target.closest('input'))) e.preventDefault(); });
function zetMenu(open: boolean): void {
  menuKnop.setAttribute('aria-expanded', String(open));
  gereedschap.classList.toggle('uitgeklapt', open);
  tekenKop();
}
menuKnop.addEventListener('click', () => zetMenu(menuKnop.getAttribute('aria-expanded') !== 'true'));
bijIngedrukt(id('titel'), () => {
  if (!token || inVoorbeeld() || inDeel()) return;
  bediening = !bediening;
  if (!bediening) { zoekveld.value = ''; zetMenu(false); } // geen zoekfilter achterlaten dat je niet meer ziet
  teken();
});
function zorgVoorProefbeelden(): void {
  if (!inVoorbeeld() || proefBeelden) return;
  proefBeelden = true;
  void maakVoorbeeldbeelden().then((b) => { proefAdressen.zet(b); teken(); });
}
window.addEventListener('hashchange', zorgVoorProefbeelden);
window.addEventListener('hashchange', () => { info = null; proefData = null; bord.replaceChildren(); teken(); void ververs(); });
// Vanzelf wordt er niets ververst, behalve om een wijziging te versturen die nog wachtte op internet.
window.addEventListener('online', () => { teken(); if (opslag?.staat.wachtend) void ververs(); });
window.addEventListener('offline', teken);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  teken(); // de dag kan zijn veranderd
});

/** Van pc/koppel.ps1: onthoudt van welke projecten deze pc het bestand kan openen. */
function volgPcLink(): void {
  const ids = leesPcLink(location.hash);
  if (!ids) return;
  history.replaceState(null, '', location.pathname);
  bewaarPcBestanden(pcBestanden = ids);
  teken();
  info = ids.length ? 'Gekoppeld. Een tik op een project zonder app opent nu het bestand op deze pc.' : 'Bestanden op deze pc zijn ontkoppeld.';
  tekenMelding();
}
window.addEventListener('hashchange', volgPcLink);

/** Snelkoppeling van het app-icoon: meteen een idee invoeren. */
function volgSnelkoppeling(): void {
  if (location.hash !== '#nieuw-idee') return;
  history.replaceState(null, '', location.pathname);
  if (acties().opslaan === 'ja') openIdee(dialoog, wijzig, eigenProject);
}
window.addEventListener('hashchange', volgSnelkoppeling);

teken();
zorgVoorProefbeelden();
volgSnelkoppeling();
volgPcLink();
volgBeweging();
// Offline of nog niet ververst: alvast de bewaarde beelden tonen.
if (!inDeel()) houdSchermAan();
void kast.alles().then((alles) => {
  if (ronde !== 0 || !alles.size) return;
  adressen.vul(new Map([...alles].filter(([naam, b]) => vormStaat.lijst[naam]?.sha === b.sha)));
  eigenAdressen.vul(new Map([...alles].filter(([s, b]) => isActueel(eigenStaat, s, b.sha))));
  teken();
}).catch(() => undefined);
void ververs();
// Is de browser de tokens kwijt, dan staan ze nog op de tweede plek.
const bijStart = ronde;
void herstelCodes(kluis, () => bijStart === ronde).then((c) => {
  if (token || c) vraagBlijvend();
  if (!c || bijStart !== ronde) return;
  token = c.lees;
  schrijftoken = c.schrijf;
  teken();
  void ververs();
}).catch(() => undefined);
