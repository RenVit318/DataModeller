# 0018 Het gekozen datatype staat in het werkbestand als het pakket het niet laat zien

Status: voorgesteld (aanvaard als een voorstel-PR de regel aan Vocabulaire 6.1 toevoegt)
Datum: 2026-12-17

## Besluit

Het werkbestand krijgt op een attribuut `dct:type` met als waarde het datatype dat de gebruiker koos, als begrip uit een nieuwe SKOS-lijst in de configuratie. De app schrijft het alleen als het pakket dat datatype niet laat zien; anders ontbreekt het, zoals `dm:gegevensverzameling` (Vocabulaire 6.1).

- **Wanneer.** De app leidt het datatype uit het pakket af volgens de tabel in PSA 4.1. Geeft die afleiding een ander datatype dan de gebruiker koos, dan staat de keuze in het werkbestand. Nu gebeurt dat bij Hoeveelheid zonder grootheid en eenheid (afgeleid: Decimaal getal) en bij Bedrag zonder valuta. Een Hoeveelheid mét eenheid heeft het niet nodig.
- **Lezen.** Staat er `dct:type` op het attribuut, dan wint dat bij het openen. Zonder werkbestand (een pakket van buiten) leidt de app het datatype af, zoals nu.
- **Waarden.** Een lijst `https://w3id.org/datamodeller/datatype#` in `app/configuratie/`, één `skos:Concept` per naam uit PSA 4.1, met `skos:prefLabel` gelijk aan die naam: `datatype:JaNee`, `datatype:GeheelGetal`, `datatype:DecimaalGetal`, `datatype:Hoeveelheid`, `datatype:Bedrag`, `datatype:Tekst`, `datatype:Datum`, `datatype:DatumEnTijd`, `datatype:Duur`, `datatype:Webadres`, `datatype:Waardelijst`, `datatype:Verwijzing`. Zo gaat het ook als later een ander datatype niet uit het pakket te halen is.
- **Niet in het pakket.** Het datatype in het pakket blijft `sh:datatype` met QUDT (PSA 4.1, B10). Het pakket krijgt niets nieuws.

Dit beantwoordt de vraag uit PR [#79](https://github.com/RenVit318/DataModeller/pull/79) (DM-067): daar onthoudt de dienstenlaag een Hoeveelheid zonder eenheid alleen in het geheugen, zodat ze na opnieuw openen weer Decimaal getal is.

## Afweging

| Optie | Voor | Tegen |
| --- | --- | --- |
| **`dct:type` naar een begrip uit een lijst van de app, alleen als het niet af te leiden is (gekozen)** | Standaardterm, zoals bij de soort controle van een eis (ADR 0006): `dct:type` is "het soort ding", en het begrip komt uit een lijst van de app; geen nieuwe eigenschap; het werkbestand van bestaande voorbeelden verandert niet | Een tweede lijst in de configuratie; de app moet de afleiding van PSA 4.1 ook gebruiken om te beslissen of hij het schrijft |
| `dct:type` op elk attribuut | Eén regel zonder uitzondering | Elk werkbestand verandert, ook van Diertransport en Melkvee-emissies; twee bronnen voor hetzelfde datatype die uit elkaar kunnen lopen |
| `qudt:hasQuantityKind` alleen | Al een term in het pakket | Werkt niet als de gebruiker ook geen grootheid koos, en zegt niets over Bedrag zonder valuta |
| Een eigen eigenschap `dm:datatype` | Eenduidig | Een nieuwe `dm:`-term waar een standaardterm volstaat (Vocabulaire 6.3) |

`dct:type` op een `rdf:Property` is in Dublin Core toegestaan (domein is een `rdfs:Resource`). Het staat alleen in het werkbestand, dus geen lezer van het pakket ziet het.

Er is geen nieuwe eigenschap, maar wel nieuwe IRI's in de configuratie (de begrippen). Daarom dit ADR (Vocabulaire 6.3). Omdat de tabel in Vocabulaire 6.1 vastlegt wat in het werkbestand staat, gaat de nieuwe regel daar als voorstel naar de producteigenaar:

| Term | Op | Betekenis |
| --- | --- | --- |
| `dct:type` | attribuut | Het datatype dat de gebruiker koos, als begrip uit de lijst Datatypen van de app. Alleen als het pakket een ander datatype laat zien (PSA 4.1), zoals een Hoeveelheid zonder eenheid. Anders ontbreekt de term |

## Toetsing

| Wat | Hoe (vervolgpakket kernontwikkelaar, na DM-067) |
| --- | --- |
| Blijft bewaard | Integratietest: Hoeveelheid zonder eenheid opslaan, de specificatie sluiten en opnieuw openen: het datatype is Hoeveelheid en de melding bij Eenheid staat er; idem na exporteren en importeren met werkbestand |
| Alleen als nodig | Het werkbestand van Diertransport en Melkvee-emissies verandert niet bij een nieuwe export; na het kiezen van een eenheid verdwijnt `dct:type` van het attribuut |
| Niet in het pakket | Het pakket bevat geen IRI in `https://w3id.org/datamodeller/datatype#` en geen `dct:type` op een `rdf:Property` |
| Lijst klopt | `tools/configuratie.py` en een test: elke naam uit PSA 4.1 heeft precies één begrip met die `skos:prefLabel` |
