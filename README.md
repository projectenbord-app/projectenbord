# Projectenbord

**[Open het bord](https://projectenbord-app.github.io/projectenbord/)**

Een persoonlijk bord dat de `STATUS.md` van je eigen GitHub-repositories toont. Statische webapp zonder server: de browser praat rechtstreeks met de GitHub API.

## Op je telefoon zetten

Open [het bord](https://projectenbord-app.github.io/projectenbord/) op je telefoon.

- **Android (Chrome):** menu ⋮ → **App installeren** of **Toevoegen aan startscherm**.
- **iPhone (Safari):** **Deel** → **Zet op beginscherm**.

Open daarna het bord via het icoon en voer daar je tokens in. Op een iPhone heeft de app een eigen opslag, dus tokens uit Safari gaan niet mee. Gebruik per apparaat eigen tokens.

**Menu:** de menuknop en de tijd van bijwerken zijn verborgen. Houd de titel 3 seconden ingedrukt om ze te tonen, en nog eens om ze te verbergen. Bij opnieuw openen zijn ze weer verborgen. Overal waar hieronder **Vernieuwen**, **Beheren**, **Delen** of **Instellingen** staat, doe je dit eerst.

Zolang het bord open staat, blijft het scherm aan, als je telefoon dat toestaat. Dat kost extra batterij.

Houd op Android het icoon ingedrukt voor **Nieuw idee**. Zonder internet zie je de laatst opgehaalde gegevens; opslaan staat dan uit.

## Een project toevoegen

1. Zet in de hoofdmap van de repository een `STATUS.md` in het formaat hieronder.
2. Voeg aan `CLAUDE.md` toe dat `STATUS.md` na elke sessie wordt bijgewerkt.
3. Open je leestoken op GitHub, voeg de repository toe bij **Repository access** en sla op. Doe dit voor het leestoken van elk apparaat.
4. Kies **Vernieuwen** op het bord.

Een project zonder GitHub voeg je toe via **Beheren → Project toevoegen**.

## Oppakken met Claude

Open de details van een project met de ronde knop. Staat er een volgende stap of iets waarop gewacht wordt, dan open je daar een gewone Claude-chat met de vraag om er een uitgebreide prompt voor Claude Code van te maken. Je verstuurt de vraag zelf en plakt het antwoord in Claude Code; de link onder de knoppen opent dat met het juiste project. De knoppen openen de Claude-app, op je telefoon en op de pc. Heb je die niet, dan staat eronder een link voor de browser. Op de pc kies je de map of repository zelf; de naam staat in de vraag. Nieuwe voorstellen laten schrijven begint ook in een chat, maar gaat over twee repositories. De Claude-app kent er maar één, dus Claude Code opent daarvoor in de browser. De tekst gaat via het adres van de link naar Claude; zet daarom niets vertrouwelijks in `STATUS.md`.

## Voorstel in een envelop

Tik op de details van een project. Ligt er een envelop, dan zie je alleen of het voorstel klein, middel of groot is. Openen laat zien wat het idee is, waarom het past en wat het oplevert. **Verder in Claude** opent een gewone chat, met de vraag om van het voorstel een uitgebreide prompt te schrijven. Die prompt plak je daarna in Claude Code; de link eronder opent dat met het juiste project. Bij **Niets voor mij** komt het idee niet terug.

Er is hooguit één nieuwe envelop per week per project, op maandag. Laat je hem liggen, dan komt er niets bij. Ben je met een voorstel bezig, zet het dan op **Klaar** als het af is. Zijn alle voorstellen op, dan staat er een knop die Claude Code nieuwe laat schrijven.

De voorstellen staan in `voorstellen.json` in `projectenbord-data`. Je ziet ze alleen als bewerken aanstaat. Zonder dat bestand zijn er geen enveloppen.

```json
{
  "versie": 1,
  "projecten": {
    "repo:naam-van-repository": [
      { "id": "eigen-kenmerk", "grootte": "klein", "titel": "…", "idee": "…", "waarom": "…", "oplevert": "…" }
    ]
  }
}
```

## Een bestand openen op je pc

Heeft een project geen online app, dan kan een klik op het bord het bestand op je Windows-pc openen, zoals een Excel-werkmap. Op je telefoon opent de klik gewoon de details.

1. Maak een tekstbestand met per regel een project en een bestand, bijvoorbeeld `repo:kasboek=C:\Mijn map\kasboek.xlsm`. Bewaar het op je pc, niet in deze repository.
2. Start `pc/koppel.ps1 -Lijst <jouw tekstbestand>` in PowerShell. Beheerrechten zijn niet nodig.
3. Zet de tekst die je dan krijgt (`#pc=…`) één keer achter het adres van je bord. De browser vraagt bij de eerste klik of Projectenbord mag worden geopend.

Het bord kent alleen de naam van het project. Waar het bestand staat, weet alleen je pc, en die opent niets anders dan wat in je lijst staat. Weghalen gaat met `pc/koppel.ps1 -Weg`.

## Je bord delen

Kies **Delen** naast **Instellingen**, vink aan wat je wilt laten zien en verstuur de link. Wie hem opent, ziet de titel, namen, kleuren en plaatjes en kan de apps openen, zonder token. Status, volgende stap en waarop je wacht gaan niet mee. Met **Groepen laten zien** staan de projecten ook bij de ontvanger in blokken; de namen van je groepen gaan dan mee.

- Alles zit in de link zelf, achter het hekje. Er wordt niets op een server gezet.
- Plaatjes en beweging komen uit je openbare repositories. De naam daarvan staat dus in de link. Een privéproject deel je alleen als je het zelf aanvinkt. Het plaatje zit dan verkleind in de link zelf, zonder beweging. De link wordt daardoor langer.
- De link is een momentopname en kun je niet intrekken.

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

Wil je deze gegevens, en de kleuren en beelden, ook zien op een apparaat zonder schrijftoken? Geef het leestoken daar dan ook toegang tot `projectenbord-data`.

## Een project een kleur en beeld geven

Zonder instellingen krijgt elk project een vaste kleur en een grote letter. Zelf kiezen doe je in de **privé**repository `projectenbord-data`, nooit in deze publieke repository.

1. Zet het beeld in de map `beelden/`: png, jpg of webp, hoogstens 500 kB. Gebruik in de naam alleen letters, cijfers, `-` en `_`. Goede breedtes zijn 640 px voor een telefoon, 1200 px voor een venster of vullend beeld en 320 px voor een icoon. Controleer dat er geen namen, wachtwoorden of patiëntgegevens op staan.
2. Voeg het project toe aan `vormgeving.json` in de hoofdmap:

```json
{
  "versie": 1,
  "titel": "Mijn showroom",
  "projecten": {
    "repo:voorbeeld": {
      "naam": "Voorbeeld",
      "achtergrond": "#14005f",
      "tekst": "#ffffff",
      "accent": "#28c1e0",
      "beeld": "voorbeeld.webp",
      "vorm": "telefoon",
      "alt": "Startscherm van Voorbeeld",
      "uitleg": "Eén zin over wat iemand eraan heeft."
    }
  }
}
```

`uitleg` is één zin van hoogstens 160 tekens. Die staat alleen op een gedeeld bord, onder de naam. Schrijf er dus niets in wat niet iedereen mag lezen.

3. Kies **Vernieuwen** op het bord. Klopt er iets niet, dan staat dat bij **Instellingen → Vormgeving**.

**Beeld uit het project zelf.** Staat er een `bord.webp` in de hoofdmap van een project, dan gebruikt het bord die in plaats van het beeld hierboven. Na elke push naar dat project kijkt het bord of het beeld nieuw is. Dezelfde eisen gelden: hoogstens 500 kB en geen namen, wachtwoorden of patiëntgegevens. Is het project openbaar, dan is het beeld dat ook. Kleuren, naam en `vorm` komen nog steeds uit `vormgeving.json`; zonder `vorm` volgt die uit de verhouding van het beeld.

**Beweging bij aanwijzen.** Staat er naast `bord.webp` ook een `bord.webm` (filmpje zonder geluid, hoogstens 4 MB) of `bord.svg` (bewegende tekening, hoogstens 100 kB), dan speelt die als je het vlak aanwijst of op je telefoon aanraakt. Laat het eerste beeld gelijk zijn aan `bord.webp`, dan zie je geen sprong. Is een `bord.svg` bij de vorm `icoon` hoger dan breed, dan valt het onderste deel door tot de onderrand van het vlak. Bij `streepjes` loopt er vanzelf een rode scanlijn over. Heeft je apparaat **minder beweging** aan staan, dan blijft alles stil.

- De sleutel is `repo:` met de naam van de repository. Voor een eigen project staat de sleutel (`eigen:…`) in `projects.json`.
- `vorm` is `telefoon`, `venster`, `icoon`, `vullend` of `streepjes`. Bij `streepjes` is geen beeld nodig.
- Alles behalve `versie` mag weg. Kleuren hebben de vorm `#rrggbb`. Is de tekst slecht leesbaar op de achtergrond, dan kiest het bord zelf zwart of wit.
- `accent` kleurt het grote aantal dagen tot de deadline.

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

- **Nu** toont maximaal drie projecten met status `bezig`: dichtstbijzijnde deadline eerst, daarna laatst gewerkt. De eerste is de grootste tegel, de tweede de op één na grootste. Daarna volgen Ook bezig, Status ontbreekt, Pauze, Ideeën en Klaar.
- Tik op een vlak om de live app te openen, of de details als die er niet is. De knop met drie puntjes opent altijd de details.
- Na 30 dagen zonder werk vraagt het bord bij `bezig`: doorgaan, pauzeren of stoppen? Pauzeren en stoppen gaan voor op `STATUS.md`, totdat `laatst_gewerkt` later is dan de dag van je keuze. Doorgaan verbergt de vraag 30 dagen.
- **Groepen** zet bij elkaar wat bij elkaar hoort: elke groep is een blok waarin elk project zijn eigen vlak houdt. De groep met het urgentste project staat bovenaan, projecten zonder groep staan onderaan bij Overig. Elke groep krijgt vanzelf een eigen zachte tint, op alfabetische volgorde van de namen. Met de knop **Normale indeling** of **Groepen** in het menu wissel je; elk apparaat onthoudt zijn eigen keuze. Groepen maak je bij **Beheren**.
- Wijzigen twee apparaten iets verschillends, dan voegt het bord dat samen. Is hetzelfde veld gewijzigd, dan kies jij.

## Publiceren

Elke push naar `main` test, bouwt en publiceert via GitHub Actions. Eenmalig nodig: **Settings → Pages → Source: GitHub Actions**. De build werkt op elk subpad. Een open bord haalt een nieuwe versie op de achtergrond op, maar herlaadt nooit vanzelf: je ziet hem na **Vernieuwen** of als je de app opnieuw opent. Alleen een gedeeld bord herlaadt zelf, zodat de ontvanger alles uit de link ziet. Ook de projecten worden alleen bij het openen en met die knop opgehaald.

## Veiligheid

- De tokens staan alleen in de browseropslag en gaan alleen naar `api.github.com`. Ze staan daar op twee plekken (localStorage en IndexedDB): is de ene leeg, dan herstelt het bord ze vanuit de andere. **Vergeet dit apparaat** wist beide.
- De build heeft een strikte Content Security Policy zonder externe bronnen.
- Sites op hetzelfde adres (zoals alle GitHub Pages-sites van één account) delen browseropslag. Publiceer het bord daarom op een eigen adres.
- Inhoud van `vormgeving.json` en de beelden wordt gecontroleerd voordat het bord die gebruikt. Beelden staan in IndexedDB; **Vergeet dit apparaat** wist ze ook.
- Zet nooit projectnamen, beelden, tokens of persoonlijke gegevens in deze repository.
