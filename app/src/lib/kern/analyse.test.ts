import { Parser, Store } from 'n3';
import { describe, expect, it } from 'vitest';
import { analyseer } from './analyse';

const PREFIX = `@prefix ex: <https://example.org/d#> . @prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
ex:p sh:declare [ sh:prefix "ex" ; sh:namespace "https://example.org/d#"^^xsd:anyURI ] .
`;
const store = (ttl: string) => new Store(new Parser().parse(PREFIX + ttl));
const ex = (l: string) => 'https://example.org/d#' + l;

describe('analyseer', () => {
  it('leest $this-patronen in sh:select, ook binnen NOT EXISTS, zonder $PATH', () => {
    const a = analyseer(
      store(`ex:e sh:sparql [ sh:prefixes ex:p ; sh:select """SELECT $this ?value WHERE {
        $this $PATH ?value . $this ex:b ?b . FILTER NOT EXISTS { $this ex:c true } FILTER (?b > 1) }""" ] .`),
    );
    expect(a.leest.get(ex('e'))).toEqual([ex('b'), ex('c')]);
    expect(a.fouten.size).toBe(0);
  });

  it('telt patronen met een ander onderwerp dan $this niet', () => {
    const a = analyseer(
      store(`ex:e sh:sparql [ sh:prefixes ex:p ; sh:select "SELECT $this ?value WHERE { $this $PATH ?value . ?x ex:b ?b }" ] .`),
    );
    expect(a.leest.get(ex('e'))).toEqual([]);
  });

  it('scheidt berekent (CONSTRUCT-deel) en leest (WHERE-deel) bij een regel', () => {
    const a = analyseer(
      store(`ex:r a sh:SPARQLRule ; sh:prefixes ex:p ; sh:construct """CONSTRUCT { $this ex:c ?c } WHERE {
        $this ex:a ?a ; ex:b ?b . BIND ((?a / ?b) AS ?c) }""" .`),
    );
    expect(a.berekent.get(ex('r'))).toEqual([ex('c')]);
    expect(a.leest.get(ex('r'))).toEqual([ex('a'), ex('b')]);
  });

  it('meldt een query die niet te parsen is, zonder te stoppen', () => {
    const a = analyseer(store(`ex:e sh:sparql [ sh:prefixes ex:p ; sh:select "SELECT kapot {" ] .`));
    expect(a.fouten.has(ex('e'))).toBe(true);
    expect(a.leest.has(ex('e'))).toBe(false);
  });
});
