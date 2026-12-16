# Backlog DataModeller

Beheer: procesmanager · Stand: 16 december 2026 · Doel: PoC (PSA hoofdstuk 1)

## Wacht op besluit

| Nr | Vraag | Aan |
| --- | --- | --- |
| — | Nog niets | |

## PoC

| Nr | Werkpakket | Rol | Prio | Na | Klaar als | Status |
| --- | --- | --- | --- | --- | --- | --- |
| DM-003 | App-opzet in `app/`: Vite, Svelte, TypeScript strikt, lint, unittests, integratietest op het voorbeeld, in CI | Kernontwikkelaar | 2 | DM-001 | Lege app start lokaal; tests draaien in CI; ADR voor bouwgereedschap en testframework | Open |
| DM-004 | App-configuratie: catalogus van soorten controle (PoC-soorten), metashapes voor de consistentiecheck van PSA 4.2, en de sjabloonnotatie voor de generator | Architect | 2 | | Metashapes geven op het voorbeeld geen meldingen en op een bewust fout voorbeeld de juiste meldingen | Open |
| DM-005 | Formuleparser volgens de grammatica, met vertaling naar SPARQL en lijst van gebruikte variabelen | Kernontwikkelaar | 2 | DM-003 | Tests per grammaticaregel en per regel van de vertaaltabel; decimale komma en puntkomma werken | Open |
| DM-006 | Generator: van de specificatie in de app naar de pakketmap (PSA 5.1), plus het werkbestand | Kernontwikkelaar | 2 | DM-004, DM-005 | Het voorbeeld, ingevoerd als specificatie, levert bestanden die isomorf zijn met `voorbeelden/diertransport/`; geen `dm:` in het pakket | Open |
| DM-007 | Afhankelijkheden: `sh:condition`, `sh:order` en `dct:requires` afleiden; kringloopdetectie | Kernontwikkelaar | 2 | DM-005 | Voor het voorbeeld dezelfde condities en `dct:requires` als in `shapes.ttl`; een kringloop blokkeert de export | Open |
| DM-008 | Testrunner in de app: manifest lezen, regels uitvoeren, valideren, vergelijken; niet vastgesteld via `dct:requires` | Kernontwikkelaar | 2 | DM-001, DM-007 | Alle testgevallen van het voorbeeld slagen in de app | Open |
| DM-009 | Opslag in IndexedDB met `navigator.storage.persist()`, export en import van de pakketmap en het werkbestand | Kernontwikkelaar | 3 | DM-006 | Export en daarna import geeft isomorfe grafen (toetsing B2) | Open |
| DM-010 | GUI-schets voor PSA hoofdstuk 8: navigatie en de hoofdschermen, inclusief stromen | Ontwerper | 2 | | Voorstel-PR besproken met Rens en architect | Open |
| DM-011 | API-afspraak tussen kern en presentatielaag | Architect | 2 | DM-010 | Lijst functies met invoer en uitvoer in `docs/`, akkoord van kernontwikkelaar en ontwerper | Open |
| DM-012 | Formulieren voor GDO, dataproduct, stromen, verzamelingen, attributen, eisen, afleidingsregels en testgevallen | Ontwerper | 3 | DM-011 | Het voorbeeld Diertransport is volledig via de UI in te voeren | Open |
| DM-013 | Zinssjablonen voor teruglezen van definities, eisen en meldingen | Ontwerper | 3 | DM-011 | Elke eis en melding in het voorbeeld heeft een zin; review door architect | Open |
| DM-014 | Controle-overzicht, tabel van stromen en attributen, lijsten van afhankelijkheden en testuitkomsten | Ontwerper | 3 | DM-008, DM-011 | Toont de uitkomsten van het voorbeeld, met tabel en tekstsamenvatting | Open |
| DM-015 | Testgevallen per PoC-soort controle (formaat, lengte, bereik, consistentie, referentie, externe beoordeling) met randgevallen | Tester | 2 | DM-004 | Manifest uitgebreid; `tools/conformiteit.py` slaagt | Open |
| DM-016 | NORA-IRI's en aantallen (O1), QUDT-valuta (O5), Aquo in RDF (O7), keuze over DPROD (O3) | Architect | 3 | | Voorstel-PR aan Rens | Open |
| DM-017 | Meting N4 en N1 | Tester | 4 | DM-014 | Gemeten tijden bij de omvang uit N4 en een leeg netwerklog | Open |
| DM-019 | `requirements.txt` vastzetten op exacte versies voor de referentie-engine (bevinding DM-002, open punt DM-018) | Kernontwikkelaar | 3 | | `conformiteit` draait in CI met vastgezette versies en slaagt; Dependabot houdt ze bij | Open |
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
| DM-001 | Eerste technische test: N3.js, Comunica (met `math:`) en shacl-engine voeren het voorbeeld Diertransport uit | PR [#3](https://github.com/RenVit318/DataModeller/pull/3): 9 van 9 testgevallen gelijk aan `tools/conformiteit.py` in Node (`npm run test:node`) en headless Chromium (`npm run test:browser`); mutatietest zonder `sh:condition` geeft dezelfde extra waarschuwing als pySHACL; rapport en antwoord op O2 in `docs/adr/0001-eerste-technische-test.md`. Browsertest in CI volgt in DM-003 |
| DM-018 | GitHub-regels: ruleset op `main`, verplichte checks, PR-poort, PR-sjabloon | PR [#4](https://github.com/RenVit318/DataModeller/pull/4), ADR 0002. Ruleset "main beschermen" actief (API: `enforcement: active`, verplicht `referentie-engine` en `pr-poort`, alleen squash); auto-merge aan. `pr-poort` groen op routine-PR #2 (run [49770288561](https://github.com/RenVit318/DataModeller/actions/runs/49770288561)) en rood met reden "Wijzigt CI" op Dependabot-PR #5 (run [49770286841](https://github.com/RenVit318/DataModeller/actions/runs/49770286841)); 17 unittests van de poort slagen |
| DM-002 | Controleer de GitHub Action voor de referentie-engine | Run [49763530883](https://github.com/RenVit318/DataModeller/actions/runs/49763530883) op `main` (fae523d) groen: 9 van 9 testgevallen, geen `dm:`-termen in pakketten; mutatietests lokaal: zonder `sh:condition` en met een `dm:`-term in `pakket.ttl` faalt de workflowstap |
| — | Referentievoorbeeld Diertransport en `tools/conformiteit.py` (opgezet bij de start) | 9 van 9 testgevallen zoals verwacht in pySHACL; mutatietest: zonder `sh:condition` verschijnt de gewichtsmelding bij 600 dieren wel |
