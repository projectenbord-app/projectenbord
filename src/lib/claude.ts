import type { Project } from './bord';
import { heeftInhoud } from './status';
import type { Voorstel } from './voorstellen';

const eenRegel = (t: string) => t.replace(/\s+/g, ' ').trim();

/** Alleen echte GitHub-adressen, als `eigenaar/naam`. */
export const reposVan = (p: Project): string[] => [...new Set(p.links.flatMap((l) => {
  const m = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)\/?$/.exec(l.url);
  return m ? [m[1]!] : [];
}))];

function link(p: Project, repos: string[], opdracht: string[]): string {
  const begin = repos.length
    ? `Ik wil verder met ${eenRegel(p.naam)}. Lees eerst CLAUDE.md en STATUS.md.\n\nRepository: ${repos.join(', ')}`
    : `Ik wil verder met ${eenRegel(p.naam)}. Dit project staat niet op GitHub, dus vraag me om de bestanden die je nodig hebt.${p.omschrijving ? `\n\nWaar het over gaat: ${eenRegel(p.omschrijving)}` : ''}`;
  const slot = `Zet niets online zonder mijn akkoord.${repos.length ? ' Werk STATUS.md bij als er iets is veranderd.' : ''}`;
  const tekst = encodeURIComponent([begin, ...opdracht, slot].join('\n\n'));
  // De Claude-app opent alleen /code/new en kent hoogstens één repository. Meer kan alleen in de browser.
  if (repos.length > 1) return `https://claude.ai/code?prompt=${tekst}&repositories=${repos.map(encodeURIComponent).join(',')}`;
  return `https://claude.ai/code/new?${repos.length ? `repo=${encodeURIComponent(repos[0]!)}&` : ''}q=${tekst}`;
}

const NIEUW = 'https://claude.ai/code/new', CHAT = 'https://claude.ai/new';
export type Systeem = 'android' | 'ios' | 'pc';
/**
 * Hetzelfde adres, maar dan rechtstreeks voor de Claude-app: een gewone link opent op de pc altijd de browser, en op een
 * telefoon alleen de app als die daar is ingesteld voor claude.ai. Op Android valt de link zelf terug op de browser als
 * de app ontbreekt. null als de app deze link niet kent, of als de gewone link al goed is.
 */
export function appLink(url: string, systeem: Systeem): string | null {
  const intent = (adres: string, schema: string) => `intent://${adres}#Intent;scheme=${schema};package=com.anthropic.claude;S.browser_fallback_url=${encodeURIComponent(url)};end`;
  if (url.startsWith(`${NIEUW}?`)) {
    const rest = `code/new${url.slice(NIEUW.length)}`;
    return systeem === 'android' ? intent(rest, 'claude') : `claude://${rest}`;
  }
  // claude://claude.ai/new is alleen voor de pc beschreven. Op Android gaat het gewone adres daarom gericht naar de app.
  if (url.startsWith(`${CHAT}?`)) return systeem === 'pc' ? `claude://claude.ai/new${url.slice(CHAT.length)}` : systeem === 'android' ? intent(url.slice('https://'.length), 'https') : null;
  return null;
}

/** Opent een gewone chat die van een voorstel een uitgebreide prompt voor Claude Code maakt. De chat kan niet bij de code. */
export function voorstelLink(p: Project, v: Voorstel, uitleg?: string): string {
  const repos = reposVan(p), over = uitleg ?? p.omschrijving;
  const stand = ([['Laatste resultaat', p.resultaat], ['Volgende stap', p.volgendeStap], ['Wacht op', p.wachtOp]] as const).flatMap(([kop, t]) => (heeftInhoud(t) ? [`${kop}: ${eenRegel(t)}`] : []));
  return `${CHAT}?q=${encodeURIComponent([
    `Schrijf een prompt voor Claude Code om dit voorstel uit te werken voor mijn project ${eenRegel(p.naam)}: ${v.titel}. ${v.idee}`,
    `Waarom het past: ${v.waarom}\nWat het moet opleveren: ${v.oplevert}`,
    [`Over het project:${over ? ` ${eenRegel(over)}` : ''}`, repos.length ? `Repository: ${repos.join(', ')}` : 'Het staat niet op GitHub.', ...stand].join('\n'),
    'Maak de prompt uitgebreid en concreet: het doel, wat er wel en niet bij hoort, hoe het voor de gebruiker werkt, randgevallen, hoe het getest wordt en wanneer het klaar is. Je kunt de code niet zien. Verzin dus geen bestanden of techniek, maar laat Claude Code dat eerst zelf uitzoeken.',
    `Zet deze afspraken er ook in: ${repos.length ? 'lees eerst CLAUDE.md en STATUS.md' : 'vraag eerst om de bestanden die nodig zijn'}, controleer of het nog niet bestaat en past bij hoe het project er nu voor staat, vertel eerst kort het plan, test het resultaat, zet niets online zonder mijn akkoord${repos.length ? ' en werk STATUS.md bij' : ''}.`,
    'Schrijf in het Nederlands en geef alleen de prompt, in één codeblok, zodat ik hem in één keer kan kopiëren.',
  ].join('\n\n'))}`;
}

/** Opent Claude Code met het project gekozen en een leeg veld, om de prompt uit de chat in te plakken. */
export function leegLink(p: Project): string {
  const repos = reposVan(p);
  return `${NIEUW}?${repos.length === 1 ? `repo=${encodeURIComponent(repos[0]!)}` : ''}`;
}

/** Opent Claude Code om nieuwe voorstellen te schrijven als ze op zijn. `gehad` zijn de titels die al langskwamen. */
export const aanvulLink = (p: Project, dataRepo: string, gehad: string[]): string => link(p, [...new Set([...reposVan(p), dataRepo])], [
  `Schrijf drie nieuwe voorstellen om dit project verder te brengen en voeg ze toe aan voorstellen.json in ${dataRepo}, achteraan de lijst onder "${p.id}". Laat de rest van dat bestand staan. Verander niets aan het project zelf.`,
  'Lees eerst de code, zodat je niets voorstelt wat er al is. Elk voorstel bouwt voort op iets wat er al in zit en is in één sessie af te ronden. Wacht het project ergens op, kies dan iets wat daarbij helpt. Gaat het om de apotheek, dan mag er geen patiëntinformatie nodig zijn.',
  'Elk voorstel heeft: id (kleine letters, cijfers en streepjes, nog niet gebruikt), grootte (klein, middel of groot), titel (tot 80 tekens), en idee, waarom en oplevert (elk een paar zinnen, tot 700 tekens). Schrijf in eenvoudig Nederlands.',
  ...(gehad.length ? [`Deze heb ik al gehad, dus kom daar niet mee terug: ${gehad.join('; ')}.`] : []),
]);

/** Links die een nieuwe sessie in Claude Code openen met de prompt al ingevuld. Versturen doe je daar zelf. */
export function claudeLinks(p: Project): { stap: string | null; wacht: string | null } {
  const repos = reposVan(p);
  const wachtOp = heeftInhoud(p.wachtOp) ? eenRegel(p.wachtOp) : null;
  return {
    stap: heeftInhoud(p.volgendeStap) ? link(p, repos, [
      `De volgende stap is: ${eenRegel(p.volgendeStap)}`,
      ...(wachtOp ? [`Let op, het project wacht nog op: ${wachtOp}. Houdt dat deze stap tegen, zeg dat dan eerst.`] : []),
      'Controleer of deze stap nog klopt met hoe het project er nu voor staat. Voer hem daarna uit en test het resultaat.',
    ]) : null,
    wacht: wachtOp ? link(p, repos, [
      `Het project wacht op: ${wachtOp}`,
      'Zoek uit wat hiervoor nodig is en wat jij alvast kunt voorbereiden. Vertel me kort wat ik zelf moet doen of beslissen, en verander nog niets.',
    ]) : null,
  };
}
