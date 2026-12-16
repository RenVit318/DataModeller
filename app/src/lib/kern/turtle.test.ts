import { Parser, Store } from 'n3';
import { isomorphic } from 'rdf-isomorphic';
import { describe, expect, it } from 'vitest';
import { schrijfTurtle } from './turtle';

const WORTEL = 'file:///pakket/';
const PX = { ex: 'https://example.org/x#', sh: 'http://www.w3.org/ns/shacl#', rdfs: 'http://www.w3.org/2000/01/rdf-schema#' };

const lees = (tekst: string, pad: string) => new Store(new Parser({ baseIRI: WORTEL + pad }).parse(tekst));
const schrijf = (tekst: string, pad: string) => schrijfTurtle(lees(tekst, pad), { basis: WORTEL + pad, wortel: WORTEL, voorvoegsels: PX });
const terug = (tekst: string, pad: string) =>
  isomorphic(lees(tekst, pad).getQuads(null, null, null, null), lees(schrijf(tekst, pad), pad).getQuads(null, null, null, null));

describe('schrijfTurtle', () => {
  it('schrijft IRI\'s in het pakket relatief aan het bestand', () => {
    const uit = schrijf('<> <https://example.org/x#p> <#a> , <data/b.ttl> , <../shapes.ttl> , <https://elders.org/c> .', 'tests/manifest.ttl');
    expect(uit).toContain('<>\n    ex:p <#a> , <../shapes.ttl> , <data/b.ttl> , <https://elders.org/c> .');
  });

  it('schrijft alleen gebruikte voorvoegsels, in de opgegeven volgorde', () => {
    const uit = schrijf('<https://example.org/x#a> <http://www.w3.org/2000/01/rdf-schema#label> "a" .', 'a.ttl');
    expect(uit).toBe('@prefix ex: <https://example.org/x#> .\n@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .\n\nex:a\n    rdfs:label "a" .\n');
  });

  it('schrijft een lege knoop die één keer voorkomt als [ ... ] en een lijst als ( ... )', () => {
    const tekst = '@prefix ex: <https://example.org/x#> . ex:a ex:p [ ex:q 1 ; ex:r [ ex:s true ] ] ; ex:l ( ex:b 2 "c" ) .';
    const uit = schrijf(tekst, 'a.ttl');
    expect(uit).toContain('ex:l ( ex:b 2 "c" )');
    expect(uit).toContain('ex:p [\n        ex:q 1 ;\n        ex:r [\n            ex:s true\n        ]\n    ]');
    expect(uit).not.toContain('_:');
    expect(terug(tekst, 'a.ttl')).toBe(true);
  });

  it('houdt een gedeelde of kringvormige lege knoop als _:', () => {
    const tekst = '@prefix ex: <https://example.org/x#> . ex:a ex:p _:b . ex:c ex:p _:b . _:b ex:q 1 . _:k ex:r _:l . _:l ex:r _:k .';
    expect(schrijf(tekst, 'a.ttl')).toMatch(/_:/);
    expect(terug(tekst, 'a.ttl')).toBe(true);
  });

  it('schrijft tekst met regeleinden als """...""" en houdt aanhalingstekens en backslashes heel', () => {
    const tekst = String.raw`@prefix ex: <https://example.org/x#> . ex:a ex:s "\n  regel \"x\" \\ einde\"" ; ex:t "een \"twee\"" .`;
    const uit = schrijf(tekst, 'a.ttl');
    expect(uit).toContain('"""');
    expect(terug(tekst, 'a.ttl')).toBe(true);
  });

  it('schrijft getallen, ja/nee, datums en taalcodes zoals Turtle ze kort kent', () => {
    const tekst = '@prefix ex: <https://example.org/x#> . @prefix xsd: <http://www.w3.org/2001/XMLSchema#> . ' +
      'ex:a ex:i 5 ; ex:d 1.50 ; ex:b false ; ex:e "1e3"^^xsd:double ; ex:t "2026-12-16"^^xsd:date ; ex:n "tekst"@nl .';
    const uit = schrijfTurtle(lees(tekst, 'a.ttl'), { basis: WORTEL + 'a.ttl', wortel: WORTEL, voorvoegsels: { ...PX, xsd: 'http://www.w3.org/2001/XMLSchema#' } });
    for (const x of ['ex:i 5', 'ex:d 1.50', 'ex:b false', 'ex:e "1e3"^^xsd:double', 'ex:t "2026-12-16"^^xsd:date', 'ex:n "tekst"@nl']) expect(uit).toContain(x);
  });

  it('geeft dezelfde tekst voor dezelfde graaf', () => {
    const tekst = '@prefix ex: <https://example.org/x#> . ex:b ex:p ex:c , ex:a . ex:a ex:q [ ex:r 1 ] .';
    const omgekeerd = new Store(lees(tekst, 'a.ttl').getQuads(null, null, null, null).reverse());
    expect(schrijfTurtle(omgekeerd, { basis: WORTEL + 'a.ttl', wortel: WORTEL, voorvoegsels: PX })).toBe(schrijf(tekst, 'a.ttl'));
  });
});
