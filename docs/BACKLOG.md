# Backlog DataModeller

Beheer: procesmanager · Stand: 16 december 2026 · Doel: PoC (PSA hoofdstuk 1)

## Wacht op besluit

| Nr | Vraag | Aan |
| --- | --- | --- |
| DM-010 | Inhoudelijke bespreking van de GUI-schets met Rens en architect; de schets is gemerged met "we reviewen later" (PR [#10](https://github.com/RenVit318/DataModeller/pull/10)) | Rens, architect |
| DM-036 | Voorstel PSA 4.5, 4.7, 5.1, B8 en Vocabulaire 2 en 6.1: "niet vastgesteld" werkt door langs `dct:requires`; partijnaam in het pakket; drie bewerkgegevens in het werkbestand (ADR 0006) | Rens |
| DM-025 | NORA-export handmatig ophalen: NORA Online weert geautomatiseerde verzoeken (O1, PR [#8](https://github.com/RenVit318/DataModeller/pull/8)) | Rens |

## Besluiten van de producteigenaar

| Datum | Nr | Besluit | Gevolg |
| --- | --- | --- | --- |
| 16-12-2026 | 1 | De zes `dm:`-termen uit ADR 0004 mogen in de app-configuratie. Voorlopig: Rens bekijkt ze later en kan het herzien | DM-026 |
| 16-12-2026 | 2 | Formulegrammatica volgens het voorstel van DM-024: alleen de decimale komma, één argument per functie (`log` één of twee), typecontrole | PR [#18](https://github.com/RenVit318/DataModeller/pull/18), DM-027 |
| 16-12-2026 | 3 | De 47 testgevallen van DM-015 blijven in een eigen suite (`voorbeelden/soorten-controle/`), los van Diertransport; het referentiepakket krijgt geen eisen die alleen voor tests bestaan | Vastgelegd bij DM-015 |
| 16-12-2026 | 4 | Het voorbeeld volgt PSA 4.7: de registercontrole in `shapes-extern.ttl` krijgt `dct:requires` | DM-028 |
| 16-12-2026 | 5 | Delen door nul in een voorwaarde geeft een melding | DM-029 |
| 16-12-2026 | 6 | Het sjabloon Consistentiecontrole bindt ook het getoetste attribuut; de architect pakt het op als eigen werkpakket | DM-030 |

## PoC

| Nr | Werkpakket | Rol | Prio | Na | Klaar als | Status |
| --- | --- | --- | --- | --- | --- | --- |
| DM-006 | Generator: van de specificatie in de app naar de pakketmap (PSA 5.1), plus het werkbestand | Kernontwikkelaar | 2 | DM-004, DM-005 | Het voorbeeld, ingevoerd als specificatie, levert bestanden die isomorf zijn met `voorbeelden/diertransport/`; geen `dm:` in het pakket | Open |
| DM-008 | Testrunner in de app: manifest lezen, regels uitvoeren, valideren, vergelijken; niet vastgesteld via `dct:requires` | Kernontwikkelaar | 2 | DM-001, DM-007 | Alle testgevallen van het voorbeeld slagen in de app | Open |
| DM-009 | Opslag in IndexedDB met `navigator.storage.persist()`, export en import van de pakketmap en het werkbestand | Kernontwikkelaar | 3 | DM-006 | Export en daarna import geeft isomorfe grafen (toetsing B2) | Open |
| DM-010 | GUI-schets voor PSA hoofdstuk 8: navigatie en de hoofdschermen, inclusief stromen | Ontwerper | 2 | | Voorstel-PR besproken met Rens en architect | Deels: voorstel gemerged (PR [#10](https://github.com/RenVit318/DataModeller/pull/10)), bespreking volgt |
| DM-012 | Formulieren voor GDO, dataproduct, stromen, verzamelingen, attributen, eisen, afleidingsregels en testgevallen | Ontwerper | 3 | DM-022, DM-023 | Het voorbeeld Diertransport is volledig via de UI in te voeren | Open |
| DM-013 | Zinssjablonen voor teruglezen van definities, eisen en meldingen | Ontwerper | 3 | DM-022 | Elke eis en melding in het voorbeeld heeft een zin; review door architect | Open |
| DM-014 | Controle-overzicht, tabel van stromen en attributen, lijsten van afhankelijkheden en testuitkomsten | Ontwerper | 3 | DM-008, DM-022 | Toont de uitkomsten van het voorbeeld, met tabel en tekstsamenvatting | Open |
| DM-017 | Meting N4 en N1 | Tester | 4 | DM-014 | Gemeten tijden bij de omvang uit N4 en een leeg netwerklog | Open |
| DM-023 | Dienstenlaag wijzigen: de functies die maken, wijzigen en verwijderen, `bekijk*`, de metashapes in de app, `opWijziging` en de meldingen (`docs/API.md` 3.1–3.10) | Kernontwikkelaar | 2 | DM-004, DM-007, DM-022 | Het voorbeeld Diertransport is vanaf leeg via de dienstfuncties op te bouwen en geeft een graaf isomorf met het ingelezen voorbeeld; de metashapes in de app geven op het bewust fout voorbeeld dezelfde meldingen als `tools/configuratie.py` | Bezig |
| DM-025 | NORA-IRI's en aantal kwaliteitsattributen vaststellen (rest van O1) en het voorbeeld laten aansluiten op B25 (`dqv:inDimension` naar een kwaliteitsattribuut, niet naar een hoofddimensie); meetperiode en basis-IRI van Aquo-begrippen (rest van O7) | Architect | 3 | | Voorstel-PR aan Rens; `tools/conformiteit.py` slaagt | Wacht op NORA-export |
| DM-030 | Sjabloon Consistentiecontrole bindt ook het getoetste attribuut (besluit 6), zodat een voorwaarde als `aantal_gezond + aantal_ziek = aantal_dieren` op `aantal_dieren` kan falen | Architect | 2 | DM-015 | Sjabloon in `app/configuratie` en, waar nodig, Vocabulaire 3.1 (voorstel-PR) aangepast; een testgeval met zo'n voorwaarde zonder de omweg uit DM-015 geeft de verwachte melding; `tools/configuratie.py` en `tools/conformiteit.py` slagen | In review: voorstel Vocabulaire 3.1 (PR [#29](https://github.com/RenVit318/DataModeller/pull/29)); daarna een vervolg-PR met sjabloon en testsuite |
| DM-021 | PR-poort minder streng: geen rode check voor review, status `akkoord` op wachten, `app` verplicht, ruimere grenzen | Architect | 1 | | Review-PR's geven geen mislukte check meer; unittests groen; ruleset opnieuw ingelezen | In review (PR [#15](https://github.com/RenVit318/DataModeller/pull/15)); na merge ruleset opnieuw inlezen |
| DM-033 | Sjabloon Consistentiecontrole en Diertransport volgen Vocabulaire 3.1 uit DM-029: de voorwaarde staat in `FILTER (!COALESCE(<voorwaarde>, false))`, in `app/configuratie/sjablonen.ttl` en in `voorbeelden/diertransport/shapes.ttl` (eis op regel 61) in één PR, omdat `tools/configuratie.py` ze vergelijkt. Geen code | Kernontwikkelaar | 2 | DM-030 (zelfde sjabloon) | `sjablonen.ttl` en `shapes.ttl` gebruiken de COALESCE-vorm; `tools/configuratie.py` slaagt; `tools/conformiteit.py` slaagt op Diertransport (9 van 9, zelfde uitkomsten) en soorten-controle; app-tests groen | Open, wacht op DM-030 |
| DM-035 | Keuzelijsten grootheden, eenheden, waardelijsten en dimensies in de dienstenlaag (`docs/API.md` 3.4, 3.5), met een voorlopige configuratie tot O1 (DM-025); een attribuut met een waardelijst krijgt `sh:in` met de begrippen (PSA 4.1). Gevonden bij DM-012 | Kernontwikkelaar | 2 | DM-023 | `grootheden`, `eenheden`, `waardelijsten` en `dimensies` dekken de catalogus en het voorbeeld Diertransport (test); `sh:in` en `dct:source` blijven na opslaan en opnieuw inlezen; `tools/conformiteit.py` slaagt | Open |
| DM-036 | Open architectvragen uit DM-008, DM-013 en DM-023: (a) IRI-regel voor eisen, stromen, regels en testgevallen; (b) waar bewerkgegevens zonder plek in pakket of werkbestand blijven; (c) "niet vastgesteld" langs een keten van `dct:requires`; (d) zinnen zonder lidwoord tegenover het voorbeeld in PSA 8.5 | Architect | 2 | | Elke vraag beantwoord in een ADR of een voorstel-PR; `tools/conformiteit.py` slaagt | In review: ADR 0005 en 0007 aanvaard; ADR 0006 en PSA 4.5, 4.7, 5.1, B8 en Vocabulaire 2 en 6.1 in een voorstel aan Rens |
| DM-037 | Bewerkgegevens bewaren volgens ADR 0006: naam van een partij als `foaf:Agent` met `foaf:name` in het pakket (generator, inlezen, voorbeeld `pakket.ttl`); `dct:type`, `dm:gegevensverzameling` en `dm:bevestigdeZin` in het werkbestand | Kernontwikkelaar | 2 | DM-036 (voorstel gemerged) | Export en daarna import geeft partijnamen, soort controle, gegevensverzameling en bevestigde zin terug; een gewijzigde eis toont het vinkje uit; geen `dm:` in het pakket; `tools/conformiteit.py` en `tools/configuratie.py` slagen; app-tests groen | Wacht op DM-036 |
| DM-038 | Test voor de IRI-regel (ADR 0005): hernoemen van eis, stroom, regel of testgeval laat de IRI gelijk; een tweede onderdeel met dezelfde naam krijgt `-2`; een ingelezen pakket houdt zijn IRI's | Kernontwikkelaar | 3 | | De drie gevallen staan als test in `app/tests/integratie/` en slagen; met een mutatie die bij hernoemen de IRI wijzigt, faalt de test | Open |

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
| DM-032 | `tools/configuratie.py` in CI | PR [#23](https://github.com/RenVit318/DataModeller/pull/23) gemerged met `akkoord-rens`: stap groen lokaal en in CI; een uitgezette metashape laat de stap falen (run [49781203377](https://github.com/RenVit318/DataModeller/actions/runs/49781203377)) |
| DM-031 | `sh:minLength` en `sh:maxLength` in de app tellen tekens | PR [#26](https://github.com/RenVit318/DataModeller/pull/26): vitest 123 van 123, met de oude code falen 3 tests; lint, svelte-check, bouw; conformiteit Diertransport 9 van 9 en soorten-controle 47 van 47 |
| DM-029 | Delen door nul in een voorwaarde geeft een melding (besluit 5) | Voorstel PR [#27](https://github.com/RenVit318/DataModeller/pull/27) (Vocabulaire 3.1: `FILTER (!COALESCE(...))`) en PR [#31](https://github.com/RenVit318/DataModeller/pull/31) gemerged met `akkoord-rens`: soorten-controle 47 van 47 met `gewicht-per-dier-delen-door-nul` als melding; mutatie met de oude shapes geeft 46 van 47; app 212 van 212 met dezelfde melding. Sjabloon in de app en Diertransport: DM-033; eigen meldingtekst: DM-013 |
| DM-028 | Voorbeeld volgt PSA 4.7: registercontrole krijgt `dct:requires` (besluit 4) | PR [#25](https://github.com/RenVit318/DataModeller/pull/25) gemerged met `akkoord-rens`: conformiteit Diertransport 9 van 9 en soorten-controle 47 van 47; integratietest DM-007 zonder verschil; app 118 van 118 |
| DM-027 | Typecontrole in de formuleparser (Vocabulaire 4.3, besluit 2) | PR [#28](https://github.com/RenVit318/DataModeller/pull/28): vitest 151 van 151, 33 nieuw per regel van 4.3 en per vorm van `functie`; lint, svelte-check, conformiteit 9 van 9. Aanroep bij opslaan hoort bij DM-023 |
| DM-026 | `dm:`-termen in de app-configuratie (besluit 1, voorlopig) | Voorstel PR [#24](https://github.com/RenVit318/DataModeller/pull/24) (Vocabulaire 6.2) en PR [#30](https://github.com/RenVit318/DataModeller/pull/30) (`CLAUDE.md`) gemerged met `akkoord-rens`: termen in 6.2 gelijk aan `app/configuratie`, B26-grep leeg, ADR 0004 verwijst naar DM-026. Rens bekijkt de termen later |
| DM-024 | Formulegrammatica aanscherpen | Voorstel PR [#18](https://github.com/RenVit318/DataModeller/pull/18) gemerged met `akkoord-rens` (besluit 2): Vocabulaire 4.1 en 4.3 getoetst tegen de parser uit PR #14; bouw in DM-027 |
| DM-022 | Dienstenlaag lezen | PR [#21](https://github.com/RenVit318/DataModeller/pull/21) gemerged met `akkoord-rens`: rol en kanaal gelijk aan `tools/input-output.rq` (Comunica op hetzelfde pakket), gebruikte attributen gelijk aan ADR 0004 en DM-007, soort controle per eis; svelte-check, lint, 173 tests, bouw, e2e; conformiteit 9 van 9. Zinnen: DM-013; wijzigen en meldingen: DM-023 |
| DM-020 | Eigen `sh:sparql`-validatie met `math:` in PSA hoofdstuk 6 | Voorstel PR [#13](https://github.com/RenVit318/DataModeller/pull/13) gemerged met `akkoord-rens`: PSA-tekst getoetst tegen ADR 0001, `app/package.json` en Dependabot; conformiteit 9 van 9. De testrunner (DM-008) neemt de validatie uit ADR 0001 over |
| DM-015 | Testgevallen per PoC-soort controle met randgevallen | PR [#20](https://github.com/RenVit318/DataModeller/pull/20) gemerged met `akkoord-rens`: 47 testgevallen in `voorbeelden/soorten-controle/` (besluit 3) zoals verwacht in pySHACL; mutatietest vangt 7 van 7 fouten; bevindingen naar DM-029, DM-030 en DM-031 |
| DM-011 | API-afspraak tussen kern en presentatielaag (`docs/API.md`) | PR [#16](https://github.com/RenVit318/DataModeller/pull/16) gemerged met `akkoord-rens`: typen compileren strikt, dekking van PSA 8.2–8.8, akkoord van kernontwikkelaar en ontwerper. Open punten A1–A4 staan in `docs/API.md` |
| DM-007 | Afhankelijkheden: `sh:condition`, `sh:order` en `dct:requires` afleiden; kringloopdetectie | PR [#19](https://github.com/RenVit318/DataModeller/pull/19): `npm run ci` (117 tests), integratietest op het voorbeeld (`shapes.ttl` gelijk, kringloop blokkeert), conformiteit 9 van 9. Verschil bij `ex:eis-diernummer-bestaat` (PSA 4.7 tegenover voorbeeld) gaat naar DM-028 |
| DM-004 | App-configuratie: catalogus van soorten controle, metashapes voor PSA 4.2, sjabloonnotatie | PR [#12](https://github.com/RenVit318/DataModeller/pull/12) gemerged met `akkoord-rens`: `tools/configuratie.py` geeft 0 meldingen op het voorbeeld en de 39 verwachte op het foute voorbeeld (28 metashapes gedekt), vier mutaties falen zoals verwacht, conformiteit 9 van 9. `dm:`-termen in de configuratie: zie DM-026; CI-stap: DM-032 |
| DM-005 | Formuleparser volgens de grammatica, met vertaling naar SPARQL en lijst van gebruikte variabelen | PR [#14](https://github.com/RenVit318/DataModeller/pull/14): 72 tests in `formule.test.ts` per grammaticaregel en per regel van de vertaaltabel, decimale komma en puntkomma samen in `log(8; 2,5)`; vertalingen van het voorbeeld gelijk aan BIND en FILTER in `shapes.ttl`; semantiek nagerekend in Comunica met `math:`; conformiteit 9 van 9. Drie vragen over de grammatica gaan naar DM-024 |
| DM-016 | NORA-IRI's en aantallen (O1), QUDT-valuta (O5), Aquo in RDF (O7), keuze over DPROD (O3) | PR [#8](https://github.com/RenVit318/DataModeller/pull/8) (voorstel B30–B33) gemerged met `akkoord-rens`; O3 en O5 gesloten, O7 grotendeels. Rest van O1 en O7 gaat naar DM-025 |
| DM-003 | App-opzet in `app/`: Vite, Svelte, TypeScript strikt, lint, unittests, integratietest op het voorbeeld, in CI | PR [#9](https://github.com/RenVit318/DataModeller/pull/9): lint, svelte-check, 28 Vitest-tests (waaronder Diertransport 9 van 9 en mutatie), bouw en Playwright-test na schone `npm ci`; CI-workflow `app`; ADR 0003 bouwgereedschap en testframework. Open: check `app` nog verplicht maken in de ruleset; browsertest van de kern komt in DM-008 |
| DM-019 | `requirements.txt` vastzetten op exacte versies voor de referentie-engine | PR [#7](https://github.com/RenVit318/DataModeller/pull/7): schone installatie, `pip check`, conformiteit 9 van 9 lokaal en in CI met Python 3.12. Of Dependabot pip bijhoudt, blijkt bij de eerste maandrun |
| DM-001 | Eerste technische test: N3.js, Comunica (met `math:`) en shacl-engine voeren het voorbeeld Diertransport uit | PR [#3](https://github.com/RenVit318/DataModeller/pull/3): 9 van 9 testgevallen gelijk aan `tools/conformiteit.py` in Node (`npm run test:node`) en headless Chromium (`npm run test:browser`); mutatietest zonder `sh:condition` geeft dezelfde extra waarschuwing als pySHACL; rapport en antwoord op O2 in `docs/adr/0001-eerste-technische-test.md`. Browsertest in CI volgt in DM-003 |
| DM-018 | GitHub-regels: ruleset op `main`, verplichte checks, PR-poort, PR-sjabloon | PR [#4](https://github.com/RenVit318/DataModeller/pull/4), ADR 0002. Ruleset "main beschermen" actief (API: `enforcement: active`, verplicht `referentie-engine` en `pr-poort`, alleen squash); auto-merge aan. `pr-poort` groen op routine-PR #2 (run [49770288561](https://github.com/RenVit318/DataModeller/actions/runs/49770288561)) en rood met reden "Wijzigt CI" op Dependabot-PR #5 (run [49770286841](https://github.com/RenVit318/DataModeller/actions/runs/49770286841)); 17 unittests van de poort slagen |
| DM-002 | Controleer de GitHub Action voor de referentie-engine | Run [49763530883](https://github.com/RenVit318/DataModeller/actions/runs/49763530883) op `main` (fae523d) groen: 9 van 9 testgevallen, geen `dm:`-termen in pakketten; mutatietests lokaal: zonder `sh:condition` en met een `dm:`-term in `pakket.ttl` faalt de workflowstap |
| — | Referentievoorbeeld Diertransport en `tools/conformiteit.py` (opgezet bij de start) | 9 van 9 testgevallen zoals verwacht in pySHACL; mutatietest: zonder `sh:condition` verschijnt de gewichtsmelding bij 600 dieren wel |
