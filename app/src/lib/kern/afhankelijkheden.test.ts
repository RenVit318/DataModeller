import { Parser, Store } from 'n3';
import { describe, expect, it } from 'vitest';
import {
  blokkeertExport,
  kringloopTekst,
  leesAfhankelijkheidsinvoer,
  leidAfhankelijkhedenAf,
  type AfhankelijkheidsInvoer,
} from './afhankelijkheden';

const leeg: AfhankelijkheidsInvoer = { blokkades: [], eisen: [], regels: [] };

describe('leidAfhankelijkhedenAf: sh:condition', () => {
  it('geeft een regel de Blokkade-shapes van de attributen die hij leest', () => {
    const a = leidAfhankelijkhedenAf({
      ...leeg,
      blokkades: [
        { shape: 'def-x', attribuut: 'x' },
        { shape: 'eis-x', attribuut: 'x' },
        { shape: 'def-y', attribuut: 'y' },
        { shape: 'def-z', attribuut: 'z' },
      ],
      regels: [{ regel: 'r', leest: ['x', 'y'], berekent: ['w'] }],
    });
    expect(a.condities.get('r')).toEqual(['def-x', 'def-y', 'eis-x']);
  });

  it('geeft een regel die niets met een Blokkade leest geen condities', () => {
    const a = leidAfhankelijkhedenAf({ ...leeg, regels: [{ regel: 'r', leest: ['x'], berekent: ['w'] }] });
    expect(a.condities.get('r')).toEqual([]);
  });
});

describe('leidAfhankelijkhedenAf: sh:order', () => {
  const ketting: AfhankelijkheidsInvoer = {
    ...leeg,
    regels: [
      { regel: 'c', leest: ['b', 'a'], berekent: ['c'] },
      { regel: 'a', leest: ['x'], berekent: ['a'] },
      { regel: 'b', leest: ['a'], berekent: ['b'] },
      { regel: 'los', leest: ['x'], berekent: ['l'] },
    ],
  };

  it('geeft een regel die een berekend attribuut leest een hogere volgorde', () => {
    const a = leidAfhankelijkhedenAf(ketting);
    expect(Object.fromEntries(a.volgorde)).toEqual({ a: 1, b: 2, c: 3, los: 1 });
    expect(a.steuntOpRegels.get('c')).toEqual(['a', 'b']);
    expect(a.kringlopen).toEqual([]);
    expect(blokkeertExport(a)).toBe(false);
  });
});

describe('leidAfhankelijkhedenAf: dct:requires', () => {
  const basis: AfhankelijkheidsInvoer = {
    blokkades: [
      { shape: 'def-x', attribuut: 'x' },
      { shape: 'def-y', attribuut: 'y' },
      { shape: 'eis-y', attribuut: 'y' },
      { shape: 'def-t', attribuut: 't' },
      { shape: 'def-b', attribuut: 'b' },
    ],
    eisen: [],
    regels: [{ regel: 'r', leest: ['x', 't'], berekent: ['b'] }],
  };

  it('neemt de Blokkades van gebruikte attributen, niet die van het getoetste attribuut', () => {
    const a = leidAfhankelijkhedenAf({ ...basis, eisen: [{ eis: 'e', getoetst: 't', gebruikt: ['y', 't'] }] });
    expect(a.vereist.get('e')).toEqual(['def-y', 'eis-y']);
  });

  it('erft bij een berekend attribuut de condities van de regel, ook die op het eigen attribuut', () => {
    const a = leidAfhankelijkhedenAf({ ...basis, eisen: [{ eis: 'e', getoetst: 't', gebruikt: ['b'] }] });
    expect(a.vereist.get('e')).toEqual(['def-t', 'def-x']);
  });

  it('erft ook de condities van de regels waar die regel op steunt', () => {
    const a = leidAfhankelijkhedenAf({
      ...basis,
      regels: [...basis.regels, { regel: 'r2', leest: ['b', 'y'], berekent: ['c'] }],
      eisen: [{ eis: 'e', getoetst: 't', gebruikt: ['c'] }],
    });
    expect(a.condities.get('r2')).toEqual(['def-b', 'def-y', 'eis-y']);
    expect(a.vereist.get('e')).toEqual(['def-b', 'def-t', 'def-x', 'def-y', 'eis-y']);
  });

  it('laat een eis nooit op zichzelf steunen', () => {
    const a = leidAfhankelijkhedenAf({
      ...basis,
      blokkades: [...basis.blokkades, { shape: 'e', attribuut: 'x' }],
      eisen: [{ eis: 'e', getoetst: 'x', gebruikt: ['b'] }],
    });
    expect(a.vereist.get('e')).toEqual(['def-t', 'def-x']);
  });

  it('geeft een eis zonder gebruikte attributen geen voorliggende eisen', () => {
    const a = leidAfhankelijkhedenAf({ ...basis, eisen: [{ eis: 'e', getoetst: 'x', gebruikt: [] }] });
    expect(a.vereist.get('e')).toEqual([]);
  });
});

describe('leidAfhankelijkhedenAf: kringlopen', () => {
  it('vindt twee regels die op elkaar wachten en blokkeert de export', () => {
    const a = leidAfhankelijkhedenAf({
      ...leeg,
      regels: [
        { regel: 'p', leest: ['q'], berekent: ['p'] },
        { regel: 'q', leest: ['p'], berekent: ['q'] },
        { regel: 'na', leest: ['p'], berekent: ['n'] },
        { regel: 'vrij', leest: ['x'], berekent: ['v'] },
      ],
    });
    expect(a.kringlopen).toEqual([{ regels: ['p', 'q'], attributen: ['p', 'q'] }]);
    expect(blokkeertExport(a)).toBe(true);
    expect(a.volgorde.has('p')).toBe(false);
    expect(a.volgorde.get('na')).toBe(1);
    expect(a.volgorde.get('vrij')).toBe(1);
  });

  it('vindt een regel die leest wat hij zelf berekent', () => {
    const a = leidAfhankelijkhedenAf({ ...leeg, regels: [{ regel: 'r', leest: ['a', 'x'], berekent: ['a'] }] });
    expect(a.kringlopen).toEqual([{ regels: ['r'], attributen: ['a'] }]);
  });

  it('vindt een kringloop van drie regels als één kringloop', () => {
    const a = leidAfhankelijkhedenAf({
      ...leeg,
      regels: [
        { regel: 'a', leest: ['c'], berekent: ['a'] },
        { regel: 'b', leest: ['a'], berekent: ['b'] },
        { regel: 'c', leest: ['b'], berekent: ['c'] },
      ],
    });
    expect(a.kringlopen).toEqual([{ regels: ['a', 'b', 'c'], attributen: ['a', 'b', 'c'] }]);
  });

  it('beschrijft een kringloop in gewoon Nederlands', () => {
    const naam = (i: string) => i.toUpperCase();
    expect(kringloopTekst({ regels: ['p', 'q'], attributen: ['p', 'q'] }, naam)).toBe(
      'De afleidingsregels "P" en "Q" wachten op elkaar via P, Q. Zo kan geen van deze regels rekenen; de export is geblokkeerd. Laat één van de formules een ander attribuut gebruiken.',
    );
    expect(kringloopTekst({ regels: ['r'], attributen: ['a'] }, naam)).toContain('gebruikt de waarde die hij zelf berekent (A)');
  });
});

describe('leesAfhankelijkheidsinvoer', () => {
  const P = `
@prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix dqv: <http://www.w3.org/ns/dqv#> .
@prefix ex: <http://example.org/> .
`;
  const store = (ttl: string) => new Store(new Parser().parse(P + ttl));
  const ex = (l: string) => 'http://example.org/' + l;

  it('leest attributen uit de SPARQL en negeert commentaar, tekst en variabelen', () => {
    const s = store(`
ex:px sh:declare [ sh:prefix "ex" ; sh:namespace "http://example.org/"^^xsd:anyURI ] .
ex:a a rdf:Property . ex:b a rdf:Property . ex:c a rdf:Property . ex:d a rdf:Property .
ex:def-a a sh:PropertyShape ; sh:path ex:a ; sh:severity sh:Violation .
ex:def-b a sh:PropertyShape ; sh:path ex:b ; sh:severity sh:Warning .
ex:r a sh:SPARQLRule ; sh:prefixes ex:px ; sh:construct """
  CONSTRUCT { $this ex:c ?c } # ex:d in commentaar
  WHERE { $this ex:a ?a ; <http://example.org/b> ?b . FILTER (?a != "ex:d") BIND (?a + ?b AS ?c) }""" .
ex:e a sh:PropertyShape , dqv:Metric ; sh:path ex:a ; sh:severity sh:Violation ;
  sh:sparql [ sh:prefixes ex:px ; sh:select """
    SELECT $this ?value WHERE { $this $PATH ?value . $this ex:a ?x . FILTER NOT EXISTS { $this ex:c ?c } }""" ] .
`);
    const invoer = leesAfhankelijkheidsinvoer(s);
    expect(invoer.regels).toEqual([{ regel: ex('r'), leest: [ex('a'), ex('b')], berekent: [ex('c')] }]);
    expect(invoer.eisen).toEqual([{ eis: ex('e'), getoetst: ex('a'), gebruikt: [ex('c')] }]);
    expect(invoer.blokkades).toEqual([
      { shape: ex('def-a'), attribuut: ex('a') },
      { shape: ex('e'), attribuut: ex('a') },
    ]);
  });
});
