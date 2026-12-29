import type { RepoGegevens } from './bord';
import { legeData, type Data } from './data';
import { lokaleDatum } from './datum';
import { leesVormgeving, type Vormgeving } from './vormgeving';
import { leesVoorstellen, type Voorstellen } from './voorstellen';

/** Volledig verzonnen projecten; datums schuiven mee met vandaag. */
export function voorbeeldRepos(nu = new Date()): RepoGegevens[] {
  const dag = (n: number) => lokaleDatum(new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() + n));
  const r = (naam: string, status: string, gewerkt: number, resultaat: string, stap: string, wacht = 'niets', deadline?: number, live = false): RepoGegevens => ({
    naam, url: 'https://example.com/code', pushedAt: `${dag(gewerkt)}T12:00:00Z`,
    statusTekst: ['---', `status: ${status}`, ...(deadline === undefined ? [] : [`deadline: ${dag(deadline)}`]),
      `laatst_gewerkt: ${dag(gewerkt)}`, ...(live ? ['live_url: https://example.com/app'] : []), '---',
      `Laatste resultaat: ${resultaat}`, `Volgende stap: ${stap}`, `Wacht op: ${wacht}`].join('\n'),
  });
  return [
    r('moestuinplanner', 'bezig', -2, 'Zaaikalender toont nu ook de kas.', 'De oogstlijst per week laten optellen.', 'niets', 9, true),
    r('buurtbieb', 'bezig', 0, 'Uitlenen werkt met een streepjescode.', 'Herinnering sturen als een boek te laat is.', 'Akkoord van de buurtvereniging', 41, true),
    r('fietsroutes', 'bezig', -1, 'Routes zijn te bewaren als GPX.', 'Hoogteprofiel onder de kaart tekenen.'),
    r('receptenschrift', 'bezig', -6, 'Alle oude recepten zijn overgetypt.', 'Zoeken op ingrediënt toevoegen, ook als iemand een deel van het woord verkeerd schrijft, en de gevonden recepten daarna op bereidingstijd en seizoen kunnen sorteren.', 'niets', undefined, true),
    r('weerstation', 'bezig', -12, 'De regenmeter geeft weer waarden door.', 'Nog bepalen', 'Nieuwe sensor'),
    r('zonnewijzer', 'bezig', -4, 'De plaat is gezaagd.', 'Cijfers erin graveren.', 'niets', -3),
    { naam: 'schuurproject', url: 'https://example.com/code', pushedAt: `${dag(-20)}T12:00:00Z`, statusTekst: null },
    r('kettingkast', 'bezig', -37, 'Het 3D-model past om de ketting.', 'Eerste exemplaar printen.'),
    r('stamboom', 'pauze', -48, 'Vier generaties staan erin.', 'Foto’s van oma inscannen.'),
    r('koorrooster', 'pauze', -95, 'Rooster is te delen als link.', 'Nog bepalen'),
    r('vogelgeluiden', 'idee', -15, 'Nog bepalen', 'Uitzoeken welke opnames vrij te gebruiken zijn.'),
    r('spellenkast', 'idee', -33, 'Nog bepalen', 'Lijst maken van alle bordspellen.'),
    r('verhuislijst', 'klaar', -130, 'Alles is over.', 'Nog bepalen'),
    r('quizavond', 'klaar', -210, 'Gespeeld met acht teams.', 'Nog bepalen', 'niets', undefined, true),
  ];
}

export function voorbeeldData(nu = new Date()): Data {
  const dag = (n: number) => lokaleDatum(new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() + n));
  const d = legeData();
  d.projecten['eigen:kasboek'] = { naam: 'Kasboek', omschrijving: 'Excel-werkmap voor het buurtfeest.', status: 'bezig', laatstGewerkt: dag(-8), resultaat: 'Alle bonnen staan erin.', volgendeStap: 'Totalen per week controleren.' };
  d.projecten['eigen:egel'] = { naam: 'Egelteller', omschrijving: 'Bijhouden welke egel ’s nachts langskomt.', status: 'idee', laatstGewerkt: dag(-3) };
  d.groepen['groep:buiten'] = { naam: 'Buiten', repos: ['moestuinplanner', 'fietsroutes', 'weerstation', 'zonnewijzer', 'vogelgeluiden'] };
  d.groepen['groep:quiz'] = { naam: 'Quiz', repos: ['quizavond', 'spellenkast'] };
  d.keuzes['voorstel:repo:buurtbieb:wachtrij'] = { keuze: 'bezig', op: dag(-9) };
  d.keuzes['voorstel:repo:zonnewijzer:zomertijd'] = { keuze: 'niets', op: dag(0) };
  d.keuzes['repo:koorrooster'] = { keuze: 'stoppen', op: dag(-10) };
  return d;
}

let voorstellen: Voorstellen | null = null;
export const voorbeeldVoorstellen = (): Voorstellen => (voorstellen ??= leesVoorstellen(JSON.stringify({
  versie: 1,
  projecten: {
    'repo:moestuinplanner': [
      { id: 'buren', grootte: 'groot', titel: 'Goede buren', idee: 'Zet je twee planten naast elkaar in het plan, dan zie je meteen of ze elkaar helpen of juist in de weg zitten.', waarom: 'De planner weet al wat er in elk vak staat, dus hij kan de vakken ernaast vergelijken.', oplevert: 'Een waarschuwing bij slechte buren en een tip voor een betere plek.' },
      { id: 'vorst', grootte: 'klein', titel: 'Vorstwaarschuwing', idee: 'Een regel bovenaan als er nachtvorst komt.', waarom: 'De zaaikalender kent de kwetsbare planten al.', oplevert: 'Je dekt ze op tijd af.' },
    ],
    'repo:buurtbieb': [{ id: 'wachtrij', grootte: 'middel', titel: 'Wachtrij voor een boek', idee: 'Is een boek uitgeleend, dan kun je je naam erachter zetten. Bij het inleveren staat er wie de volgende is.', waarom: 'Uitlenen en inleveren gaan al met de streepjescode, dus het moment is bekend.', oplevert: 'Geen briefjes meer op de kast.' }],
    'repo:zonnewijzer': [
      { id: 'zomertijd', grootte: 'klein', titel: 'Tweede ring voor de zomertijd', idee: 'Een extra ring met cijfers.', waarom: 'De plaat heeft er nog ruimte voor.', oplevert: 'De juiste tijd in elk seizoen.' },
      { id: 'spreuk', grootte: 'klein', titel: 'Spreuk op de rand', idee: 'Een korte tekst rondom.', waarom: 'Het graveren begint toch nog.', oplevert: 'Een eigen wijzer.' },
    ],
  },
}))!);

let vorm: Vormgeving | null = null;
/** Loopt door dezelfde controle als een echt bestand. De beelden maakt voorbeeldbeeld.ts. */
export const voorbeeldVorm = (): Vormgeving => (vorm ??= leesVormgeving(JSON.stringify({
  versie: 1,
  titel: 'Voorbeeld showroom',
  projecten: {
    'repo:zonnewijzer': { naam: 'Zonnewijzer', achtergrond: '#17324d', tekst: '#ffffff', accent: '#ffc857', beeld: 'telefoon.png', vorm: 'telefoon', alt: 'Verzonnen scherm met een lijst' },
    'repo:moestuinplanner': { naam: 'Moestuinplanner', achtergrond: '#cdeaa0', tekst: '#1f3a0a', beeld: 'telefoon.png', vorm: 'telefoon', alt: 'Verzonnen scherm met een lijst' },
    'repo:buurtbieb': { naam: 'Buurtbibliotheek uitleenadministratie', achtergrond: '#ff8f6b', tekst: '#301005', beeld: 'icoon.png', vorm: 'icoon', alt: 'Verzonnen icoon' },
    'repo:fietsroutes': { naam: 'Fietsroutes', achtergrond: '#0f3b46', tekst: '#ffffff', beeld: 'landschap.png', vorm: 'vullend', alt: 'Getekend heuvellandschap' },
    'repo:receptenschrift': { naam: 'Receptenschrift', achtergrond: '#4d2a7a', tekst: '#ffffff', beeld: 'venster.png', vorm: 'venster', alt: 'Verzonnen venster met een tabel' },
    'eigen:kasboek': { achtergrond: '#ffd84d', tekst: '#2b2300', vorm: 'streepjes' },
    'repo:stamboom': { naam: 'Stamboom', achtergrond: '#dfe7d8', tekst: '#22331b', beeld: 'venster.png', vorm: 'venster', alt: 'Verzonnen venster met een tabel' },
    'repo:verhuislijst': { naam: 'Verhuislijst', achtergrond: '#9fd8e8', tekst: '#06303c', beeld: 'telefoon.png', vorm: 'telefoon', alt: 'Verzonnen scherm met een lijst' },
  },
}))!);
