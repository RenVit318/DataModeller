# DataModeller

Een offline app om attributen te definiëren en per attribuut kwaliteitseisen vast te leggen, te testen en te exporteren. De app levert een specificatiepakket in standaard-RDF (SHACL, SPARQL, DCAT, ODRL, DQV), dat iedere partij met bestaande software kan uitvoeren voor geautomatiseerde kwaliteitscontrole van dataproducten en berichten.

Fase: proof of concept.

## Inhoud

- `docs/PSA.md`: Project Start Architectuur
- `docs/Vocabulaire.md`: welke standaardterm voor welk begrip, generatieregels, formulegrammatica
- `docs/BACKLOG.md`: werkpakketten
- `voorbeelden/diertransport/`: referentiepakket met testgevallen
- `waardelijsten/`: SKOS-waardelijsten van het project
- `tools/`: referentie-engine en hulpvragen

## Referentievoorbeeld draaien

```
pip install -r requirements.txt
python tools/conformiteit.py voorbeelden/diertransport/tests/manifest.ttl
```
