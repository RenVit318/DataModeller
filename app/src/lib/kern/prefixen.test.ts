import { DataFactory, Parser, Store } from 'n3';
import { describe, expect, it } from 'vitest';
import { declaratiesOp, MATH, metFunctienamen, namespaceVanPakket, schrijverVoor } from './prefixen';

const { namedNode } = DataFactory;
const NS = 'https://example.org/spec#';
const store = (ttl: string) =>
  new Store(
    new Parser().parse(`@prefix sh: <http://www.w3.org/ns/shacl#> . @prefix owl: <http://www.w3.org/2002/07/owl#> .
      @prefix xsd: <http://www.w3.org/2001/XMLSchema#> . @prefix dct: <http://purl.org/dc/terms/> .
      ${ttl}`),
  );
const knoop = namedNode(NS + 'prefixen');

describe('namespaceVanPakket (ADR 0011 punt 1)', () => {
  it('is de namespace van de pakket-IRI, niet die van de eerste sh:namespace', () => {
    const s = store(`<${NS}prefixen> sh:declare [ sh:prefix "math" ; sh:namespace "${MATH}"^^xsd:anyURI ] .
      <${NS}pakket-x> a dct:Standard .`);
    expect(namespaceVanPakket(s)).toBe(NS);
    expect(namespaceVanPakket(store(''))).toBeNull();
  });
});

describe('schrijverVoor (ADR 0011 punten 2 en 3)', () => {
  it('gebruikt het prefix van de knoop, met de langste namespace die past', () => {
    const s = store(`<${NS}prefixen> sh:declare [ sh:prefix "dt" ; sh:namespace "${NS}"^^xsd:anyURI ] ,
      [ sh:prefix "sub" ; sh:namespace "${NS}sub/"^^xsd:anyURI ] .`);
    const w = schrijverVoor(s, knoop, NS);
    expect(w.naam(NS + 'gewicht')).toBe('dt:gewicht');
    expect(w.naam(NS + 'sub/x')).toBe('sub:x');
    expect(w.naam(NS + '1fout')).toBe(`<${NS}1fout>`);
    w.bevestig();
    expect([...declaratiesOp(s, knoop).keys()].sort()).toEqual(['dt', 'sub']);
  });

  it('volgt owl:imports', () => {
    const s = store(`<${NS}prefixen> owl:imports <${NS}basis> . <${NS}basis> sh:declare [ sh:prefix "dt" ; sh:namespace "${NS}"^^xsd:anyURI ] .`);
    expect(schrijverVoor(s, knoop, NS).naam(NS + 'a')).toBe('dt:a');
  });

  it('declareert ex en math pas bij bevestig, en niets als de tekst niet geschreven wordt', () => {
    const s = store(`<${NS}prefixen> sh:declare [ sh:prefix "xsd" ; sh:namespace "http://www.w3.org/2001/XMLSchema#"^^xsd:anyURI ] .`);
    const w = schrijverVoor(s, knoop, NS);
    expect(w.naam(NS + 'a')).toBe('ex:a');
    expect(metFunctienamen('math:pow(?a, 2) + math:pi()', w.naam)).toBe('math:pow(?a, 2) + math:pi()');
    expect([...declaratiesOp(s, knoop).keys()]).toEqual(['xsd']);
    w.bevestig();
    expect(Object.fromEntries(declaratiesOp(s, knoop))).toEqual({ xsd: 'http://www.w3.org/2001/XMLSchema#', ex: NS, math: MATH });
    w.bevestig();
    expect(s.getObjects(knoop, namedNode('http://www.w3.org/ns/shacl#declare'), null)).toHaveLength(3);
  });

  it('schrijft voluit als de prefixnaam al voor een andere namespace in gebruik is', () => {
    const s = store(`<${NS}prefixen> sh:declare [ sh:prefix "ex" ; sh:namespace "https://example.org/ander#"^^xsd:anyURI ] ,
      [ sh:prefix "math" ; sh:namespace "https://example.org/wiskunde#"^^xsd:anyURI ] .`);
    const w = schrijverVoor(s, knoop, NS);
    expect(w.naam(NS + 'a')).toBe(`<${NS}a>`);
    expect(metFunctienamen('math:sqrt(?a)', w.naam)).toBe(`<${MATH}sqrt>(?a)`);
    w.bevestig();
    expect(declaratiesOp(s, knoop).size).toBe(2);
  });

  it('gebruikt een ander prefix dat al naar de math-namespace wijst', () => {
    const s = store(`<${NS}prefixen> sh:declare [ sh:prefix "fn" ; sh:namespace "${MATH}"^^xsd:anyURI ] .`);
    expect(metFunctienamen('math:log10(?a)', schrijverVoor(s, knoop, NS).naam)).toBe('fn:log10(?a)');
  });

  it('zonder knoop schrijft hij alles voluit', () => {
    expect(schrijverVoor(store(''), null, NS).naam(NS + 'a')).toBe(`<${NS}a>`);
  });
});
