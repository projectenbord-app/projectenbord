/**
 * Houdt de app zelf actueel. De service worker haalt een nieuwe versie op de achtergrond op; daarna herladen we
 * zodra dat niets kan wissen wat je aan het doen bent.
 */
const CONTROLE = 15 * 60_000;
const OPNIEUW = 3_000;

export function houdBij(magHerladen: () => boolean): void {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // Bij het allereerste bezoek neemt de service worker het ook over, maar dan is er niets nieuws.
  let hadVersie = sw.controller !== null;
  let klok: number | undefined;
  const probeer = () => {
    if (!magHerladen()) return;
    clearInterval(klok);
    location.reload();
  };
  sw.addEventListener('controllerchange', () => {
    if (!hadVersie) { hadVersie = true; return; }
    if (klok !== undefined) return;
    klok = window.setInterval(probeer, OPNIEUW);
    probeer();
  });
  sw.register('./sw.js', { updateViaCache: 'none' }).then((r) => {
    let laatst = Date.now();
    const kijk = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - laatst < 60_000) return;
      laatst = Date.now();
      r.update().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', kijk);
    window.addEventListener('online', kijk);
    window.setInterval(kijk, CONTROLE);
  }).catch(() => undefined); // zonder werkt het bord ook, alleen niet offline
}
