import type { RepoGegevens } from './bord';
import { legeData, type Data } from './data';
import { lokaleDatum } from './datum';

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
    r('receptenschrift', 'bezig', -6, 'Alle oude recepten zijn overgetypt.', 'Zoeken op ingrediënt toevoegen.', 'niets', undefined, true),
    r('weerstation', 'bezig', -12, 'De regenmeter geeft weer waarden door.', 'Nog bepalen', 'Nieuwe sensor'),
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
  d.groepen['groep:quiz'] = { naam: 'Quiz', repos: ['quizavond', 'spellenkast'] };
  d.keuzes['repo:koorrooster'] = { keuze: 'stoppen', op: dag(-10) };
  return d;
}
