import type { Project } from './bord';
import { heeftInhoud } from './status';

const eenRegel = (t: string) => t.replace(/\s+/g, ' ').trim();

/** Alleen echte GitHub-adressen, als `eigenaar/naam`. */
export const reposVan = (p: Project): string[] => [...new Set(p.links.flatMap((l) => {
  const m = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)\/?$/.exec(l.url);
  return m ? [m[1]!] : [];
}))];

function link(p: Project, repos: string[], opdracht: string[]): string {
  const begin = repos.length
    ? `Ik wil verder met ${eenRegel(p.naam)}. Lees eerst CLAUDE.md en STATUS.md.`
    : `Ik wil verder met ${eenRegel(p.naam)}. Dit project staat niet op GitHub, dus vraag me om de bestanden die je nodig hebt.${p.omschrijving ? `\n\nWaar het over gaat: ${eenRegel(p.omschrijving)}` : ''}`;
  const slot = `Zet niets online zonder mijn akkoord.${repos.length ? ' Werk STATUS.md bij als er iets is veranderd.' : ''}`;
  const vraag = [`prompt=${encodeURIComponent([begin, ...opdracht, slot].join('\n\n'))}`];
  if (repos.length) vraag.push(`repositories=${repos.map(encodeURIComponent).join(',')}`);
  return `https://claude.ai/code?${vraag.join('&')}`;
}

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
