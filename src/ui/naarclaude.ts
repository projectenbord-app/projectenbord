import { appLink, type Systeem } from '../lib/claude';
import { el } from './dom';

const naarBrowser = (tekst: string, url: string, klasse: string) => el('a', { ...(klasse ? { class: klasse } : {}), href: url, target: '_blank', rel: 'noopener noreferrer' }, tekst);

const systeem = (): Systeem => (/Android/.test(navigator.userAgent) ? 'android' : /iPhone|iPad/.test(navigator.userAgent) ? 'ios' : 'pc');

/** Opent de Claude-app, of de browser als de app de link niet kent. Zonder nieuw tabblad: dat bleef anders leeg achter. */
export function naarClaude(tekst: string, url: string, klasse = 'knop'): HTMLAnchorElement {
  const app = appLink(url, systeem());
  return app ? el('a', { class: klasse, href: app }, tekst) : naarBrowser(tekst, url, klasse);
}

/** Uitleg onder de knoppen, met een uitweg als de app ontbreekt. */
export const claudeHint = (url: string): HTMLElement => el('p', { class: 'hint' }, 'De prompt staat klaar in de Claude-app. Je verstuurt hem zelf. Opent er niets? ', naarBrowser('Open het in de browser', url, ''), '.');

/** Uitleg bij een voorstel: eerst de prompt laten schrijven, dan plakken in Claude Code. */
export const promptHint = (url: string, code: string): HTMLElement => el('p', { class: 'hint' }, 'Claude schrijft eerst een uitgebreide prompt. Verstuur de vraag, kopieer het antwoord en plak het in ', naarClaude('Claude Code', code, ''), '. Opent er niets? ', naarBrowser('Open het in de browser', url, ''), '.');
