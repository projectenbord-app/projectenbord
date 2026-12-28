import { gelijk, kopie, leesData, legeData, schrijfData, voegSamen, type Conflict, type Data, type Kant } from './data';
import { DATA_REPO, GithubFout, vraag, type Haal } from './github';

export interface Server { sha: string | null; etag: string | null; data: Data }
/** Nog niet opgeslagen wijzigingen, met de stand waarop ze zijn gebaseerd. */
export interface Wachtend { basis: Data; onze: Data }
export interface Staat { server: Server | null; wachtend: Wachtend | null }

/** Geeft per conflict een kant, of null om later te beslissen. */
export type VraagConflicten = (c: Conflict[], hunne: Data, onze: Data) => Promise<Record<string, Kant> | null>;

const PAD = `/contents/projects.json`;
const naarBase64 = (t: string) => {
  let s = '';
  for (const b of new TextEncoder().encode(t)) s += String.fromCharCode(b);
  return btoa(s);
};
const vanBase64 = (t: string) => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

const onleesbaar = () => new GithubFout('data', 'projects.json is onleesbaar of van een nieuwere versie. Het bord overschrijft het bestand niet. Herstel het op GitHub.');

/** Controleert of een schrijftoken bij de dataopslag kan. Schrijven zelf blijkt pas bij opslaan. */
export async function controleerDataRepo(token: string, eigenaar: string, haal: Haal = (...a) => fetch(...a)): Promise<void> {
  const r = await vraag(haal, token, `/repos/${encodeURIComponent(eigenaar)}/${DATA_REPO}`, { wat: 'schrijftoken' });
  if (!r.ok) throw geenToegang();
}
const geenToegang = () => new GithubFout('rechten', `Het schrijftoken kan niet bij ${DATA_REPO}. Controleer of die repository bestaat en of het token daar Contents: read and write heeft.`);

export class Dataopslag {
  private rij: Promise<unknown> = Promise.resolve();

  constructor(
    public staat: Staat,
    private readonly o: {
      eigenaar: () => string | null;
      schrijftoken: () => string | null;
      leestoken: () => string | null;
      gewijzigd: (s: Staat) => void;
      conflict: VraagConflicten;
      haal?: Haal;
    },
  ) {}

  get data(): Data { return this.staat.wachtend?.onze ?? this.staat.server?.data ?? legeData(); }

  private zet(s: Partial<Staat>): void {
    this.staat = { ...this.staat, ...s };
    this.o.gewijzigd(this.staat);
  }

  private pad(): string {
    const e = this.o.eigenaar();
    if (!e) throw new GithubFout('overig', 'Haal eerst je projecten op met het leestoken.');
    return `/repos/${encodeURIComponent(e)}/${DATA_REPO}${PAD}`;
  }
  private readonly haal: Haal = (...a) => (this.o.haal ?? fetch)(...a);

  /** Verversen en opslaan lopen altijd na elkaar, zodat een laat antwoord niets terugzet. */
  private naElkaar(taak: () => Promise<void>): Promise<void> {
    const deze = this.rij.then(taak);
    this.rij = deze.catch(() => undefined);
    return deze;
  }

  ververs(): Promise<void> { return this.naElkaar(() => this.haalOp()); }

  private async haalOp(): Promise<void> {
    const schrijf = this.o.schrijftoken();
    const token = schrijf ?? this.o.leestoken();
    if (!token) return;
    const oud = this.staat.server;
    const r = await vraag(this.haal, token, this.pad(), { etag: oud?.etag, wat: schrijf ? 'schrijftoken' : 'leestoken' });
    if (r.status === 304) return;
    if (r.status === 404 || r.status === 403) {
      // Zonder schrijftoken is de dataopslag niet verplicht. Eerder gelezen gegevens blijven dan staan.
      if (!schrijf) return;
      await controleerDataRepo(schrijf, this.o.eigenaar()!, this.haal);
      if (r.status === 403) throw geenToegang();
      this.zet({ server: { sha: null, etag: null, data: legeData() } });
      return;
    }
    if (!r.ok) throw new GithubFout('overig', `GitHub gaf een fout (code ${r.status}). Probeer het later opnieuw.`);
    const j = (await r.json()) as { sha?: unknown; content?: unknown; encoding?: unknown };
    if (typeof j.sha !== 'string' || typeof j.content !== 'string' || j.encoding !== 'base64') throw onleesbaar();
    let data: Data | null = null;
    try { data = leesData(vanBase64(j.content)); } catch { /* onleesbaar */ }
    if (!data) throw onleesbaar();
    this.zet({ server: { sha: j.sha, etag: r.headers.get('etag'), data } });
  }

  /** Past een wijziging meteen toe op dit apparaat en stuurt haar daarna naar GitHub. */
  async wijzig(mutatie: (d: Data) => void): Promise<void> {
    const onze = kopie(this.data);
    mutatie(onze);
    this.zet({ wachtend: { basis: this.staat.wachtend?.basis ?? this.staat.server?.data ?? legeData(), onze } });
    await this.verstuur();
  }

  /** Stuurt wachtende wijzigingen, als die er zijn. */
  verstuur(): Promise<void> { return this.naElkaar(() => this.stuur()); }

  private async stuur(): Promise<void> {
    if (!this.staat.wachtend) return;
    if (!this.staat.server) await this.haalOp();
    for (let poging = 0; poging < 6; poging++) {
      const w: Wachtend | null = this.staat.wachtend;
      const server: Server | null = this.staat.server;
      if (!w) return;
      const token = this.o.schrijftoken();
      if (!token || !server) throw new GithubFout('token', 'Voor opslaan is een schrijftoken nodig. Voer het in bij Instellingen.');

      if (!gelijk(w.basis, server.data)) {
        let r = voegSamen(w.basis, w.onze, server.data);
        if (r.conflicten.length) {
          const antwoorden = await this.o.conflict(r.conflicten, server.data, w.onze);
          if (!antwoorden) throw new GithubFout('conflict', 'Je wijziging is nog niet opgeslagen: een ander apparaat wijzigde hetzelfde. Beide versies blijven bewaard. Kies Vernieuwen om te beslissen.');
          if (this.staat.wachtend !== w || this.staat.server !== server) continue;
          r = voegSamen(w.basis, w.onze, server.data, antwoorden);
        }
        this.zet({ wachtend: { basis: server.data, onze: r.data } });
        continue;
      }
      if (gelijk(w.onze, server.data)) { this.zet({ wachtend: null }); return; }

      const r = await vraag(this.haal, token, this.pad(), {
        wat: 'schrijftoken', methode: 'PUT',
        inhoud: { message: 'Projectenbord bijgewerkt', content: naarBase64(schrijfData(w.onze)), ...(server.sha ? { sha: server.sha } : {}) },
      });
      if (r.status === 409 || r.status === 422) { // iemand was eerder: nieuwste stand ophalen en samenvoegen
        this.zet({ server: { ...server, etag: null } });
        await this.haalOp();
        continue;
      }
      if (r.status === 403 || r.status === 404) throw geenToegang();
      if (!r.ok) throw new GithubFout('overig', `Opslaan is niet gelukt (code ${r.status}). Je wijziging staat nog op dit apparaat.`);
      const j = (await r.json()) as { content?: { sha?: unknown } };
      const sha = j.content?.sha;
      if (typeof sha !== 'string') throw new GithubFout('overig', 'GitHub gaf een onverwacht antwoord.');
      // Kwam er tijdens het versturen een wijziging bij, dan blijft die wachten op de volgende ronde.
      const nu = this.staat.wachtend;
      this.zet({ server: { sha, etag: null, data: w.onze }, wachtend: nu && nu !== w ? { basis: w.onze, onze: nu.onze } : null });
    }
    if (this.staat.wachtend) throw new GithubFout('conflict', 'Opslaan lukt nu niet, omdat een ander apparaat steeds wijzigt. Je wijziging staat nog op dit apparaat.');
  }
}
