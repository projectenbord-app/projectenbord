import { maakProjecten, type Project } from './lib/bord';
import type { Data } from './lib/data';
import { controleerDataRepo, Dataopslag } from './lib/dataopslag';
import { lokaleDatum } from './lib/datum';
import { eigenaarUitCache, GithubFout, haalAlles, reposUitCache, type Cache } from './lib/github';
import { bewaarCache, bewaarSchrijftoken, bewaarStaat, bewaarToken, leesCache, leesSchrijftoken, leesStaat, leesToken, vergeetApparaat } from './lib/opslag';
import { voorbeeldData, voorbeeldRepos } from './lib/voorbeeld';
import { openBeheer, openEigenProject, openIdee, vraagConflicten } from './ui/beheer';
import { tekenBord, type Acties } from './ui/bord';
import { openInstellingen, tekenWelkom } from './ui/instellingen';

const id = <T extends HTMLElement>(naam: string) => document.getElementById(naam) as T;
const bord = id('bord');
const melding = id('melding');
const bijgewerkt = id('bijgewerkt');
const vernieuwKnop = id<HTMLButtonElement>('vernieuw');
const zoekveld = id<HTMLInputElement>('zoek');
const dialoog = id<HTMLDialogElement>('dialoog');
const ideeKnop = id<HTMLButtonElement>('nieuw-idee');
const beheerKnop = id<HTMLButtonElement>('beheren');

const VERS = 5 * 60_000;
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

const inVoorbeeld = () => location.hash === VOORBEELD;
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

function teken(): void {
  const voorbeeld = inVoorbeeld();
  const repos = voorbeeld ? voorbeeldRepos() : cache ? reposUitCache(cache) : null;
  const data = leesData();
  const projecten: Project[] | null = repos && data ? maakProjecten(repos, data, vandaag()) : null;
  const a = acties();
  id('zoekvak').hidden = !projecten;
  id('schrijfacties').hidden = a.opslaan === 'nee';
  ideeKnop.disabled = beheerKnop.disabled = a.opslaan === 'uit';
  vernieuwKnop.hidden = !voorbeeld && !token;
  vernieuwKnop.disabled = bezig && !voorbeeld;
  vernieuwKnop.textContent = voorbeeld ? 'Voorbeeld sluiten' : bezig ? 'Bezig…' : 'Vernieuwen';
  bijgewerkt.textContent = voorbeeld ? 'Verzonnen voorbeelden' : slaatOp ? 'Opslaan…' : opslag?.staat.wachtend ? 'Nog niet opgeslagen'
    : cache ? `Bijgewerkt ${tijdstip(cache.opgehaaldOp)}` : '';
  tekenMelding();
  if (projecten?.length) tekenBord(bord, projecten, zoekveld.value, vandaag(), a);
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
  if (!token || bezig || inVoorbeeld() || offline() || Date.now() < limietTot) return;
  const mijn = ronde;
  bezig = true;
  info = null;
  teken();
  try {
    const nieuw = await haalAlles(token, cache);
    if (mijn !== ronde) return;
    cache = nieuw;
    bewaarCache(nieuw);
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
  info = haalFout = opslagFout = null;
  if (inVoorbeeld()) history.replaceState(null, '', location.pathname);
}

function nieuwToken(t: string): void {
  bewaarToken(t);
  void navigator.storage?.persist?.().catch(() => false);
  token = t;
  opnieuw();
  void ververs();
}

async function nieuwSchrijftoken(t: string): Promise<void> {
  const eigenaar = eigenaarUitCache(cache);
  if (!eigenaar) throw new Error('Haal eerst je projecten op met het leestoken.');
  await controleerDataRepo(t, eigenaar);
  bewaarSchrijftoken(t);
  schrijftoken = t;
  opslagFout = null;
  teken();
  void ververs();
}

function vergeet(): void {
  vergeetApparaat();
  token = schrijftoken = null;
  zoekveld.value = '';
  opnieuw();
  info = 'De tokens en de opgeslagen gegevens zijn van dit apparaat gewist.';
  teken();
}

vernieuwKnop.addEventListener('click', () => {
  if (inVoorbeeld()) location.hash = '';
  else void ververs();
});
id('open-instellingen').addEventListener('click', () => openInstellingen(dialoog, {
  leestoken: token !== null, schrijftoken: schrijftoken !== null, wachtend: !!opslag?.staat.wachtend,
  bewaarLees: nieuwToken, bewaarSchrijf: nieuwSchrijftoken, vergeet,
}));
const eigenProject = () => { const d = leesData(); if (d) openEigenProject(dialoog, d, null, wijzig); };
ideeKnop.addEventListener('click', () => openIdee(dialoog, wijzig, eigenProject));
beheerKnop.addEventListener('click', () => {
  const repos = inVoorbeeld() ? voorbeeldRepos() : cache ? reposUitCache(cache) : [];
  openBeheer(dialoog, repos.map((r) => r.naam), () => leesData()!, wijzig);
});
zoekveld.addEventListener('input', teken);
window.addEventListener('hashchange', () => { info = null; proefData = null; bord.replaceChildren(); teken(); void ververs(); });
window.addEventListener('online', () => { teken(); void ververs(); });
window.addEventListener('offline', teken);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  teken(); // de dag kan zijn veranderd
  if (Date.now() - (cache?.opgehaaldOp ?? 0) > VERS) void ververs();
});

/** Snelkoppeling van het app-icoon: meteen een idee invoeren. */
function volgSnelkoppeling(): void {
  if (location.hash !== '#nieuw-idee') return;
  history.replaceState(null, '', location.pathname);
  if (acties().opslaan === 'ja') openIdee(dialoog, wijzig, eigenProject);
}
window.addEventListener('hashchange', volgSnelkoppeling);

teken();
volgSnelkoppeling();
void ververs();
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => undefined); // zonder werkt het bord ook, alleen niet offline
}
