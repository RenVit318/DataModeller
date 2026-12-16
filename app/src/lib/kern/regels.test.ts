import { Parser, Store } from 'n3';
import { describe, expect, it } from 'vitest';
import { voerRegelsUit } from './regels';

const P = `
@prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
@prefix ex: <http://example.org/> .
`;

const store = (ttl: string) => new Store(new Parser().parse(P + ttl));

const SHAPES = `
ex:prefixen sh:declare [ sh:prefix "ex" ; sh:namespace "http://example.org/"^^xsd:anyURI ] .
ex:Groot a sh:NodeShape ; sh:property [ sh:path ex:n ; sh:minInclusive 10 ] .
ex:S a sh:NodeShape ; sh:targetClass ex:K ;
  sh:rule [ a sh:SPARQLRule ; sh:order 2 ; sh:prefixes ex:prefixen ;
    sh:construct "CONSTRUCT { $this ex:dubbel ?d } WHERE { $this ex:half ?h . BIND(?h * 4 AS ?d) }" ] ;
  sh:rule [ a sh:SPARQLRule ; sh:order 1 ; sh:prefixes ex:prefixen ; sh:condition ex:Groot ;
    sh:construct "CONSTRUCT { $this ex:half ?h } WHERE { $this ex:n ?n . BIND(?n / 2 AS ?h) }" ] .
`;

describe('voerRegelsUit', () => {
  it('voert regels uit in sh:order en per knoop alleen als sh:condition voldaan is', async () => {
    const data = store('ex:a a ex:K ; ex:n 20 . ex:b a ex:K ; ex:n 4 .');
    const log = await voerRegelsUit(data, store(SHAPES));
    const waarde = (s: string, p: string) => data.getObjects(`http://example.org/${s}`, `http://example.org/${p}`, null)[0]?.value;
    expect(Number(waarde('a', 'half'))).toBe(10);
    expect(Number(waarde('a', 'dubbel'))).toBe(40);
    expect(waarde('b', 'half')).toBeUndefined();
    // Rule with sh:order 1 (condition: n >= 10) first, then the rule without a condition.
    expect(log.map((l) => [l.focus.slice(-1), l.uitgevoerd, l.toegevoegd])).toEqual([
      ['a', true, 1],
      ['b', false, 0],
      ['a', true, 1],
      ['b', true, 0],
    ]);
  });

  it('slaat een regel met sh:deactivated true over', async () => {
    const data = store('ex:a a ex:K ; ex:n 20 .');
    const shapes = store(`ex:S a sh:NodeShape ; sh:targetNode ex:a ; sh:rule [ a sh:SPARQLRule ; sh:deactivated true ;
      sh:construct "CONSTRUCT { ?s ?p ?o } WHERE { ?s ?p ?o }" ] .`);
    expect(await voerRegelsUit(data, shapes)).toEqual([]);
  });

  it('weigert andere soorten regels', async () => {
    const shapes = store('ex:S a sh:NodeShape ; sh:rule [ a sh:TripleRule ] .');
    await expect(voerRegelsUit(new Store(), shapes)).rejects.toThrow(/Alleen sh:SPARQLRule/);
  });
});
