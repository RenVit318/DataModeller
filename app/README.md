# app

De DataModeller-app: Svelte 5, TypeScript strikt, Vite. Keuzes en afweging: `docs/adr/0003-bouwgereedschap-en-testframework.md`.

## Draaien

```
npm install
npm run dev        # ontwikkelserver op http://localhost:5173
npm run build      # productiebouw in dist/
npm run preview    # productiebouw bekijken op http://localhost:4173
```

## Controleren

```
npm run lint       # ESLint, geen waarschuwingen toegestaan
npm run check      # svelte-check (TypeScript strikt)
npm test           # Vitest: unittests en integratietest op voorbeelden/
npm run test:e2e   # Playwright tegen de productiebouw; eerst: npx playwright install chromium
npm run ci         # alles achter elkaar, zoals CI
```

Staat Chromium al ergens anders, zet dan `PW_CHROMIUM` op het pad van het programma in plaats van `npx playwright install`.

## Mappen

| Map | Inhoud |
| --- | --- |
| `src/` | De app; `src/App.svelte` is nog een lege huls |
| `src/lib/kern/` | Kernlaag: laden, SPARQL met `math:`, validatie, regels, manifestrunner (uit DM-001); formuleparser `formule.ts` (DM-005) |
| `tests/integratie/` | Integratietest op `voorbeelden/` en `tests/fixtures/` |
| `tests/fixtures/rekenen/` | Kleine suite uit DM-001 voor `math:` in regels en `sh:sparql`; slaagt ook in `tools/conformiteit.py` |
| `e2e/` | Eind-tot-eindtests met Playwright |

## Formuleparser (DM-005)

`ontleedFormule(tekst)` (afleidingsregel, niveau `som`) en `ontleedVoorwaarde(tekst)` (consistentiecontrole, niveau `expressie`) volgen de grammatica in `docs/Vocabulaire.md` 4.1. Ze geven `{ ok: true, boom, sparql, variabelen }` of `{ ok: false, fout: { melding, positie } }`. `sparql` is de vertaling volgens Vocabulaire 4.2, met alleen de haakjes die SPARQL nodig heeft en het prefix `math:`; `variabelen` zijn de gebruikte namen in volgorde van eerste gebruik. De melding is in gewoon Nederlands; `positie` telt tekens vanaf 0.
