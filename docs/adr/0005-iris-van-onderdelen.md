# 0005 IRI's van onderdelen die geen attribuut zijn

Status: aanvaard
Datum: 2026-12-16

## Besluit

PSA 4.1 geeft alleen een regel voor de IRI van een attribuut. Voor de andere onderdelen geldt deze regel, gelijk aan wat de dienstenlaag sinds DM-023 doet (`app/src/lib/diensten/wijzigen.ts`):

| Onderdeel | Lokale naam | Voorbeeld |
| --- | --- | --- |
| Pakket, GDO, dataproduct | `pakket-`, `gdo-`, `dp-` en de naam van de specificatie | `pakket-diertransport` |
| Partij | De naam zonder spaties en leestekens, hoofdletters behouden | `IenR-register` |
| Gegevensverzameling | De naam als klassenaam (woorden aaneen, elk met een hoofdletter) | `Diertransport` |
| Shape van een stroom | `Herkomst-`, `Extern-`, `Output-` of `Verwerking-` en de klassenaam | `Herkomst-Dier` |
| Inputstroom | `stroom-` en de naam van de stroom | `stroom-opvraging-ienr-register` |
| Kwaliteitseis | `eis-` en de naam van de eis | `eis-aantal-dieren-binnen-bereik` |
| Afleidingsregel | `afl-` en de naam van de regel | `afl-gemiddeld-gewicht-per-dier` |
| Testgeval | `#` en de naam van het testgeval, relatief aan `tests/manifest.ttl` | `<#een-transport-met-25-dieren>` |
| Verwachtingsshape | `verwacht-` en de naam van het testgeval | `verwacht-1200-kg-verdeeld-over-4-dieren` |
| Bestand met testgegevens of verwachting | `tests/data/` of `tests/verwacht/` en de naam, met `.ttl` | `tests/data/transport-25-dieren.ttl` |

1. **Vorm.** De naam in kleine letters, zonder accenten, `&` wordt `en`, elke reeks andere tekens wordt één `-`, zonder `-` aan begin of eind (`slug` in `schrijven.ts`). Bestaat de IRI al, dan volgt `-2`, `-3` en verder.
2. **In de namespace van de specificatie.** Alle IRI's staan in de namespace van het pakket (API.md, open punt A2); alleen testgevallen zijn relatief aan het manifest, zoals in de W3C SHACL-testsuite.
3. **Eén keer gemaakt, daarna stabiel.** De app maakt de IRI bij het aanmaken. Hernoemen verandert de naam (`sh:name`, `dct:title`, `rdfs:label`), niet de IRI. Anders dan bij een attribuut (PSA 4.1) kan de gebruiker de lokale naam niet wijzigen: die is nergens zichtbaar (PSA 8.1).
4. **Ingelezen IRI's blijven.** Een pakket dat de app inleest, houdt zijn IRI's. De regel geldt alleen voor wat de app nieuw maakt.
5. **Isomorf met het voorbeeld.** Het voorbeeld Diertransport is met de hand gemaakt en heeft korte IRI's (`eis-aantal-dieren`, `stroom-ienr`, `<#aantal-slaagt>`). Het blijft zo. "Isomorf met het voorbeeld" in DM-006 en DM-023 betekent: gelijk na een vaste hernoeming van de IRI's die de app uit een naam maakt (stromen, eisen, regels, testgevallen, verwachtingsshapes en bestanden, en waar nodig pakket, GDO en dataproduct), zoals de integratietest van DM-023 nu doet. Attributen, definities, gegevensverzamelingen, partijen en shapes van stromen krijgen zonder hernoemen dezelfde IRI als in het voorbeeld.

## Afweging

- **Stabiel tegenover leesbaar na hernoemen.** De IRI van een eis staat in elk validatierapport (`sh:sourceShape`) en in `dct:requires` van andere eisen. Verandert hij bij een nieuwe naam, dan geeft de productiecontrole andere uitkomsten en moet het eerste deel van het versienummer omhoog (PSA 5.4), voor wat alleen een tekstwijziging is. Een stabiele IRI houdt dat een wijziging van het derde deel. De prijs: na hernoemen past de IRI niet meer bij de naam. Dat ziet de gebruiker niet (PSA 8.1).
- **Uit de naam tegenover willekeurig (UUID).** Een willekeurige IRI is altijd uniek en stabiel, maar wie het pakket of een rapport leest, ziet niet welke eis faalde. Uit de naam is leesbaar en sluit aan op PSA 4.1 en op het voorbeeld.
- **Voorbeeld aanpassen tegenover hernoemen bij vergelijken.** Het voorbeeld omzetten naar de lange IRI's raakt alle testgevallen en verwachtingen van het referentiepakket, en de korte IRI's zijn juist prettig leesbaar. De hernoeming in de test is een vaste lijst en verandert niets aan de vorm van de graaf.
- **Geen PSA-wijziging.** De regel voegt geen term toe en wijzigt geen besluit; hij vult in wat PSA 4.1 voor attributen al zegt, voor onderdelen die de gebruiker geen IRI laat zien.

## Toetsing

- `app/tests/integratie/diensten-wijzigen.test.ts` (DM-023) bouwt het voorbeeld via de dienstfuncties op en vergelijkt na de hernoeming uit punt 5: gelijk.
- Hernoemen van een eis of stroom via de dienstfuncties laat de IRI ongewijzigd; een tweede eis met dezelfde naam krijgt `-2`. Daar is nog geen eigen test voor: zie DM-035.
- Het pakket bevat geen IRI's buiten de namespace van de specificatie, behalve standaardtermen en de relatieve IRI's van testgevallen en bestanden.
