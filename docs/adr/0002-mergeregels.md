# 0002 Mergeregels en controles op pull requests

Status: voorgesteld
Datum: 2026-12-16

## Besluit

1. **Niets direct op `main`.** Een ruleset op `main` eist een pull request, verbiedt force-push en verwijderen, en eist een lineaire geschiedenis. Mergen gebeurt alleen met squash: één werkpakket wordt één commit, met de PR-beschrijving (en dus het overdrachtsblok) als commitbericht. Branches worden na het mergen verwijderd.
2. **Verplichte controles.** Een pull request merget pas als deze checks groen zijn:
   - `referentie-engine` (workflow `conformiteit`): alle testgevallen van alle voorbeelden en geen `dm:` in een pakket.
   - `app` (workflow `app`): lint, typecontrole, tests en build van de app.
   - `pr-poort` (workflow `pr-poort`): de werkafspraken uit `CLAUDE.md`. Faalt alleen als een werkafspraak geschonden is.
   - `akkoord` (commitstatus, gezet door `pr-poort`): staat op wachten zolang Rens moet kijken. Een wachtende status blokkeert het mergen zonder een mail "checks failed".
   Nieuwe checks worden verplicht door ze aan de ruleset toe te voegen.
3. **De PR-poort** (`tools/pr_poort.py`) geeft één van vier uitkomsten:

   | Uitkomst | Wanneer | Gevolg |
   | --- | --- | --- |
   | routine | Overdrachtsblok in orde, niets hieronder van toepassing | Alles groen; merget automatisch |
   | review | Iets uit de lijst hieronder | `pr-poort` groen, `akkoord` wacht, label `review-rens`; wacht op Rens |
   | akkoord | Als review, en Rens zette het label `akkoord-rens` | Alles groen; merget automatisch |
   | fout | Werkafspraak geschonden | `pr-poort` rood; de thread herstelt de PR |

   **Rens kijkt** bij: titel "Voorstel: ..."; wijzigingen in PSA, Vocabulaire, `CLAUDE.md`, `.claude/`, `.github/` of `tools/pr_poort.py`; status "geblokkeerd". Al het andere (omvang, afhankelijkheden, referentie-engine, referentievoorbeeld, waardelijsten) is routine: de verplichte checks bewaken dat.

   **Fout** is: geen overdrachtsblok, geen of meer dan één werkpakket, onbekende status, PSA of Vocabulaire gewijzigd zonder titel "Voorstel:" of samen met bestanden buiten `docs/`.
4. **Automatisch mergen.** Wie een pull request opent, zet er auto-merge (squash) op. GitHub merget zodra alle verplichte checks groen zijn. Een routine-PR merget dus zonder Rens; een review-PR wacht tot Rens het label `akkoord-rens` zet of zelf merget.
5. **Alleen Rens zet `akkoord-rens`.** Geen thread of agent zet dat label, ook niet op verzoek van een andere thread.
6. **Vastgelegd in de repository.** De ruleset staat in `.github/rulesets/main.json` (te importeren onder Settings > Rules > Rulesets > New ruleset > Import). De repo-instellingen zijn: auto-merge toestaan, alleen squash (titel = PR-titel, bericht = PR-beschrijving), branches na merge verwijderen.
7. **Dependabot** houdt de gebruikte GitHub Actions bij, gegroepeerd, één keer per maand.

## Afweging

- **Verplichte review van Rens op elke PR** is de gangbare GitHub-regel, maar werkt hier niet: de threads openen pull requests onder het account van Rens, en GitHub laat de auteur zijn eigen PR niet goedkeuren. Bovendien wil Rens niet elke merge zien. Daarom een check die de risicovolle PR's rood houdt, in plaats van een verplichte goedkeuring.
- **Een label als akkoord** is technisch door iedereen met schrijfrechten te zetten, ook door een thread met het token van Rens. Het is een afspraak (punt 5), geen afdwinging. Zonder tweede account is sterkere afdwinging niet mogelijk; Rens kan dit later vervangen door een verplichte review van een tweede account of een GitHub App.
- **Geen uitzonderingen in de ruleset.** Een beheerder die de regels mag omzeilen, kan via auto-merge onbedoeld een rode PR laten mergen. Rens kan in nood de ruleset tijdelijk uitzetten onder Settings > Rules.
- **Squash** houdt `main` leesbaar per werkpakket; de tussenstappen blijven in de gesloten PR.
- **Regels in Python** in plaats van in de workflow: zo zijn ze lokaal te testen en staan ze naast de referentie-engine.

## Herziening 2026-12-16 (DM-021)

Rens kreeg te veel mails "checks failed" en vond de poort te streng. Daarom:
- Een PR die Rens nodig heeft, maakt `pr-poort` niet meer rood maar zet de status `akkoord` op wachten.
- Niet langer reden voor review: afhankelijkheden van de app (`app/package.json`), verwijderde bestanden, status "deels", 1000 tot 3000 regels, en versie-updates van Dependabot.
- `app` is een verplichte check.

## Tweede herziening 2026-12-16 (DM-034)

Rens wil veel minder PR's die op hem wachten. Rens kijkt nu alleen nog bij de specificatiedocumenten (zijn vaste regel), de werkafspraken en rolbestanden, en CI en de poort zelf. Omvang, afhankelijkheden, `tools/conformiteit.py`, `requirements.txt`, `voorbeelden/` en `waardelijsten/` zijn routine zolang `referentie-engine`, `app` en de andere verplichte checks groen zijn.

## Toetsing

- `python -m unittest discover -s tools -p 'test_*.py'`: 17 tests, één per regel.
- De poort lokaal gedraaid op de open PR's #2 (DM-002) en #3 (DM-001): beide routine.
- Op de PR die dit besluit invoert: de poort is rood met "wijzigt CI, mergeregels" en "wijzigt de werkafspraken", zoals bedoeld.
- Herziening: unittests aangepast en uitgebreid (deels, geblokkeerd, Dependabot, app-afhankelijkheden, grens 3000).
