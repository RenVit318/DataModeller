# 0015 Voorbereide eisen per NORA-kwaliteitsattribuut in de configuratie

Status: voorgesteld
Datum: 2026-12-17

## Besluit

**De app biedt per NORA-kwaliteitsattribuut voorbereide eisen aan, als invulhulp in de configuratie.** `app/configuratie/voorbereide-eisen.ttl` bevat ze, met de codes en de vier niveaus uit de werkversie van de eisencatalogus (architect, 16-12-2026). Net als een soort controle (PSA 4.5, ADR 0004) gaat een voorbereide eis niet mee in het specificatiepakket. Wat de gebruiker ervan maakt, is een gewone kwaliteitseis met standaardtermen.

**Standaardtermen waar ze passen.** Een voorbereide eis is een `skos:Concept` in het schema `voorbereide-eis:`, met:

| Term | Betekenis in de app |
| --- | --- |
| `skos:notation` | code, zoals CO-4 |
| `dqv:inDimension` | het NORA-kwaliteitsattribuut; wordt `dqv:inDimension` van de eis |
| `skos:prefLabel` | de eis in gewone taal, met ‹ › om wat de gebruiker invult |
| `skos:altLabel`, `skos:definition`, `sh:message` | voorgestelde naam, doel en melding |
| `sh:severity` | advies voor het oordeel |
| `sh:parameter` met `sh:path` en `sh:defaultValue` | vooraf ingevulde velden, met het pad zoals in de catalogus van soorten controle |
| `skos:example` | hoe het eruitziet in een voorbeeld |
| `skos:scopeNote` | bij een eis die nog niet kan: wat ontbreekt |

**Twee nieuwe termen in `dm:`, alleen in de configuratie** (Vocabulaire 6):

- `dm:niveau`: het niveau van de eis, een begrip uit het schema `niveau:` (Attribuut, Levering, Stroom, Afspraak). Er is geen standaardterm voor "waarover een eis gaat en wie hem toetst".
- `dm:soortControle`: de soort controle uit `soorten-controle.ttl` waarmee de eis nu kan. Ontbreekt hij, dan kan de app de eis nog niet; het scherm toont hem dan grijs met `skos:scopeNote`. Is het de soort Definitie, dan stelt de gebruiker het in bij het attribuut.

## Afweging

- **In de configuratie, niet in de code.** Een beheerder kan voorbeelden toevoegen of bijwerken zonder de schermen te raken, zoals bij de soorten controle. Vanaf versie 1 kan dat zonder nieuwe release (ADR 0008).
- **`dqv:inDimension` op een `skos:Concept`.** Het domein van `dqv:inDimension` is `dqv:Metric`; een redeneerder zou een voorbereide eis dus een metric noemen. Dat klopt inhoudelijk (het is een sjabloon van een metric) en het bestand gaat niet mee in het pakket. Een eigen term `dm:kwaliteitsattribuut` zou hetzelfde zeggen met minder standaard.
- **Eisen die de app nog niet kan, staan er toch in.** Rens wilde per categorie uitwerken welke eisen gelden, ook op niveau van levering of KPI. Grijs met de reden laat zien wat ontbreekt en welk voorstel (V1 tot V4 van de catalogus) het oplost.
- **Geometrie later**, zoals de catalogus adviseert (vraag 6): positionele juistheid, geometrische precisie en validiteit, topologische consistentie en ruimtelijke dekking hebben nog geen voorbeelden.

## Toetsing

- `app/src/lib/diensten/voorbereid.test.ts`: unieke codes; elke eis hoort bij een kwaliteitsattribuut uit `keuzelijsten.ttl`; elke van de 9 dimensies heeft minstens één eis die nu kan; elke soort staat in de catalogus en elk vooraf ingevuld veld bestaat bij die soort; een eis die nog niet kan, zegt wat ontbreekt.
- `app/e2e/kwaliteit.spec.ts`: het scherm toont 9 dimensies en 32 kwaliteitsattributen; een voorbereide eis opent een ingevuld formulier dat na het kiezen van het getoetste attribuut een geldige eis oplevert (alleen de blokkades voor ontbrekende testgevallen blijven).
