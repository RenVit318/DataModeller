# 0004 App-configuratie: catalogus, metashapes en sjablonen

Status: voorgesteld
Datum: 2026-12-16

## Besluit

De configuratie van de app (PSA 5: "de catalogus van soorten controle, de controles op de specificatie zelf (metashapes), de NORA-dimensies en de zinssjablonen") staat als Turtle in `app/configuratie/`. Dit ADR legt de eerste drie onderdelen vast. De NORA-dimensies volgen met O1 (DM-016), de zinssjablonen in DM-013.

| Bestand | Inhoud |
| --- | --- |
| `soorten-controle.ttl` | Catalogus van de PoC-soorten controle (PSA 4.5) |
| `metashapes.ttl` | Controles op de specificatie: consistentiecheck (PSA 4.2) en volledigheid (F3) |
| `sjablonen.ttl` | Sjablonen voor de SPARQL die de generator maakt (Vocabulaire 3.1 en 3.2) |
| `tests/` | Testgevallen voor de metashapes: het referentievoorbeeld en een bewust fout voorbeeld |

Toets: `python tools/configuratie.py`.

### 1. Catalogus van soorten controle

Een `skos:ConceptScheme` met per soort een `skos:Concept`. Welke soorten in de PoC zitten, staat in de `skos:Collection` `soort:PoC`. Per soort:

| Wat | Term |
| --- | --- |
| Naam en uitleg | `skos:prefLabel`, `skos:definition` |
| Velden van het formulier | `sh:parameter`, met `sh:path`, `sh:name`, `sh:description`, `sh:order`, `sh:optional`, `sh:datatype`/`sh:class`/`sh:in`, zoals SHACL zelf de parameters van een constraint component beschrijft |
| Constraint component in het pakket | `dm:constraintComponent` |
| Advies voor de dimensie | `dm:standaardDimensie` |
| Bij welk soort stroom | `dm:stroomtype` (Bericht: `shapes.ttl`; Opvraging of Deskundigenbeoordeling: `shapes-extern.ttl`) |
| SPARQL-sjabloon | `dm:sjabloon` |

Een parameter met als `sh:path` een SHACL-term (`sh:minInclusive`, `sh:pattern` ...) wordt die term op de eis. Een parameter met `sh:path dm:voorwaarde` of `dm:leest` gaat met de naam in `sh:varName` naar het sjabloon.

**Herkennen.** Bij het inlezen van een pakket (zonder werkbestand) herkent de app de soort van een eis zo: eerst het type van de stroom waarvan de shape de eis bevat; dan, bij een `sh:sparql`, de soort met `sh:SPARQLConstraintComponent` voor dat stroomtype, en anders de soort waarvan een parameter-`sh:path` op de eis staat. Voor het voorbeeld geeft dat Bereikcontrole, Consistentiecontrole en Referentiecontrole.

### 2. Metashapes

Gewone SHACL-shapes, uitgevoerd met dezelfde SHACL-engine als de rest. Elke controle is een eigen shape met een eigen IRI, zodat `sh:sourceShape` de controle aanwijst en de app er een zin bij kan kiezen.

**Datagraaf.** De specificatie (de bestanden van het pakket plus `tests/manifest.ttl`) met de **analysefeiten** die de kern uit de SPARQL afleidt (PSA B7):

| Term | Betekenis |
| --- | --- |
| `dm:leest` | Eis of afleidingsregel gebruikt het attribuut: elk drietalpatroon `$this <attribuut> ...` in `sh:select` of in het WHERE-deel van `sh:construct`, ook binnen `(NOT) EXISTS`; `$PATH` telt niet |
| `dm:berekent` | Afleidingsregel berekent het attribuut: `$this <attribuut> ...` in het CONSTRUCT-deel |

De analysefeiten bestaan alleen in het geheugen van de app. Ze komen niet in het pakket en niet in het werkbestand. `tools/configuratie.py` bevat een referentie-uitvoering met de SPARQL-parser van rdflib; de kern doet hetzelfde met de parser van Comunica (DM-005, DM-007).

**Oordeel.** `sh:Violation` als de specificatie een toetsing uit PSA hoofdstuk 9 of een exportregel uit de PSA zou schenden: dat blokkeert de export, en tijdens het invoeren toont de app het als waarschuwing. Dat zijn: eis toetst een attribuut zonder input (PSA 4.2), eis zonder testgeval dat slaagt of faalt (4.6, B17), eis zonder `sh:path`, `sh:severity` of `dqv:inDimension` (B6), stroom zonder `dct:type`, `dct:publisher` of `dct:description` (B11). Al het andere is `sh:Warning`: het houdt opslaan en export niet tegen (PSA 4.2).

**Uitleg van de PSA.** Waar PSA 4.2 ruimte laat, is gekozen:

- "Gelezen" betekent gebruikt (`dm:leest`), niet getoetst. Een attribuut dat alleen getoetst wordt en verder niet in de output komt, is overbodig. Zo volgen de rijen Alleen input en Intern berekend en het punt "overbodig" uit één controle.
- "Is nooit getoetst attribuut" (Intern berekend, Berekend) is dezelfde controle als "een eis die een attribuut zonder input toetst"; die staat op de eis.
- Een testgeval "slaagt" voor een eis als het verwachte rapport geen resultaat van die eis bevat; het "faalt" als het er minstens één bevat. Een testgeval voor niet vastgesteld telt dus als slagen voor de afhankelijke eis.

### 3. Sjabloonnotatie

**Mustache** (`mustache(5)`), een deelverzameling: `{{naam}}` zonder escaping, secties `{{#lijst}}...{{/lijst}}` en omgekeerde secties `{{^naam}}...{{/naam}}`, met de standalone-regel (een sectietag alleen op een regel verdwijnt met die regel). Geen partials, lambda's of `{{{ }}}`. In TypeScript: `mustache` met `escape: x => x`; de Python-uitvoering in `tools/configuratie.py` geeft hetzelfde (getoetst met mustache.js 4.2.0).

De sjabloontekst (`rdf:value`) is precies de waarde van de literal in het pakket, met het eerste regeleinde en de inspringing. Zo is de export isomorf met het voorbeeld (DM-006). Lijsten van attributen staan in de volgorde waarin de variabelen voor het eerst in de formule of voorwaarde voorkomen.

## Afweging

**Eigen termen in de configuratie.** De PSA (B26) verbiedt eigen termen in het pakket, niet in de app. De configuratie gaat niet mee in het pakket. Waar een standaardterm past, is die gebruikt: SKOS voor de catalogus, `skos:Collection` voor de fase, `sh:parameter` met `sh:path`/`sh:varName`/`sh:order` voor de velden, SHACL voor de metashapes, `rdf:value` voor de sjabloontekst. Zes termen bleven over:

| Term | Waarom geen standaardterm |
| --- | --- |
| `dm:constraintComponent` | SHACL koppelt een component aan zijn parameters, niet een invulhulp aan componenten; `skos:closeMatch` zegt niet dat de soort die component maakt |
| `dm:standaardDimensie` | `dqv:inDimension` heeft als domein `dqv:Metric`; een soort is geen metriek |
| `dm:stroomtype` | `dct:type` zou zeggen dat de soort zelf een stroomtype is |
| `dm:sjabloon` | Geen standaardterm voor "wordt gemaakt met sjabloon" |
| `dm:leest`, `dm:berekent` | `prov:used`/`prov:generated` hebben `prov:Activity` als domein; een eis of regel is geen activiteit |

| Optie | Voor | Tegen |
| --- | --- | --- |
| Configuratie in Turtle met SKOS/SHACL en zes `dm:`-termen (gekozen) | "Regels zijn data" (PSA 3); dezelfde engine voert metashapes uit; vervangbaar zonder release (PSA 5; vanaf versie 1, ADR 0008) | Zes eigen termen in de app |
| Configuratie in JSON of TypeScript | Geen eigen termen | Niet met SHACL uit te voeren; tweede formaat naast RDF |
| Analyse in SPARQL op de tekst van de queries (regex) | Geen analysefeiten nodig | Kwetsbaar: prefixen, opmaak en hand geschreven pakketten |
| Sjabloon met eigen notatie of als code | Volledige vrijheid | Eigen parser; Mustache is een bestaande, kleine, logicaloze notatie met implementaties in TypeScript en Python |
| Sjablonen zonder inspringing, inspringen in code | Leesbaarder sjabloon | De opmaak van het pakket zit dan in code in plaats van in configuratie |

**Verschillen met hogere bronnen** (niet opgelost, gemeld in de pull request):

1. `CLAUDE.md` zegt "Een nieuwe term in `dm:` mag alleen in het werkbestand van de app, na een ADR", en Vocabulaire 6 noemt alleen het werkbestand. De PSA (B26, 5) beperkt `dm:` alleen in het pakket. Dit ADR gebruikt `dm:` ook in de configuratie. Als dat niet gewenst is, kunnen de termen naar een eigen namespace voor de configuratie.
   *Opgepakt in DM-026:* de producteigenaar staat de zes termen voorlopig toe (besluit 1, 16-12-2026). De PSA (inleiding, 5.1, B26) zei wel "`dm:` alleen in het werkbestand"; het voorstel past PSA, Vocabulaire 6 en `CLAUDE.md` daarop aan.
2. Vocabulaire 3.1 noemt bij Externe beoordeling "Het attribuut uit de externe stroom" als gebruikt attribuut, maar een SHACL Core-constraint toetst zijn eigen `sh:path`. In de catalogus is het getoetste attribuut daarom het attribuut van de externe stroom zelf, zonder gebruikte attributen.
3. PSA 4.5 geeft Juistheid als advies voor Referentiecontrole; het voorbeeld gebruikt Classificatie-juistheid. Het advies blijft Juistheid; de gebruiker kiest.
4. PSA 5 zegt dat de configuratie als bestanden wordt geladen en zonder release te vervangen is. In de PoC zit ze in de bundel (Vite `?raw`).
   *Opgepakt in DM-043:* ADR 0008 legt vast dat de PoC bundelt en dat de app vanaf versie 1 de bestanden laadt; een voorstel-PR past PSA 5 daarop aan.

## Toetsing

Gedaan op 2026-12-16 met pySHACL en rdflib volgens `requirements.txt`.

| Wat | Hoe | Uitkomst |
| --- | --- | --- |
| Metashapes op het voorbeeld | `python tools/configuratie.py`, testgeval `voorbeeld-zonder-meldingen` | Geen meldingen (conform) |
| Metashapes op het foute voorbeeld | Testgeval `fout-voorbeeld`: elke fout gemarkeerd met de metashape die hem moet melden; alle 28 metashapes komen minstens één keer voor | 39 resultaten, gelijk aan het verwachte rapport, ook in oordeel en constraint component |
| Analysefeiten | Voor het voorbeeld | `afl-gemiddeld-gewicht` berekent `gemiddeld_gewicht_per_dier` en leest `totaalgewicht` en `aantal_dieren`; `eis-gewicht-per-dier` leest `gemiddeld_gewicht_per_dier`; `eis-diernummer-bestaat` leest `dier_bestaat_in_register` |
| Sjablonen | Ingevuld met de waarden van het voorbeeld | Gelijk aan de drie SPARQL-literals in `shapes.ttl` en `shapes-extern.ttl`, teken voor teken; mustache.js 4.2.0 geeft hetzelfde |
| Catalogus | Herkennen van de eisen in het voorbeeld | Bereikcontrole, Consistentiecontrole, Referentiecontrole |
| De toets kan falen | Mutaties: een metashape uitgezet; inspringing in een sjabloon veranderd; in het voorbeeld een eis op het berekende attribuut; `dm:stroomtype` weg bij Referentiecontrole | Elke mutatie geeft FOUT met het juiste verschil |
| Referentie | `python tools/conformiteit.py voorbeelden/diertransport/tests/manifest.ttl` | 9 van 9 (voorbeeld ongewijzigd) |
