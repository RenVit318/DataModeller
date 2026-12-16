# Testsuite Soorten controle

Testgevallen per soort controle in de PoC (PSA 4.5): Formaat, Lengte, Bereik, Consistentie, Referentie en Externe beoordeling, met randgevallen. Werkpakket DM-015.

Dit is geen dataproduct en geen specificatiepakket: er is geen `pakket.ttl` en geen werkbestand. Het model en de shapes bestaan alleen om de app en de referentie-engine op dezelfde testgevallen te vergelijken (PSA B27). De opbouw volgt wel het voorbeeld Diertransport: `model.ttl`, `shapes.ttl` (berichtstroom), `shapes-extern.ttl` (opvraging en deskundigenbeoordeling) en `tests/manifest.ttl` met een databestand per testgeval in `tests/data/`.

Uitvoeren:

```
python tools/conformiteit.py voorbeelden/soorten-controle/tests/manifest.ttl
```

In de app draait de suite in `app/tests/integratie/voorbeelden.test.ts`.

| Soort controle | Eisen | Randgevallen |
| --- | --- | --- |
| Formaatcontrole | `ex:eis-postcode-formaat`, `ex:eis-kenteken-formaat` (`sh:flags "i"`) | spatie, kleine letters, twee waarden, ontbrekende waarde, getal in plaats van tekst |
| Lengtecontrole | `ex:eis-omschrijving-lengte` | beide grenzen, lege tekst, accenten, tekens buiten het Basic Multilingual Plane, ontbrekende waarde |
| Bereikcontrole | `ex:eis-temperatuur-bereik` (grenzen tellen niet mee), `ex:eis-laadduur-bereik` (grenzen tellen mee) | op en net binnen de grenzen, tekst in plaats van getal, ontbrekende waarde |
| Consistentiecontrole | `ex:eis-aantallen-sluiten`, `ex:eis-gewicht-binnen-tolerantie`, `ex:eis-gewicht-per-dier` | ontbrekend gebruikt attribuut, precies op de tolerantie, delen door nul |
| Referentiecontrole | `ex:eis-ubn-bestaat` | onbekend, niet opgevraagd, uitkomst als tekst |
| Externe beoordeling | `ex:eis-oordeel-geschikt` (`sh:in`), `ex:eis-keuring-afgerond` (`sh:hasValue`), `ex:eis-welzijnsscore-bereik` | tekst in plaats van begrip, ontbrekende waarde, grenzen |
| Rekenfouten (DM-039) | `ex:eis-meetwaarde-wortel`, `ex:eis-meetwaarde-ln`, `ex:eis-meetwaarde-log`, `ex:eis-meetwaarde-per-sensor` en de afleidingsregels `ex:afl-wortel-meetwaarde`, `ex:afl-ln-meetwaarde`, `ex:afl-meetwaarde-per-sensor` op `ex:Meting` | wortel en logaritme van een negatief getal, logaritme van 0, delen door nul met een double; in een voorwaarde geeft dat een melding, in een afleidingsregel geen waarde (Vocabulaire 3.1) |
| Datatype van een uitkomst (DM-060, ADR 0012) | De afleidingsregels `ex:afl-meetwaarde-maal-sensoren` (double keer geheel getal) en `ex:afl-kwadraat-meetwaarde` (`meetwaarde ^ 2`), beide op een `xsd:decimal`-attribuut, en `ex:afl-meetwaarde-per-sensor` op een `xsd:double`-attribuut | zonder cast geeft rdflib bij `*` en `/` een `xsd:decimal` en geeft `math:pow` altijd een `xsd:double`; de verwachtingsshape `tests/verwacht/meting-datatype.ttl` controleert het `sh:datatype` |

Een afleidingsregel wordt getest met een verwachtingsshape in `tests/verwacht/` (Vocabulaire 5). Die importeert `shapes.ttl`, dus de meldingen van de eisen op dezelfde meetwaarde staan ook in het verwachte rapport.
