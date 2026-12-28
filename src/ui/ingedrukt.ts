const DUUR = 3000;
/** Zoveel mag een vinger tijdens het vasthouden verschuiven. */
const SPELING = 20;

/** Roept `klaar` aan als je het element 3 seconden ingedrukt houdt, met vinger, muis of Enter. */
export function bijIngedrukt(el: HTMLElement, klaar: () => void): void {
  let klok = 0;
  let x = 0, y = 0;
  const stop = () => { clearTimeout(klok); klok = 0; };
  const begin = () => {
    stop();
    klok = window.setTimeout(() => { klok = 0; navigator.vibrate?.(30); klaar(); }, DUUR);
  };
  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) { stop(); return; }
    x = e.clientX; y = e.clientY;
    begin();
  });
  el.addEventListener('pointermove', (e) => { if (klok && Math.hypot(e.clientX - x, e.clientY - y) > SPELING) stop(); });
  for (const s of ['pointerup', 'pointercancel', 'pointerleave', 'keyup', 'blur']) el.addEventListener(s, stop);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) begin(); });
  document.addEventListener('visibilitychange', stop);
}
