# Projectenbord

Een persoonlijk bord dat de `STATUS.md` van je eigen GitHub-repositories toont. Statische webapp zonder server: de browser praat rechtstreeks met de GitHub API.

## Op je telefoon zetten

Open het adres van het bord op je telefoon.

- **Android (Chrome):** menu ⋮ → **App installeren** of **Toevoegen aan startscherm**.
- **iPhone (Safari):** **Deel** → **Zet op beginscherm**.

Open daarna het bord via het icoon en voer daar je tokens in. Op een iPhone heeft de app een eigen opslag, dus tokens uit Safari gaan niet mee. Gebruik per apparaat eigen tokens.

Houd op Android het icoon ingedrukt voor **Nieuw idee**. Zonder internet zie je de laatst opgehaalde gegevens; opslaan staat dan uit.

## Een project toevoegen

1. Zet in de hoofdmap van de repository een `STATUS.md` in het formaat hieronder.
2. Voeg aan `CLAUDE.md` toe dat `STATUS.md` na elke sessie wordt bijgewerkt.
3. Open je leestoken op GitHub, voeg de repository toe bij **Repository access** en sla op. Doe dit voor het leestoken van elk apparaat.
4. Kies **Vernieuwen** op het bord.

Een project zonder GitHub voeg je toe via **Beheren → Project toevoegen**.

## Lokaal starten

Nodig: Node.js 22 of nieuwer.

```
npm install
npm run dev
```

Open `http://localhost:5190`. Met `#voorbeeld` achter het adres zie je verzonnen projecten.

| Commando | Wat |
|---|---|
| `npm test` | tests |
| `npm run build` | typecontrole en productiebuild in `dist/` |
| `npm run preview` | de productiebuild bekijken op `http://localhost:5191` |

## Leestoken aanmaken

1. Open op GitHub **Settings → Developer settings → Personal access tokens → Fine-grained tokens** en kies **Generate new token**.
2. Geef een naam per apparaat, bijvoorbeeld `Projectenbord telefoon`, en kies een vervaldatum.
3. Kies bij **Resource owner** je eigen account.
4. Kies bij **Repository access** voor **Only select repositories** en vink je projecten aan.
5. Zet bij **Permissions → Repository permissions** alleen **Contents** op **Read-only**. **Metadata: Read-only** komt er vanzelf bij.
6. Maak het token aan, kopieer het en plak het in het bord bij **Leestoken**. Deel het verder nergens.

## Bewerken aanzetten (optioneel)

Zonder schrijftoken is het bord alleen-lezen. Voor ideeën, eigen projecten, groepen, verbergen en de keuze na 30 dagen is een tweede token nodig.

1. Zorg dat je een **privé**repository `projectenbord-data` hebt. Het bord maakt daarin zelf `projects.json` aan.
2. Maak op dezelfde manier een fine-grained token, met bij **Only select repositories** alleen `projectenbord-data` en **Contents** op **Read and write**.
3. Vul het in bij **Instellingen → Schrijftoken**.

Wil je deze gegevens ook zien op een apparaat zonder schrijftoken, geef het leestoken daar dan ook toegang tot `projectenbord-data`.

## Tokens beheren

**Vernieuwen:** meldt het bord dat het token is verlopen, open het token dan op GitHub, kies **Regenerate token** en vul het nieuwe in bij **Instellingen**.

**Apparaat kwijt:** verwijder het token van dat apparaat op GitHub. **Vergeet dit apparaat** wist alleen wat in de browser staat.

## STATUS.md

```
---
status: bezig
deadline: 2027-03-05
laatst_gewerkt: 2026-12-28
live_url: https://voorbeeld.nl
---
Laatste resultaat: één zin
Volgende stap: één concrete stap
Wacht op: niets
```

`status` is `bezig`, `pauze`, `idee` of `klaar`. `deadline` en `live_url` zijn optioneel. Klopt het bestand niet, dan toont het bord wat er mis is.

## Hoe het bord kiest

- **Nu** toont maximaal drie projecten met status `bezig`: dichtstbijzijnde deadline eerst, daarna laatst gewerkt.
- Na 30 dagen zonder werk vraagt het bord bij `bezig`: doorgaan, pauzeren of stoppen? Pauzeren en stoppen gaan voor op `STATUS.md`, totdat `laatst_gewerkt` later is dan de dag van je keuze. Doorgaan verbergt de vraag 30 dagen.
- In een groep telt de actiefste status. De tekst komt uit de laatst bewerkte repository met die status.
- Wijzigen twee apparaten iets verschillends, dan voegt het bord dat samen. Is hetzelfde veld gewijzigd, dan kies jij.

## Publiceren

Elke push naar `main` test, bouwt en publiceert via GitHub Actions. Eenmalig nodig: **Settings → Pages → Source: GitHub Actions**. De build werkt op elk subpad. Een nieuwe versie verschijnt de tweede keer dat je het bord opent.

## Veiligheid

- De tokens staan alleen in de browseropslag en gaan alleen naar `api.github.com`.
- De build heeft een strikte Content Security Policy zonder externe bronnen.
- Sites op hetzelfde adres (zoals alle GitHub Pages-sites van één account) delen browseropslag. Publiceer het bord daarom op een eigen adres.
- Zet nooit projectnamen, tokens of persoonlijke gegevens in deze repository.
