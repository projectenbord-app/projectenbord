type Kind = Node | string | null | undefined | false;

/** Bouwt elementen. Tekst gaat altijd als tekstknoop het document in, nooit als HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  naam: K, eigenschappen: Record<string, string | boolean> = {}, ...kinderen: Kind[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(naam);
  for (const [k, v] of Object.entries(eigenschappen)) {
    if (v === true) e.setAttribute(k, '');
    else if (v !== false) e.setAttribute(k, v);
  }
  for (const k of kinderen) if (k) e.append(k);
  return e;
}

export function knop(tekst: string, bijKlik: () => void, klasse = ''): HTMLButtonElement {
  const b = el('button', { type: 'button', ...(klasse ? { class: klasse } : {}) }, tekst);
  b.addEventListener('click', bijKlik);
  return b;
}

/** Rond kruisje rechtsboven in een venster. Het blijft in beeld als je scrolt. */
export function kruisje(dialoog: HTMLDialogElement): HTMLElement {
  const b = knop('', () => dialoog.close());
  b.setAttribute('aria-label', 'Sluiten');
  b.append(el('span', { 'aria-hidden': 'true' }));
  return el('div', { class: 'kruisje' }, b);
}
