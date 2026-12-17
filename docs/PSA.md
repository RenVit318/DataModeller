# Project Start Architectuur DataModeller 0.8

16 december 2026 · concept 0.8, bewerking van 0.6 (@Ferdi) en 0.7

De DataModeller is een offline app waarin je attributen definieert en per attribuut kwaliteitseisen vastlegt, test en controleert. De app levert die eisen als machineleesbare specificaties voor volledig geautomatiseerde kwaliteitscontrole van dataproducten en berichten. Dit is concept 0.8 van de Project Start Architectuur (PSA).

De PSA beschrijft de architectuur: wat de app doet, welke keuzes daarvoor gemaakt zijn en hoe die keuzes getoetst worden. Hoe de specificatie er in RDF uitziet, staat in `docs/Vocabulaire.md`. Het uitgewerkte voorbeeld staat in `voorbeelden/diertransport/`. Hoe een gebruiker met de app werkt, staat in de [Handleiding DataModeller](https://claude.ai/artifact/2uQsNgPAJjcrNws7GStsYN). De historie van de besluiten tot en met 0.6 staat in de [ADR](https://claude.ai/artifact/EHF59rfHTXv1L2j53suJCX).

**Wat is veranderd ten opzichte van 0.7**

- **Geen eigen vocabulaire in het pakket.** Het specificatiepakket gebruikt alleen bestaande standaarden. Eigen termen (`dm:`) staan alleen in de app: in het werkbestand, voor de formules in rekenmachine-notatie, en in de configuratie van de app (paragraaf 5.1).
- **Input, output en kanaal** volgen uit stromen. Elke stroom is een `dcat:Dataset` met eigen shapes, en het dataproduct is van de inputstromen afgeleid (`prov:wasDerivedFrom`).
- **Een kwaliteitseis is een SHACL property shape.** De soort controle is de SHACL constraint component.
- **Afleidingsregels zijn SHACL-regels** (`sh:SPARQLRule`), met `sh:condition` voor de voorliggende Blokkade-eisen.
- **Testgevallen** volgen het manifestformaat van de W3C SHACL-testsuite, met losse databestanden.
- **"Niet vastgesteld"** wordt afgeleid uit het validatierapport via `dct:requires`.
- **pySHACL is de referentie-engine** voor de conformiteitstoets.

## 1. Doel, scope en eindproduct

Het eindproduct is een interactieve, gebruiksvriendelijke app om attributen op basis van het Raamwerk Attribuutdefinitie, en hun kwaliteitseisen op basis van het Raamwerk Gegevenskwaliteit, aan te maken, te bekijken, te wijzigen en te verwijderen (CRUD), en om ze te testen en te controleren. De app is onderdeel van een systematiek om gegevensdeelovereenkomsten (GDO's, in het Engels Data Sharing Agreements) op te stellen: de kwaliteitseisen in de app zijn de kwaliteitsafspraken van een GDO.

**Uitgangspunt: de app levert specificaties, geen productiecontrole.** De controle draait elders, op basis van het specificatiepakket. Het pakket bestaat uit standaard-RDF, zodat iedere partij het met bestaande SHACL- en SPARQL-software kan uitvoeren, zonder iets van de DataModeller te hoeven kennen. Wat het pakket uitvoert, is in de app getest met dezelfde shapes, regels en testgevallen. Eisen op referentiedata worden in de app gespecificeerd en getest, maar op andere systemen uitgevoerd (paragraaf 5.3).

**Binnen scope**

- De app is voor één gebruiker tegelijk.
- CRUD op GDO's, dataproducten, stromen, gegevensverzamelingen, attributen, kwaliteitseisen, afleidingsregels en testgevallen.
- Controle per knoop en attribuut in een bericht, en een oordeel per bericht.
- Controleren van de specificatie zelf: volledigheid, consistentie en afhankelijkheden.
- Testen van kwaliteitseisen en afleidingsregels met testgevallen die de gebruiker met de hand invoert.
- Uitleg en meldingen in begrijpelijk Nederlands, plus visualisaties.
- Export van het specificatiepakket, versienummering, en publicatie via Git en w3id.org (met de hand).

**Buiten scope**

- Uitvoeren van de kwaliteitscontrole in productie, het opvragen van referentiedata, en het omzetten van berichten in andere formaten naar RDF.
- Controle over meerdere berichten heen.
- Gelijktijdig werken aan dezelfde specificatie, en rechtenbeheer.
- Wijzigen van het NORA-raamwerk zelf.
- Inlezen van testgegevens uit bestanden; mogelijk in een latere versie.

**Fasering**

| Fase | Klaar als |
| --- | --- |
| PoC | Het voorbeeld Diertransport kan via de app worden ingevoerd; de app exporteert een pakket dat gelijk is aan `voorbeelden/diertransport/` (op lege knopen na); alle testgevallen slagen in de app en in de referentie-engine (`tools/conformiteit.py`) |
| Versie 1 | Een datamodelleur kan zonder hulp een specificatie invoeren, controleren, testen met handinvoer en als specificatiepakket exporteren. Daarnaast: de functionele eisen met "Ja" bij versie 1 in hoofdstuk 3 |
| Later | Wat daarvoor niet nodig is |

## 2. Stakeholders en rollen

De app vraagt geen kennis van RDF of SHACL. De rollen bepalen wie wat beslist; de app regelt geen toegang per rol.

| Rol | Verantwoordelijk voor |
| --- | --- |
| Informatieanalist | Dataproducten, stromen, gegevensverzamelingen en attributen: naam, definitie, datatype |
| Data steward | Kwaliteitseisen per attribuut en het oordeel bij een fout |
| Datamodelleur | Waardelijsten, de vertaling naar shapes en de norm, vastgesteld met de gebruiker |
| Business-eigenaar | Stemt in met de normen en leest het kwaliteitsoverzicht |
| Dataleverancier | Beschrijft de inputstroom die hij levert; partij in de GDO (`odrl:assigner`) |
| Data-afnemer | Beschrijft wat hij met de output doet; partij in de GDO (`odrl:assignee`) |

Dataleverancier en data-afnemer werken laat in het specificatieproces mee, in hetzelfde specificatiemodel. Ze krijgen geen eigen applicatie, mogelijk wel een eigen scherm. De afspraken per rol staan in de Handleiding.

## 3. Principes en eisen

**Principes**

- **Offline eerst.** Alles werkt zonder internet; geen functie vereist een server.
- **Standaarden zonder toevoegingen.** Het pakket gebruikt alleen de standaarden uit paragraaf 4.9, zodat wij en anderen het zonder aanpassing kunnen gebruiken. Een eigen term komt er alleen in als geen standaard volstaat, met een besluit dat uitlegt waarom.
- **Regels zijn data.** Controles, afleidingen en testgevallen zijn RDF. De catalogus van soorten controle en de controles op de specificatie zelf zijn ook data, als configuratie van de app.
- **Eén uitvoering.** Wat de productiecontrole uitvoert, voert de app in tests ook uit: dezelfde shapes, dezelfde regels en dezelfde testgevallen.
- **Begrijpelijk voor iedereen.** Elke definitie, regel en melding is ook in gewone Nederlandse taal te lezen.
- **Eén bron, meerdere weergaven.** Formulier, taal en visualisatie tonen dezelfde gegevens.
- **Gebruiker bezit de data.** Alles is te exporteren als Turtle.
- **Herleidbaar.** Elke wijziging en meting legt vast wie, wanneer en waarom.

**Functionele eisen**

| Code | Eis | PoC | Versie 1 |
| --- | --- | --- | --- |
| F1 | CRUD op GDO's, dataproducten, stromen, gegevensverzamelingen, attributen, kwaliteitseisen, afleidingsregels en testgevallen | Ja | Ja |
| F2 | Raadplegen van de NORA-kwaliteitsdimensies en -kwaliteitsattributen | Keuzelijst | Keuzelijst met definities; boom later |
| F3 | Controle van de specificatie met SHACL, met meldingen in gewone taal, ook op circulaire definities (de eigen naam als los woord in de definitie) | Volledigheid en de consistentiecheck van F14 | Ja; woordstammen later |
| F4 | Testgevallen per eis en per afleidingsregel vastleggen en uitvoeren: per eis minstens één dat moet slagen en één dat moet falen | Ja | Ja |
| F5 | Bij een eis met gebruikte attributen melden of elk gebruikt attribuut met input door een eigen eis gedekt is | Nee | Ja; zelf een regel voorstellen later |
| F6 | Afhankelijkheden tussen regels afleiden, tonen en waarschuwen als een voorliggende regel ontbreekt | Als lijst | Als lijst; graaf later |
| F7 | Regressie-, afhankelijkheids- en consistentietest met direct resultaat | Met een testknop | Bij elke invoer |
| F8 | Zoeken, filteren en teruglezen in gewone taal | Teruglezen | Zoeken, filteren en teruglezen; opdrachten in gewone taal later |
| F9 | Visualiseren van samenhang, dekking en controleresultaten | Controle-overzicht | Zie hoofdstuk 7 |
| F10 | Export van het specificatiepakket | Ja | Ja |
| F11 | Versiebeheer en wijzigingshistorie | Versienummer bij export | Wijzigingshistorie met PROV in de app; versies via export |
| F12 | Publicatie via Git en w3id.org | Nee | Nee; met de hand |
| F13 | Attributen zonder input berekenen met afleidingsregels, en de uitkomst tonen en testen | Ja | Ja |
| F14 | Stromen vastleggen, per attribuut afleiden of het input, output of intern is en via welke stroom het binnenkomt, de combinatie tonen en de consistentiecheck uitvoeren (paragraaf 4.2) | Ja | Ja |
| F15 | Formules en voorwaarden invoeren in rekenmachine-notatie en offline uitrekenen, met eenheidscontrole | Ja; eenheidscontrole bij optellen, aftrekken en vergelijken | Ja; dimensieanalyse met QUDT |
| F16 | AI-voorstellen voor specificaties. Voorwaarden: de app blijft bruikbaar zonder AI; AI stelt voor en de gebruiker beslist, vastgelegd met PROV; een voorstel wordt pas een regel als de testgevallen slagen; alleen de specificatie gaat naar de AI, nooit berichtgegevens | Nee | Nee; latere versie |
| F17 | Eisen op referentiedata vastleggen bij hun externe stroom, testen met handinvoer en apart opnemen in het pakket | Ja | Ja |

**Niet-functionele eisen**

| Code | Eis |
| --- | --- |
| N1 | Werkt zonder internettoegang, ook na herstart (in de PoC: doet geen netwerkverzoeken; offline na herstart vanaf versie 1) |
| N2 | Draait in de browser en op de desktop, zonder software te installeren |
| N3 | Een nieuwe gebruiker legt binnen 10 minuten een attribuut met kwaliteitseis vast |
| N4 | De test na een invoer is binnen 2 seconden klaar, bij een specificatie tot 200 attributen en 500 eisen (aanname; te toetsen in de PoC) |
| N5 | Gegevens blijven op het apparaat |
| N6 | Toegankelijk volgens WCAG 2.1 AA (streefniveau, met een toegankelijkheidstoets voor de oplevering van versie 1) |

## 4. Data-architectuur

De DataModeller beschrijft de gegevens die in een dataproduct worden uitgewisseld, en hoe die ontstaan. Een dataproduct hoort bij een gegevensdeelovereenkomst (GDO): een afspraak tussen een dataleverancier en een data-afnemer over welke gegevens worden geleverd en aan welke kwaliteitseisen ze moeten voldoen. Het dataproduct ontstaat uit een of meer inputstromen, zoals het bericht van de leverancier en een opvraging bij een register. Onderweg worden de gegevens gecontroleerd en worden waarden berekend.

| Begrip | Betekenis | Vastgelegd met |
| --- | --- | --- |
| GDO | Afspraak tussen leverancier en afnemer over een dataproduct | `odrl:Agreement`, met `odrl:assigner` (leverancier), `odrl:assignee` (afnemer) en het dataproduct als `odrl:target`; uitgewerkt volgens ODRL-AP-NL |
| Dataproduct | Wat de afnemer ontvangt: de outputstroom | `dcat:Dataset` volgens DCAT-AP-NL 3.0, met `prov:wasDerivedFrom` naar de inputstromen en `dct:conformsTo` naar het pakket en de outputshapes |
| Inputstroom | Een weg waarlangs gegevens binnenkomen | `dcat:Dataset` met `dct:type` uit de waardelijst Stroomtype (Bericht, Opvraging, Deskundigenbeoordeling), `dct:publisher`, `dct:description` en `dct:conformsTo` naar zijn shapes |
| Gegevensverzameling | Een soort knoop in een bericht, zoals Diertransport of Dier | `rdfs:Class` met `skos:prefLabel` en `skos:definition` |
| Attribuut | Een gegeven van een gegevensverzameling | `rdf:Property` met `skos:prefLabel`, `skos:definition`, eventueel eenheid, en een definitie als SHACL property shape |
| Shape van een stroom | Welke attributen van een gegevensverzameling in die stroom zitten | `sh:NodeShape` met `sh:targetClass` en `sh:property` naar de definities |

Het dataproduct wordt in de PoC en versie 1 niet als `dprod:DataProduct` (DPROD) beschreven (B33). DPROD is nog een bèta, en zijn ports zijn toegangsdiensten (`dcat:DataService`), geen stromen. Is DPROD formeel vastgesteld, dan kan een `dprod:DataProduct` naast de `dcat:Dataset` komen, met een eigen IRI.

**Metadata van het dataproduct.** De app vraagt de velden die DCAT-AP-NL 3.0 verplicht stelt, onder meer titel (`dct:title`), beschrijving (`dct:description`) en uitgever (`dct:publisher`). Een distributie, zoals een berichtformaat of een API, is een `dcat:Distribution`. De toets van de export tegen de validatieregels van DCAT-AP-NL volgt later.

**Opbouw van dit hoofdstuk.** Eerst de attribuutdefinitie (4.1), dan stromen en de afleiding van input, output en kanaal (4.2), de kwaliteitseis en de rollen daarin (4.3), afleidingsregels en formules (4.4), het Raamwerk Gegevenskwaliteit (4.5), testgevallen (4.6), volgorde en afhankelijkheden (4.7), de koppeling aan berichten (4.8) en de standaarden (4.9).

### 4.1 Raamwerk Attribuutdefinitie

Het Raamwerk Attribuutdefinitie legt vast hoe een attribuut wordt gedefinieerd. Het geldt voor elk attribuut, met en zonder input.

| Onderdeel | Inhoud | Vastgelegd met |
| --- | --- | --- |
| Basis | Naam en definitie | `skos:prefLabel`, `skos:definition` op de `rdf:Property` |
| Variabelenaam | Naam in formules | De lokale naam van de attribuut-IRI, zoals `aantal_dieren` in `ex:aantal_dieren` |
| Datatype | Soort waarde, zie de tabel hieronder | `sh:datatype`, `sh:in` of `sh:class` in de definitie |
| Verplicht en meervoudigheid | Verplicht ja/nee; één of meer waarden | `sh:minCount` (0 of 1) en `sh:maxCount` (1 of geen) in de definitie |
| Eenheid | Grootheid en eenheid bij een hoeveelheid of bedrag | `qudt:hasQuantityKind`, `qudt:unit` op de `rdf:Property` |
| Meetwaarde | Aquo-kenmerken, alleen bij meetwaarden | Zie verderop |
| Oordeel bij een fout in de definitie | Standaard Blokkade, aan te passen | `sh:severity` in de definitie |

De definitie is één property shape per attribuut (`ex:def-aantal_dieren`). Elke stroom die het attribuut bevat, verwijst ernaar. Zo bestaat de definitie één keer en controleert dezelfde shape het attribuut in elke stroom. Datatype, verplicht, meervoudigheid en waardelijst zijn daarmee geen aparte soorten controle: ze zitten in de definitie.

**IRI's.** Een attribuut-IRI is stabiel: hernoemen verandert het label, niet de IRI. De app maakt bij een nieuw attribuut de IRI uit de naam (kleine letters, underscores), zodat de variabelenaam leesbaar is. De gebruiker kan de lokale naam bewust wijzigen; de app past dan alle formules aan.

**Datatypen.** De app toont de namen in de eerste kolom. Er zijn geen eigen datatypen.

| Naam in de app | Vastgelegd met |
| --- | --- |
| Ja/nee | `sh:datatype xsd:boolean` |
| Geheel getal | `sh:datatype xsd:integer` |
| Decimaal getal (exact) | `sh:datatype xsd:decimal` |
| Hoeveelheid | `sh:datatype xsd:decimal` of `xsd:double`, met `qudt:unit` en `qudt:hasQuantityKind` op het attribuut |
| Bedrag | `sh:datatype xsd:decimal`, met de valuta als `qudt:unit` (`unit:CCY_EUR`) en `qudt:hasQuantityKind quantitykind:Currency` op het attribuut (B30) |
| Tekst | `sh:datatype xsd:string`; een teken is tekst met `sh:maxLength 1` |
| Datum | `sh:datatype xsd:date` |
| Datum en tijd | `sh:datatype xsd:dateTime` |
| Duur | `sh:datatype xsd:duration` |
| Webadres of identificatie | `sh:datatype xsd:anyURI` |
| Waardelijst | `sh:in` met de begrippen uit een `skos:ConceptScheme`, en `dct:source` naar die lijst |
| Verwijzing naar gegeven | `sh:class` met de gegevensverzameling waarnaar verwezen wordt, en `sh:nodeKind sh:IRI` |

**Meetwaarden volgens Aquo.** Een hoeveelheid die een meetwaarde is, kan de kenmerken van de Aquo-standaard krijgen. Deze kenmerken zijn optioneel.

| Kenmerk | Betekenis | Voorbeeld | Vastgelegd met |
| --- | --- | --- | --- |
| Grootheid | Wat gemeten wordt | Concentratie | `qudt:hasQuantityKind` (QUDT), en `iop:hasProperty` naar het Aquo-begrip |
| Parameter | De stof of het kenmerk dat gemeten wordt | Ammoniak | `iop:hasObjectOfInterest` |
| Eenheid | Als QUDT unit | `unit:PPM` | `qudt:unit` |
| Hoedanigheid | Vorm of fractie van de parameter | | `iop:hasConstraint` |
| Compartiment | Het milieudeel | Lucht | `iop:hasMatrix` |
| Waardebepalingsmethode | Hoe de waarde is bepaald | | `dct:conformsTo` |
| Waardebewerkingsmethode | Bewerking van de waarde | Gemiddelde | `iop:hasStatisticalModifier` |
| Meetperiode | Verwijzing naar een begin- en een eindtijdattribuut | | Nog niet in het pakket (O7) |

De Aquo-kenmerken staan op de `rdf:Property` van het attribuut, dat daarvoor ook een `iop:Variable` is volgens het I-ADOPT-raamwerk (B31). De waarden zijn begrippen uit de Aquo-domeintabellen, met de IRI's van Aquo; de app maakt er geen eigen IRI's voor. Een tijdseenheid in de eenheid, zoals "per maand", is geen meetperiode. De app meldt gelijke namen met een andere grootheid (homoniemen).

### 4.2 Stromen, input, output en kanaal

Input, output en kanaal worden niet per attribuut ingevoerd, maar volgen uit de stromen. Daarmee valideert de app het proces: wat binnenkomt, wat eruit gaat en langs welke weg.

- Een attribuut is **input** als het in een shape staat van een inputstroom (een stroom waarvan het dataproduct is afgeleid).
- Een attribuut is **output** als het in een outputshape van het dataproduct staat.
- Het **kanaal** is het type van de inputstroom: Bericht, Opvraging of Deskundigenbeoordeling.
- Een attribuut zonder input wordt **berekend** met een afleidingsregel (paragraaf 4.4). Staat het niet in de output, dan is het intern.
- Een attribuut zonder input en zonder afleidingsregel heeft **geen herkomst**: de productiecontrole en de afnemer krijgen er nooit een waarde voor.

De app leidt dit af met een SPARQL-vraag over het pakket (`tools/input-output.rq`). Herkomst en ontvangst worden beschreven als `dct:description` van de stromen en van het dataproduct.

Uit input, output en afleidingsregel volgt een van vijf rollen. De consistentiecheck in de laatste kolom meldt een afwijking, maar houdt het opslaan niet tegen. De testgevallen van de afleidingsregel borgen dat de berekening klopt. Of de uitkomst ook aannemelijk is, toetst een eis op het berekende attribuut (zie hieronder).

| Input | Output | De app toont | Consistentiecheck |
| --- | --- | --- | --- |
| Ja | Ja | Doorgeleverd | Heeft geen afleidingsregel |
| Ja | Nee | Alleen input | Heeft geen afleidingsregel; wordt gelezen door minstens één eis of afleidingsregel |
| Nee | Nee | Intern berekend | Heeft precies één afleidingsregel; wordt gelezen of getoetst door minstens één eis, of gelezen door een andere afleidingsregel |
| Nee | Ja | Berekend | Heeft precies één afleidingsregel |
| Nee | Ja of nee | Geen herkomst | Altijd een melding met oordeel Blokkade: neem het attribuut op in een stroom of maak een afleidingsregel |

Daarnaast controleert de app:

- **Een externe stroom** (Opvraging of Deskundigenbeoordeling) heeft een uitgever en een beschrijving.
- **Doorgeleverd via een externe stroom** geeft een waarschuwing: de afnemer krijgt dan een waarde die niet met het bericht is meegekomen.
- **Een eis die een attribuut zonder herkomst toetst**, geeft meteen een melding met oordeel Blokkade: invoeren en opslaan gaan door, de export niet (paragraaf 8.7).
- **Een attribuut zonder output** dat door geen eis en geen afleidingsregel wordt gelezen, en door geen eis wordt getoetst, is overbodig.

De app begint bij de attributen met output: dat is wat leverancier en afnemer in de GDO hebben afgesproken. Daarna toont hij wat nodig is om die te berekenen of te controleren.

**Eis op een berekend attribuut (B34).** Een eis mag een berekend attribuut toetsen, zoals "de ammoniakemissie per hectare is hoogstens 100 kg". Zo'n eis toetst niet of de berekening klopt, maar of de invoer samen een aannemelijke uitkomst geeft. Dat is nodig zodra een kengetal binnen de GDO berekend wordt. Een keten met een rekenhart, zoals melkveehouders die opgaven leveren waaruit een kengetal voor de overheid wordt berekend, kan op twee manieren in GDO's liggen:

| Opzet | GDO's | Rol van het rekenhart | Waar het kengetal ontstaat | Eis op het kengetal |
| --- | --- | --- | --- | --- |
| Twee contracten | A: leveranciers naar rekenhart; B: rekenhart naar afnemer | Partij: afnemer in A, leverancier in B | Berekend in A, aangeleverd in B | In A een eis op een berekend attribuut, uitgevoerd door het rekenhart; in B een gewone eis op een attribuut met input |
| Eén contract met tussenservice | Eén GDO: leveranciers naar afnemer | Geen partij: een tussenservice die het dataproduct levert, als `dcat:DataService` met de exploitant als `dct:publisher` | Berekend binnen de GDO | Eis op een berekend attribuut, uitgevoerd door de tussenservice namens de afnemer |

De afspraak over het kengetal is in beide opzetten dezelfde; alleen wie hem uitvoert verschilt. De app legt de eis daarom op dezelfde manier vast, welke opzet het ook is. Hoe de tussenservice verder in de GDO staat, hoort bij O4.

- **Plaats.** De eis hoort bij de shape in `shapes.ttl` waaraan de afleidingsregels van de gegevensverzameling hangen. De productiecontrole voert hem uit na de regels (paragraaf 5.2), ook als de regel een waarde uit een externe stroom leest: die waarde is dan al nodig om te rekenen.
- **Voorliggende eisen.** De eis erft alle condities van de regel die het attribuut berekent, als `dct:requires` (paragraaf 4.7). Draait de regel niet omdat de invoer al is afgekeurd, dan is de eis niet vastgesteld, in plaats van stil geslaagd.
- **Soort controle.** Elke soort uit de catalogus, behalve Externe beoordeling: een berekende waarde komt niet uit een externe stroom.
- **Oordeel.** Elk oordeel kan. Bij Blokkade krijgt een regel die het attribuut leest een `sh:condition` naar de eis (paragraaf 4.4), zodat er niet verder gerekend wordt met een afgekeurde uitkomst.
- **Gevolg voor de leverancier.** De leverancier kan alleen zijn invoer herstellen of toelichten. De app toont daarom bij de eis waaruit het attribuut berekend wordt, en de melding bij afwijking noemt die invoer in gewone woorden.
- **Testgevallen.** De testgegevens vullen de invoer van de regel; de waarde zelf ontstaat door de regel (paragraaf 8.6).

### 4.3 De kwaliteitseis en de rollen daarin

Een kwaliteitseis is een SHACL property shape die ook een `dqv:Metric` is. Hij hoort bij de shape van de stroom waaruit het getoetste attribuut komt. Toetst hij een berekend attribuut, dan hoort hij bij de shape met de afleidingsregels van de gegevensverzameling (paragraaf 4.2).

| Onderdeel | Betekenis | Vastgelegd met |
| --- | --- | --- |
| Getoetst attribuut | Het attribuut waarover de eis gaat; precies één per eis; een attribuut met input of een berekend attribuut (paragraaf 4.2) | `sh:path` |
| Soort controle met parameters | Wat er getoetst wordt | De SHACL-constraint en zijn parameters, zoals `sh:minInclusive 1`, of een `sh:sparql`-constraint |
| Gebruikte attributen | Attributen waarvan de waarde nodig is voor de toets; nul of meer | Afgeleid uit de SPARQL van de constraint |
| Dimensie | Een NORA-kwaliteitsattribuut | `dqv:inDimension` |
| Oordeel | Wat er gebeurt als de controle faalt | `sh:severity` |
| Naam, doel en melding | In eigen woorden | `sh:name`, `dct:description`, `sh:message` |
| Voorliggende eisen | Eisen waarop deze eis steunt | `dct:requires` (paragraaf 4.7) |

Getoetst en gebruikt zijn rollen per eis, geen kenmerken van het attribuut. Hetzelfde attribuut kan in de ene eis getoetst attribuut zijn en in een andere gebruikt attribuut. Of een gebruikt attribuut uit het bericht komt, van buiten komt of berekend is, volgt uit paragraaf 4.2. Een eis die een attribuut uit een externe stroom gebruikt of toetst, hoort bij die externe stroom en is **extern uitgevoerd** (paragraaf 5.3).

### 4.4 Afleidingsregels en formules

Een attribuut zonder input wordt berekend met een afleidingsregel: een `sh:SPARQLRule` met een `sh:construct`, aan een shape (`sh:rule`) van de gegevensverzameling. De regel heeft:

- `sh:condition` naar elke Blokkade-eis en Blokkade-definitie van de attributen die hij leest. De regel draait alleen voor knopen die daaraan voldoen. Zo wordt er nooit gerekend met een waarde die al afgekeurd is, en ontstaat er geen tweede, misleidende melding.
- `sh:order` als er meer regels zijn en de een de uitkomst van de ander gebruikt.

In de productiecontrole draaien eerst de regels; ze voegen de berekende waarden toe aan het bericht. Daarna volgt de validatie.

**Formules en voorwaarden.** De gebruiker schrijft een berekening (formule) of een vergelijking die waar of onwaar is (voorwaarde) in rekenmachine-notatie. Een attribuut staat erin onder zijn variabelenaam. Voorbeelden: `totaalgewicht / aantal_dieren`, `sqrt(lengte^2 + breedte^2)` en `gemiddeld_gewicht_per_dier <= 1000`.

- Operatoren: `+`, `-`, `*` of `×`, `/` of `÷`, `^`, vergelijkingen (`=`, `<>`, `<`, `<=`, `>`, `>=`) en `and`, `or`, `not`.
- Functies met internationale namen: `sqrt`, `sin`, `cos`, `tan`, `ln`, `log`, `exp`, `abs`, `round`, `floor`, `ceil`, en de constante `pi`. De uitleg in de app is Nederlands.
- Een komma tussen cijfers is een decimale komma (`2,5`). Argumenten van een functie worden gescheiden met een puntkomma (`log(waarde; 10)`).

De grammatica en de vertaling naar SPARQL staan in `docs/Vocabulaire.md`.

**Eén uitvoering.** De app vertaalt de formule naar SPARQL met de W3C XPath-rekenfuncties (`math:pow`, `math:sqrt` en verder). Die SPARQL komt in het pakket en is leidend: de app voert hem in tests zelf uit, en de productiecontrole voert dezelfde SPARQL uit. De formule in rekenmachine-notatie staat alleen in het werkbestand van de app (paragraaf 5.1), zodat de gebruiker hem kan blijven bewerken. In het pakket staat hij als leesbare toelichting in `rdfs:comment`.

**Rekenregels.** De getalsemantiek is die van SPARQL 1.1. Delen van twee gehele getallen geeft een decimaal getal; rekenfuncties geven een `xsd:double`. De uitkomst van een afleidingsregel krijgt het datatype van het berekende attribuut; is dat een geheel getal, dan rondt de formule zelf af (ADR 0012). Een getal zonder eenheid heeft de eenheid van het attribuut waarmee het wordt vergeleken of opgeteld.

**Eenheidscontrole.** Bij optellen, aftrekken en vergelijken moeten de eenheden gelijk zijn; anders meldt de app een fout. Bij vermenigvuldigen, delen en functies controleert de PoC de eenheid niet en toont een waarschuwing. In versie 1 doet de app dimensieanalyse met de dimensievectoren van QUDT.

**Rekenkundige controle.** Een controle dat een attribuut gelijk is aan een berekening, is een voorwaarde met een tolerantie, zoals `abs(totaalbedrag - (bedrag_1 + bedrag_2)) <= 0,01`. Het is geen aparte soort.

### 4.5 Raamwerk Gegevenskwaliteit

Het Raamwerk Gegevenskwaliteit beschrijft hoe de kwaliteit van een attribuut wordt vastgelegd, getoetst en beoordeeld. Het bestaat uit de kwaliteitsdimensies van NORA en de soorten controle van de app.

| Begrip | Vastgelegd met |
| --- | --- |
| Hoofddimensie (NORA kwaliteitsdimensie) | `dqv:Category` |
| NORA-kwaliteitsattribuut | `dqv:Dimension`, met `dqv:inCategory` |
| Kwaliteitseis | `sh:PropertyShape` en `dqv:Metric` (paragraaf 4.3) |
| Kwaliteitsmeting | `dqv:QualityMeasurement` |

NORA noemt het niveau onder de kwaliteitsdimensies "kwaliteitsattributen". In de app heten die voluit "NORA-kwaliteitsattribuut", om verwarring met de attributen van een dataproduct te voorkomen. De IRI's zijn die van NORA zelf; de app maakt er geen eigen IRI's voor (B32). Welke IRI's dat precies zijn en hoeveel kwaliteitsattributen er zijn, staat nog open (O1).

**Soort controle.** Een soort controle is een invulhulp in de app: een formulier met parameters, een advies voor de dimensie, en een vertaling naar een SHACL-constraint. De catalogus is configuratie van de app en gaat niet mee in het pakket; in het pakket is de soort zichtbaar als de SHACL constraint component in het validatieresultaat.

| Soort controle | Wordt in het pakket | Standaarddimensie (advies) | PoC | Versie 1 |
| --- | --- | --- | --- | --- |
| Definitie (datatype, verplicht, meervoudigheid, waardelijst) | SHACL Core, in de attribuutdefinitie | Compleetheid, Juistheid | Ja | Ja |
| Formaatcontrole | `sh:pattern` | Juistheid | Ja | Ja |
| Lengtecontrole | `sh:minLength`, `sh:maxLength` | Juistheid | Ja | Ja |
| Bereikcontrole | `sh:minInclusive` en verwante termen | Juistheid | Ja | Ja |
| Consistentiecontrole (voorwaarde; ook rekenkundig) | `sh:sparql` | Consistentie | Ja | Ja |
| Referentiecontrole | `sh:sparql` in de shapes van de externe stroom | Juistheid | Ja | Ja |
| Externe beoordeling | Constraint in de shapes van de externe stroom | Plausibiliteit | Ja | Ja |
| Uniciteitscontrole (binnen één bericht) | `sh:sparql` | Identificeerbaarheid | Nee | Ja |
| Verwijzingscontrole | `sh:class` en `sh:sparql` | Consistentie | Nee | Ja |
| Controlegetalcontrole | | | Nee | Later: vraagt een vaste lijst rekenmethoden |
| Actualiteitscontrole | | | Nee | Later: vraagt een afspraak over "nu" |
| Herkomstcontrole | | | Nee | Later: vraagt een uitgewerkte bronspecificatie |

**Dimensie.** De dimensie staat op de eis zelf (`dqv:inDimension`), omdat de eis in DQV-termen de metriek is. De dekkingsmatrix telt per hoofddimensie via `dqv:inCategory`.

**Oordeel.** De gebruiker kiest per eis wat er gebeurt als de controle faalt; de app geeft advies. Per bericht telt het zwaarste oordeel. Een bericht zonder meldingen is Akkoord.

| Oordeel | Betekenis | Vastgelegd met |
| --- | --- | --- |
| Informatie | Ter kennisname | `sh:Info` |
| Waarschuwing | Mogelijk fout, nakijken | `sh:Warning` |
| Blokkade | Fout, bericht wordt niet verwerkt | `sh:Violation` |

**Meting.** De uitkomst van de controle is een SHACL-validatierapport: per fout een resultaat met knoop (`sh:focusNode`), attribuut (`sh:resultPath`), waarde (`sh:value`, waar van toepassing), oordeel en de eis (`sh:sourceShape`). Wie per eis en per knoop een meting wil vastleggen, maakt er een `dqv:QualityMeasurement` van met `dqv:isMeasurementOf` naar de eis, `dqv:computedOn` naar de knoop en `dqv:value` waar of onwaar. Een meting zonder waarde is **niet vastgesteld**: dat geldt voor een eis die zelf geen resultaat geeft en via `dct:requires` steunt op een eis die voor dezelfde knoop faalde of daar zelf niet vastgesteld is (paragraaf 4.7). Controles op het niveau van een heel bericht (zoals een totaal aantal knopen) komen later.

**Beschrijving.** Elke eis heeft naast de formele regel een naam (`sh:name`), een doel (`dct:description`) en een melding bij falen (`sh:message`). De app leest de formele regel terug als zin en zet die ernaast; de gebruiker bevestigt dat beide hetzelfde zeggen.

### 4.6 Testgevallen

Testgevallen volgen het manifestformaat van de W3C SHACL-testsuite. Daardoor kan iedereen ze met een gewone SHACL-testrunner uitvoeren.

| Onderdeel | Vastgelegd met |
| --- | --- |
| Lijst van testgevallen | `mf:Manifest` met `mf:entries` |
| Testgeval | `sht:Validate`, met `rdfs:label`, en `dct:subject` naar de eis of afleidingsregel die het test |
| Testgegevens | Een los Turtle-bestand: een miniatuurbericht (`sht:dataGraph`) |
| Shapes | `sht:shapesGraph` naar de shapes van de stroom |
| Verwachting | `mf:result` met het verwachte validatierapport |
| Toelichting | `rdfs:comment` |

**Uitvoeren.** Eerst draaien de regels uit de shapes op de testgegevens, dan volgt de validatie. Het testgeval slaagt als het rapport overeenkomt met de verwachting: `sh:conforms` gelijk, en dezelfde resultaten, vergeleken op knoop, attribuut, oordeel, eis, constraint component en waarde. Meldingsteksten tellen niet mee. Waarden worden op waarde vergeleken, niet op schrijfwijze.

**Soorten testgevallen.**

- Elke eis heeft minstens één testgeval dat moet slagen en één dat moet falen. Meer mag, bijvoorbeeld voor de grenzen van een bereik.
- Een testgeval voor **niet vastgesteld** verwacht dat de voorliggende eis faalt en de afhankelijke eis geen resultaat geeft. Het commentaar legt uit welke eis daardoor niet vastgesteld is.
- Een testgeval voor een **afleidingsregel** gebruikt een kleine extra shape die de verwachte uitkomst controleert, met `sh:minInclusive` en `sh:maxInclusive` (of een tolerantie). De verwachting is dan conform.
- Testgevallen voor **extern uitgevoerde eisen** gebruiken de shapes van de externe stroom. De gebruiker vult de externe waarde met de hand in de testgegevens in, alsof het register is opgevraagd.

Attributen zonder input krijgen geen testwaarde: de regels berekenen ze, zodat elk testgeval ook de afleidingen test. Een eis zonder beide soorten testgeval geeft meteen een melding met oordeel Blokkade: invoeren en opslaan gaan door, de export niet (paragraaf 8.7).

In de PoC draaien de testgevallen met een testknop. In versie 1 draaien bij elke invoer de testgevallen van de gewijzigde regel en van alle regels die erop steunen (F7, N4); bij export draaien alle testgevallen.

### 4.7 Volgorde en afhankelijkheden

De gebruiker kiest geen volgorde. De app leidt de afhankelijkheden af uit wat elke regel en eis leest, en legt ze in standaardtermen vast:

- Een afleidingsregel krijgt `sh:condition` naar de Blokkade-eisen en Blokkade-definities van de attributen die hij leest. Leest hij een berekend attribuut, dan krijgt hij een hogere `sh:order` dan de regel die dat attribuut berekent.
- Een eis krijgt `dct:requires` naar de Blokkade-eisen en Blokkade-definities van de attributen die hij gebruikt, behalve die van het attribuut dat hij zelf toetst. Gebruikt of toetst hij een berekend attribuut, dan erft hij alle condities van de regel die het berekent, ook die op zijn eigen attribuut.

SHACL-validatie zelf heeft geen volgorde. De volgorde zit dus alleen in de regels, en "niet vastgesteld" wordt na de validatie afgeleid uit het rapport en `dct:requires`. Die afleiding werkt door langs `dct:requires`: steunt eis C op eis A, en is A bij een knoop niet vastgesteld omdat A op een gefaalde eis B steunt, dan is ook C daar niet vastgesteld. Een eis die zelf een resultaat geeft, is gefaald, niet onvastgesteld. Een kringloop tussen regels blokkeert de export.

### 4.8 Koppeling aan berichten

Een bericht is een RDF-graaf. De IRI van een gegevensverzameling is de klasse van de knopen in die graaf, en de IRI van een attribuut is het predicaat waarmee de waarde in het bericht staat. Zo heeft elke shape direct een `sh:targetClass` en een `sh:path`, zonder aparte koppeltabel.

| Begrip | Betekenis |
| --- | --- |
| Bericht | Eén RDF-graaf die als geheel wordt aangeboden en beoordeeld; het zwaarste oordeel geldt voor de hele graaf |
| Knoop | Een knoop met als `rdf:type` de IRI van een gegevensverzameling |
| Gegeven | Eén waarde van één attribuut van één knoop |
| Werkgraaf | Het bericht plus de berekende waarden (na de regels); hierop draait de validatie |
| Output | De werkgraaf, beperkt tot de attributen in de outputshapes; te controleren met `shapes-output.ttl` |

**Waarden met structuur.**

| Soort | Vorm in het bericht |
| --- | --- |
| Bedrag, Hoeveelheid | `xsd:decimal` (of `xsd:double` als de definitie dat zegt), zonder eenheid; de eenheid staat bij het attribuut |
| Waardelijst | IRI van een begrip uit de opgegeven waardelijst |
| Verwijzing naar gegeven | IRI van een knoop in hetzelfde bericht, met als type de gegevensverzameling uit de definitie |
| Meerdere waarden | Herhaald predicaat, één drietal per waarde; geordende lijsten (`rdf:List`) later |

Berichten in een ander formaat dan RDF worden buiten de app omgezet. Gebruiken berichten al een bestaand vocabulaire, dan kunnen de attributen die bestaande IRI's gewoon hergebruiken: een attribuut is een `rdf:Property` en hoeft niet in een eigen namespace te staan.

### 4.9 Standaarden

Het pakket gebruikt alleen deze standaarden.

| Standaard | Gebruik |
| --- | --- |
| RDF 1.1 en Turtle | Alle bestanden; berichten als RDF-graaf |
| RDFS en OWL | Gegevensverzamelingen als klasse, attributen als eigenschap; `owl:imports` tussen de bestanden van het pakket |
| XML Schema-datatypen | Datatypen van waarden |
| SKOS | Namen, definities, waardelijsten (waaronder Stroomtype) |
| SHACL en SHACL-SPARQL | Attribuutdefinities, kwaliteitseisen, meldingen |
| SHACL Advanced Features (W3C Note), regels | Afleidingsregels (`sh:SPARQLRule`, `sh:condition`, `sh:order`); het vervolg is SHACL 1.2 Inference Rules |
| SPARQL 1.1 | Constraints, afleidingen, afleiden van input en output |
| XPath and XQuery Functions 3.1 (math) | Rekenfuncties in formules |
| Testmanifest van de W3C SHACL-testsuite (`mf:`, `sht:`) | Testgevallen |
| DQV | Hoofddimensies, NORA-kwaliteitsattributen, eisen als metriek, metingen |
| ODRL 2.2 | De GDO als `odrl:Agreement`, uitgewerkt volgens ODRL-AP-NL |
| DCAT 3 en DCAT-AP-NL 3.0 | Dataproduct en stromen als `dcat:Dataset`; versie van het pakket |
| DCMI Terms | Beschrijvingen, `dct:conformsTo`, `dct:type`, `dct:requires`, `dct:subject`, metadata van het pakket |
| PROV-O | Afleiding van het dataproduct uit de stromen; herkomst van metingen en wijzigingen |
| QUDT | Grootheden, eenheden en valuta (`unit:CCY_...`) |
| Aquo | Opbouw van meetwaarde-attributen; begrippen uit de domeintabellen |
| I-ADOPT (RDA) | Vastleggen van de Aquo-kenmerken op een attribuut |
| NORA Raamwerk Gegevenskwaliteit | Kwaliteitsdimensies en -kwaliteitsattributen |

Twee waardelijsten publiceert het project zelf als SKOS: Stroomtype (`https://w3id.org/datamodeller/stroomtype#`) en later eventueel andere. Dat zijn gewone waardelijsten, geen uitbreidingen van een standaard.

## 5. Applicatiearchitectuur

De app bestaat uit vier lagen. Alleen de kern werkt met SPARQL en SHACL; presentatie en diensten gebruiken dezelfde functies, zodat formulier, zinnen en visualisaties altijd hetzelfde laten zien.

| Laag | Inhoud |
| --- | --- |
| Presentatie | Formulieren, teruggelezen zinnen, visualisaties en tabellen |
| Diensten | CRUD, consistentiecheck, afhankelijkheden, testen, export en import |
| Kern | RDF-store, SPARQL-engine met de `math:`-functies, SHACL-engine, uitvoering van regels, formuleparser met vertaling naar SPARQL, generator van het pakket |
| Opslag | Lokale opslag en bestanden |

De configuratie van de app is data en wordt als bestanden geladen: de catalogus van soorten controle, de controles op de specificatie zelf (metashapes), de NORA-dimensies en de zinssjablonen. Die bestanden kunnen zonder nieuwe release vervangen worden. Het specificatiepakket is het enige dat de app verlaat.

### 5.1 Specificatiepakket en werkbestand

Het pakket is een map met deze bestanden. `voorbeelden/diertransport/` is het uitgewerkte voorbeeld.

| Bestand | Inhoud |
| --- | --- |
| `pakket.ttl` | Pakketgegevens (`dct:Standard`, versie), de GDO, het dataproduct en de stromen |
| `model.ttl` | Gegevensverzamelingen en attributen, met hun definities als property shapes |
| `shapes.ttl` | Shapes van de berichtstroom met de kwaliteitseisen, en de afleidingsregels. Dit voert de productiecontrole uit |
| `shapes-extern.ttl` | Shapes en eisen van de externe stromen. Dit voert het systeem uit dat de referentiedata controleert |
| `shapes-output.ttl` | Shapes van wat de afnemer ontvangt |
| `tests/manifest.ttl` | De testgevallen, met de testgegevens in `tests/data/` en eventuele verwachtingsshapes in `tests/verwacht/` |

Naast het pakket houdt de app een **werkbestand** bij met wat alleen de app nodig heeft om te bewerken: de formules en voorwaarden in rekenmachine-notatie, de gekozen soort controle per eis, de gegevensverzameling van een attribuut dat nog in geen stroom staat, en de zinnen die de gebruiker heeft bevestigd (paragraaf 8.5). Daarin staan de eigen termen uit het Vocabulaire, paragraaf 6.1 (ADR 0006). Het werkbestand gaat niet mee in het pakket. Zonder werkbestand kan de app een pakket nog steeds inlezen; de formules zijn dan alleen als SPARQL te zien, de soort controle leidt de app af uit de constraint, en geen zin is bevestigd.

De enige andere plek met eigen termen is de **configuratie** van de app (`app/configuratie/`: catalogus van soorten controle, metashapes, sjablonen). Die beschrijft hoe de app werkt, niet een specificatie, en gaat ook niet mee in het pakket. De termen staan in het Vocabulaire, paragraaf 6.

### 5.2 Minimumeisen aan de productiecontrole

De engine die het pakket uitvoert, moet:

1. SHACL Core en SPARQL-based constraints (`sh:sparql`) ondersteunen;
2. de afleidingsregels uitvoeren: als SHACL-regels, of door elke `sh:construct` als SPARQL `CONSTRUCT` uit te voeren voor de doelknopen van zijn shape die aan de `sh:condition`-shapes voldoen, in de volgorde van `sh:order`, met de XPath-rekenfuncties (`math:`);
3. eerst de regels uitvoeren en daarna valideren;
4. "niet vastgesteld" afleiden uit het rapport en `dct:requires`;
5. de testgevallen uit `tests/manifest.ttl` uitvoeren met de verwachte uitkomsten, voordat het pakket in gebruik gaat;
6. metingen van extern uitgevoerde eisen van andere systemen aannemen en meetellen in het oordeel per bericht.

Punt 5 is de conformiteitstoets. Zo blijkt dat de engine hetzelfde uitvoert als de app, ook waar de rekenfuncties in een andere programmeertaal zijn geïmplementeerd. De referentie-engine is pySHACL, met `tools/conformiteit.py`: pySHACL voert SHACL Core, SPARQL-constraints en SHACL-regels uit, en het script registreert de `math:`-functies. Apache Jena voert SHACL Core en SPARQL-constraints uit; de regels gaan daar via punt 2 als `CONSTRUCT`.

### 5.3 Extern uitgevoerde eisen

Eisen op referentiedata horen in de GDO, maar worden op andere systemen gecontroleerd.

- De externe stroom staat in `pakket.ttl` als `dcat:Dataset` met `dct:type` Opvraging of Deskundigenbeoordeling, en zijn shapes en eisen staan in `shapes-extern.ttl`.
- In de app wordt zo'n eis gespecificeerd en getest zoals elke andere eis; de gebruiker vult de externe waarde met de hand in de testgegevens in.
- Het systeem dat de referentiedata controleert, voert `shapes-extern.ttl` uit op het bericht, verrijkt met de opgevraagde waarden, en levert het rapport of de metingen aan de productiecontrole.

### 5.4 Versienummer

Het pakket krijgt een versienummer in drie delen (`dcat:version`), bijvoorbeeld 2.1.0. Het eerste deel gaat omhoog als berichten anders beoordeeld kunnen worden, zoals bij een nieuwe eis of een strenger oordeel. Het tweede deel gaat omhoog bij een uitbreiding die bestaande uitkomsten niet verandert. Het derde deel gaat omhoog bij alleen tekstwijzigingen. Zo ziet de afnemer aan het nummer of de productiecontrole andere uitkomsten kan geven. In versie 1 stelt de app het nieuwe versienummer voor op basis van de verschillen met de vorige export.

## 6. Technische architectuur

De app is een Progressive Web App (PWA) die volledig in de browser draait, ook op de desktop, zonder installatie van software. Alle RDF-verwerking gebeurt lokaal. Ontwikkelkeuzes zoals bouwgereedschap, testframework en versies van bibliotheken staan als ADR in `docs/adr/`.

| Laag | Keuze | Waarom |
| --- | --- | --- |
| Verpakking | PWA met service worker (vanaf versie 1; de PoC draait lokaal zonder netwerkverzoeken) | Werkt offline, geen installatierechten nodig |
| UI | TypeScript met Svelte | Vooral formulieren met directe controle; tweerichtingsbinding en een kleine runtime |
| RDF-store en Turtle | N3.js | RDF in het geheugen, lezen en schrijven; levert de RDF/JS-dataset die shacl-engine nodig heeft |
| SPARQL | Comunica, met de `math:`-functies als extensiefuncties | SPARQL 1.1 in de browser; Comunica heeft de `math:`-functies niet ingebouwd, de app registreert ze |
| SHACL | shacl-engine, met een eigen validatie voor `sh:sparql` die de SPARQL-engine van de app gebruikt | SHACL Core en SPARQL-based constraints in de browser; de SPARQL-module van shacl-engine heeft een eigen Comunica zonder de `math:`-functies, dus vervangt de app die module via de optie `validations` (ADR 0001) |
| Regels | Eigen uitvoering: per regel de condities controleren met shacl-engine en de `sh:construct` uitvoeren met Comunica | shacl-engine voert geen SHACL-regels uit |
| Formules | Eigen parser volgens de grammatica in het Vocabulaire | Decimale komma en puntkomma; vertaling naar SPARQL |
| Opslag | IndexedDB, met `navigator.storage.persist()` | Blijft bewaard zonder server; export als Turtle |
| Visualisatie | D3 en/of Cytoscape.js (versie 1) | Bomen, grafen en matrices |
| Taal | Vaste zinssjablonen | Werkt offline, zonder taalmodel |
| Referentie-engine | pySHACL met `tools/conformiteit.py` (alleen voor ontwikkeling en conformiteit, niet in de app) | Voert SHACL Core, SPARQL-constraints en SHACL-regels uit |

Door de offline werking gebruikt de app geen externe lettertypen, CDN's of API's.

**Eerste technische test.** Of N3.js, Comunica en shacl-engine samen het voorbeeld Diertransport uitvoeren met dezelfde uitkomsten als de referentie-engine, wordt getoetst vóór de bouw van de PoC (zie de backlog). Lukt dat niet, dan valt de keuze opnieuw open.

## 7. Gebruikersinteractie

Elke functie is bereikbaar via een formulier, via vaste zinnen in gewone taal en via een visualisatie. Ze werken op dezelfde gegevens.

**Gecontroleerde taal.** Vaste sjablonen zetten definities, regels en SHACL-meldingen om in Nederlandse zinnen. In een latere versie herkent de app eenvoudige opdrachten en vertaalt die naar vaste SPARQL-vragen. Er wordt geen taalmodel gebruikt.

**Beschrijving naast de formele regel.** De app leest elke formele regel terug als zin en zet die naast de beschrijving van de gebruiker. De gebruiker bevestigt dat beide hetzelfde zeggen.

**Visualisaties**

| Visualisatie | Beantwoordt de vraag | PoC | Versie 1 |
| --- | --- | --- | --- |
| Controle-overzicht per oordeel | Wat moet ik nu oplossen? | Ja | Ja |
| Stromen en attributen (input, output, berekend) | Wat komt binnen, wat gaat eruit? | Als tabel | Als schema |
| Dekkingsmatrix attribuut × hoofddimensie | Waar ontbreken eisen? | Nee | Ja |
| Afhankelijkheden van regels en eisen | Welke regel steunt op welke? | Als lijst | Als tabel; graaf later |
| Boom van kwaliteitsdimensies | Hoe is het NORA-raamwerk opgebouwd? | Nee | Later |
| Uitkomst van testgevallen per eis | Doet de regel wat ik bedoel? | Als lijst | Later als visualisatie |

Elke visualisatie heeft ook een tabelweergave en een korte tekstuele samenvatting.

## 8. GUI

Dit is de eerste schets van de GUI voor de PoC. Een uitgewerkte schets van de schermen met het voorbeeld Diertransport staat in de [GUI-schets](https://claude.ai/artifact/DzG67z1kUgQgPjmPUpTZgG). De schermen zijn in Svelte gebouwd (B20) en gebruiken alleen functies van de dienstenlaag (hoofdstuk 5).

### 8.1 Uitgangspunten

- **Begrippen uit de PSA, geen RDF.** De app toont namen als Gegevensverzameling, Attribuut, Kwaliteitseis, Oordeel en Blokkade. IRI's, prefixen en SHACL-termen verschijnen niet. De variabelenaam is het enige technische dat de gebruiker ziet, omdat hij die in formules gebruikt.
- **Begin bij de output.** Het werk volgt de volgorde van paragraaf 4.2: eerst de afspraak (GDO en dataproduct), dan wat de afnemer ontvangt, dan de stromen die het leveren, en pas daarna de eisen, afleidingsregels en testgevallen.
- **Het attribuut is het middelpunt.** Op het scherm van een attribuut staat alles wat erover gaat: de definitie, de stroom waarlangs het binnenkomt, de eisen die het toetsen of gebruiken, de afleidingsregel en de testgevallen. Van daaruit voegt de gebruiker een eis of afleidingsregel toe. Zo legt een nieuwe gebruiker een attribuut met kwaliteitseis vast zonder van scherm te wisselen (N3).
- **Formulier, zin en tabel op één scherm.** Onder elk formulier staat de teruggelezen zin (hoofdstuk 7), die meeverandert bij elke invoer. Wat de app afleidt, zoals de rol van een attribuut, de gebruikte attributen en de voorliggende eisen, staat ernaast als vast gegeven met een korte uitleg waarom.
- **Melden, niet tegenhouden.** Opslaan lukt altijd. Meldingen over de specificatie (F3, F14) staan bij het onderdeel waar ze over gaan en in het controle-overzicht. Alleen de export wordt tegengehouden, door de fouten uit paragraaf 4.2, 4.6 en 4.7.
- **Formulieren uit de catalogus.** De velden van een soort controle komen uit de catalogus in de configuratie (paragraaf 5), niet uit vaste schermcode.

### 8.2 Indeling van het scherm

| Vlak | Inhoud |
| --- | --- |
| Kopbalk | Naam en versie van de specificatie; de knoppen Testen en Exporteren; per oordeel het aantal meldingen (Blokkade, Waarschuwing, Informatie), als knop naar het controle-overzicht |
| Navigatie (links) | De onderdelen in de volgorde van het werk, met per onderdeel het aantal meldingen |
| Werkvlak | Lijst of formulier van het gekozen onderdeel, met de teruggelezen zin en de afgeleide gegevens |
| Meldingenregel (onder) | De uitkomst van de laatste actie, zoals "9 van 9 testgevallen geslaagd", ook voor schermlezers |

Op een smal scherm klapt de navigatie in tot een menuknop.

### 8.3 Navigatie en hoofdschermen

| Onderdeel in de navigatie | Scherm | Wat de gebruiker er doet |
| --- | --- | --- |
| Overzicht | Startscherm van de specificatie | Ziet de GDO, het dataproduct, de stromen in één regel per stroom, en de meldingen per oordeel; gaat van daar naar het werk |
| Afspraak | GDO en dataproduct | Legt leverancier, afnemer en de metadata van het dataproduct vast (DCAT-AP-NL: titel, beschrijving, uitgever) |
| Stromen | Lijst van inputstromen en de tabel stromen en attributen | Legt per stroom het type (Bericht, Opvraging, Deskundigenbeoordeling), uitgever, beschrijving en attributen vast; ziet per attribuut de rol (8.4) |
| Gegevens | Boom van gegevensverzamelingen met hun attributen; scherm per attribuut | Legt de definitie vast volgens het Raamwerk Attribuutdefinitie; voegt vanaf het attribuut eisen en een afleidingsregel toe |
| Eisen | Lijst van alle kwaliteitseisen, gegroepeerd per stroom | Zoekt een eis op; opent het formulier (8.5) |
| Afleidingsregels | Lijst van afleidingsregels in volgorde van uitvoering | Opent het formulier (8.5) |
| Testgevallen | Lijst per eis en per afleidingsregel, met uitkomst | Legt testgevallen vast (8.6) en draait ze |
| Controle | Controle-overzicht, afhankelijkheden, testuitkomsten | Ziet wat opgelost moet worden (8.7) |
| Exporteren | Exportscherm | Ziet wat de export tegenhoudt, kiest het versienummer, exporteert (8.8) |

Vóór een specificatie geopend is, toont de app een beginscherm met Nieuwe specificatie, Specificatie openen (een pakket met of zonder werkbestand) en de laatst geopende specificaties.

### 8.4 Stromen en de rol van een attribuut

De gebruiker kiest bij een stroom welke attributen erin zitten, en bij het dataproduct welke attributen de afnemer ontvangt. De rol van elk attribuut leidt de app daaruit af (paragraaf 4.2). De tabel stromen en attributen heeft per attribuut een rij:

| Kolom | Inhoud in het voorbeeld (Gemiddeld gewicht per dier) |
| --- | --- |
| Attribuut en gegevensverzameling | Gemiddeld gewicht per dier, bij Diertransport |
| Komt binnen via | Geen stroom |
| Gaat naar de afnemer | Ja |
| Rol | Berekend |
| Waarom | "Komt via geen enkele stroom binnen en staat in het dataproduct. Wordt berekend met de afleidingsregel Gemiddeld gewicht per dier." |
| Consistentie | In orde, of de melding uit paragraaf 4.2 |

De rol staat ook als label op het scherm van het attribuut, met dezelfde uitleg. De rol is niet met de hand te wijzigen: wie hem anders wil, past de stromen aan. Een kanaal anders dan Bericht krijgt een eigen markering, zodat Doorgeleverd via een externe stroom opvalt. De rollen zijn ook zonder kleur te onderscheiden: elke rol heeft een eigen woord en pictogram.

### 8.5 Formulieren voor eisen en afleidingsregels

**Kwaliteitseis.** Het formulier volgt paragraaf 4.3:

1. **Getoetst attribuut.** Ingevuld als de eis vanaf een attribuut wordt toegevoegd. De keuzelijst toont attributen met input en berekende attributen; bij een berekend attribuut staat waaruit het berekend wordt.
2. **Soort controle.** Uit de catalogus; daarna verschijnen de parameters van die soort, zoals Minimum en Maximum bij een bereikcontrole, of een voorwaarde in rekenmachine-notatie bij een consistentiecontrole.
3. **Oordeel** en **dimensie**, vooraf ingevuld met het advies uit de catalogus en met de reden van het advies erbij. De dimensie is een keuzelijst van NORA-kwaliteitsattributen, gegroepeerd per hoofddimensie (F2).
4. **Naam, doel en melding** in eigen woorden.
5. **In gewone taal.** De teruggelezen zin naast het doel, met een vinkje "Deze zin en het doel zeggen hetzelfde".
6. **Afgeleid** (alleen te lezen): gebruikte attributen, voorliggende eisen, en of de eis met het bericht of extern wordt uitgevoerd, elk met de reden.
7. **Testgevallen** van deze eis, met de knop Testgeval toevoegen en een waarschuwing zolang een geslaagd of gefaald testgeval ontbreekt.

**Afleidingsregel.** Het berekende attribuut, de formule in rekenmachine-notatie en de teruggelezen zin. Tijdens het typen vult de app variabelenamen aan en meldt hij direct onbekende namen, syntaxfouten en verschillen in eenheid (F15). De voorwaarden waaronder de regel draait en de volgorde staan als afgeleide gegevens onder het formulier.

**Voorbeeld van een teruggelezen zin** (Gewicht per dier plausibel): "Als het gemiddeld gewicht per dier hoger is dan 1000 kg, krijgt het diertransport een waarschuwing: Het gemiddeld gewicht per dier is hoger dan 1000 kg. Deze eis wordt alleen vastgesteld als aantal dieren en totaalgewicht geen blokkade hebben." De sjablonen zelf zijn werk van DM-013.

### 8.6 Testgevallen

Een testgeval heeft een naam, wat het test (een eis of afleidingsregel), de verwachting en de testgegevens.

- **Verwachting.** Een keuze uit Slaagt, Faalt of Niet vastgesteld. Bij Faalt kiest de gebruiker welke eisen een melding moeten geven en bij welke knoop. Bij een afleidingsregel geeft de gebruiker de verwachte uitkomst met een tolerantie.
- **Testgegevens.** Een formulier per knoop, met voor elk attribuut met input een invulveld van het juiste soort (getal, datum, ja/nee, keuze uit de waardelijst). Knopen die bij een andere knoop horen, zoals een Dier bij een Diertransport, voegt de gebruiker onder die knoop toe. Berekende attributen staan grijs met de tekst "wordt berekend". Een waarde uit een externe stroom heeft de markering "alsof opgevraagd bij" en de naam van de stroom.
- **Uitkomst.** Na Testen staat per testgeval Geslaagd of Mislukt, met bij Mislukt het verschil tussen verwachting en uitkomst in gewone taal.

### 8.7 Controle-overzicht

Het controle-overzicht beantwoordt de vraag "Wat moet ik nu oplossen?" (hoofdstuk 7). Bovenaan staat een korte samenvatting in tekst, zoals "2 blokkades en 1 waarschuwing; de export is geblokkeerd". Daaronder drie tabbladen:

| Tabblad | Inhoud | Weergave in de PoC |
| --- | --- | --- |
| Meldingen | Meldingen over de specificatie zelf (F3, F14, 4.6, 4.7), per oordeel, elk met de plek en een knop Ga naar | Lijst, te sorteren op oordeel en onderdeel |
| Afhankelijkheden | Per regel en eis waarop hij steunt en wat op hem steunt; een ontbrekende voorliggende regel als waarschuwing (F6) | Lijst |
| Testuitkomsten | Per eis en afleidingsregel de testgevallen met uitkomst | Lijst |

Het oordeel van een melding zegt wat ze met de export doet: een Blokkade houdt de export tegen, een Waarschuwing niet. Geen melding houdt het invoeren of opslaan tegen (ADR 0010).

Een melding zegt in gewone taal wat er mis is, waar, en wat de gebruiker kan doen, zoals: "De eis Aantal dieren binnen bereik heeft geen testgeval dat moet falen. Voeg er een toe, bijvoorbeeld met 0 dieren."

### 8.8 Exporteren

Het exportscherm toont eerst wat de export tegenhoudt, met een knop Ga naar per punt. Daarna het versienummer: in de PoC vult de gebruiker het in, met de uitleg uit paragraaf 5.4 erbij. Dan de lijst van bestanden uit paragraaf 5.1. Exporteren levert het pakket en, apart, het werkbestand. Voor de export draaien alle testgevallen; geeft er een niet de verwachte uitkomst, dan houdt dat de export tegen (B27, ADR 0009).

### 8.9 Toegankelijkheid

Het ontwerp volgt WCAG 2.1 AA (N6):

- Alles is met het toetsenbord te bedienen, in een logische volgorde, met een zichtbare focus en een link "Naar de inhoud".
- Elk invulveld heeft een zichtbaar label; een fout staat bij het veld en is eraan gekoppeld.
- Oordelen en rollen zijn te onderscheiden aan woord en pictogram, niet alleen aan kleur; tekst heeft een contrast van minstens 4,5:1.
- Testuitkomsten en de meldingenregel worden aan schermlezers doorgegeven zonder de focus te verplaatsen.
- Het scherm werkt bij 200% zoom en op een breedte van 320 pixels zonder horizontaal te scrollen, behalve in brede tabellen.

### 8.10 Niet in de PoC

Zoeken en filteren (F8), de dekkingsmatrix, de stromen als schema en de afhankelijkheden als graaf (hoofdstuk 7), eigen schermen voor dataleverancier en data-afnemer (hoofdstuk 2), en testen bij elke invoer (F7). De indeling laat daar plaats voor: zoeken komt in de kopbalk, de andere weergaven als extra tabblad.

## 9. Besluiten

Elk besluit heeft een afweging (waarom deze keuze, wat geven we op) en een toetsing (hoe we nagaan dat de realisatie het besluit volgt). De toetsing is uitgangspunt voor de testen en reviews. Besluiten die in 0.8 zijn gewijzigd of nieuw zijn, staan gemarkeerd.

| Nr | Besluit | Afweging | Toetsing |
| --- | --- | --- | --- |
| B1 | Browser-app als PWA, alle verwerking lokaal | Geen server en geen installatie, tegenover kwetsbare browseropslag | De app doet geen netwerkverzoeken (netwerklog leeg); vanaf versie 1 werkt hij na herstart zonder internet |
| B2 | RDF als enig opslagmodel; Turtle als uitwisselformaat *(gewijzigd: geen TriG meer nodig)* | Eén model voor opslag, export en uitvoering | Export en daarna import geeft een isomorfe graaf |
| B3 | Comunica voor SPARQL met de `math:`-functies als extensiefuncties; shacl-engine voor SHACL, met een eigen `sh:sparql`-validatie via dezelfde Comunica-engine; regels in eigen code *(gewijzigd)* | Alles in de browser met één SPARQL-engine en één set rekenfuncties voor eisen en regels, tegenover eigen code voor regels en `sh:sparql`, en een exact vastgezette versie van shacl-engine omdat die eigen validatie interne bestanden ervan gebruikt | Eerste technische test (DM-001, ADR 0001); daarna geeft de app op alle testgevallen dezelfde uitkomst als de referentie-engine, ook voor eisen met `math:` in `sh:sparql` |
| B4 | Begrijpelijke taal via vaste sjablonen, geen taalmodel; AI-voorstellen mogelijk later (F16) | Voorspelbaar en offline, tegenover minder natuurlijke zinnen | Elke eis en elke melding heeft een teruggelezen zin |
| B5 | De app levert specificaties; de productiecontrole draait elders | Eén taak per systeem, tegenover de noodzaak van een conformiteitstoets (B27) | Het pakket draait in de referentie-engine met de verwachte uitkomsten |
| B6 | Een kwaliteitseis is een SHACL property shape en een `dqv:Metric`; de soort controle is de SHACL constraint component; de catalogus van soorten is configuratie van de app *(gewijzigd)* | Iedere SHACL-engine kan het pakket uitvoeren zonder onze definities, tegenover een iets vrijer gebruik van `dqv:Metric` | Het pakket bevat geen `dm:`-termen; elke eis heeft `sh:path`, `sh:severity` en `dqv:inDimension` |
| B7 | Elke eis toetst één attribuut (`sh:path`) en gebruikt nul of meer andere (afgeleid uit de SPARQL) *(gewijzigd)* | Geen dubbele administratie van gebruikte attributen, tegenover de noodzaak om SPARQL te analyseren | Voor elke eis in het voorbeeld geeft de app de juiste gebruikte attributen |
| B8 | De uitkomst is een SHACL-validatierapport; oordeel in drie SHACL-niveaus; per bericht telt het zwaarste; niet vastgesteld via `dct:requires` *(gewijzigd)* | Standaardrapport dat iedereen kan lezen, tegenover een afgeleide (niet-standaard) interpretatie voor niet vastgesteld | Testgevallen met elk oordeel en met niet vastgesteld, ook langs een keten van twee `dct:requires` |
| B9 | Volgorde alleen in de regels (`sh:condition`, `sh:order`); validatie zonder volgorde; geen kringlopen *(gewijzigd)* | Standaardtermen in plaats van een eigen volgnummer, tegenover afhankelijkheid van SHACL-regels | Testgeval "niet vastgesteld boven maximum": de regel draait niet als de Blokkade-eis faalt |
| B10 | De attribuutdefinitie is een SHACL property shape op een `rdf:Property`, met XSD, QUDT en Aquo; geen eigen datatypen *(gewijzigd)* | Definitie en structuurcontrole zijn één ding | Definities in `model.ttl` worden door elke stroom hergebruikt, niet gekopieerd |
| B11 | Herkomst en ontvangst als beschrijving van de stromen en het dataproduct; brontypen via de waardelijst Stroomtype *(gewijzigd)* | Standaard DCAT-beschrijving, tegenover geen machinale controle op bronnen | Elke stroom heeft `dct:type`, `dct:publisher` en `dct:description` |
| B12 | Twee soorten regels: kwaliteitseis (property shape) en afleidingsregel (`sh:SPARQLRule`) | Eenvoudig model, tegenover minder expressiviteit dan een algemene regeltaal | Elke regel in het pakket is precies een van beide |
| B13 | Formules in een eigen notatie met vastgelegde grammatica; de gegenereerde SPARQL is leidend, ook in de app; de notatie staat alleen in het werkbestand *(gewijzigd)* | Eén uitvoering en een schoon pakket, tegenover een eigen parser en een werkbestand naast het pakket | Parsertests per grammaticaregel; afleidingstests slagen in de app en de referentie-engine |
| B14 | Testgegevens in de PoC en versie 1 via handinvoer; bestanden inlezen later | Snel bruikbaar, tegenover meer typewerk | |
| B15 | *Niet aanwezig in 0.6; nummer niet hergebruikt* | | |
| B16 | Een bericht is een RDF-graaf; de IRI van een gegevensverzameling is de klasse en de IRI van een attribuut het predicaat; bestaande predicaten mogen worden hergebruikt *(gewijzigd)* | Geen koppeltabel nodig, tegenover de eis dat berichten in RDF worden aangeleverd | Shapes gebruiken alleen `sh:targetClass` en `sh:path` naar IRI's uit `model.ttl` |
| B17 | Testgevallen in het manifestformaat van de W3C SHACL-testsuite, met losse databestanden; per eis minstens één die moet slagen en één die moet falen *(gewijzigd)* | Elke SHACL-testrunner kan ze uitvoeren, tegenover een uitgebreidere verwachting (een rapport) per testgeval | `tools/conformiteit.py` voert het manifest uit; export weigert een eis zonder beide soorten testgeval |
| B18 | Afbakening in PoC, versie 1 en later volgens hoofdstuk 3 en paragraaf 4.5 | Iets draaiends op korte termijn, tegenover minder soorten controle in de PoC | Klaar-criteria van hoofdstuk 1 |
| B19 | Specificatiepakket als map volgens paragraaf 5.1, versienummer in drie delen, minimumeisen aan de productiecontrole *(gewijzigd)* | Productie kan alles uitvoeren en toetsen met standaardtechniek | Het pakket draait in de referentie-engine |
| B20 | UI in TypeScript met Svelte; N3.js als RDF-store | Kleine runtime en directe binding | |
| B21 | De GDO is een `odrl:Agreement` met leverancier, afnemer en het dataproduct als target; uitwerking volgens ODRL-AP-NL | Aansluiting op een bestaande overeenkomststandaard | De GDO is geldig ODRL (assigner, assignee, minstens één regel) |
| B22 | Bedrag en Hoeveelheid staan in een bericht als getal zonder eenheid; valuta en eenheid staan bij het attribuut | Eenvoudige berichten, tegenover geen eenheid in het bericht zelf | |
| B23 | Het dataproduct is een `dcat:Dataset` volgens DCAT-AP-NL 3.0, los van de klassen van de knopen; DPROD wordt verkend | Geen IRI met meer betekenissen | Dataset-IRI en klasse-IRI's verschillen |
| B24 | Eisen op referentiedata horen bij hun externe stroom in `shapes-extern.ttl`, worden met handinvoer getest en op andere systemen uitgevoerd *(gewijzigd)* | Referentiedata hoort in de GDO, maar opvragen hoort niet in de specificatie | Extern uitgevoerde eisen staan niet in `shapes.ttl` |
| B25 | NORA-hoofddimensies als `dqv:Category`, NORA-kwaliteitsattributen als `dqv:Dimension` | Sluit aan op de structuur van DQV en van NORA | Elke `dqv:inDimension` verwijst naar een `dqv:Dimension` met een `dqv:inCategory` |
| B26 | Het pakket bevat geen eigen vocabulaire; `dm:` alleen in het werkbestand en de configuratie van de app *(gewijzigd)* | Wij en anderen kunnen het pakket zonder aanpassing gebruiken | Het pakket bevat geen IRI's in `https://w3id.org/datamodeller#` |
| B27 | De testgevallen in het pakket zijn de conformiteitssuite voor de productie-engine; pySHACL is de referentie-engine *(gewijzigd)* | Zekerheid dat productie doet wat getest is, tegenover extra werk bij de ingebruikname | `tools/conformiteit.py` slaagt op het pakket |
| B28 | Input, output en kanaal volgen uit stromen: elke stroom is een `dcat:Dataset` met eigen shapes; het dataproduct is van de inputstromen afgeleid met `prov:wasDerivedFrom` *(nieuw)* | Volledig standaard en procesvalidatie op het niveau van stromen, tegenover een minder directe invoer per attribuut | `tools/input-output.rq` geeft voor het voorbeeld de juiste combinatie per attribuut |
| B29 | Afleidingsregels als `sh:SPARQLRule` met `sh:condition` en `sh:order` (SHACL-AF, W3C Note) *(nieuw)* | Bestaande vocabulaire met een vervolg in SHACL 1.2, tegenover de status van Note en beperkte ondersteuning (niet in Jena en shacl-engine) | Minimumeis 2 in paragraaf 5.2; testgeval voor de afleiding slaagt in de referentie-engine |
| B30 | Valuta als QUDT-eenheid `unit:CCY_` plus ISO 4217-code (zoals `unit:CCY_EUR`), met `qudt:hasQuantityKind quantitykind:Currency`; niet de vervallen `cur:`-namespace *(nieuw)* | Eén manier voor eenheid en valuta, zodat de eenheidscontrole ook bedragen dekt, tegenover alleen de valuta's en samengestelde eenheden die QUDT kent | Elk attribuut van het type Bedrag heeft een `qudt:unit` die in QUDT een `qudt:CurrencyUnit` is, en `qudt:hasQuantityKind quantitykind:Currency`; het pakket bevat geen IRI's in `http://qudt.org/vocab/currency/` |
| B31 | Aquo-kenmerken van een meetwaarde-attribuut met I-ADOPT op de `rdf:Property` (die daarmee ook een `iop:Variable` is), met Aquo-begrippen als waarden; waardebepalingsmethode met `dct:conformsTo`; meetperiode nog niet in het pakket *(nieuw)* | Een bestaand, gepubliceerd model voor precies deze opbouw (wat, waarin, welke bewerking), tegenover een extra standaard naast QUDT en een tweede type op de `rdf:Property` | Elk attribuut met een Aquo-kenmerk is een `iop:Variable`; elke waarde van een `iop:`-eigenschap is een IRI van een Aquo-begrip; het pakket bevat geen `dm:`-termen |
| B32 | De NORA-dimensies en -kwaliteitsattributen hebben de IRI's die NORA zelf publiceert; de app levert ze als configuratie met `dqv:Category` en `dqv:Dimension` *(nieuw)* | Wie het pakket leest, komt bij de bron uit, tegenover afhankelijkheid van de manier waarop NORA publiceert | Elke `dqv:inDimension` in het pakket verwijst naar een IRI uit de NORA-configuratie van de app |
| B33 | Geen `dprod:DataProduct` in de PoC en versie 1; het dataproduct blijft een `dcat:Dataset` (B23) *(nieuw)* | DPROD is in bèta en zijn ports zijn toegangsdiensten, geen stromen; later toevoegen breekt niets, tegenover geen aansluiting op catalogi die DPROD verwachten | Het pakket bevat geen IRI's in `https://ekgf.github.io/dprod/` |
| B34 | Een eis mag een berekend attribuut toetsen. Hij hangt aan de shape met de afleidingsregels, erft de condities van de regel als `dct:requires`, en is nooit een Externe beoordeling. Een attribuut zonder input en zonder afleidingsregel heeft de rol Geen herkomst *(nieuw)* | Een afspraak over een kengetal dat binnen de GDO berekend wordt (door een tussenservice, of door de afnemer die zelf rekent) is direct vast te leggen in plaats van via een omweg op een invoerattribuut, tegenover een eis waarvan de leverancier de uitkomst alleen via zijn invoer kan herstellen | Testgevallen op een eis op een berekend attribuut: faalt bij een te hoge uitkomst, slaagt bij een gewone, en is niet vastgesteld als de regel niet draait, met dezelfde uitkomst in de app en de referentie-engine; een attribuut zonder herkomst geeft een Blokkade |

## 10. Risico's

| Risico | Gevolg | Maatregel |
| --- | --- | --- |
| Browseropslag wordt gewist | Werk kwijt | `navigator.storage.persist()`, een herinnering om te exporteren, en versiebeheer van exports in Git |
| N3.js, Comunica en shacl-engine werken niet goed samen voor `sh:sparql`, regels of de `math:`-functies | Kernbelofte niet haalbaar met deze stack | Eerste technische test vóór de PoC; anders herzien van B3 |
| Een nieuwe versie van shacl-engine verandert de interne bestanden die de eigen `sh:sparql`-validatie gebruikt | Eisen met `sh:sparql` werken niet meer na een update | Versie exact vastgezet en uitgesloten van automatische updates (ADR 0001); bijwerken met de hand, met de app-tests; een optie voor een eigen engine voorstellen aan de beheerder van shacl-engine, waarna de eigen validatie vervalt |
| De `math:`-functies geven in de app en in productie net andere uitkomsten | Testen in de app zeggen niets over productie | Conformiteitssuite (B27); tolerantie in testgevallen met rekenfuncties |
| SHACL 1.2 Inference Rules wijkt af van SHACL-AF | Regels moeten later worden omgezet | Regels zijn gegenereerd; de generator kan worden aangepast |
| Oordeel per eis wordt niet eenduidig gekozen | Ongelijke behandeling van berichten | Advies met uitleg in de app; instemming van de business-eigenaar |
| Teruggelezen zin en beschrijving lopen uiteen | Regel doet iets anders dan bedoeld | Bevestiging door de gebruiker, en per eis testgevallen die moeten slagen en falen |
| De PoC groeit naar versie 1 voordat hij draait | Geen werkend resultaat | Afbakening in B18; de procesmanager bewaakt de scope |

## 11. Open punten

| Nr | Open punt | Eigenaar |
| --- | --- | --- |
| O1 | IRI's en aantallen van de NORA-dimensies en -kwaliteitsattributen vaststellen bij NORA zelf (B32). Bekend: negen hoofddimensies. NORA Online weert geautomatiseerde verzoeken, dus dit vraagt een handmatige download of een contact bij NORA | Architect |
| O2 | *Gesloten met ADR 0001 en B3.* De SPARQL-module van shacl-engine gebruikt een eigen Comunica-engine zonder `math:`; de app vervangt die module door een eigen `sh:sparql`-validatie | Kernontwikkelaar (DM-001) |
| O3 | *Gesloten met B33.* Heroverwegen als DPROD formeel is vastgesteld | Architect |
| O4 | Uitwerking van de GDO volgens ODRL-AP-NL, inclusief hoe de kwaliteitsafspraken in de overeenkomst zelf worden genoemd | Producteigenaar |
| O5 | *Gesloten met B30* | Architect |
| O6 | De omvang in N4 toetsen in de PoC | Tester |
| O7 | Grotendeels gesloten met B31. Nog open: hoe de meetperiode (begin- en eindtijdattribuut) in het pakket komt, en de vaste basis-IRI van de Aquo-begrippen | Architect |
| O8 | Of een eis die ook `dqv:Metric` is, aansluit bij hoe anderen DQV gebruiken, of dat de koppeling aan een dimensie beter via een aparte metriek loopt | Architect |
| O9 | Volgen van SHACL 1.2 Inference Rules en Node Expressions; mogelijk vervangen die later de SPARQL in regels en voorwaarden | Architect |
