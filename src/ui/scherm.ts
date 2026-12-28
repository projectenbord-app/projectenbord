/**
 * Houdt het scherm aan zolang het bord in beeld is. De browser laat de vergrendeling los zodra je naar een
 * andere app gaat, dus bij terugkomen vragen we haar opnieuw aan. Sommige telefoons eisen eerst een tik.
 */
export function houdSchermAan(): void {
  if (!('wakeLock' in navigator)) return;
  let slot: WakeLockSentinel | null = null;
  let bezig = false;
  const vraag = async () => {
    if (bezig || document.visibilityState !== 'visible' || (slot && !slot.released)) return;
    bezig = true;
    try { slot = await navigator.wakeLock.request('screen'); } catch { /* geweigerd, bijvoorbeeld in energiebesparing */ }
    bezig = false;
  };
  document.addEventListener('visibilitychange', () => void vraag());
  document.addEventListener('click', () => void vraag());
  void vraag();
}
