# Voorbeeld Melkvee-emissies (KPI-berekening)

Tweede referentievoorbeeld, naast Diertransport. Werkpakket DM-063. Het voorbeeld is een KPI-berekening: uit de jaaropgave van een melkveebedrijf en opgevraagde emissiefactoren berekent het dataproduct twee KPI's, de **ammoniakemissie per hectare** en de **methaanvoetafdruk per kg melk**.

Alle bestanden zijn de export van de app (versie 1.0.0), volledig via de gebruikersinterface ingevoerd door `app/e2e/melkvee-invoeren.spec.ts`. Er is niets met de hand aan veranderd. Daardoor laat het voorbeeld ook zien wat de app nu niet kan uitdrukken (zie Beperkingen).

```
python tools/conformiteit.py voorbeelden/melkvee-emissies/tests/manifest.ttl
```

In de app draait het voorbeeld in `app/tests/integratie/voorbeelden.test.ts`.

## Inhoud

| Onderdeel | Inhoud |
| --- | --- |
| Afspraak | Melkveehouder levert aan Provincie; dataproduct "Emissie-KPI melkveebedrijf" met UBN en de twee KPI's |
| Gegevensverzameling | `ex:Melkveebedrijf`: één bedrijf in één rapportagejaar |
| Stroom Bericht | Jaaropgave melkveebedrijf: UBN, aantal melkkoeien, melkproductie (kg), oppervlakte cultuurgrond |
| Stroom Opvraging | Emissiefactoren (uitgever Emissieregistratie): emissiefactor ammoniak, emissiefactor methaan |
| Afleidingsregels | ammoniakemissie = `aantal_melkkoeien * emissiefactor_ammoniak`; ammoniakemissie per hectare = `ammoniakemissie / oppervlakte_cultuurgrond`; melkproductie per koe = `melkproductie / aantal_melkkoeien`; methaanemissie = `aantal_melkkoeien * emissiefactor_methaan`; methaanvoetafdruk per kg melk = `methaanemissie * 28 / melkproductie` |
| Eisen | Aantal melkkoeien 1 t/m 1000 (Blokkade, Domeinvaliditeit); UBN `^[0-9]{1,7}$` (Blokkade, Formaatvaliditeit); oppervlakte > 0 (Blokkade, Domeinvaliditeit); emissiefactor ammoniak 3 t/m 13 (Externe beoordeling, Waarschuwing, Domeinvaliditeit); melkproductie per koe 4000 t/m 14000 kg (Waarschuwing, Waarschijnlijkheid); ammoniakemissie per hectare ≤ 100 kg (Waarschuwing, Waarschijnlijkheid) |
| Testgevallen | 16: per eis slaagt en faalt, twee keer Niet vastgesteld (een gefaalde Blokkade-eis houdt de afleiding tegen), twee uitkomsten van afleidingsregels (26 kg NH3/ha; 0,392 kg CO2-eq/kg melk) |

## Bronnen voor de getallen

De getallen zijn realistisch van orde, maar het voorbeeld is geen rekenmethode voor echte bedrijven.

- **Emissiefactor ammoniak.** Bijlage V van de Omgevingsregeling, diercategorie HA1 (melk- en kalfkoeien van 2 jaar en ouder): de factoren liggen tussen 3 en 13 kg NH3 per dierplaats per jaar; 13 is HA1.100, overige huisvestingssystemen. Bron: Regeling van 25 maart 2025, nr. IENW/BSK-2025/78760, wijziging van bijlage V bij de Omgevingsregeling, [Staatscourant 2025, 11997](https://zoek.officielebekendmakingen.nl/stcrt-2025-11997.pdf). Uitleg: [IPLO, emissiearme stal melkrundvee](https://iplo.nl/regelgeving/regels-voor-activiteiten/dierenverblijven/emissiearme-stallen/melkrundvee/).
- **Emissiefactor methaan.** 126 kg CH4 per melkkoe per jaar: de Tier 1-standaardwaarde voor melkvee in West-Europa uit IPCC, [2019 Refinement, deel 4, hoofdstuk 10, tabel 10.11](https://www.ipcc-nggip.iges.or.jp/public/2019rf/pdf/4_Volume4/19R_V4_Ch10_Livestock.pdf). Nederland rekent de pensfermentatie zelf met een Tier 3-model per jaar (RIVM-rapport 2025-0003, [Methodology for the calculation of emissions from agriculture](https://www.rivm.nl/publicaties/methodology-for-calculation-of-emissions-from-agriculture-calculations-for-methane-0)).
- **GWP 28 voor methaan** (100 jaar, IPCC AR5), de waarde in de nationale emissierapportage onder het VN-klimaatverdrag.
- **De KPI's.** Ammoniakemissie in kg NH3/ha en broeikasgasemissie in CO2-eq per kg melk zijn KPI's uit de KringloopWijzer, zoals gebruikt in de KPI-systematiek van provincies, bijvoorbeeld [Duurzaam Boeren Drenthe](https://www.provincie.drenthe.nl/publish/pages/135971/kpi_s_melkveehouderij_definities_en_bron_.pdf). Het voorbeeld rekent alleen de stal (ammoniak) en de pens (methaan), niet de hele bedrijfskringloop.

## Beperkingen van de app die in het voorbeeld zichtbaar zijn

- **Eenheden.** De keuzelijst kent geen hectare en geen samengestelde eenheden. Oppervlakte cultuurgrond, beide emissiefactoren en de twee KPI's hebben daarom geen `qudt:unit`; de eenheid staat in de definitie. Het attribuut kreeg zonder eenheid het datatype Decimaal getal in plaats van Hoeveelheid. Bedoeld waren `unit:HA`, `unit:KiloGM-PER-HA`, `unit:KiloGM-PER-YR` (per dierplaats) en voor de voetafdruk een verhouding kg CO2-eq per kg.
- **Bronnen en constanten.** De bron van een emissiefactor en de betekenis van de constante 28 in de formule staan alleen in de definitie en de naam; er is geen veld voor een bron (bijvoorbeeld `dct:source`) en geen benoemde constante.
- **Eis op een KPI.** Een eis kan alleen een attribuut toetsen dat via een stroom binnenkomt (PSA 4.2). De plausibiliteitseis op de ammoniakemissie per hectare toetst daarom de oppervlakte, met de KPI in de voorwaarde, net als de gewichtseis in Diertransport.
- **Delen in een voorwaarde.** Een voorwaarde die zelf deelt door het aantal koeien geeft bij 0 koeien een tweede melding naast de Blokkade op het aantal (Vocabulaire 4.3, DM-029). Het voorbeeld rekent de melkproductie per koe daarom eerst uit met een afleidingsregel.

## Opnieuw maken

```
cd app
DM_MELKVEE_UIT=/tmp/melkvee PW_CHROMIUM=/opt/pw-browsers/chromium npx playwright test e2e/melkvee-invoeren.spec.ts
```

`/tmp/melkvee/uitkomst.json` bevat dan de geëxporteerde bestanden, de tijden per onderdeel en het aantal handelingen.
