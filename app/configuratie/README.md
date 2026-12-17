# Configuratie van de app

Data die de app inleest. Niets hiervan gaat mee in het specificatiepakket. Besluit en afweging: [ADR 0004](../../docs/adr/0004-app-configuratie.md).

In de PoC zitten deze bestanden in de bundel (Vite `?raw`): een wijziging vraagt een nieuwe bouw. Vanaf versie 1 laadt de app ze als bestanden en zijn ze zonder nieuwe release te vervangen (PSA 5, [ADR 0008](../../docs/adr/0008-configuratie-in-de-bundel.md)). Importeer een bestand alleen in de module die het leest; zie ADR 0008.

| Bestand | Inhoud | Gebruikt door |
| --- | --- | --- |
| `soorten-controle.ttl` | Catalogus van soorten controle: formuliervelden, constraint component, advies voor de dimensie, stroomtype | Formulieren (DM-012), generator (DM-006), herkennen bij import |
| `metashapes.ttl` | Controles op de specificatie: consistentiecheck van PSA 4.2 en volledigheid | Dienst consistentiecheck, controle-overzicht (DM-014) |
| `sjablonen.ttl` | Mustache-sjablonen voor `sh:select` en `sh:construct` | Generator (DM-006) |
| `zinnen.ttl` | Zinssjablonen (Mustache) die definities, eisen, afleidingsregels, formules en meldingen teruglezen in gewoon Nederlands (PSA 7, DM-013), en symbolen van eenheden | Diensten (`app/src/lib/diensten/teruglezen.ts`) |
| `keuzelijsten.ttl` | Grootheden en eenheden (QUDT) en de NORA-dimensies (`dqv:Category`, `dqv:Dimension`): het volledige NORA-raamwerk (9 dimensies, 32 kwaliteitsattributen) met de IRI's van NORA (ADR 0013). Waardelijsten leest de app uit `waardelijsten/` | Keuzelijsten van de dienstenlaag (`app/src/lib/diensten/keuzelijsten.ts`, DM-035) |
| `voorbereide-eisen.ttl` | Voorbereide eisen per NORA-kwaliteitsattribuut: zin met ‹ in te vullen › delen, niveau, soort controle, advies voor oordeel, vooraf ingevulde velden, of wat nog ontbreekt ([ADR 0015](../../docs/adr/0015-voorbereide-eisen.md)) | Scherm Kwaliteit en het eisformulier (`app/src/lib/diensten/voorbereid.ts`, DM-065) |
| `tests/` | Testgevallen voor de metashapes | `tools/configuratie.py` |

De metashapes draaien op de specificatie plus de analysefeiten `dm:leest` en `dm:berekent`, die de kern uit de SPARQL van eisen en regels afleidt.

Toets na elke wijziging:

```
python tools/configuratie.py
```
