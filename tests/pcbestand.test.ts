import { describe, expect, it } from 'vitest';
import { bestandLink, leesPcLink } from '../src/lib/pcbestand';

describe('leesPcLink', () => {
  it('leest de projecten van deze pc', () => {
    expect(leesPcLink('#pc=repo:weerstation,eigen%3Akasboek,repo:weerstation')).toEqual(['repo:weerstation', 'eigen:kasboek']);
    expect(leesPcLink('#pc=')).toEqual([]);
  });
  it('weigert iets anders', () => {
    for (const h of ['', '#voorbeeld', '#pc=C:\\x.exe', '#pc=repo:a b', '#pc=%E0', '#pc=repo:a,javascript:x']) expect(leesPcLink(h)).toBeNull();
  });
});
it('maakt een link zonder pad', () => { expect(bestandLink('repo:weerstation')).toBe('projectenbord:open/repo%3Aweerstation'); });
