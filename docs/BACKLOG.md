# Backlog DataModeller

Beheer: procesmanager · Stand: 16 december 2026 · Doel: PoC (PSA hoofdstuk 1)

## Wacht op besluit

| Nr | Vraag | Aan |
| --- | --- | --- |
| DM-004 | De app-configuratie gebruikt zes `dm:`-termen, terwijl CLAUDE.md en Vocabulaire 6 `dm:` alleen in het werkbestand toestaan. Akkoord, of eerst een ADR? (PR [#12](https://github.com/RenVit318/DataModeller/pull/12), label `review-rens`) | Rens |
| DM-011 | API-afspraak in `docs/API.md` akkoord? (PR [#16](https://github.com/RenVit318/DataModeller/pull/16), label `review-rens`). DM-022 en DM-023 bouwen erop | Rens |
| DM-010 | Inhoudelijke bespreking van de GUI-schets met Rens en architect; de schets is gemerged met "we reviewen later" (PR [#10](https://github.com/RenVit318/DataModeller/pull/10)) | Rens, architect |
| DM-025 | NORA-export handmatig ophalen: NORA Online weert geautomatiseerde verzoeken (O1, PR [#8](https://github.com/RenVit318/DataModeller/pull/8)) | Rens |

## PoC

| Nr | Werkpakket | Rol | Prio | Na | Klaar als | Status |
| --- | --- | --- | --- | --- | --- | --- |
| DM-004 | App-configuratie: catalogus van soorten controle (PoC-soorten), metashapes voor de consistentiecheck van PSA 4.2, en de sjabloonnotatie voor de generator | Architect | 2 | | Metashapes geven op het voorbeeld geen meldingen en op een bewust fout voorbeeld de juiste meldingen | In review (PR [#12](https://github.com/RenVit318/DataModeller/pull/12)) |
| DM-006 | Generator: van de specificatie in de app naar de pakketmap (PSA 5.1), plus het werkbestand | Kernontwikkelaar | 2 | DM-004, DM-005 | Het voorbeeld, ingevoerd als specificatie, levert bestanden die isomorf zijn met `voorbeelden/diertransport/`; geen `dm:` in het pakket | Open |
| DM-007 | Afhankelijkheden: `sh:condition`, `sh:order` en `dct:requires` afleiden; kringloopdetectie | Kernontwikkelaar | 2 | DM-005 | Voor het voorbeeld dezelfde condities en `dct:requires` als in `shapes.ttl`; een kringloop blokkeert de export | Open |
| DM-008 | Testrunner in de app: manifest lezen, regels uitvoeren, valideren, vergelijken; niet vastgesteld via `dct:requires` | Kernontwikkelaar | 2 | DM-001, DM-007 | Alle testgevallen van het voorbeeld slagen in de app | Open |
| DM-009 | Opslag in IndexedDB met `navigator.storage.persist()`, export en import van de pakketmap en het werkbestand | Kernontwikkelaar | 3 | DM-006 | Export en daarna import geeft isomorfe grafen (toetsing B2) | Open |
| DM-010 | GUI-schets voor PSA hoofdstuk 8: navigatie en de hoofdschermen, inclusief stromen | Ontwerper | 2 | | Voorstel-PR besproken met Rens en architect | Deels: voorstel gemerged (PR [#10](https://github.com/RenVit318/DataModeller/pull/10)), bespreking volgt |
| DM-011 | API-afspraak tussen kern en presentatielaag | Architect | 2 | DM-010 | Lijst functies met invoer en uitvoer in `docs/`, akkoord van kernontwikkelaar en ontwerper | In review (PR [#16](https://github.com/RenVit318/DataModeller/pull/16)) |
| DM-012 | Formulieren voor GDO, dataproduct, stromen, verzamelingen, attributen, eisen, afleidingsregels en testgevallen | Ontwerper | 3 | DM-022, DM-023 | Het voorbeeld Diertransport is volledig via de UI in te voeren | Open |
| DM-013 | Zinssjablonen voor teruglezen van definities, eisen en meldingen | Ontwerper | 3 | DM-022 | Elke eis en melding in het voorbeeld heeft een zin; review door architect | Open |
| DM-014 | Controle-overzicht, tabel van stromen en attributen, lijsten van afhankelijkheden en testuitkomsten | Ontwerper | 3 | DM-008, DM-022 | Toont de uitkomsten van het voorbeeld, met tabel en tekstsamenvatting | Open |
| DM-015 | Testgevallen per PoC-soort controle (formaat, lengte, bereik, consistentie, referentie, externe beoordeling) met randgevallen | Tester | 2 | DM-004 | Manifest uitgebreid; `tools/conformiteit.py` slaagt | Open |
| DM-017 | Meting N4 en N1 | Tester | 4 | DM-014 | Gemeten tijden bij de omvang uit N4 en een leeg netwerklog | Open |
| DM-022 | Dienstenlaag lezen: `app/src/lib/diensten/typen.ts` volgens `docs/API.md`; een pakket (met of zonder werkbestand) inlezen in die typen, met herkenning van de soort controle (ADR app-configuratie) en de afgeleide gegevens: rol, kanaal en gebruikte attributen (`tools/input-output.rq`) | Kernontwikkelaar | 2 | DM-004, DM-005, DM-011 | Het voorbeeld Diertransport ingelezen geeft per attribuut dezelfde rol en gebruikte attributen als `tools/input-output.rq`, en per eis de juiste soort controle; typen compileren strikt; tests per functie | Open |
| DM-023 | Dienstenlaag wijzigen: de functies die maken, wijzigen en verwijderen, `bekijk*`, de metashapes in de app, `opWijziging` en de meldingen (`docs/API.md` 3.1–3.10) | Kernontwikkelaar | 2 | DM-004, DM-007, DM-022 | Het voorbeeld Diertransport is vanaf leeg via de dienstfuncties op te bouwen en geeft een graaf isomorf met het ingelezen voorbeeld; de metashapes in de app geven op het bewust fout voorbeeld dezelfde meldingen als `tools/configuratie.py` | Open |
| DM-024 | Formulegrammatica aanscherpen (vragen uit DM-005, PR [#14](https://github.com/RenVit318/DataModeller/pull/14)): aantal argumenten per functie (nu `log` één of twee, de rest één), decimale punt (nu geweigerd met melding) en typecontrole (nu geen: `a + 1` als voorwaarde is toegestaan) | Architect | 3 | | Voorstel-PR voor Vocabulaire 4.1 aan Rens, of notitie dat de grammatica blijft zoals hij is | Open |
| DM-025 | NORA-IRI's en aantal kwaliteitsattributen vaststellen (rest van O1) en het voorbeeld laten aansluiten op B25 (`dqv:inDimension` naar een kwaliteitsattribuut, niet naar een hoofddimensie); meetperiode en basis-IRI van Aquo-begrippen (rest van O7) | Architect | 3 | | Voorstel-PR aan Rens; `tools/conformiteit.py` slaagt | Wacht op NORA-export |
| DM-020 | Beoordelen of PSA hoofdstuk 6 de eigen `sh:sparql`-validatie met `math:` moet noemen (antwoord O2 uit DM-001, ADR 0001) | Architect | 2 | | Voorstel-PR aan Rens, of korte notitie in ADR 0001 dat de PSA niet hoeft te veranderen | Open |
| DM-021 | PR-poort minder streng: geen rode check voor review, status `akkoord` op wachten, `app` verplicht, ruimere grenzen | Architect | 1 | | Review-PR's geven geen mislukte check meer; unittests groen; ruleset opnieuw ingelezen | Open |

## Na de PoC

- Uniciteits- en verwijzingscontrole
- Dimensieanalyse met QUDT
- PROV-wijzigingshistorie
- Dekkingsmatrix
- PWA met service worker
- Zoeken en filteren
- Backlog naar GitHub Issues, als threads daar betrouwbaar mee kunnen werken

## Klaar

| Nr | Werkpakket | Getoetst |
| --- | --- | --- |
| DM-005 | Formuleparser volgens de grammatica, met vertaling naar SPARQL en lijst van gebruikte variabelen | PR [#14](https://github.com/RenVit318/DataModeller/pull/14): 72 tests in `formule.test.ts` per grammaticaregel en per regel van de vertaaltabel, decimale komma en puntkomma samen in `log(8; 2,5)`; vertalingen van het voorbeeld gelijk aan BIND en FILTER in `shapes.ttl`; semantiek nagerekend in Comunica met `math:`; conformiteit 9 van 9. Drie vragen over de grammatica gaan naar DM-024 |
| DM-016 | NORA-IRI's en aantallen (O1), QUDT-valuta (O5), Aquo in RDF (O7), keuze over DPROD (O3) | PR [#8](https://github.com/RenVit318/DataModeller/pull/8) (voorstel B30–B33) gemerged met `akkoord-rens`; O3 en O5 gesloten, O7 grotendeels. Rest van O1 en O7 gaat naar DM-025 |
| DM-003 | App-opzet in `app/`: Vite, Svelte, TypeScript strikt, lint, unittests, integratietest op het voorbeeld, in CI | PR [#9](https://github.com/RenVit318/DataModeller/pull/9): lint, svelte-check, 28 Vitest-tests (waaronder Diertransport 9 van 9 en mutatie), bouw en Playwright-test na schone `npm ci`; CI-workflow `app`; ADR 0003 bouwgereedschap en testframework. Open: check `app` nog verplicht maken in de ruleset; browsertest van de kern komt in DM-008 |
| DM-019 | `requirements.txt` vastzetten op exacte versies voor de referentie-engine | PR [#7](https://github.com/RenVit318/DataModeller/pull/7): schone installatie, `pip check`, conformiteit 9 van 9 lokaal en in CI met Python 3.12. Of Dependabot pip bijhoudt, blijkt bij de eerste maandrun |
| DM-001 | Eerste technische test: N3.js, Comunica (met `math:`) en shacl-engine voeren het voorbeeld Diertransport uit | PR [#3](https://github.com/RenVit318/DataModeller/pull/3): 9 van 9 testgevallen gelijk aan `tools/conformiteit.py` in Node (`npm run test:node`) en headless Chromium (`npm run test:browser`); mutatietest zonder `sh:condition` geeft dezelfde extra waarschuwing als pySHACL; rapport en antwoord op O2 in `docs/adr/0001-eerste-technische-test.md`. Browsertest in CI volgt in DM-003 |
| DM-018 | GitHub-regels: ruleset op `main`, verplichte checks, PR-poort, PR-sjabloon | PR [#4](https://github.com/RenVit318/DataModeller/pull/4), ADR 0002. Ruleset "main beschermen" actief (API: `enforcement: active`, verplicht `referentie-engine` en `pr-poort`, alleen squash); auto-merge aan. `pr-poort` groen op routine-PR #2 (run [49770288561](https://github.com/RenVit318/DataModeller/actions/runs/49770288561)) en rood met reden "Wijzigt CI" op Dependabot-PR #5 (run [49770286841](https://github.com/RenVit318/DataModeller/actions/runs/49770286841)); 17 unittests van de poort slagen |
| DM-002 | Controleer de GitHub Action voor de referentie-engine | Run [49763530883](https://github.com/RenVit318/DataModeller/actions/runs/49763530883) op `main` (fae523d) groen: 9 van 9 testgevallen, geen `dm:`-termen in pakketten; mutatietests lokaal: zonder `sh:condition` en met een `dm:`-term in `pakket.ttl` faalt de workflowstap |
| — | Referentievoorbeeld Diertransport en `tools/conformiteit.py` (opgezet bij de start) | 9 van 9 testgevallen zoals verwacht in pySHACL; mutatietest: zonder `sh:condition` verschijnt de gewichtsmelding bij 600 dieren wel |
