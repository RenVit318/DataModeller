# 0017 Eenheden: een samengestelde keuzelijst met QUDT-IRI's, geen vrije keuze uit heel QUDT

Status: aanvaard
Datum: 2026-12-17

## Besluit

De eenheden blijven een keuzelijst in de configuratie (`app/configuratie/keuzelijsten.ttl`, ADR 0004). De lijst groeit met de eenheden die voorbeelden en gebruikers nodig hebben. Een vrije keuze uit heel QUDT komt na de PoC, samen met de dimensieanalyse (backlog, "Na de PoC").

Nu toegevoegd (DM-066, melkveerapport knelpunt 1):

| Eenheid | QUDT | Grootheid (QUDT) | In een zin |
| --- | --- | --- | --- |
| hectare (ha) | `unit:HA` | Oppervlakte, `quantitykind:Area` | ha |
| kilogram per hectare (kg/ha) | `unit:KiloGM-PER-HA` | Massa per oppervlakte, `quantitykind:MassPerArea` | kg/ha |
| kilogram per hectare per jaar (kg/ha/jaar) | `unit:KiloGM-PER-HA-YR` | Massa per oppervlakte per tijd, `quantitykind:MassPerAreaTime` | kg/ha per jaar |
| kilogram per dag (kg/dag) | `unit:KiloGM-PER-DAY` | Massa per tijd, `quantitykind:MassFlowRate` | kg per dag |
| kilogram per jaar (kg/jaar) | `unit:KiloGM-PER-YR` | Massa per tijd, `quantitykind:MassFlowRate` | kg per jaar |
| ton per jaar (t/jaar) | `unit:TONNE-PER-YR` | Massa per tijd, `quantitykind:MassFlowRate` | t per jaar |
| kilogram per kilogram (kg/kg) | `unit:KiloGM-PER-KiloGM` | Massaverhouding, `quantitykind:MassRatio` | kg/kg |

**Regels voor een nieuwe eenheid in de lijst.**

1. De IRI bestaat in QUDT en is niet vervallen (`qudt:deprecated`); de grootheid in de lijst is een van de `qudt:unitForQuantityKind` van die eenheid in QUDT. Geen eigen eenheden: bestaat een eenheid niet in QUDT, dan kiest de gebruiker de dichtstbijzijnde en zet de rest in de definitie.
2. De naam is Nederlands, met het symbool tussen haakjes: "kilogram per jaar (kg/jaar)". Een tijd in de naam is voluit ("per jaar"), want `a` voor jaar (`qudt:symbol` "kg/a") kent bijna niemand.
3. `app/configuratie/zinnen.ttl` krijgt de weergave in een zin (`rdfs:label`); de test van DM-035 eist dat.
4. Een nieuwe grootheid krijgt een Nederlandse naam en een korte uitleg met een voorbeeld.

**CO2-equivalent.** QUDT heeft geen eenheid "kg CO2-eq per kg"; CO2-equivalent is daar een grootheid (`quantitykind:CO2Equivalent`) met eenheid kilogram. De methaanvoetafdruk per kg melk krijgt daarom `unit:KiloGM-PER-KiloGM` en `quantitykind:MassRatio`; dat het om CO2-equivalenten gaat, staat in de definitie. Een "per dierplaats" of "per koe" in een emissiefactor staat ook in de definitie: QUDT kent geen eenheden per dier.

## Afweging

| Optie | Voor | Tegen |
| --- | --- | --- |
| **Samengestelde keuzelijst (gekozen)** | Nederlandse namen en een korte lijst per grootheid, wat past bij gebruikers zonder kennis van QUDT; klein en offline; elke eenheid heeft een nette weergave in zinnen; past in de bestaande configuratie en tests | De lijst is nooit compleet; een gebruiker met een ontbrekende eenheid moet wachten op een nieuwe configuratie |
| Vrij kiezen uit heel QUDT op naam | Elke eenheid die QUDT kent | QUDT-eenheden zijn 3,1 MB Turtle met 2951 eenheden (main van qudt-public-repo, 17-12-2026), waarvan 13 een Nederlandse naam hebben; de keuzelijst toont dan "Kilogram per Hectare Year"; de weergave in zinnen moet uit `qudt:symbol` komen ("kg/(ha·a)"); de bundel groeit sterk (PSA 6, offline) |
| Eigen samengestelde eenheden (`dm:`) | Ook "kg CO2-eq per kg" en "per dierplaats" | Eigen vocabulaire in het pakket, strijdig met B26 en B30 |

Vrije keuze uit QUDT is nodig zodra de app dimensieanalyse doet (PSA 4.4, versie 1): daarvoor moet QUDT toch in de bundel. Dan kan de keuzelijst de "veelgebruikte" eenheden bovenaan tonen en de rest doorzoekbaar maken. Tot dan houdt een korte lijst met de regels hierboven de keuze eenvoudig.

**Waarom KiloGM-PER-YR voor de emissiefactoren.** De factoren zijn kg per dierplaats (ammoniak) of per koe (methaan) per jaar. Het "per jaar" is de eenheid; het "per dierplaats" niet (zie hierboven). De totalen (ammoniakemissie, methaanemissie, melkproductie) blijven kilogram: de gegevensverzameling is één bedrijf in één rapportagejaar, dus het jaar zit in de knoop, niet in de eenheid. De KPI ammoniakemissie per hectare is daarom kg/ha, zoals de KringloopWijzer hem noemt. De PoC controleert eenheden bij vermenigvuldigen en delen niet (PSA 4.4), dus de formules geven geen melding.

## Toetsing

| Wat | Hoe |
| --- | --- |
| Elke eenheid en grootheid bestaat in QUDT | De zeven eenheden en vier grootheden opgezocht in `VOCAB_QUDT-UNITS-ALL.ttl` en `VOCAB_QUDT-QUANTITY-KINDS-ALL.ttl` (qudt-public-repo, main, 17-12-2026) met rdflib: geen ervan vervallen, en elke grootheid is een `qudt:unitForQuantityKind` van de eenheid |
| Lijst en zinnen sluiten aan | `tests/integratie/keuzelijsten.test.ts` en `diensten/zinnen.test.ts` slagen; `tools/configuratie.py` slaagt |
| Het voorbeeld heeft de bedoelde eenheden | `app/e2e/melkvee-invoeren.spec.ts` kiest ze via de UI; de export staat in `voorbeelden/melkvee-emissies/`: oppervlakte `unit:HA`, beide emissiefactoren `unit:KiloGM-PER-YR`, ammoniakemissie per hectare `unit:KiloGM-PER-HA`, methaanvoetafdruk `unit:KiloGM-PER-KiloGM`; melkproductie, ammoniakemissie, methaanemissie en melkproductie per koe blijven `unit:KiloGM`; aantal melkkoeien (geheel getal) en UBN (tekst) hebben geen eenheid. `tools/conformiteit.py`: 16 van 16 |
| Geen eigen eenheden | Het pakket bevat alleen IRI's in `http://qudt.org/vocab/unit/` als `qudt:unit` |
