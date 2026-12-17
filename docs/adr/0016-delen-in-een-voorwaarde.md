# 0016 Een voorwaarde deelt niet zelf door een gebruikt attribuut: de app raadt een afleidingsregel aan

Status: aanvaard
Datum: 2026-12-17

## Besluit

De betekenis van een eis verandert niet. Vocabulaire 3.1 blijft: een voorwaarde die niet uit te rekenen is, geeft een melding (besluit 5). PSA 4.7 blijft: een eis die zelf een resultaat geeft, is gefaald, niet onvastgesteld.

De app geeft bij het invoeren een melding als een voorwaarde iets uitrekent dat kan mislukken met de waarde van een **gebruikt** attribuut (niet het getoetste). Dat is zo als een variabele van een gebruikt attribuut voorkomt in:

- de deler van `/` of `÷`;
- het argument van `sqrt`, `ln` of `log` (bij `log(x; b)` beide argumenten);
- het grondtal of de exponent van `^`.

De melding raadt aan dat deel eerst uit te rekenen met een afleidingsregel en de uitkomst in de voorwaarde te gebruiken. Een afleidingsregel draait alleen als de voorliggende Blokkade-eisen slagen (`sh:condition`, PSA 4.4); faalt er een, dan ontbreekt de uitkomst, geeft de eis geen resultaat en is hij niet vastgesteld. Er komt dan maar één melding voor één fout.

Het oordeel is Waarschuwing: de melding houdt de export niet tegen (ADR 0010). Ze verschijnt bij het veld Voorwaarde en in het controle-overzicht. De tekst noemt het gevolg in gewone woorden, zonder het woord Waarschuwing (besluit 7), bijvoorbeeld:

> Deze voorwaarde deelt door ‘aantal melkkoeien’. Is het aantal koeien fout, dan krijgt de leverancier twee meldingen voor één fout. Reken ‘melkproductie / aantal_melkkoeien’ eerst uit met een afleidingsregel en gebruik die uitkomst hier.

De melding komt uit de controle van de voorwaarde in de dienstenlaag (`diensten/formules.ts`, met de ontleding uit `kern/formule.ts`), niet uit de metashapes: de metashapes zien alleen de voorwaarde als tekst (`dm:voorwaarde`), niet haar opbouw. Er is dus geen nieuwe term nodig.

## Afweging

**Het probleem** (melkveerapport, knelpunt 3). De eis "melkproductie per koe plausibel" op `melkproductie` met de voorwaarde `melkproductie / aantal_melkkoeien >= 4000 and melkproductie / aantal_melkkoeien <= 14000` steunt via `dct:requires` op de Blokkade-eis "aantal melkkoeien 1 t/m 1000". Bij 0 koeien faalt die Blokkade-eis. De voorwaarde deelt door nul, `COALESCE` maakt dat "niet voldaan", en de eis geeft een tweede melding. Omdat hij een resultaat geeft, is hij gefaald en niet "niet vastgesteld". Het testgeval van de Blokkade-eis verwacht één resultaat en krijgt er twee; nagemeten op 2026-12-17 met `tools/conformiteit.py` (zie Toetsing).

| Optie | Voor | Tegen |
| --- | --- | --- |
| **A. Melding: reken het eerst uit met een afleidingsregel (gekozen)** | Geen verandering in de betekenis van eisen, rapporten of testgevallen; elke SHACL-engine geeft dezelfde uitkomst; de tussenuitkomst krijgt een naam en eigen testgevallen, wat de afspraak leesbaarder maakt; werkt al zo in het voorbeeld Melkvee-emissies | Een extra stap voor de gebruiker; een melding over iets wat formeel niet fout is |
| B. Een eis met een gefaalde voorliggende eis is altijd niet vastgesteld, ook als hij een resultaat geeft (PSA 4.7 en B8 wijzigen) | De gebruiker hoeft niets te doen | Het rapport van een gewone SHACL-engine bevat de tweede melding toch; de productie moet resultaten weggooien en testgevallen vergelijken niet meer het echte rapport. Dat breekt B17 en B27: de testgevallen zijn dan niet meer met een gewone testrunner uit te voeren |
| C. De generator zet de voorliggende Blokkade-eisen als extra `FILTER` in de SPARQL van de eis | Eén melding zonder actie van de gebruiker | Dubbele logica: elke soort controle (bereik, patroon, lengte, waardelijst) moet ook als SPARQL bestaan; wijzigt een Blokkade-eis, dan moet elke afhankelijke eis mee; de SPARQL in het pakket wordt moeilijk te lezen |
| D. De generator maakt zelf een verborgen afleidingsregel voor elke deling | Eén melding zonder actie van de gebruiker | Het pakket bevat dan attributen en regels die de gebruiker niet heeft gemaakt en niet terugziet in de app; botst met "het attribuut is het middelpunt" (PSA 8.1) |
| E. Geen melding bij delen door nul in een voorwaarde | Eén melding | Strijdig met besluit 5: een deling door nul zonder Blokkade-eis op de deler zou dan stil slagen |

A houdt alles wat al besloten is intact en maakt het patroon dat het voorbeeld Melkvee-emissies al gebruikt de aanbevolen weg.

**Waarom ook bij een gebruikt attribuut zonder Blokkade-eis.** Elk attribuut heeft een definitie, standaard met oordeel Blokkade (PSA 4.1). Een waarde die geen getal is, faalt op de definitie én maakt de deling onuitrekenbaar: ook dan twee meldingen. De melding hangt dus niet af van welke eisen er op de deler staan. Dat maakt haar ook voorspelbaar: dezelfde voorwaarde geeft altijd dezelfde melding.

**Waarom niet bij het getoetste attribuut.** Deelt de voorwaarde door het getoetste attribuut zelf, dan gaan beide meldingen over hetzelfde attribuut; de eisen op het getoetste attribuut staan bewust niet in `dct:requires` (PSA 4.7). Het is één plek, met twee redenen, en geen melding over een andere eis.

**Waarom ook `sqrt`, `ln`, `log` en `^`.** Die geven buiten hun domein een fout of `NaN`, en een vergelijking met `NaN` is onwaar; via `COALESCE` geeft de eis dan net zo een tweede melding (Vocabulaire 3.1).

**Rest-risico.** Na de omzetting kan de afleidingsregel draaien terwijl de deler 0 is, als geen Blokkade-eis 0 uitsluit. Dan ontbreekt de uitkomst, geeft de eis geen resultaat, en meldt alleen de definitie van het berekende attribuut het ontbreken (als het verplicht is). Dat is de bestaande werking van afleidingsregels en valt buiten dit besluit; de melding kan daarom aanraden een Blokkade-eis op de deler te zetten als die er nog niet is.

## Toetsing

| Wat | Hoe |
| --- | --- |
| Het probleem bestaat | Kopie van `voorbeelden/melkvee-emissies` met de deling in de voorwaarde in plaats van het berekende attribuut: `tools/conformiteit.py` geeft 14 van 16, en de twee testgevallen met 0 koeien krijgen een extra resultaat van `ex:eis-melkproductie-per-koe-plausibel` (Warning, `sh:value 900000`). Het voorbeeld zelf, met de afleidingsregel: 16 van 16 (2026-12-17) |
| De melding verschijnt (vervolgpakket kernontwikkelaar) | Test in de dienstenlaag: `melkproductie / aantal_melkkoeien >= 4000` op `melkproductie` geeft de melding bij de voorwaarde, met oordeel Waarschuwing en `blokkeertExport: false`; dezelfde voorwaarde op `aantal_melkkoeien` (deler is het getoetste attribuut) geeft haar niet; `sqrt(a)`, `ln(a)`, `log(a; b)` en `a ^ b` met een gebruikt attribuut wel; `a * b` en `a + b` niet |
| De weg werkt | Het voorbeeld Melkvee-emissies (afleidingsregel `melkproductie_per_koe`) slaagt in de app en in `tools/conformiteit.py`; het testgeval "zonder melkkoeien is de melkproductie per koe niet vast te stellen" verwacht één resultaat |
| Geen eigen term | De melding komt uit de dienstenlaag; `app/configuratie/` krijgt geen nieuwe `dm:`-term |
