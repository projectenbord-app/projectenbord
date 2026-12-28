import { el } from './dom';

const rustig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let stopNu: (() => void) | null = null;
let teller = 0;

/** Eén vlak tegelijk leeft: zolang de muis erop staat of het de focus heeft, of na aanraken tot je iets anders aanraakt of het uit beeld is. */
export function laatLeven(vlak: HTMLElement, film: { url: string; soort: string } | null): void {
  let stop: (() => void) | null = null;
  const start = () => {
    if (stop || rustig()) return;
    stopNu?.();
    vlak.classList.add('leeft');
    const lijst = film && vlak.querySelector<HTMLElement>('.lijst');
    let beeld: HTMLVideoElement | HTMLImageElement | null = null;
    if (film && lijst) {
      const klaar = () => beeld?.classList.add('klaar');
      if (film.soort.startsWith('video/')) {
        const v = document.createElement('video');
        v.muted = v.loop = v.playsInline = true;
        v.disablePictureInPicture = true;
        v.addEventListener('playing', klaar, { once: true });
        beeld = v;
      } else {
        beeld = el('img', { alt: '', draggable: 'false' });
        beeld.addEventListener('load', klaar, { once: true });
      }
      beeld.className = 'film';
      beeld.setAttribute('aria-hidden', 'true');
      beeld.src = `${film.url}#${++teller}`; // elke keer een ander adres, zodat een tekening vooraan begint
      lijst.append(beeld);
      if (beeld instanceof HTMLVideoElement) beeld.play().catch(() => undefined); // lukt het niet, dan blijft het plaatje staan
    }
    const kijker = new IntersectionObserver((r) => { if (r.some((x) => !x.isIntersecting)) stop?.(); });
    kijker.observe(vlak);
    stop = stopNu = () => {
      stop = stopNu = null;
      kijker.disconnect();
      vlak.classList.remove('leeft');
      const weg = beeld;
      window.setTimeout(() => { if (weg instanceof HTMLVideoElement) { weg.pause(); weg.removeAttribute('src'); weg.load(); } weg?.remove(); }, 300);
    };
  };
  vlak.addEventListener('pointerenter', start);
  vlak.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') stop?.(); });
  vlak.addEventListener('focusin', (e) => { if (e.target instanceof Element && e.target.matches(':focus-visible')) start(); });
  vlak.addEventListener('focusout', () => { if (!vlak.matches(':hover')) stop?.(); });
}

/** Ergens anders aanraken of de app verlaten stopt de beweging. */
export function volgBeweging(): void {
  document.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && !(e.target instanceof Element && e.target.closest('.leeft'))) stopNu?.(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopNu?.(); });
}
