# Vocabulaire DataModeller 0.2

16 december 2026 · hoort bij PSA DataModeller 0.8

Dit document beschrijft hoe een specificatie van de DataModeller in RDF wordt vastgelegd. Het pakket gebruikt alleen bestaande standaarden; dit document legt per begrip vast welke term we gebruiken en hoe de app de onderdelen genereert. Bij verschil is de PSA leidend. Het volledige voorbeeld staat in `voorbeelden/diertransport/` en draait met `python tools/conformiteit.py voorbeelden/diertransport/tests/manifest.ttl`.

## 1. Namespaces

| Prefix | Namespace |
| --- | --- |
| `rdf` | `http://www.w3.org/1999/02/22-rdf-syntax-ns#` |
| `rdfs` | `http://www.w3.org/2000/01/rdf-schema#` |
| `owl` | `http://www.w3.org/2002/07/owl#` |
| `xsd` | `http://www.w3.org/2001/XMLSchema#` |
| `skos` | `http://www.w3.org/2004/02/skos/core#` |
| `sh` | `http://www.w3.org/ns/shacl#` |
| `dqv` | `http://www.w3.org/ns/dqv#` |
| `mf` | `http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#` |
| `sht` | `http://www.w3.org/ns/shacl-test#` |
| `odrl` | `http://www.w3.org/ns/odrl/2/` |
| `dcat` | `http://www.w3.org/ns/dcat#` |
| `dct` | `http://purl.org/dc/terms/` |
| `prov` | `http://www.w3.org/ns/prov#` |
| `foaf` | `http://xmlns.com/foaf/0.1/` |
| `qudt` | `http://qudt.org/schema/qudt/` |
| `unit` | `http://qudt.org/vocab/unit/` |
| `quantitykind` | `http://qudt.org/vocab/quantitykind/` |
| `iop` | `https://w3id.org/iadopt/ont/` (I-ADOPT, voor de Aquo-kenmerken) |
| `math` | `http://www.w3.org/2005/xpath-functions/math#` |
| `stroom` | `https://w3id.org/datamodeller/stroomtype#` (waardelijst, zie `waardelijsten/stroomtype.ttl`) |
| `dm` | `https://w3id.org/datamodeller#` (alleen in het werkbestand en de configuratie van de app, paragraaf 6) |

In de voorbeelden staat `nora:` voor de NORA-dimensies; de echte IRI's zijn die van NORA zelf (PSA B32, open punt O1). `ex:` is een voorbeeldnamespace.

Niet gebruiken: `http://qudt.org/vocab/currency/` (`cur:`), dat QUDT heeft vervangen door `unit:CCY_...` (PSA B30), en `dprod:` (PSA B33).

## 2. Begrip en term

| Begrip | Term | Bestand |
| --- | --- | --- |
| Specificatiepakket | `dct:Standard` met `dcat:version`, `dct:issued`, `dct:creator`, `dct:hasPart` | `pakket.ttl` |
| GDO | `odrl:Agreement` met `odrl:uid`, `odrl:assigner`, `odrl:assignee`, `odrl:permission` (`odrl:target`, `odrl:action`) | `pakket.ttl` |
| Partij | `foaf:Agent` met `foaf:name`; als `dct:creator`, `dct:publisher`, `odrl:assigner` of `odrl:assignee` | `pakket.ttl` |
| Dataproduct (output) | `dcat:Dataset` met `dct:title`, `dct:description`, `dct:publisher`, `dct:conformsTo` (pakket en outputshapes), `prov:wasDerivedFrom` (inputstromen) | `pakket.ttl` |
| Inputstroom | `dcat:Dataset` met `dct:type` (Stroomtype), `dct:title`, `dct:description`, `dct:publisher`, `dct:conformsTo` (shapes van de stroom) | `pakket.ttl` |
| Gegevensverzameling | `rdfs:Class` met `skos:prefLabel`, `skos:definition` | `model.ttl` |
| Attribuut | `rdf:Property` met `skos:prefLabel`, `skos:definition`, eventueel `qudt:unit`, `qudt:hasQuantityKind` | `model.ttl` |
| Valuta van een bedrag | `qudt:unit unit:CCY_<ISO 4217-code>` (zoals `unit:CCY_EUR`) en `qudt:hasQuantityKind quantitykind:Currency` | `model.ttl` |
| Meetwaarde volgens Aquo | Het attribuut is ook `iop:Variable`, met `iop:hasProperty` (grootheid), `iop:hasObjectOfInterest` (parameter), `iop:hasConstraint` (hoedanigheid), `iop:hasMatrix` (compartiment), `iop:hasStatisticalModifier` (waardebewerkingsmethode), `dct:conformsTo` (waardebepalingsmethode); waarden zijn IRI's van Aquo-begrippen | `model.ttl` |
| Attribuutdefinitie | `sh:PropertyShape` met `sh:path`, `sh:datatype`/`sh:class`/`sh:in`, `sh:nodeKind`, `sh:minCount`, `sh:maxCount`, `sh:severity`; bij een waardelijst `dct:source` | `model.ttl` |
| Shape van een stroom | `sh:NodeShape` met `sh:targetClass` en `sh:property` | `shapes*.ttl` |
| Kwaliteitseis | `sh:PropertyShape` en `dqv:Metric`, met `sh:name`, `sh:path`, constraint met parameters, `sh:severity`, `sh:message`, `dct:description`, `dqv:inDimension`, `dct:requires` | `shapes.ttl`, `shapes-extern.ttl` |
| Afleidingsregel | `sh:SPARQLRule` met `rdfs:label`, `rdfs:comment` (formule ter lezing), `sh:order`, `sh:condition`, `sh:prefixes`, `sh:construct`; aan een node shape via `sh:rule` | `shapes.ttl` |
| Prefixen voor SPARQL | `sh:declare` met `sh:prefix` en `sh:namespace` | `shapes*.ttl` |
| Dimensies | `dqv:Category` (hoofddimensie), `dqv:Dimension` met `dqv:inCategory` (NORA-kwaliteitsattribuut) | NORA-export |
| Testgeval | `sht:Validate` in een `mf:Manifest`, met `rdfs:label`, `rdfs:comment`, `dct:subject`, `mf:action` (`sht:dataGraph`, `sht:shapesGraph`), `mf:result` (`sh:ValidationReport`), `mf:status` | `tests/manifest.ttl` |
| Meting | `sh:ValidationReport`; desgewenst `dqv:QualityMeasurement` met `dqv:isMeasurementOf` (eis), `dqv:computedOn` (knoop), `dqv:value` | Uitvoer van de controle |
| Samenhang tussen bestanden | `owl:Ontology` met `owl:imports` | Alle shapesbestanden |

## 3. Generatieregels

### 3.1 Soort controle naar SHACL

| Soort controle | Gegenereerde constraint | Gebruikte attributen |
| --- | --- | --- |
| Formaatcontrole | `sh:pattern` (eventueel `sh:flags`) | Geen |
| Lengtecontrole | `sh:minLength`, `sh:maxLength` | Geen |
| Bereikcontrole | `sh:minInclusive`, `sh:maxInclusive`, `sh:minExclusive`, `sh:maxExclusive` | Geen |
| Consistentiecontrole | `sh:sparql` volgens het sjabloon hieronder, met de voorwaarde vertaald naar SPARQL | De variabelen in de voorwaarde, behalve het getoetste attribuut |
| Referentiecontrole | `sh:sparql` dat faalt als de opgevraagde waarde ontbreekt of onwaar is | Het attribuut uit de externe stroom |
| Externe beoordeling | Een constraint op het attribuut uit de externe stroom (bijvoorbeeld `sh:in`) | Het attribuut uit de externe stroom |
| Aandeel ingevuld | `sh:sparql` volgens het sjabloon hieronder, op de verwijzing van de levering naar haar records (PSA 4.5) | Het getelde attribuut van de records |

**Sjabloon Consistentiecontrole.** De app bindt elk gebruikt attribuut aan een variabele met de variabelenaam, en zet de vertaalde voorwaarde in een `FILTER (!COALESCE( ... , false))`:

```sparql
SELECT $this ?value WHERE {
    $this $PATH ?value .
    $this ex:gemiddeld_gewicht_per_dier ?gemiddeld_gewicht_per_dier .
    FILTER (!COALESCE(?gemiddeld_gewicht_per_dier <= 1000, false))
}
```

Is de voorwaarde niet uit te rekenen, dan geldt ze als niet voldaan en geeft de eis een melding. Dat gebeurt bij delen door nul, bij een functie buiten haar domein (zoals `sqrt` of `ln` van een negatief getal) en bij een waarde die geen getal is. Zonder `COALESCE` telt SPARQL zo'n fout in `FILTER` als onwaar, en zou de eis stil slagen. De melding heeft de ernst en de tekst van de eis.

Gebruikt de voorwaarde ook het getoetste attribuut, dan bindt de app dat direct na `$this $PATH ?value` met `BIND (?value AS ?<variabelenaam>)`, en niet met een eigen drietalpatroon. Zo toetst de voorwaarde elke waarde van het getoetste attribuut apart, ook als het meer dan één waarde heeft. Voor de voorwaarde `aantal_gezond + aantal_ziek = aantal_dieren` op `aantal_dieren`:

```sparql
SELECT $this ?value WHERE {
    $this $PATH ?value .
    BIND (?value AS ?aantal_dieren)
    $this ex:aantal_gezond ?aantal_gezond .
    $this ex:aantal_ziek ?aantal_ziek .
    FILTER (!COALESCE(?aantal_gezond + ?aantal_ziek = ?aantal_dieren, false))
}
```

Het getoetste attribuut blijft buiten de kolom Gebruikte attributen: het is geen voorliggend attribuut (`dct:requires`, `sh:condition`) maar de waarde die de eis toetst.

Ontbreekt een gebruikt attribuut, dan geeft de eis geen resultaat. Dat is gewenst: steunt de eis op een gefaalde eis, dan is hij niet vastgesteld (PSA 4.7); ontbreekt het attribuut om een andere reden, dan meldt de definitie van dat attribuut het als het verplicht is.

**Sjabloon Aandeel ingevuld.** De eis staat op de verwijzing van de levering naar haar records (`sh:path`, hier `ex:bedrijf`) en hoort bij de shape van de levering. Voor "Emissie is bij ten minste 95% van de bedrijven in de levering ingevuld":

```sparql
SELECT (ROUND(SUM(?ingevuld) * 1000 / COUNT(?record)) / 10 AS ?value) WHERE {
    $this $PATH ?record .
    BIND (IF(EXISTS { ?record ex:emissie ?waarde }, 1, 0) AS ?ingevuld)
}
HAVING (SUM(?ingevuld) * 100 < 95 * COUNT(?record))
```

- `EXISTS` telt elk record één keer, ook als het attribuut meer dan één waarde heeft.
- De toets vergelijkt aantallen (`SUM * 100 < 95 * COUNT`), zonder te delen. Zo is "precies 95%" voldaan in elke engine, zonder afronding.
- `?value` is het gemeten percentage, afgerond op één decimaal. Dat komt als `sh:value` in het rapport en kan in de melding staan (`{?value}`). Door de afronding geven de app en de referentie-engine dezelfde waarde, ook bij een uitkomst als 1 van 3.
- De vraag heeft geen `GROUP BY $this`. `$this` is vooraf gebonden aan één levering, dus er is één groep. De app bindt `$this` vooraf in Comunica, en Comunica weigert een vooraf gebonden variabele in `GROUP BY`.
- Een levering zonder records geeft geen melding: de telling is 0 en de `HAVING` is niet waar.

In de app is het getelde attribuut een gebruikt attribuut: de analyse telt naast patronen op `$this` ook patronen op de records die `$this $PATH ?record` bindt. Er komt geen `dct:requires` naar de eisen van het getelde attribuut (PSA 4.7).

### 3.2 Afleidingsregel

```sparql
CONSTRUCT { $this ex:gemiddeld_gewicht_per_dier ?gemiddeld_gewicht_per_dier }
WHERE {
    $this ex:totaalgewicht ?totaalgewicht ;
          ex:aantal_dieren ?aantal_dieren .
    BIND (xsd:decimal(?totaalgewicht / ?aantal_dieren) AS ?gemiddeld_gewicht_per_dier)
}
```

De uitkomst van de formule krijgt met een cast het `sh:datatype` van het berekende attribuut, hier `xsd:decimal` (ADR 0012). Het prefix `xsd` staat dan in de `sh:declare` waar de regel met `sh:prefixes` naar wijst (ADR 0011).

`sh:condition` krijgt de Blokkade-definities en Blokkade-eisen van de gelezen attributen. In het voorbeeld zijn dat `ex:def-aantal_dieren`, `ex:def-totaalgewicht` en `ex:eis-aantal-dieren`.

### 3.3 Input, output en kanaal

De app leidt per attribuut af of het input, output en via welk kanaal het binnenkomt, met `tools/input-output.rq`. Voor het voorbeeld geeft dat:

| Attribuut | Input | Output | Kanaal | De app toont |
| --- | --- | --- | --- | --- |
| `aantal_dieren` | ja | ja | Bericht | Doorgeleverd |
| `totaalgewicht` | ja | nee | Bericht | Alleen input |
| `gemiddeld_gewicht_per_dier` | nee | ja | | Berekend |
| `dier` | ja | ja | Bericht | Doorgeleverd |
| `diernummer` | ja | ja | Bericht | Doorgeleverd |
| `dier_bestaat_in_register` | ja | nee | Opvraging | Alleen input |

Alleen attribuutdefinities tellen mee, geen kwaliteitseisen (die zijn ook `dqv:Metric`).

## 4. Formules en voorwaarden

### 4.1 Grammatica

```ebnf
expressie     = of ;
of            = en { "or" en } ;
en            = niet { "and" niet } ;
niet          = [ "not" ] vergelijking ;
vergelijking  = som [ vergelijker som ] ;
vergelijker   = "=" | "<>" | "<" | "<=" | ">" | ">=" ;
som           = term { ( "+" | "-" ) term } ;
term          = factor { ( "*" | "×" | "/" | "÷" ) factor } ;
factor        = [ "-" ] macht ;
macht         = basis [ "^" factor ] ;
basis         = getal | constante | functie | variabele | "(" expressie ")" ;
functie       = functienaam "(" expressie ")"
              | "log" "(" expressie [ ";" expressie ] ")" ;
functienaam   = "sqrt" | "sin" | "cos" | "tan" | "ln" | "exp"
              | "abs" | "round" | "floor" | "ceil" ;
constante     = "pi" ;
getal         = cijfer { cijfer } [ "," cijfer { cijfer } ] ;
variabele     = kleineletter { kleineletter | cijfer | "_" } ;
```

- `^` is rechts-associatief: `2^3^2` is `2^(3^2)`. Een min-teken voor een macht geldt voor de hele macht: `-2^2` is `-4`.
- De functienamen, `log`, `pi`, `and`, `or` en `not` zijn gereserveerd en geen geldige variabelenaam. Ook `value` en `this` zijn gereserveerd: de sjablonen gebruiken `?value` en `$this` (DM-042).
- Een variabele is de lokale naam van een attribuut-IRI.
- Een afleidingsregel heeft een formule op het niveau `som` (een getal). Een consistentiecontrole heeft een voorwaarde op het niveau `expressie` (waar of onwaar).
- Elke functie heeft precies één argument, behalve `log`, dat er één of twee heeft (`log(x; b)` is de logaritme met grondtal `b`).
- Het decimaalteken is de komma en het scheidingsteken tussen argumenten de puntkomma. Een punt is geen decimaalteken: de app weigert `2.5` met een melding die naar de komma verwijst.

### 4.2 Vertaling naar SPARQL

| Notatie | SPARQL |
| --- | --- |
| `a + b`, `a - b`, `a * b`, `a / b` | Dezelfde operator; `×` wordt `*`, `÷` wordt `/` |
| `a ^ b` | `math:pow(a, b)` |
| `sqrt(x)` | `math:sqrt(x)` |
| `sin(x)`, `cos(x)`, `tan(x)` | `math:sin(x)`, `math:cos(x)`, `math:tan(x)` (radialen) |
| `ln(x)` | `math:log(x)` |
| `log(x)` | `math:log10(x)` |
| `log(x; b)` | `(math:log(x) / math:log(b))` |
| `exp(x)` | `math:exp(x)` |
| `pi` | `math:pi()` |
| `abs(x)`, `round(x)`, `floor(x)`, `ceil(x)` | `ABS(x)`, `ROUND(x)`, `FLOOR(x)`, `CEIL(x)` |
| `=`, `<>`, `<`, `<=`, `>`, `>=` | `=`, `!=`, `<`, `<=`, `>`, `>=` |
| `and`, `or`, `not` | `&&`, `\|\|`, `!` |
| `2,5` | `2.5` |
| variabelenaam | `?variabelenaam`, gebonden aan het attribuut van `$this` |
| de hele formule van een afleidingsregel | `xsd:decimal(...)`, `xsd:double(...)`, `xsd:float(...)` of `xsd:integer(...)`: het `sh:datatype` van het berekende attribuut (ADR 0012) |

Getalsemantiek is die van SPARQL 1.1: delen van twee gehele getallen geeft `xsd:decimal`; de `math:`-functies geven `xsd:double`. Niet elke engine promoveert typen zoals SPARQL 1.1 voorschrijft (rdflib 7.6.0 geeft voor `xsd:double` keer of gedeeld door een geheel getal een `xsd:decimal`); de cast om de hele formule maakt de uitkomst daarvan onafhankelijk. `ROUND` rondt .5 af naar boven. In de app registreert de kern de `math:`-functies als extensiefuncties in Comunica; in de referentie-engine doet `tools/conformiteit.py` dat in rdflib.

### 4.3 Typen

Naast de grammatica uit 4.1 geldt een typecontrole. Elk deel van een formule of voorwaarde is een **getal** of een **waarheidswaarde** (waar of onwaar).

| Deel | Type | Eis aan de delen |
| --- | --- | --- |
| `getal`, `pi` | getal | |
| variabele | getal als het attribuut een numeriek XSD-datatype heeft; waarheidswaarde bij `xsd:boolean` | Een attribuut met een ander datatype mag niet in een formule |
| `+`, `-`, `*`, `×`, `/`, `÷`, `^`, min-teken, functie | getal | Alle delen zijn getallen |
| vergelijking met een `vergelijker` | waarheidswaarde | Beide kanten zijn getallen |
| `and`, `or`, `not` | waarheidswaarde | Alle delen zijn waarheidswaarden |
| `( ... )` | het type van wat erin staat | |

- Een formule (afleidingsregel) is een getal, een voorwaarde (consistentiecontrole) een waarheidswaarde. `a + 1` is dus geen geldige voorwaarde en `(a < b) * 2` geen geldige formule, al past de grammatica.
- De controle hoort bij de invoer, niet bij de vertaling: de SPARQL uit 4.2 blijft gelijk. Zonder de controle zou SPARQL `a + 1` als voorwaarde stil als "waar als niet nul" lezen.
- Heeft het berekende attribuut een geheel datatype (`xsd:integer` of een daarvan afgeleid type), dan moet de formule een geheel getal opleveren: alleen gehele getallen en gehele attributen met `+`, `-` en `*`, of `round`, `floor` of `ceil` als buitenste bewerking. Anders meldt de app dat de uitkomst afgerond moet worden.
- De datatypen komen uit de attribuutdefinities (`sh:datatype`). Is het type van een variabele nog niet bekend, dan meldt de app dat en geldt de formule als onvolledig.

## 5. Testgevallen

Testgevallen staan in `tests/manifest.ttl` in het formaat van de W3C SHACL-testsuite. Elk testgeval:

- is een `sht:Validate` met een `rdfs:label` in gewone taal en `dct:subject` naar de eis of regel die het test;
- heeft in `mf:action` een `sht:dataGraph` (los bestand in `tests/data/`) en een `sht:shapesGraph` (`../shapes.ttl`, `../shapes-extern.ttl` of een verwachtingsshape in `tests/verwacht/`);
- heeft in `mf:result` het verwachte `sh:ValidationReport`.

Vergelijking: `sh:conforms` gelijk, en per resultaat gelijke `sh:focusNode`, `sh:resultPath`, `sh:resultSeverity`, `sh:sourceShape`, `sh:sourceConstraintComponent` en `sh:value` (op waarde). `sh:resultMessage` en `sh:sourceConstraint` tellen niet mee. Voor de uitvoering draaien eerst de regels uit de shapes.

Een afleidingsregel wordt getest met een verwachtingsshape die de shapes importeert en de berekende waarde controleert:

```turtle
<> owl:imports <../../shapes.ttl> .

ex:verwacht-gemiddeld-gewicht-300 a sh:NodeShape ;
    sh:targetNode ex:t4 ;
    sh:property [
        sh:path ex:gemiddeld_gewicht_per_dier ;
        sh:minCount 1 ;
        sh:minInclusive 300 ;
        sh:maxInclusive 300 ] .
```

## 6. Werkbestand en configuratie

`dm:`-termen staan alleen op twee plekken in de app. Geen van beide gaat mee in het pakket (PSA B26).

### 6.1 Werkbestand

Het werkbestand houdt bij wat alleen de app nodig heeft om te bewerken.

| Term | Op | Betekenis |
| --- | --- | --- |
| `dm:formule` | afleidingsregel | Formule in rekenmachine-notatie |
| `dm:voorwaarde` | kwaliteitseis | Voorwaarde in rekenmachine-notatie |
| `dct:type` | kwaliteitseis | De gekozen soort controle: een begrip uit de catalogus van de app. Een standaardterm, maar alleen in het werkbestand, omdat de catalogus niet mee gaat in het pakket |
| `dm:gegevensverzameling` | attribuut | De gegevensverzameling van een attribuut dat nog in geen shape van een stroom staat. Staat het in een shape, dan volgt de gegevensverzameling daaruit en ontbreekt de term |
| `dm:bevestigdeZin` | kwaliteitseis | De teruggelezen zin die de gebruiker bevestigde ("Deze zin en het doel zeggen hetzelfde", PSA 8.5). Het vinkje staat aan zolang de huidige zin gelijk is. Een afleidingsregel heeft geen doel en dus geen vinkje |

Waarom deze termen en waarom niet in het pakket: ADR 0006.

### 6.2 Configuratie van de app

De configuratie in `app/configuratie/` beschrijft de soorten controle, de metashapes en de sjablonen (ADR 0004). Waar een standaardterm past, gebruikt ze die (SKOS, SHACL, `rdf:value`). Deze zes termen zijn eigen; waarom geen standaardterm volstaat, staat per term in ADR 0004.

| Term | Op | Betekenis |
| --- | --- | --- |
| `dm:constraintComponent` | soort controle | De SHACL constraint component die de soort in het pakket maakt |
| `dm:standaardDimensie` | soort controle | De NORA-dimensie die de app voorstelt |
| `dm:stroomtype` | soort controle | Bij welk soort stroom de soort hoort, en dus in welk shapesbestand de eis komt |
| `dm:sjabloon` | soort controle | Het SPARQL-sjabloon waarmee de app de eis maakt |
| `dm:leest` | eis of afleidingsregel | Analysefeit: gebruikt het attribuut. De app leidt het af uit de SPARQL; alleen voor de metashapes |
| `dm:berekent` | afleidingsregel | Analysefeit: berekent het attribuut. Afgeleid en gebruikt zoals `dm:leest` |

In de configuratie mag ook `dm:voorwaarde` voorkomen, als `sh:path` van een parameter (het veld voor de voorwaarde).

Deze termen zijn voorlopig toegestaan (besluit van de producteigenaar, 16-12-2026, DM-026). De producteigenaar bekijkt ze later; vervallen ze, dan gaan ze naar een andere namespace of verdwijnen ze uit de configuratie.

### 6.3 Nieuwe termen

Een nieuwe term in het werkbestand of de configuratie vraagt een ADR van de architect. Een nieuwe term in het pakket vraagt een besluit van de producteigenaar, met de afweging waarom geen standaardterm volstaat (PSA B26).

## 7. Waardelijst Stroomtype

`waardelijsten/stroomtype.ttl` bevat drie begrippen: `stroom:Bericht`, `stroom:Opvraging` en `stroom:Deskundigenbeoordeling`. Het is een gewone SKOS-waardelijst. Publicatie onder w3id.org volgt met de rest van het project.
