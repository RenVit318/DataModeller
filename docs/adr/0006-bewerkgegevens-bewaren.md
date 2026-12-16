# 0006 Bewerkgegevens die nu verloren gaan

Status: voorgesteld (wacht op het voorstel voor PSA 5.1 en Vocabulaire 2 en 6.1)
Datum: 2026-12-16

## Besluit

DM-023 houdt vier gegevens alleen in het geheugen; ze gaan verloren als de specificatie opnieuw wordt geopend of geëxporteerd en ingelezen. Ze krijgen deze plek:

| Gegeven | Plek | Term | Wanneer |
| --- | --- | --- | --- |
| Naam van een partij | Pakket (`pakket.ttl`) | De partij is een `foaf:Agent` met `foaf:name` | Altijd |
| Gekozen soort controle van een eis | Werkbestand | `dct:type` naar het begrip uit de catalogus (`app/configuratie/soorten-controle.ttl`) | Altijd. Zonder werkbestand herkent de app de soort uit de constraint, zoals nu |
| Gegevensverzameling van een attribuut dat nog in geen shape van een stroom staat | Werkbestand | `dm:gegevensverzameling` naar de klasse | Alleen zolang het attribuut in geen shape staat; daarna volgt de gegevensverzameling uit de shape en laat de generator de term weg |
| Vinkje "Deze zin en het doel zeggen hetzelfde" (PSA 4.5, 8.5; API.md A1) | Werkbestand | `dm:bevestigdeZin` met de zin die de gebruiker bevestigde | Het vinkje staat aan zolang de huidige zin gelijk is aan de bevestigde zin. Verandert de eis, en daarmee de zin, dan gaat het vanzelf uit |

Eén nieuwe term in het pakket is er niet: `dct:publisher` heeft in DCAT-AP (en DCAT-AP-NL) een `foaf:Agent` als waarde, met `foaf:name` als verplichte eigenschap. Het werkbestand krijgt twee nieuwe `dm:`-termen (Vocabulaire 6.3) en een standaardterm.

## Afweging

- **Naam van een partij in het pakket.** Het pakket noemt partijen als uitgever en als partij in de GDO; wie het leest, wil weten wie dat zijn. DCAT-AP vraagt voor een `foaf:Agent` een `foaf:name`; het voorbeeld heeft alleen de IRI van de partij en voldoet daar nu niet aan (B23). De naam is geen bewerkgegeven maar inhoud: hij hoort in het pakket, met een standaardterm (B26).
- **Soort controle met `dct:type`.** Een eis zonder constraint (nog niet ingevuld) heeft in het pakket geen spoor van zijn soort, en Consistentie- en Referentiecontrole maken allebei `sh:sparql`. `dct:type` met een `skos:Concept` als waarde is precies "het soort ding"; een eigen term is dan niet nodig. In het pakket mag het niet: de catalogus gaat niet mee (PSA 4.5).
- **Gegevensverzameling in het werkbestand, niet in het pakket.** In het pakket hoort een attribuut bij een gegevensverzameling via de shape van een stroom (`sh:targetClass`, `sh:property`). Een attribuut in geen enkele stroom is werk in uitvoering; de consistentiecheck meldt het (PSA 4.2). `rdfs:domain` op de `rdf:Property` zou het pakket wel kunnen dragen, maar zegt in RDFS dat elke knoop met dat predicaat tot de klasse behoort; dat is onjuist voor hergebruikte predicaten (B16). `schema:domainIncludes` brengt een extra vocabulaire mee voor een tijdelijk gegeven.
- **Bevestigde zin in plaats van een vinkje.** Een waar/onwaar-vinkje moet de app bij elke wijziging zelf terugzetten, en een import zonder die logica laat een oud vinkje staan. De bevestigde zin zelf bewaren maakt het vinkje controleerbaar: het geldt voor precies die zin. De prijs: een andere formulering van een sjabloon (nieuwe configuratie) zet alle vinkjes uit. Dat is gewenst, want de gebruiker heeft die zin niet gezien.
- **Alternatief: alles in lokale opslag (IndexedDB).** Dan gaat het verloren bij export en import (toetsing B2) en bij een andere computer. Het werkbestand gaat juist mee met de export van de map.

## Toetsing

- Export en daarna import geeft dezelfde vier gegevens terug (uitbreiding van de toetsing van B2 in DM-009).
- Het pakket bevat geen `dm:`-termen (`tools/conformiteit.py`, B26); `foaf:name` staat bij elke partij in `pakket.ttl`.
- Een eis die na bevestigen verandert, toont het vinkje uit; zonder wijziging na opnieuw openen aan.
- Zonder werkbestand leest de app het pakket in zoals nu: soort uit de constraint, vinkje uit, attributen alleen via shapes.
