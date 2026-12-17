// Unit tests for the generator on a small specification built from scratch: no file
// headers, no SPARQL yet, no record of files. The example is in tests/integratie.
import { Parser, Store } from 'n3';
import { describe, expect, it } from 'vitest';
import { genereer, testbestandenVan, type GeneratorInvoer } from './generator';

const WORTEL = 'file:///pakket/';
const PREFIXEN = `
@prefix ex: <https://example.org/k#> .
@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
@prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix dct: <http://purl.org/dc/terms/> .
@prefix dcat: <http://www.w3.org/ns/dcat#> .
@prefix prov: <http://www.w3.org/ns/prov#> .
@prefix dqv: <http://www.w3.org/ns/dqv#> .
@prefix stroom: <https://w3id.org/datamodeller/stroomtype#> .
@prefix dm: <https://w3id.org/datamodeller#> .
`;
const SPEC = `${PREFIXEN}
ex:pakket a dct:Standard ; dct:title "Klein"@nl .
ex:dp a dcat:Dataset ; dct:conformsTo ex:Uit ; prov:wasDerivedFrom ex:melding .
ex:melding a dcat:Dataset ; dct:type stroom:Bericht ; dct:conformsTo ex:In .
ex:Ding a rdfs:Class ; skos:prefLabel "Ding"@nl .
ex:a a rdf:Property ; skos:prefLabel "A"@nl .
ex:b a rdf:Property ; skos:prefLabel "B"@nl .
ex:def-a a sh:PropertyShape ; sh:path ex:a ; sh:datatype xsd:integer ; sh:minCount 1 ; sh:severity sh:Violation .
ex:def-b a sh:PropertyShape ; sh:path ex:b ; sh:datatype xsd:integer ; sh:severity sh:Violation .
ex:px sh:declare [ sh:prefix "ex" ; sh:namespace "https://example.org/k#"^^xsd:anyURI ] .
ex:In a sh:NodeShape ; sh:targetClass ex:Ding ; sh:property ex:def-a , ex:def-b , ex:eis-b .
ex:Uit a sh:NodeShape ; sh:targetClass ex:Ding ; sh:property ex:def-a .
ex:eis-b a sh:PropertyShape , dqv:Metric ; sh:path ex:b ; sh:severity sh:Warning .
`;
const WERK = `${PREFIXEN} ex:eis-b dm:voorwaarde "b <= a * 2" .`;

const store = (tekst: string) => new Store(new Parser({ baseIRI: WORTEL + 'x.ttl' }).parse(tekst));
const invoer = (spec = SPEC, werk = WERK): GeneratorInvoer => ({ spec: store(spec), werkbestand: store(werk) });
const OPTIES = { versie: '1.0.0', datum: '2026-12-16' };

function gelukt(g: ReturnType<typeof genereer>) {
  if (!g.ok) throw new Error(g.blokkades.map((b) => b.tekst).join('\n'));
  return g;
}

describe('genereer', () => {
  it('maakt per bestand van PSA 5.1 een bestand, zonder lege bestanden', () => {
    const g = gelukt(genereer(invoer(), OPTIES));
    expect(Object.keys(g.pakket).sort()).toEqual(['model.ttl', 'pakket.ttl', 'shapes-output.ttl', 'shapes.ttl']);
    expect(g.overig).toEqual([]);
  });

  it('deelt elk onderdeel in naar wat het is', () => {
    const g = gelukt(genereer(invoer(), OPTIES));
    const heeft = (pad: string, s: string) => expect(g.pakket[pad], `${s} in ${pad}`).toMatch(new RegExp(`^${s}$`, 'm'));
    heeft('pakket.ttl', 'ex:pakket');
    heeft('pakket.ttl', 'ex:melding');
    heeft('model.ttl', 'ex:Ding');
    heeft('model.ttl', 'ex:def-b');
    heeft('shapes.ttl', 'ex:In');
    heeft('shapes.ttl', 'ex:eis-b');
    heeft('shapes.ttl', 'ex:px');
    heeft('shapes-output.ttl', 'ex:Uit');
  });

  it('geeft bestanden zonder kop een owl:Ontology met label, en shapes een import van model.ttl', () => {
    const g = gelukt(genereer(invoer(), OPTIES));
    expect(g.pakket['shapes.ttl']).toContain('<>\n    a owl:Ontology ;\n    rdfs:label "Controleshapes Klein"@nl ;\n    owl:imports <model.ttl> .');
    expect(g.pakket['model.ttl']).toContain('rdfs:label "Gegevensmodel Klein"@nl');
    expect(g.pakket['model.ttl']).not.toContain('owl:imports');
  });

  // The tested attribute is no triple pattern (Vocabulaire 3.1); binding it to its variable
  // comes with the template of DM-030, which gets the value `getoetst` from the generator.
  it('maakt de sh:sparql van een nieuwe eis, met de voorvoegsels van zijn bestand', () => {
    const g = gelukt(genereer(invoer(), OPTIES));
    const shapes = g.pakket['shapes.ttl'] ?? '';
    expect(shapes).toContain('sh:prefixes ex:px');
    expect(shapes).toContain('$this ex:a ?a .');
    expect(shapes).not.toContain('$this ex:b ?b .');
    expect(shapes).toContain('FILTER (!COALESCE(?b <= ?a * 2, false))');
    expect(shapes).toContain('dct:requires ex:def-a');
  });

  it('zet versie, datum en de delen op het pakket', () => {
    const g = gelukt(genereer(invoer(), OPTIES));
    expect(g.pakket['pakket.ttl']).toContain('dcat:version "1.0.0"');
    expect(g.pakket['pakket.ttl']).toContain('dct:issued "2026-12-16"^^xsd:date');
    expect(g.pakket['pakket.ttl']).toContain('dct:hasPart <model.ttl> , <shapes-output.ttl> , <shapes.ttl> ;');
  });

  it('zet een onderdeel dat nergens past in pakket.ttl en noemt het', () => {
    const g = gelukt(genereer(invoer(SPEC + 'ex:los rdfs:label "los" .'), OPTIES));
    expect(g.overig).toEqual(['https://example.org/k#los']);
    expect(g.pakket['pakket.ttl']).toContain('ex:los');
  });

  it('weigert zonder pakketgegevens', () => {
    const g = genereer(invoer(SPEC.replace('ex:pakket a dct:Standard ;', 'ex:pakket')), OPTIES);
    expect(g.ok ? [] : g.blokkades.map((b) => b.soort)).toEqual(['geen-pakket']);
  });

  it('weigert een formule voor een eis die er niet is', () => {
    const g = genereer(invoer(SPEC, `${PREFIXEN} ex:weg dm:voorwaarde "a > 1" .`), OPTIES);
    expect(g.ok ? [] : g.blokkades.map((b) => [b.soort, b.onderdelen])).toEqual([['onbekend-onderdeel', ['https://example.org/k#weg']]]);
  });

  it('wijzigt de invoer niet', () => {
    const i = invoer();
    const voor = i.spec.size;
    gelukt(genereer(i, OPTIES));
    expect(i.spec.size).toBe(voor);
  });
});

// ADR 0012: the rule result gets the datatype of the computed attribute.
describe('genereer: cast in afleidingsregels (ADR 0012)', () => {
  const metRegel = (datatype: string | null, formule: string) => {
    const spec = `${SPEC}
ex:c a rdf:Property ; skos:prefLabel "C"@nl .
ex:def-c a sh:PropertyShape ; sh:path ex:c ${datatype ? `; sh:datatype ${datatype} ` : ''}; sh:severity sh:Violation .
ex:Verwerking a sh:NodeShape ; sh:targetClass ex:Ding ; sh:rule ex:afl-c .
ex:afl-c a sh:SPARQLRule ; rdfs:label "C"@nl ; sh:prefixes ex:px ; sh:construct "CONSTRUCT { $this ex:c ?c } WHERE { }" .`;
    return genereer(invoer(spec, `${WERK} ex:afl-c dm:formule "${formule}" .`), OPTIES);
  };

  it.each([
    ['xsd:decimal', 'a / b', 'BIND (xsd:decimal(?a / ?b) AS ?c)'],
    ['xsd:double', 'a * 2', 'BIND (xsd:double(?a * 2) AS ?c)'],
    ['xsd:float', 'a ^ 2', 'BIND (xsd:float(math:pow(?a, 2)) AS ?c)'],
    ['xsd:integer', 'a * 2 + b', 'BIND (xsd:integer(?a * 2 + ?b) AS ?c)'],
    ['xsd:integer', 'round(a / b)', 'BIND (xsd:integer(ROUND(?a / ?b)) AS ?c)'],
    ['xsd:nonNegativeInteger', 'a + b', 'BIND (xsd:integer(?a + ?b) AS ?c)'],
  ])('%s met %s geeft de cast', (datatype, formule, bind) => {
    const shapes = gelukt(metRegel(datatype, formule)).pakket['shapes.ttl'] ?? '';
    expect(shapes).toContain(bind);
    // The prefix xsd is declared next to ex in the rule's sh:prefixes (ADR 0011).
    expect(shapes).toMatch(/sh:namespace "http:\/\/www\.w3\.org\/2001\/XMLSchema#"\^\^xsd:anyURI ;\s+sh:prefix "xsd"/);
  });

  it('weigert een formule zonder geheel getal op een geheel attribuut', () => {
    const g = metRegel('xsd:integer', 'a / b');
    expect(g.ok).toBe(false);
    expect(!g.ok && g.blokkades.map((b) => b.tekst).join()).toContain('Rond de uitkomst af met round, floor of ceil');
  });

  it('weigert een regel voor een attribuut zonder numeriek datatype', () => {
    const zonder = metRegel(null, 'a + b');
    expect(!zonder.ok && zonder.blokkades.map((b) => b.tekst).join()).toContain('Het datatype van c is nog niet bekend');
    const tekst = metRegel('xsd:string', 'a + b');
    expect(!tekst.ok && tekst.blokkades.map((b) => b.tekst).join()).toContain('kan alleen een attribuut met een getal berekenen');
  });
});

describe('testbestandenVan', () => {
  it('geeft de testgegevens en verwachtingsshapes onder tests/, niet de shapes van het pakket', () => {
    const m = new Store(
      new Parser({ baseIRI: WORTEL + 'tests/manifest.ttl' }).parse(`
        @prefix sht: <http://www.w3.org/ns/shacl-test#> .
        <#a> sht:dataGraph <data/x.ttl> ; sht:shapesGraph <../shapes.ttl> .
        <#b> sht:dataGraph <data/x.ttl> ; sht:shapesGraph <verwacht/y.ttl> .`),
    );
    expect(testbestandenVan(m)).toEqual(['tests/data/x.ttl', 'tests/verwacht/y.ttl']);
  });
});
