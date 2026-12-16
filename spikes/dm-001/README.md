# DM-001 Eerste technische test

Wegwerpcode die toetst of N3.js, Comunica (met de `math:`-functies) en shacl-engine (met de SPARQL-module) samen het voorbeeld Diertransport uitvoeren, met dezelfde uitkomsten als `tools/conformiteit.py`. Bevindingen en het antwoord op O2: `docs/adr/0001-eerste-technische-test.md`.

Dit is geen app-code. De app wordt opgezet in DM-003 en kan `src/kern.ts` en `src/sparql-math.ts` als startpunt gebruiken.

## Draaien

```
npm install
npm run test:node      # Node
npm run test:browser   # Chromium (headless, via Playwright; Playwright moet aanwezig zijn)
npm run typecheck
```

Beide runners geven een exitcode 0 als alles zoals verwacht is.

## Wat er gebeurt

| Run | Verwacht |
| --- | --- |
| Diertransport, `sh:sparql` met de module van shacl-engine | 9 van 9 zoals verwacht |
| Diertransport, `sh:sparql` met de eigen module (Comunica met `math:`) | 9 van 9 zoals verwacht |
| Diertransport zonder `sh:condition` (mutatie) | `gewicht-niet-vastgesteld-boven-maximum` faalt, zoals in pySHACL |
| `extra/rekenen`, module van shacl-engine | Faalt: `math:` in `sh:sparql` is daar niet beschikbaar |
| `extra/rekenen`, eigen module | 3 van 3 zoals verwacht, net als in `tools/conformiteit.py` |
| `math:`-functies los | Zelfde waarde als Python `math`, tot op de laatste bit |

`extra/rekenen/` is een kleine eigen suite in het manifestformaat, voor wat het voorbeeld niet raakt: `math:pow`, `math:sqrt` en `math:log10` in regels en in `sh:sparql`, twee regels die via `sh:order` op elkaar steunen, en `sh:condition` per knoop (twee knopen in één datagraaf). Hij slaagt ook in de referentie-engine:

```
python tools/conformiteit.py spikes/dm-001/extra/rekenen/tests/manifest.ttl
```

## Bestanden

| Bestand | Inhoud |
| --- | --- |
| `src/kern.ts` | Laden met `owl:imports`, `math:`-functies, uitvoering van `sh:SPARQLRule`, validatie, vergelijking, manifestrunner |
| `src/sparql-math.ts` | `sh:sparql` voor shacl-engine via de eigen Comunica-engine (zie O2) |
| `src/alles.ts` | Alle runs en de samenvatting; gedeeld door Node en browser |
| `src/node.ts`, `src/browser.ts` | De twee runners |
| `scripts/build-browser.mjs` | Bundelt met esbuild; de Turtle-bestanden zitten in de bundel, dus geen netwerk |
| `scripts/browser.mjs` | Draait de bundel in Chromium en meldt elk netwerkverzoek |
