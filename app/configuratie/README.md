# Configuratie van de app

Data die de app inleest en die zonder nieuwe release te vervangen is (PSA 5). Niets hiervan gaat mee in het specificatiepakket. Besluit en afweging: [ADR 0003](../../docs/adr/0003-app-configuratie.md).

| Bestand | Inhoud | Gebruikt door |
| --- | --- | --- |
| `soorten-controle.ttl` | Catalogus van soorten controle: formuliervelden, constraint component, advies voor de dimensie, stroomtype | Formulieren (DM-012), generator (DM-006), herkennen bij import |
| `metashapes.ttl` | Controles op de specificatie: consistentiecheck van PSA 4.2 en volledigheid | Dienst consistentiecheck, controle-overzicht (DM-014) |
| `sjablonen.ttl` | Mustache-sjablonen voor `sh:select` en `sh:construct` | Generator (DM-006) |
| `tests/` | Testgevallen voor de metashapes | `tools/configuratie.py` |

De metashapes draaien op de specificatie plus de analysefeiten `dm:leest` en `dm:berekent`, die de kern uit de SPARQL van eisen en regels afleidt.

Toets na elke wijziging:

```
python tools/configuratie.py
```
