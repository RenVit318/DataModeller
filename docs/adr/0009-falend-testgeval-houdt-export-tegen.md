# 0009 Een testgeval dat niet slaagt, houdt de export tegen

Status: aanvaard
Datum: 2026-12-16

## Besluit

`exporteer` draait alle testgevallen op het pakket dat hij gaat exporteren (PSA 4.6, 8.8). Geeft één testgeval niet de verwachte uitkomst, of kan het niet draaien, dan exporteert de app niet. Het exportscherm toont per testgeval een blokkade met de reden en een knop naar het testgeval. Zo werkt het al sinds DM-041 (`testBlokkades` in `app/src/lib/diensten/export.ts`, sleutel `export-testgeval-...`); dit ADR legt de lezing van de PSA vast.

Er is geen knop "toch exporteren". Wil de gebruiker een pakket delen dat nog niet klopt, dan deelt hij het werkbestand of de opgeslagen specificatie (DM-009), niet een export.

## Afweging

De PSA zegt dat voor de export alle testgevallen draaien (4.6, 8.8), maar niet in zoveel woorden wat er gebeurt als er een faalt. Wel volgt het uit drie besluiten:

- **B27:** de testgevallen in het pakket zijn de conformiteitssuite voor de productie-engine; toetsing "`tools/conformiteit.py` slaagt op het pakket".
- **B5:** toetsing "het pakket draait in de referentie-engine met de verwachte uitkomsten".
- **PSA 5.2 punt 5:** de productie-engine voert de testgevallen uit "voordat het pakket in gebruik gaat".

Een pakket met een falend testgeval zou dus bij de ingebruikname per definitie afgekeurd worden, of erger: productie past de verwachting aan aan wat de engine doet.

| Optie | Voor | Tegen |
| --- | --- | --- |
| Falend testgeval blokkeert (gekozen) | Elk geëxporteerd pakket haalt B27 en B5; één regel, dezelfde als voor de andere blokkades | De gebruiker kan een half af pakket niet als pakket delen |
| Waarschuwing, export gaat door | Delen van een tussenstand kan | Levert pakketten die hun eigen conformiteitstoets niet halen; productie kan niet zien of een fout bij de engine of bij de specificatie zit |
| Blokkeren, met "toch exporteren" | Beide | Een tweede soort export die B27 niet haalt, met een versienummer dat er niet anders uitziet; het werkbestand dekt het delen van een tussenstand al |

Dit is een lezing binnen de PSA, geen wijziging. Omdat 8.8 het niet letterlijk zegt, stelt de voorstel-PR van DM-057 een zin voor in PSA 8.8; ook zonder die zin blijft dit besluit staan.

## Toetsing

| Wat | Hoe |
| --- | --- |
| Een falend testgeval houdt de export tegen | `app/tests/integratie/export.test.ts` (DM-041), "PSA 4.6, 8.8: een testgeval dat niet slaagt": met een gemuteerde eis falen twee testgevallen; `exporteer` geeft twee blokkades `export-testgeval-...`, geen pakket, en de versie blijft de vorige |
| Elk geëxporteerd pakket haalt de conformiteitstoets | Dezelfde test draait `tools/conformiteit.py` op het geëxporteerde voorbeeld als pySHACL beschikbaar is |
