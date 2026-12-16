# 0003 Bouwgereedschap en testframework van de app

Status: voorgesteld
Datum: 2026-12-16

## Besluit

De app in `app/` gebruikt:

| Onderdeel | Keuze | Versie |
| --- | --- | --- |
| Bouwen en ontwikkelserver | Vite met `@sveltejs/vite-plugin-svelte` | 8.4.4, 7.3.3 |
| UI | Svelte 5 (PSA B20) | 5.61.1 |
| Taal | TypeScript strikt, met `noUncheckedIndexedAccess`; typecontrole met `svelte-check` | 6.0.3, 4.8.1 |
| Lint | ESLint met `typescript-eslint` (strict) en `eslint-plugin-svelte`; geen waarschuwingen toegestaan | 10.17.0 |
| Unittests en integratietest | Vitest, in Node | 5.1.2 |
| Eind-tot-eindtest | Playwright met Chromium, tegen de productiebouw (`vite preview`) | 1.66.0 |
| Node | 22 (lokaal en in CI) | |

Alle versies staan exact vast in `app/package.json`; `package-lock.json` staat in de repository. shacl-engine en Comunica blijven op de versies uit ADR 0001 en worden niet door Dependabot bijgewerkt, omdat de eigen `sh:sparql`-validatie interne bestanden van shacl-engine gebruikt.

CI: de workflow `app` (`.github/workflows/app.yml`) draait bij elke pull request en op `main` achter elkaar lint, typecontrole, unit- en integratietests, de bouw en de eind-tot-eindtest. `npm run ci` doet lokaal hetzelfde.

De kern uit DM-001 (`spikes/dm-001/src/kern.ts` en `sparql-math.ts`) is overgenomen in `app/src/lib/kern/`, verdeeld over modules (laden, SPARQL met `math:`, validatie, regels, manifest). Alleen de eigen `sh:sparql`-validatie is overgenomen, niet de keuze tussen de standaardmodule en de eigen module.

## Afweging

| Optie | Voor | Tegen |
| --- | --- | --- |
| Vite + Vitest (gekozen) | Standaard voor Svelte; één configuratie voor bouw en tests; snel | Grote afhankelijkheidsboom (alleen bij ontwikkelen) |
| SvelteKit | Routering en structuur ingebouwd | Gericht op een server; voor een app zonder server overbodig; statische export voegt complexiteit toe |
| esbuild direct (zoals in DM-001) | Klein en snel | Geen Svelte-ondersteuning zonder eigen plug-in, geen ontwikkelserver met herladen |
| Jest in plaats van Vitest | Bekend | Eigen transformaties nodig voor ESM, TypeScript en Svelte |
| TypeScript 7 (nieuwste) | Snellere compiler | `typescript-eslint` ondersteunt het nog niet (tot 6.0) en `svelte-check` pas vanaf 7.1; daarom 6.0.3 |
| Eind-tot-eindtest met Vitest-browsermodus | Eén testrunner | Extra pakketten; Playwright is in DM-001 al gebruikt en controleert netwerkverzoeken eenvoudig |

## Toetsing

Gedaan op 2026-12-16 met Node 22.23 en Chromium 158 (headless, Playwright).

| Wat | Hoe | Uitkomst |
| --- | --- | --- |
| Lege app start lokaal | `npm run dev`, en `npm run test:e2e` tegen de productiebouw | Kop "DataModeller" zichtbaar, `lang="nl"`, geen fouten in de console, 0 verzoeken buiten de app (ook geen `favicon.ico`) |
| Lint en typen | `npm run lint`, `npm run check` | 0 fouten, 0 waarschuwingen |
| Integratietest op het voorbeeld | `npm test` (`tests/integratie/voorbeelden.test.ts`) | Diertransport 9 van 9 zoals verwacht; mutatie zonder `sh:condition` laat precies `gewicht-niet-vastgesteld-boven-maximum` falen; rekensuite uit DM-001 3 van 3 |
| Unittests | `npm test` | `math:`-functies bitgelijk aan Python (15), laden met `owl:imports`, regels met `sh:order`, `sh:condition` per knoop en `sh:deactivated` |
| Referentie | `python tools/conformiteit.py voorbeelden/diertransport/tests/manifest.ttl` en `.../app/tests/fixtures/rekenen/tests/manifest.ttl` | 9 van 9 en 3 van 3 |
| Kern in de browser via Vite | Tijdelijk de kern in `App.svelte` aangeroepen, gebouwd en in Chromium gedraaid (`math:sqrt(16)`) | Werkt zonder polyfills; bundel 1,4 MB, 320 KB gezipt. Niet blijvend in de tests: dat komt in DM-008, als de app de kern gebruikt |
| CI | Workflow `app` op de pull request | Zie de pull request |

## Gevolgen

- Een nieuwe afhankelijkheid in `app/package.json` gaat langs de PR-poort (review door de producteigenaar), zoals ADR 0002 voorschrijft.
- De check `app` staat in `.github/rulesets/main.json` als verplichte check; dat werkt pas als de ruleset opnieuw wordt ingelezen.
- Zodra de app de kern laadt, is de bundel groter dan de standaardgrens van Vite (500 kB). Code-splitsing of een hogere grens is een keuze voor later (meting N4 in DM-017).
