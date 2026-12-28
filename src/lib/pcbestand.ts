/**
 * Projecten zonder online app openen op de pc hun bestand. Een website mag dat niet zelf, dus het gaat via een eigen
 * soort link die Windows doorgeeft aan pc/openen.js. Alleen die pc weet welk bestand bij een project hoort.
 */
export const PC = '#pc=';
const isId = (x: string): boolean => /^(repo|eigen|groep):[\w.-]{1,100}$/.test(x);

/** De projecten waarvoor deze pc een bestand kent. null als de link niet klopt. */
export function leesPcLink(hash: string): string[] | null {
  if (!hash.startsWith(PC)) return null;
  const ids = hash.slice(PC.length).split(',').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return ''; } });
  return ids.every(isId) ? [...new Set(ids)] : null;
}

export const bestandLink = (id: string): string => `projectenbord:open/${encodeURIComponent(id)}`;
