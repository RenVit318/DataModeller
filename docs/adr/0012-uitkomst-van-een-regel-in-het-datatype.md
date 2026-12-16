# 0012 De uitkomst van een afleidingsregel krijgt het datatype van het attribuut

Status: voorgesteld (aanvaard als de voorstel-PR van DM-057 voor Vocabulaire 3.2, 4.2 en 4.3 is gemerged)
Datum: 2026-12-16

## Besluit

De `sh:construct` van een afleidingsregel zet de uitkomst van de formule om naar het `sh:datatype` van het berekende attribuut, met een XSD-cast:

```sparql
BIND (xsd:decimal(?totaalgewicht / ?aantal_dieren) AS ?gemiddeld_gewicht_per_dier)
```

- Is het datatype `xsd:decimal`, `xsd:double` of `xsd:float`, dan is de cast die functie.
- Is het datatype `xsd:integer` (of een afgeleid geheel type), dan moet de formule een geheel getal opleveren: alleen gehele getallen en attributen met `+`, `-` en `*`, of als buitenste bewerking `round`, `floor` of `ceil`. Anders meldt de app bij de formule "Rond de uitkomst af met round, floor of ceil" (Blokkade, ADR 0010). De cast is dan `xsd:integer(...)`; omdat de waarde al geheel is, maakt het niet uit dat casten afkapt.
- Heeft het attribuut nog geen numeriek datatype, dan is de formule onvolledig (Vocabulaire 4.3) en maakt de app geen regel.
- Het prefix `xsd` wordt gedeclareerd volgens ADR 0011.

De rest van de getalsemantiek blijft SPARQL 1.1 (Vocabulaire 4.2): de cast staat alleen om de hele formule, niet om tussenuitkomsten.

## Afweging

**Wat er mis is.** SPARQL 1.1 (via XPath 2.0, "numeric type promotion") zegt dat `xsd:double` keer `xsd:integer` een `xsd:double` geeft. Comunica doet dat; rdflib 7.6.0, onder pySHACL in de referentie-engine, geeft voor `*` en `/` tussen een double en een geheel getal een `xsd:decimal` (voor `+` wel `xsd:double`). Nagegaan op 2026-12-16:

| Expressie | Comunica (app) | rdflib 7.6.0 |
| --- | --- | --- |
| `2.5e0 * 2` | `xsd:double` | `xsd:decimal` |
| `2.5e0 / 2` | `xsd:double` | `xsd:decimal` |
| `2.5e0 + 2` | `xsd:double` | `xsd:double` |
| `xsd:double(2.5e0 * 2)` | `xsd:double` | `xsd:double` |
| `xsd:decimal(1.0e0 / 3)` | `xsd:decimal` | `xsd:decimal` |

Testgevallen vergelijken waarden op waarde (PSA 4.6), dus het rapport van een eis die een getal vergelijkt, verschilt niet. Het datatype telt wel waar een shape het controleert: de definitie van het berekende attribuut (`sh:datatype` in `model.ttl`) en de shapes van de afnemer. Daar kan de app conform zeggen en de referentie-engine niet, of andersom. En los van rdflib: een formule met een rekenfunctie (`a ^ 2`, `sqrt(a)`) geeft in elke engine een `xsd:double`, ook als het attribuut `xsd:decimal` is. Waar een shape de definitie van dat attribuut toetst (zoals de outputshape voor de afnemer), faalt die dan in beide engines, op een waarde die de gebruiker niet zelf invoerde.

| Optie | Voor | Tegen |
| --- | --- | --- |
| Cast naar het datatype van het attribuut (gekozen) | Het berekende attribuut voldoet altijd aan zijn eigen definitie; beide engines geven hetzelfde datatype, welke promotie ze ook toepassen; geen eigen code in de referentie-engine; ook Jena via CONSTRUCT (PSA 5.2 punt 2) | De SPARQL in het pakket wordt iets langer; het voorbeeld en Vocabulaire 3.2 veranderen; een geheel attribuut vraagt expliciet afronden |
| rdflib in `tools/conformiteit.py` laten promoveren zoals SPARQL 1.1 | De SPARQL blijft gelijk | Lost het geval `a ^ 2` op een decimaal attribuut niet op; een productie-engine met dezelfde afwijking als rdflib geeft weer andere uitkomsten; de referentie-engine wordt minder "gewoon pySHACL" (B27) |
| Datatypes van rekenuitkomsten niet controleren (geen `sh:datatype` op berekende attributen) | Geen wijziging in de SPARQL | Haalt een controle weg die de afnemer juist wil; het verschil tussen de engines blijft bestaan voor iedereen die wel controleert |
| Niets doen, afwijking als bekend risico vastleggen | Geen werk | De conformiteitstoets (B27) kan voor een gewone formule tot een andere uitkomst komen dan de app |

Een cast past binnen de PSA (B13: de gegenereerde SPARQL is leidend; PSA 4.4: de rekenregels zijn die van SPARQL 1.1) maar verandert de generatieregel in Vocabulaire 3.2 en de vertaling in 4.2, en voegt een typeregel toe aan 4.3. Die gaan via de voorstel-PR van DM-057.

## Toetsing

Vervolgpakket voor de kernontwikkelaar, na de voorstel-PR. Klaar als:

| Wat | Hoe |
| --- | --- |
| Elke regel cast | Generatortest: voor attributen met `xsd:decimal`, `xsd:double` en `xsd:integer` staat de juiste cast om de formule |
| Beide engines geven hetzelfde datatype | Testgevallen in `voorbeelden/soorten-controle/` voor een formule double keer geheel getal op een decimaal attribuut, en `a ^ 2` op een decimaal attribuut, met een verwachtingsshape die `sh:datatype` controleert; slagen in de app en in `tools/conformiteit.py` |
| Geheel attribuut | Parsertest: `a / b` op een geheel attribuut geeft de melding; `round(a / b)` niet |
| Voorbeeld | `voorbeelden/diertransport/shapes.ttl` met `xsd:decimal(...)` in `ex:afl-gemiddeld-gewicht` en de declaratie van `xsd`; `tools/conformiteit.py` slaagt |
