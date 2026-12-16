# DataModeller

Offline app om attributen en kwaliteitseisen te specificeren, testen en exporteren als een specificatiepakket in standaard-RDF (SHACL, DCAT, ODRL, DQV). Fase: PoC.

## Bronnen, in volgorde van gezag

1. `docs/PSA.md`: architectuur, scope, besluiten (met afweging en toetsing), open punten
2. `docs/Vocabulaire.md`: welke standaardterm voor welk begrip, generatieregels, formulegrammatica
3. `voorbeelden/diertransport/`: het referentievoorbeeld; wat de app moet kunnen invoeren en exporteren
4. `docs/BACKLOG.md`: werkpakketten, prioriteit, status
5. `.claude/agents/<rol>.md`: de opdracht per rol

Spreken bronnen elkaar tegen, dan geldt de hogere bron. Meld het verschil in de pull request; los het niet zelf op.

## Rollen

Elke thread werkt in één rol. De taak noemt de rol en het werkpakket, bijvoorbeeld "Rol: kernontwikkelaar, DM-004". Lees eerst het rolbestand en het werkpakket.

| Rol | Bestand | Kern |
| --- | --- | --- |
| Producteigenaar | (Rens) | Beslist over scope, prioriteit en elke wijziging in PSA en Vocabulaire; merget pull requests |
| Architect | `.claude/agents/architect.md` | Bewaakt PSA en Vocabulaire, technische besluiten (ADR), review op conformiteit |
| Kernontwikkelaar | `.claude/agents/kernontwikkelaar.md` | Kern en diensten in TypeScript |
| Ontwerper | `.claude/agents/ontwerper.md` | Presentatielaag in Svelte, taal, toegankelijkheid |
| Tester | `.claude/agents/tester.md` | Onafhankelijke toetsing en conformiteit |
| Procesmanager | `.claude/agents/procesmanager.md` | Backlog, prioriteit binnen kaders, scope |

## Werkafspraken

- **Specificatiedocumenten.** `docs/PSA.md` en `docs/Vocabulaire.md` alleen wijzigen in een eigen pull request met titel "Voorstel: ...", met afweging en toetsing in de beschrijving, en nooit samen met code. Rens beslist door te mergen.
- **Geen eigen vocabulaire in het pakket.** Alles wat de app exporteert, gebruikt standaardtermen (PSA B26). Een nieuwe term in `dm:` mag alleen in het werkbestand of de configuratie van de app (`app/configuratie/`), na een ADR (Vocabulaire 6).
- **Klaar is getoetst.** Een werkpakket is klaar als het criterium "Klaar als" in de backlog aantoonbaar gehaald is. Meld in de pull request wat je gecontroleerd hebt en hoe. Schatten of aannemen is niet klaar.
- **Referentie.** `python tools/conformiteit.py voorbeelden/diertransport/tests/manifest.ttl` moet altijd slagen. Wie het voorbeeld wijzigt, laat dat in de pull request zien.
- **Taal.** Documenten, UI-teksten en meldingen in het Nederlands. Code, commentaar in code en commitberichten in het Engels. Domeintermen zoals in het Vocabulaire.
- **Pull requests.** Eén werkpakket per pull request. Sluit de beschrijving af met het overdrachtsblok hieronder.
- **Mergen.** Zet na het openen van een pull request auto-merge aan (squash). Routinewerk merget dan vanzelf zodra de checks groen zijn. Moet Rens kijken, dan krijgt de PR het label `review-rens` en blijft de check `akkoord` op wachten. Is een werkafspraak geschonden, dan is `pr-poort` rood: herstel de PR. De redenen staan in de samenvatting van de run van `pr-poort`. Zet nooit zelf het label `akkoord-rens`: dat doet alleen Rens. Regels en afweging: `docs/adr/0002-mergeregels.md`.

```
## Overdracht
Rol: <rol>
Werkpakket: <DM-nnn>
Status: klaar | deels | geblokkeerd
Getoetst: <wat is gecontroleerd en hoe>
Open: <wat niet af is>
Voor: <rol> — <vraag of vervolgstap>
```

## Repository

| Map | Inhoud |
| --- | --- |
| `docs/` | PSA, Vocabulaire, backlog, ADR's (`docs/adr/`) |
| `voorbeelden/` | Referentiepakketten met testgevallen |
| `waardelijsten/` | SKOS-waardelijsten die het project publiceert |
| `tools/` | Referentie-engine (`conformiteit.py`) en SPARQL-hulpvragen |
| `app/` | De app (wordt opgezet in DM-003) |
