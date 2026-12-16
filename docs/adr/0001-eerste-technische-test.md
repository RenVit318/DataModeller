# 0001 Eerste technische test: N3.js, Comunica en shacl-engine

Status: voorgesteld
Datum: 2026-12-16

## Besluit

De stack van PSA B3 werkt voor het voorbeeld Diertransport: N3.js als store, Comunica voor SPARQL met de `math:`-functies als extensiefuncties, shacl-engine voor SHACL Core en `sh:sparql`, en eigen code voor de regels. Alle 9 testgevallen geven in Node en in de browser dezelfde uitkomst als `tools/conformiteit.py`. B3 blijft staan.

Daarbij drie afspraken voor de kern (DM-003 en verder):

1. **Eén Comunica-engine.** De app gebruikt `@comunica/query-sparql-rdfjs-lite`, dezelfde versie als shacl-engine, zodat er één Comunica in de bundel zit. Die engine krijgt de `math:`-functies via de contextoptie `extensionFunctions`.
2. **`sh:sparql` via de eigen engine.** De app registreert een eigen validatie voor `sh:sparql` via de publieke optie `validations` van de shacl-engine-`Validator`. Die werkt als de module van shacl-engine, maar vraagt de eigen engine (met `math:`). Zie O2 hieronder.
3. **Versies vastzetten.** shacl-engine en Comunica op een exacte versie, omdat de eigen `sh:sparql`-validatie drie interne bestanden van shacl-engine gebruikt.

## Antwoord op O2

*Welke SPARQL-engine gebruikt de SPARQL-module van shacl-engine, en hoe sluit Comunica daarop aan?*

shacl-engine 1.1.6 (`shacl-engine/sparql.js`) gebruikt Comunica, als `@comunica/query-sparql-rdfjs-lite` ^5.2.3. Het maakt één `QueryEngine` op moduleniveau, stelt de RDF/JS-dataset beschikbaar als bron en geeft `$this` mee als `initialBindings`. Er is geen optie om een eigen engine of een Comunica-context mee te geven. Daardoor kent die engine de `math:`-functies niet: een `sh:sparql` met `math:log10` geeft een uitzondering ("no configured actor was able to evaluate function"), geen melding in het rapport. Het voorbeeld Diertransport gebruikt geen `math:` in `sh:sparql` en slaagt daarom ook met de standaardmodule; de eigen suite `spikes/dm-001/extra/rekenen` laat het verschil zien.

Aansluiting: de `Validator` van shacl-engine accepteert een `validations`-map. Daarin vervangt de app de validatie voor `sh:sparql` door een eigen versie (ongeveer 40 regels, `spikes/dm-001/src/sparql-math.ts`) die de eigen Comunica-engine met `math:` gebruikt. Regels (`sh:construct`) gaan ook via die engine. Zo is er één engine met één set rekenfuncties voor regels en eisen.

## Afweging

| Optie | Voor | Tegen |
| --- | --- | --- |
| Eigen `sh:sparql`-validatie via `validations` (gekozen) | Werkt nu, publieke optie, één engine, `math:` overal | Gebruikt interne bestanden van shacl-engine (`lib/namespaces.js`, `lib/parsePath.js`, `lib/sparql.js`); versie vastzetten |
| Standaardmodule van shacl-engine | Geen eigen code | Geen `math:` in eisen; formules in voorwaarden (PSA 4.4) werken dan niet |
| Bijdrage aan shacl-engine: optie voor engine of context | Geen interne imports meer | Afhankelijk van de beheerder; kan later, en dan vervalt de eigen module |
| Andere SHACL-engine (bijvoorbeeld rdf-validate-shacl) | | Geen reden: shacl-engine doet wat nodig is |

## Toetsing

Gedaan op 2026-12-16 met Node 22.23, headless Chromium 158 (Playwright), pySHACL volgens `requirements.txt`. Code en uitleg in `spikes/dm-001/`.

| Wat | Hoe | Uitkomst |
| --- | --- | --- |
| Voorbeeld in Node | `npm run test:node` | 9 van 9 zoals verwacht, met de standaard- en met de eigen `sh:sparql`-module |
| Voorbeeld in de browser | `npm run test:browser`: bundel in Chromium | 9 van 9 zoals verwacht, beide modules; 0 netwerkverzoeken buiten de pagina en de bundel |
| Referentie | `python tools/conformiteit.py voorbeelden/diertransport/tests/manifest.ttl` | 9 van 9 |
| `sh:condition` doet ertoe | Mutatie: zonder `sh:condition` op de regel | `gewicht-niet-vastgesteld-boven-maximum` faalt met een extra waarschuwing (waarde 12000000.0), in de app en in pySHACL gelijk |
| `math:` in regels en eisen, `sh:order`, conditie per knoop | Eigen suite `extra/rekenen`, 3 testgevallen | 3 van 3 in de app (eigen module), in Node en browser, en 3 van 3 in `tools/conformiteit.py`; met de standaardmodule 0 van 3 |
| Rekenfuncties | 15 uitdrukkingen (`pow`, `sqrt`, `exp`, `exp10`, `log`, `log10`, goniometrie, `pi`) tegen Python `math` | Bitgelijk |
| Typen | `tsc` strikt, met `noUncheckedIndexedAccess` | Geen fouten |

Vergeleken wordt zoals in `tools/conformiteit.py`: `sh:conforms` en per resultaat knoop, pad, ernst, shape, constraint component en waarde, waarden op waarde.

## Wat werkte

- **N3.js en shacl-engine.** Een `N3.Store` is direct bruikbaar als RDF/JS-dataset voor shacl-engine. De factory is de `DataFactory` van N3 plus een `dataset()`-functie die een nieuwe `Store` geeft.
- **Comunica met `math:`.** `extensionFunctions` in de querycontext werkt in de lite-variant. De uitkomsten zijn `xsd:double` en gelijk aan Python.
- **Regels in eigen code.** Ongeveer 60 regels: per `sh:SPARQLRule` in `sh:order` de doelknopen van de shape bepalen, per knoop elke `sh:condition`-shape valideren met shacl-engine (alleen die shape, alleen die knoop), en bij conformiteit de `sh:construct` met `$this` als `initialBindings` uitvoeren. De nieuwe triples komen na alle knopen van de regel in de datagraaf, vóór de volgende regel. Eén ronde, zonder herhalen tot een vast punt, net als pySHACL standaard.
- **Node en browser.** Dezelfde code draait in beide. De bundel (esbuild, zonder extra polyfills) is 3,4 MiB onverkleind en 356 KiB verkleind en gezipt.
- **Snelheid.** Alle runs samen (32 testgevallen, 15 rekenuitdrukkingen) duren in Node ongeveer 1,4 seconde, inclusief opstarten.

## Wat niet werkte of aandacht vraagt

- **`math:` in `sh:sparql` met de standaardmodule.** Zie O2. Opgelost met de eigen module.
- **Een onbekende functie is een uitzondering.** Comunica gooit een fout in plaats van een melding. De testrunner (DM-008) moet dat per testgeval opvangen en tonen; de spike doet dat al.
- **`owl:imports`.** shacl-engine volgt `owl:imports` alleen voor prefixen. De app laadt geïmporteerde bestanden zelf, zoals `tools/conformiteit.py`.
- **Geen SHACL-AF in shacl-engine.** Bekend (PSA B29); de eigen regeluitvoering dekt wat het voorbeeld nodig heeft: `sh:SPARQLRule`, `sh:condition`, `sh:order`, `sh:targetClass` en `sh:targetNode`. Andere doelen (`sh:targetSubjectsOf` en dergelijke) en `sh:TripleRule` zijn niet gebouwd.
- **"Niet vastgesteld"** (PSA 4.7, `dct:requires`) valt buiten DM-001; het manifest vergelijkt het niet. Dat komt in DM-008.

## Voor de architect

PSA hoofdstuk 6 noemt bij SHACL "shacl-engine met de SPARQL-module". Na deze test is het preciezer: shacl-engine met een eigen `sh:sparql`-validatie via de eigen Comunica-engine. Dat is geen tegenspraak met B3, maar de architect kan beslissen of de PSA dit moet noemen (via een Voorstel-PR).
