# 0013 Het NORA-raamwerk in de configuratie, en welke dimensie bij welke soort controle

Status: voorgesteld
Datum: 2026-12-16

## Besluit

**De app levert het volledige Raamwerk gegevenskwaliteit van NORA, met de IRI's van NORA zelf.** `app/configuratie/keuzelijsten.ttl` bevat de 9 kwaliteitsdimensies en de 32 kwaliteitsattributen, met de IRI's, Nederlandse namen en definities uit de RDF/Turtle-export van NORA Online (`api.php`, action `smartrdfpublish`, gelinkt vanaf elke pagina van een kwaliteitsattribuut als "Exporteer alle kwaliteitsattributen naar RDF/TURTLE"), en de Engelse namen en definities uit de overzichten `Alle_kwaliteitsdimensies` en `Alle_kwaliteitsattributen`. Dit beantwoordt O1 (PSA B32).

| Kwaliteitsdimensie | Kwaliteitsattributen |
| --- | --- |
| Actualiteit | Updatefrequentie, Versheid |
| Begrijpelijkheid | Duidelijkheid |
| Compleetheid | Attribuut compleetheid, Dataset compleetheid, Historie compleetheid, Identificeerbaarheid, Metadata compleetheid, Overcompleetheid, Ruimtelijke dekking |
| Consistentie | Homogeniteit, Logische consistentie, Referentiële integriteit, Topologische consistentie |
| Juistheid | Classificatie juistheid, Kwantitatieve juistheid, Positionele juistheid, Thematische juistheid |
| Plausibiliteit | Authenticiteit, Bewijsbaarheid, Representativiteit, Reputatie, Waarschijnlijkheid |
| Precisie | Geometrische precisie, Opslagprecisie, Statistische precisie |
| Traceerbaarheid | Gebruiksinzicht, Herleidbaarheid, Reproduceerbaarheid |
| Validiteit | Domeinvaliditeit, Formaatvaliditeit, Geometrische validiteit |

**IRI's.** De namespace is `http://www.noraonline.nl/wiki/` (http, zoals NORA hem exporteert; de site zelf draait op https). De lokale naam is de naam van de wikipagina, bijvoorbeeld `ClassificatieJuistheid`. Referentiële integriteit exporteert NORA procent-gecodeerd: `http://www.noraonline.nl/wiki/Referenti%C3%ABleIntegriteit`. De configuratie en de voorbeelden schrijven die als volledige IRI, precies zoals NORA, zodat geen parser hem anders normaliseert.

**Modellering.** De app volgt PSA B25: een kwaliteitsdimensie is `dqv:Category`, een kwaliteitsattribuut `dqv:Dimension` met `dqv:inCategory`. NORA exporteert beide niveaus als `dqv:Dimension` en legt het verband met `skos:broader`. De configuratie neemt `skos:broader` over, zodat wie van de bron komt dezelfde relatie terugvindt. `dqv:Dimension` op een kwaliteitsdimensie neemt de app niet over: dan zou een hoofddimensie te kiezen zijn als dimensie van een eis, en dat sluit B25 uit.

**Een eis verwijst naar een kwaliteitsattribuut, nooit naar een kwaliteitsdimensie.** De keuzelijst voor de dimensie van een eis (`EisScherm`) toont de kwaliteitsattributen, gegroepeerd per kwaliteitsdimensie; de kwaliteitsdimensie zelf is niet meer te kiezen (DM-035 stond dat toe zolang het voorbeeld naar hoofddimensies verwees).

**Advies per soort controle** (`dm:standaardDimensie` in `soorten-controle.ttl`), op grond van de definities van NORA:

| Soort controle | Advies | Waarom |
| --- | --- | --- |
| Definitie | Attribuut compleetheid, Formaatvaliditeit | Verplicht (`sh:minCount`) gaat over aanwezige waarden; datatype over syntactische juistheid |
| Formaatcontrole | Formaatvaliditeit | "De mate waarin gegevens syntactisch correct zijn" |
| Lengtecontrole | Formaatvaliditeit | Een lengtegrens is een eis aan de vorm, niet aan de inhoud |
| Bereikcontrole | Domeinvaliditeit | "De mate waarin de inhoud van waarden consistent zijn met hun domein": een bereik is het domein |
| Consistentiecontrole | Logische consistentie | "De mate waarin de combinaties van waarden logisch samenhangend zijn" |
| Referentiecontrole | Referentiële integriteit | "De mate waarin verwijzingen in gegevens verwijzen naar bestaande gegevens": de waarde bestaat in een register |
| Externe beoordeling | Waarschijnlijkheid | Een oordeel van buiten zegt of de gegevens waarschijnlijk zijn voor de situatie; de gebruiker kan een ander kwaliteitsattribuut kiezen |

**De voorbeelden volgen dit.** In Diertransport: "Aantal dieren binnen bereik" van Juistheid naar Domeinvaliditeit, "Gewicht per dier plausibel" van Plausibiliteit naar Waarschijnlijkheid, "Diernummer bestaat in het register" van Classificatie juistheid naar Referentiële integriteit. In de testsuite Soorten controle en in `app/configuratie/tests/fout-voorbeeld.ttl` op dezelfde manier: formaat en lengte naar Formaatvaliditeit, bereik naar Domeinvaliditeit, consistentie naar Logische consistentie, bestaan in een register naar Referentiële integriteit, plausibiliteit en externe beoordeling naar Waarschijnlijkheid.

## Afweging

| Optie | Voor | Tegen |
| --- | --- | --- |
| IRI's uit de Turtle-export van NORA (gekozen) | Dat is wat NORA zelf als Linked Data publiceert; wie het pakket leest, komt via de IRI op de wikipagina uit | `http` terwijl de site `https` is; procent-codering in één IRI |
| `https://www.noraonline.nl/wiki/...` | Klopt met de adresbalk | Andere IRI dan NORA exporteert: wie de export van NORA met het pakket combineert, vindt geen verband |
| Eigen IRI's in `w3id.org/datamodeller` met `skos:exactMatch` naar NORA | Stabiel, ook als NORA verhuist | Strijdig met B32 en B26 (eigen termen in het pakket) |
| NORA's modellering overnemen (beide `dqv:Dimension`, `skos:broader`) | Gelijk aan de bron | Strijdig met B25; DQV bedoelt `dqv:Category` voor de groepering. Gemeld in het voorstel-PR voor PSA en Vocabulaire |

**Bereik: Juistheid of Validiteit.** De voorbeelden hadden een bereik onder Juistheid. De kwaliteitsattributen van Juistheid vergelijken met de werkelijkheid ("overeenkomen met de werkelijkheid"); een bereik toetst alleen of een waarde in het domein past, zonder de werkelijkheid te kennen. Daarom Domeinvaliditeit. Hetzelfde geldt voor formaat en lengte. Kwantitatieve juistheid blijft beschikbaar voor een eis die met een externe meting vergelijkt.

**Referentiecontrole: Classificatie juistheid of Referentiële integriteit.** Classificatie juistheid gaat over het juiste objecttype; dat een diernummer in het I&R-register voorkomt, is een verwijzing naar bestaande gegevens.

## Toetsing

Gedaan op 2026-12-16 op `main` (c7bed87) met de wijziging van DM-025.

| Wat | Hoe | Uitkomst |
| --- | --- | --- |
| Configuratie gelijk aan NORA | De Turtle-export van NORA (kwaliteitsattributen in twee pagina's, kwaliteitsdimensies) in de browser gelezen; per begrip (lokale naam, `skos:broader`, naam, definitie) gesorteerd en een controlegetal berekend; hetzelfde met rdflib op `keuzelijsten.ttl` | Beide 41 begrippen, 4760 tekens, gelijk controlegetal |
| Volledig raamwerk in de app | `keuzelijsten.test.ts`: 9 kwaliteitsdimensies in volgorde, 2-1-7-4-4-5-3-3-3 kwaliteitsattributen, definities aanwezig | Groen |
| B25 en B32 | `keuzelijsten.test.ts`: elke `dm:standaardDimensie` van de catalogus en elke `dqv:inDimension` in Diertransport en Soorten controle is een kwaliteitsattribuut uit de configuratie | Groen |
| Referentie | `python tools/conformiteit.py` op Diertransport en Soorten controle; `python tools/configuratie.py` | 9 van 9, 56 van 56; alles zoals verwacht |
| App | `npm run lint`, `check`, `test`, `build`, `test:e2e` (invoeren van Diertransport via de UI kiest de nieuwe kwaliteitsattributen op naam) | Groen: vitest 462, e2e 13 |
