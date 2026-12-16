# 0008 Configuratie in de bundel (PoC), als bestanden geladen (versie 1)

Status: voorgesteld
Datum: 2026-12-16

## Besluit

**In de PoC zit de configuratie van de app in de bundel.** De bestanden in `app/configuratie/` (catalogus, metashapes, sjablonen, zinnen, keuzelijsten) en de waardelijsten in `waardelijsten/` worden bij het bouwen als tekst in de JavaScript-bundel opgenomen, met Vite `?raw` en `import.meta.glob`. Wie de configuratie wil vervangen, bouwt de app opnieuw. De bestanden blijven Turtle en blijven de enige bron: niets van de configuratie staat in TypeScript.

**Vanaf versie 1 laadt de app de configuratie als bestanden.** De bouw zet de bestanden ongewijzigd naast de bundel, de app leest ze bij het starten van zijn eigen herkomst, en de service worker (PSA 6) bewaart ze voor gebruik zonder internet. Wie een bestand vervangt waar de app staat, verandert de configuratie zonder nieuwe release. Zo geldt PSA 5 ("die bestanden kunnen zonder nieuwe release vervangen worden") vanaf versie 1. De PSA-tekst wordt daarop aangepast in een voorstel-PR (DM-043).

Regels die de overstap klein houden, nu al:

1. **Eén plek per bestand.** Alleen de module die een configuratiebestand leest, importeert het. Nu zijn dat `diensten/catalogus.ts`, `diensten/meldingen.ts`, `diensten/sjablonen.ts`, `kern/sjablonen.ts`, `diensten/zinnen.ts` en `diensten/keuzelijsten.ts`. Nieuwe code vraagt de configuratie aan die modules en importeert geen `?raw` uit `app/configuratie/`.
2. **De tekst gaat erin, de lezing blijft.** Die modules lezen de tekst pas bij het eerste gebruik (`??=`) en hebben een lees-functie die de tekst als argument neemt (`leesCatalogus(tekst)`, `leesSjablonen(tekst)`). In versie 1 komt alleen de herkomst van de tekst uit een geladen bestand in plaats van uit de import.
3. **De toets blijft gelijk.** `python tools/configuratie.py` toetst de bestanden in `app/configuratie/`, en de tests van de app lezen dezelfde bestanden. Dat verandert niet als de app ze in versie 1 anders laadt.

Hoe versie 1 laadt (één functie die alle bestanden ophaalt voordat de app opent, wat de app doet als een bestand ontbreekt of niet te lezen is, en hoe de service worker een vervangen bestand ophaalt), wordt een werkpakket voor versie 1, met een eigen ADR.

## Afweging

| Optie | Voor | Tegen |
| --- | --- | --- |
| PoC in de bundel, vanaf versie 1 als bestanden (gekozen) | Diensten blijven synchroon; geen laadtoestand of foutpad voor een ontbrekend bestand in de PoC; eind-tot-eindtests bundelen de diensten in één bestand en hebben niets extra's te serveren; de PoC wordt niet uitgerold zonder ontwikkelaar, dus vervangen zonder release levert nog niets op | Tot versie 1 vraagt een andere configuratie een nieuwe bouw; PSA 5 moet zeggen dat dit pas vanaf versie 1 geldt |
| Nu al als bestanden laden | Doet meteen wat PSA 5 zegt | Elke dienst die configuratie leest, wordt asynchroon of moet wachten op een laadstap; een foutpad voor een ontbrekend of kapot bestand; zonder service worker (pas versie 1, PSA 6) werkt het na herstart toch niet offline; meer werk in de PoC zonder gebruiker die het nodig heeft |
| Altijd in de bundel, en PSA 5 aanpassen | Eenvoudigst | Verliest het principe "regels zijn data" (PSA 3) als eigenschap voor de gebruiker: een organisatie kan dan geen eigen catalogus, NORA-indeling of zinnen gebruiken zonder de app te bouwen |
| De gebruiker laadt een eigen configuratie in (bestandskiezer, bewaard in IndexedDB) | Vervangen kan zonder iets op de server te veranderen | Twee gebruikers maken met dezelfde invoer een ander pakket zonder het te zien; vraagt beheer van versies van de configuratie; geen vraag naar in de PoC. Kan later naast versie 1 |

**Netwerk.** Een bestand van de eigen herkomst laden is geen verzoek buiten de app: de eind-tot-eindtests (`e2e/start.spec.ts`, PSA N1) staan dat al toe. N1 is dus geen reden om in de PoC te bundelen, en ook geen bezwaar tegen laden in versie 1.

**Verschil met hogere bronnen.** PSA 5 zegt zonder voorbehoud dat de configuratie als bestanden wordt geladen en zonder release te vervangen is. Dat klopt niet voor de PoC. Dit ADR lost dat niet zelf op: het voorstel-PR voor PSA 5 doet dat, en de producteigenaar beslist. ADR 0004 noemt "vervangbaar zonder release (PSA 5)" als voordeel van Turtle; dat blijft waar vanaf versie 1 (zie de aantekening daar).

## Toetsing

Gedaan op 2026-12-16 op `main` (b915c6f).

| Wat | Hoe | Uitkomst |
| --- | --- | --- |
| De configuratie zit in de bundel | De diensten gebundeld met de Vite-configuratie van de app (zoals `e2e/bundel.ts`, ingang `e2e/browser/testrunner.ts`) en de bundel doorzocht op een tekst uit elk bestand | "Soorten controle", "Metashapes DataModeller", "Consistentiecontrole (sh:select)", "Teruggelezen zin van een kwaliteitseis", "Massa" (keuzelijsten) en de waardelijst `stroomtype` staan erin |
| Er wordt geen configuratiebestand geladen | `npx vite build`: inhoud van `dist/` | Alleen `index.html` en `assets/` (JS, CSS); geen `.ttl` |
| Eén plek per bestand | `grep -rn "?raw" app/src` | Zes modules, die van regel 1; elk bestand wordt alleen geïmporteerd door de module die het leest (`sjablonen.ttl` door `kern/sjablonen.ts` en `diensten/sjablonen.ts`) |
| Lezen bij eerste gebruik, tekst als argument | De zes modules gelezen | `??=` in `zinnen.ts`, `keuzelijsten.ts`, `sjablonen.ts` (diensten), `meldingen.ts`; `leesCatalogus(tekst = ...)` en `leesSjablonen(tekst = ...)` |
| Laden van de eigen herkomst mag | `e2e/start.spec.ts`, `e2e/testrunner.spec.ts` | Tellen alleen verzoeken buiten `baseURL` als fout |
| Referentie | `python tools/conformiteit.py voorbeelden/diertransport/tests/manifest.ttl`; `python tools/configuratie.py` | 9 van 9; alles zoals verwacht (voorbeeld en configuratie ongewijzigd) |
