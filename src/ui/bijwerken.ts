/**
 * Houdt de app zelf actueel. De service worker haalt een nieuwe versie op de achtergrond op. Een open bord herlaadt
 * nooit vanzelf: de nieuwe versie komt in beeld bij Vernieuwen, of als je de app opnieuw opent. Een gedeeld bord wel:
 * daar valt niets te verliezen, en een oude versie kent misschien niet alles wat in de link staat.
 */
const CONTROLE = 15 * 60_000;

/** Geeft een functie terug die zegt of er een nieuwe versie klaarstaat. `bijNieuw` loopt zodra dat zo is. */
export function houdBij(bijNieuw: () => void): () => boolean {
  if (!('serviceWorker' in navigator)) return () => false;
  const sw = navigator.serviceWorker;
  // Bij het allereerste bezoek neemt de service worker het ook over, maar dan is er niets nieuws.
  let hadVersie = sw.controller !== null;
  let nieuw = false;
  sw.addEventListener('controllerchange', () => {
    if (hadVersie) { nieuw = true; bijNieuw(); }
    hadVersie = true;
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
  return () => nieuw;
}
