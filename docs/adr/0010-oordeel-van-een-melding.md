# 0010 Het oordeel van een melding zegt wat ze met de export doet

Status: voorgesteld (aanvaard als de voorstel-PR van DM-057 voor PSA 4.2 en 4.6 is gemerged)
Datum: 2026-12-16

## Besluit

Een melding over de specificatie zelf (metashapes, formulefouten, kringlopen; PSA 8.7) heeft een van twee oordelen, en dat oordeel zegt alleen wat de melding met de export doet:

- **Blokkade:** houdt de export tegen (`blokkeertExport: true`). In de metashapes `sh:severity sh:Violation`.
- **Waarschuwing:** houdt de export niet tegen. In de metashapes `sh:severity sh:Warning`.

Geen enkele melding houdt invoer of opslaan tegen; dat was al zo (API 3, `Opgeslagen` met meldingen) en blijft zo. Een melding verschijnt zodra de oorzaak er is, met hetzelfde oordeel tijdens het invoeren en op het exportscherm. Er is geen oordeel dat tijdens het invoeren anders is dan bij de export.

De meldingen die nu een Blokkade geven, zoals een eis die een attribuut zonder input toetst (`meta:eis-toetst-zonder-input`) of een eis zonder testgeval dat moet slagen of falen (`meta:eis-testgeval-slaagt`, `meta:eis-testgeval-faalt`), blijven dus Blokkade. Dat is wat DM-041 heeft gebouwd.

De tekst van zo'n melding mag tijdens het invoeren geruststellend zijn ("Nodig voor de export: ..."); dat is werk van de ontwerper en verandert het oordeel niet. Ook wanneer een melding bij een veld verschijnt (niet voordat de gebruiker het kon invullen) is werk van de ontwerper (DM-050); dat verandert het oordeel evenmin.

## Afweging

PSA 4.2 zegt: "Een eis die een attribuut zonder input toetst, geeft bij invoer een waarschuwing en blokkeert de export." PSA 4.6 zegt: "Een eis zonder beide soorten testgeval geeft tijdens het invoeren een waarschuwing en bij export een fout." Letterlijk gelezen wisselt het oordeel dus van Waarschuwing naar Blokkade op het moment van exporteren. PSA 8.7 gebruikt de oordelen juist als telling van wat de export tegenhoudt: "2 blokkades en 1 waarschuwing; de export is geblokkeerd".

| Optie | Voor | Tegen |
| --- | --- | --- |
| Oordeel = gevolg voor de export (gekozen) | Eén betekenis; de samenvatting van PSA 8.7 klopt altijd; het controle-overzicht beantwoordt "wat moet ik nu oplossen" (PSA 7) zonder verrassing bij de export; geen eigen term nodig; zo gebouwd | Een nieuwe eis zonder testgevallen staat direct als Blokkade in de lijst, wat streng kan voelen; PSA 4.2 en 4.6 moeten anders verwoord worden |
| Waarschuwing bij invoer, Blokkade op het exportscherm | Letterlijk de PSA | De metashape heeft dan twee oordelen nodig: `sh:severity` kan er maar één dragen, dus een eigen term in de configuratie (`dm:blokkeertExport`, Vocabulaire 6.3, ADR nodig); de kopbalk zegt "0 blokkades" en toch is de export geblokkeerd; de gebruiker ziet pas op het exportscherm wat er werkelijk moet |
| Beide oordelen tonen ("Waarschuwing, blokkeert export") | Geen informatie verloren | Een derde soort melding naast de twee SHACL-niveaus die de app voor meldingen gebruikt; zelfde eigen term nodig |

"Bij invoer een waarschuwing" lees ik als: de melding verschijnt meteen en houdt het invoeren niet tegen. Dat doet de gekozen optie. Omdat het woord "waarschuwing" in de PSA ook een oordeel is, stelt de voorstel-PR van DM-057 een andere verwoording voor in 4.2 en 4.6. Twijfel over een PSA-wijziging wordt behandeld als een PSA-wijziging; daarom is dit ADR voorgesteld tot die PR is gemerged.

## Toetsing

| Wat | Hoe |
| --- | --- |
| Het oordeel en `blokkeertExport` vallen samen | Gelezen in `app/src/lib/diensten/meldingen.ts` (main, c7bed87): metashape-meldingen hebben `blokkeertExport: oordeel === 'Blokkade'`; kringloop, regel zonder attribuut, verwijzingen naar iets wat niet meer bestaat: Blokkade en `blokkeertExport: true`. **Afwijking:** formule- en voorwaardefouten krijgen altijd `blokkeertExport: true`, maar een formule met een nog onbekend datatype (Vocabulaire 4.3, `diensten/formules.ts` regel 57) krijgt oordeel Waarschuwing. Volgens dit besluit wordt dat Blokkade; vervolgpakket voor de kernontwikkelaar, met een test die voor elke melding `blokkeertExport === (oordeel === 'Blokkade')` nagaat |
| De samenvatting klopt | Voor elke specificatie in de tests: aantal blokkades in de kopbalk > 0 dan en slechts dan als `exportStatus().blokkades` niet leeg is (op te nemen in de test van DM-041 als de voorstel-PR is gemerged) |
| Niets houdt opslaan tegen | `app/tests/integratie/export.test.ts` maakt de blokkades van PSA 4.2 en 4.6 met gewone wijzigingen, die alle opgeslagen worden |
