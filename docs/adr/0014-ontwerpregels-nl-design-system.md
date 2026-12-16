# 0014 Ontwerpregels uit NL Design System, lokaal gebundeld

Status: voorgesteld
Datum: 2026-12-16

## Besluit

**De app neemt zijn ontwerpregels (kleur, letter, afstand, randen, focus) over van NL Design System, thema "Start", en bundelt die zelf.** Het bestand `app/src/lib/schermen/ontwerp/nlds-start.css` bevat alleen de basistokens (`--basis-*`) uit het npm-pakket `@nl-design-system-unstable/start-design-tokens` versie 10.0.0, met de licentie (EUPL-1.2) ernaast. Er komt geen npm-afhankelijkheid en geen verzoek buiten de app (PSA 6, N1).

**`basis.css` is de enige plek waar de app kiest welk token waar komt.** Het definieert een kleine laag `--app-*` (vlak, tekst, accent, oordelen, rand, hoek, ruimte) op de basistokens, en de stijl van knoppen, velden, tabellen, panelen en koppen. De schermen gebruiken die namen of een `--basis-*`-token, nooit een eigen kleur. Een test (`ontwerp/ontwerp.test.ts`) bewaakt dat, rekent het contrast uit van elke combinatie van tekst en vlak die de schermen gebruiken, en controleert dat er geen `url()`, `@font-face` of extern adres in de stijl staat.

Keuzes binnen het thema:

1. **Lettertype van het systeem.** Het thema "Start" noemt IBM Plex Sans. De app gebruikt `system-ui` en de gewone systeemletters, omdat een lettertype meesturen een extra bestand en een licentie in de bundel betekent zonder dat het iets aan de bruikbaarheid toevoegt. IBM Plex (SIL OFL) lokaal bundelen kan later zonder iets anders te veranderen.
2. **Knoppen.** Eén hoofdknop per formulier (`.hoofd`, gevuld in de accentkleur), de rest secundair (rand en tekst in accentkleur), en `.stil` voor acties naast de hoofdroute (sluiten, de telling van meldingen). Knoppen en velden zijn minstens 40 pixels hoog.
3. **Focus.** De focusstijl van NL Design System: een gestippelde lijn van 2 pixels in bijna-zwart, met geel erachter; bij links een gele achtergrond.
4. **Oordelen.** Blokkade, waarschuwing en informatie gebruiken de kleurensets negative, warning en info van het thema. Woord en pictogram blijven (PSA 8.9: niet alleen kleur).

**Bijwerken.** Een nieuwe versie van het thema overnemen gaat zo: `npm pack @nl-design-system-unstable/start-design-tokens@<versie>`, uit `dist/theme.css` de regels met `--basis-` onder `:root` zetten, kop en licentie bijwerken, de app-tests draaien. Wil een organisatie haar eigen thema, dan vervangt ze `nlds-start.css` door haar eigen basistokens van NL Design System; `basis.css` en de schermen blijven gelijk.

## Afweging

| Optie | Voor | Tegen |
| --- | --- | --- |
| NL Design System, thema "Start", basistokens lokaal gebundeld (gekozen) | Gangbare taal voor overheidsapps; tokens zijn al op contrast en toegankelijkheid gekozen; een organisatie kan haar eigen NL Design System-thema eroverheen leggen; geen afhankelijkheid, geen netwerk | Het pakket heet nog "unstable" en de tokennamen kunnen veranderen; bijwerken is handwerk (zie boven); een deel van de 615 tokens gebruikt de app niet (36 kB onverkleind) |
| Het npm-pakket als afhankelijkheid en `theme.css` importeren | Bijwerken met één versienummer | `theme.css` is 229 kB, vooral tokens van componenten van andere organisaties die de app niet gebruikt; meer in `package.json` en de bouw |
| Componenten van NL Design System (CSS of web components) | Knoppen en velden kant-en-klaar | Veel pakketten, elk met eigen klassen; de schermen moeten anders opgebouwd worden; de PoC heeft maar een handvol soorten bediening |
| Het thema van een bestaande organisatie (zoals Rijkshuisstijl of een gemeente) | Herkenbaar | De app zou eruitzien als een product van die organisatie zonder het te zijn; lettertypen als de Rijksoverheid Sans mogen alleen door die organisatie gebruikt worden |
| Een eigen set ontwerpregels | Volledige vrijheid | Zelf kleuren op contrast kiezen en onderhouden; geen aansluiting bij wat overheidsorganisaties al gebruiken |

## Toetsing

- `ontwerp/ontwerp.test.ts`: 26 combinaties van tekst en vlak minstens 4,5:1, vier randen (velden, knoppen, focus) minstens 3:1, focuslijn aanwezig, geen eigen kleuren in de schermen, geen externe bronnen.
- De eind-tot-eindtests blijven groen, ook `start.spec.ts` (geen verzoeken buiten de app) en de toets op 320 pixels breed (`controle.spec.ts`).
- Schermafdrukken voor en na van alle schermen staan in de pull request van DM-051.
