# 0007 Teruggelezen zinnen zonder lidwoord bij een attribuut

Status: aanvaard
Datum: 2026-12-16

## Besluit

De zinssjablonen van DM-013 (`app/configuratie/zinnen.ttl`) noemen een attribuut zonder lidwoord en een gegevensverzameling met "een". Voor de eis Gewicht per dier plausibel geeft de app:

> Als bij een diertransport gemiddeld gewicht per dier hoger is dan 1000 kg, volgt een waarschuwing: "Het gemiddeld gewicht per dier is hoger dan 1000 kg." De melding komt bij totaalgewicht. Deze eis wordt alleen vastgesteld als aantal dieren en totaalgewicht geen blokkade hebben.

Dat wijkt in de vorm af van de voorbeeldzin in PSA 8.5 ("Als het gemiddeld gewicht per dier hoger is dan 1000 kg, krijgt het diertransport een waarschuwing: ..."). Het is conform:

1. PSA 8.5 geeft een **voorbeeld** van een teruggelezen zin en legt de sjablonen uitdrukkelijk bij DM-013. Wat de PSA vastlegt (4.5, 7 en 8.5), is dat de zin dezelfde inhoud heeft als de formele regel: attribuut, grens met eenheid, oordeel, melding en de voorliggende eisen. Die staan er alle in.
2. Een lidwoord vraagt het grammaticale geslacht van elke naam (de of het). De app kent dat niet, en raden geeft fouten die erger lezen dan geen lidwoord ("de gewicht").
3. De voorbeeldzin zelf noemt in de laatste zin de attributen al zonder lidwoord ("als aantal dieren en totaalgewicht geen blokkade hebben").
4. Waar het zonder geslacht kan, gebruiken de sjablonen "een" (de en het hebben hetzelfde onbepaalde lidwoord): "bij een diertransport", "een geheel getal".

De PSA blijft ongewijzigd. Wil de producteigenaar later wel lidwoorden, dan is dat een veld "de of het" bij gegevensverzameling en attribuut, met een plek in het werkbestand (een nieuwe term, dus een nieuw ADR); dat valt buiten de PoC.

## Afweging

- **Geen lidwoord tegenover een veld "de of het".** Het veld geeft de mooiste zin, maar vraagt bij elk attribuut een extra keuze, een term in het werkbestand en meer sjablonen. Voor de PoC weegt de toets (zegt de zin hetzelfde als de regel?) zwaarder dan de stijl.
- **Geen lidwoord tegenover raden.** Een woordenlijst of de regel "-heid is de" dekt samengestelde namen als "aantal dieren" (het) of "gewicht per dier" (het) niet betrouwbaar.
- **Geen lidwoord tegenover de naam tussen aanhalingstekens.** Aanhalingstekens maken duidelijk waar de naam begint en eindigt, maar maken lange zinnen met drie namen onrustig, en botsen met de melding die al tussen aanhalingstekens staat.
- **PSA aanpassen tegenover laten staan.** Een voorbeeld dat op details van de sjablonen volgt, moet bij elke sjabloonwijziging mee. Het blijft beter een voorbeeld van de inhoud.

## Toetsing

- `app/tests/integratie/zinnen.test.ts`: elke eis en melding van het voorbeeld heeft een zin met dezelfde inhoud als de regel (Klaar als DM-013).
- Geen sjabloon in `zinnen.ttl` zet "de" of "het" vóór een naam van een attribuut of gegevensverzameling.
