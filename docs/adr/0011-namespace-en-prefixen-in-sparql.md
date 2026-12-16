# 0011 Namespace en prefixen in de SPARQL die de app schrijft

Status: aanvaard
Datum: 2026-12-16

Vult ADR 0005 aan (IRI's van onderdelen). Aanleiding: DM-042 (PR #52) maakte hernoemen veilig voor elk prefix, maar een nieuwe eis of afleidingsregel schrijft nog altijd `ex:` (`verkort` in `app/src/lib/diensten/wijzigen.ts`). In een ingelezen pakket waarin de namespace van de specificatie een ander prefix heeft, of waarin `ex` iets anders betekent, maakt de app dan SPARQL die niet klopt.

## Besluit

**1. De namespace van de specificatie** is de namespace van de IRI van het pakket (`dct:Standard` in `pakket.ttl`): die IRI tot en met de laatste `#` of `/`. Voor een nieuwe specificatie is het de namespace die `nieuweSpecificatie` krijgt (API A2). Nieuwe onderdelen krijgen daarin hun IRI volgens ADR 0005. Ingelezen onderdelen houden hun IRI, ook als die in een andere namespace staat. De app leidt de namespace niet meer af uit de eerste `sh:namespace` die hij vindt: een pakket kan er meer hebben (zoals `math:` in `voorbeelden/soorten-controle/shapes.ttl`), in willekeurige volgorde.

**2. Schrijven met de prefixen van de eis of regel zelf.** Elke SPARQL-tekst die de app schrijft (een `sh:select` van een eis, een `sh:construct` van een afleidingsregel) gebruikt alleen de prefixen van de `sh:declare` op de knoop waar zijn eigen `sh:prefixes` naar wijst. Een IRI wordt `prefix:lokaal` met de langste namespace die past en een lokale naam die als prefixnaam geldig is; anders `<volledige IRI>`. Dat is de regel van `prefixNaam` in `app/src/lib/kern/generator.ts`; `verkort` in de dienstenlaag volgt dezelfde regel. Er is geen vast prefix in code.

**3. Elk prefix dat de app schrijft, is gedeclareerd.** Heeft de SPARQL een prefix nodig dat op die knoop ontbreekt, dan voegt de app een `sh:declare` toe:

| Nodig voor | Prefix | Namespace |
| --- | --- | --- |
| Attributen en onderdelen in de namespace van de specificatie | `ex` | de namespace van de specificatie |
| Rekenfuncties (Vocabulaire 4.2) | `math` | `http://www.w3.org/2005/xpath-functions/math#` |
| Datatypen (ADR 0012, als die aanvaard is) | `xsd` | `http://www.w3.org/2001/XMLSchema#` |

Is de prefixnaam op die knoop al in gebruik voor een andere namespace, dan schrijft de app de IRI's van die namespace voluit (`<...>`) en voegt hij niets toe. Een eis of regel zonder `sh:prefixes` krijgt de knoop `prefixen` of `prefixen-extern` in de namespace van de specificatie, zoals nu; bestaat die nog niet, dan maakt de app hem.

**4. Bestaande declaraties blijven staan.** De app hernoemt of verwijdert geen `sh:declare` van een ingelezen pakket, en wijzigt een `sh:prefixes` van een bestaande eis of regel niet. Zo blijft export na import isomorf (B2) voor alles wat de gebruiker niet wijzigde.

## Afweging

| Optie | Voor | Tegen |
| --- | --- | --- |
| Namespace uit de pakket-IRI, prefixen uit de eigen `sh:prefixes`, ontbrekende toevoegen (gekozen) | Werkt voor elk ingelezen pakket; elke SPARQL-tekst is op zichzelf uitvoerbaar met zijn eigen declaraties (SHACL 5.2.1), dus ook in pySHACL en Jena; één regel voor generator en dienstenlaag | Een eis kan in één pakket `ex:` en in een ander `dt:` schrijven voor hetzelfde soort IRI; wie de SPARQL leest, moet de declaratie erbij nemen, zoals SHACL bedoelt |
| Altijd `ex` voor de namespace van de specificatie, en bij import de declaratie herschrijven naar `ex` | Overal dezelfde SPARQL | Wijzigt ingelezen eisen die de gebruiker niet aanraakte; export na import is niet meer isomorf (B2); `ex` kan in het pakket al iets anders betekenen |
| Altijd volledige IRI's | Geen declaraties nodig | Onleesbare SPARQL in het pakket, en de zinnen en toelichtingen die SPARQL tonen worden lang; het voorbeeld schrijft prefixen |
| Namespace uit de eerste `sh:namespace` (zoals nu) | Geen wijziging | Hangt af van de volgorde in de store; bij `math` vóór `ex` krijgen nieuwe attributen een IRI in de namespace van de rekenfuncties |

De pakket-IRI is de enige IRI die elk pakket heeft (PSA 5.1) en die de app nooit verandert. In de voorbeelden valt haar namespace samen met die van de attributen (`ex:pakket-diertransport`).

Dit besluit raakt de PSA niet: PSA 4.1 en ADR 0005 zeggen hoe een IRI gemaakt wordt, niet met welk prefix hij in SPARQL staat. Vocabulaire 2 noemt `ex:` als prefix van het voorbeeld, niet als vaste keuze.

## Toetsing

Vervolgpakket voor de kernontwikkelaar (DM-057 noemt het). Klaar als:

| Wat | Hoe |
| --- | --- |
| Elk prefix in geschreven SPARQL is gedeclareerd | Test met het voorbeeld Diertransport waarin `ex` is vervangen door `dt`, en een variant met de `math`-declaratie vóór die van de specificatie: na een nieuwe eis, een nieuwe consistentiecontrole, een nieuwe afleidingsregel met `^` en een hernoeming is elke `sh:select` en `sh:construct` te parsen met alleen de prefixen van zijn eigen `sh:prefixes` |
| Nieuwe IRI's in de namespace van het pakket | Dezelfde test: elk nieuw onderdeel heeft een IRI in de namespace van `dct:Standard` |
| Uitvoerbaar in de referentie-engine | `tools/conformiteit.py` slaagt op de export van die variant, met testgevallen voor de nieuwe eis en regel |
| Niets ongevraagd gewijzigd | Export na import van de variant zonder wijzigingen is isomorf met de variant |
| Mutatie | Terugzetten van een vast `ex:` in `verkort` laat de test falen |
