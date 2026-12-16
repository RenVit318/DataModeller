import { DataFactory, Parser, Store } from 'n3';
import { describe, expect, it } from 'vitest';
import { leidNietVastgesteldAf } from './nietvastgesteld';

const P = `
@prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix dct: <http://purl.org/dc/terms/> .
@prefix ex: <http://example.org/> .
`;
const ex = (l: string) => `http://example.org/${l}`;
const store = (ttl: string) => new Store(new Parser().parse(P + ttl));

// ex:b relies on ex:a, ex:c on ex:b (transitive), ex:d on ex:a and ex:x.
const SHAPES = store(`
ex:b dct:requires ex:a .
ex:c dct:requires ex:b .
ex:d dct:requires ex:a , ex:x .
ex:e sh:path ex:p .
`);

/** A report with one result per [node, shape] pair. */
function rapport(paren: [string, string][]) {
  const resultaten = paren.map(([k, s]) => `[ sh:focusNode ex:${k} ; sh:sourceShape ex:${s} ]`).join(' , ');
  const g = store(`ex:r a sh:ValidationReport ; sh:conforms ${paren.length === 0} ${paren.length ? `; sh:result ${resultaten}` : ''} .`);
  return { g, wortel: DataFactory.namedNode(ex('r')) };
}

describe('leidNietVastgesteldAf', () => {
  it('geeft niets bij een rapport zonder resultaten', () => {
    const { g, wortel } = rapport([]);
    expect(leidNietVastgesteldAf(SHAPES, g, wortel)).toEqual([]);
  });

  it('markeert een eis die steunt op een gefaalde eis bij dezelfde knoop, ook transitief', () => {
    const { g, wortel } = rapport([['k1', 'a']]);
    expect(leidNietVastgesteldAf(SHAPES, g, wortel)).toEqual([
      { eis: ex('b'), knoop: ex('k1'), door: [ex('a')] },
      { eis: ex('c'), knoop: ex('k1'), door: [ex('b')] },
      { eis: ex('d'), knoop: ex('k1'), door: [ex('a')] },
    ]);
  });

  it('kijkt per knoop: een fout bij k1 maakt de eis bij k2 niet onbepaald', () => {
    const { g, wortel } = rapport([['k1', 'x'], ['k2', 'e']]);
    expect(leidNietVastgesteldAf(SHAPES, g, wortel)).toEqual([{ eis: ex('d'), knoop: ex('k1'), door: [ex('x')] }]);
  });

  it('een eis die zelf een resultaat geeft, is vastgesteld (gefaald)', () => {
    const { g, wortel } = rapport([['k1', 'a'], ['k1', 'b']]);
    expect(leidNietVastgesteldAf(SHAPES, g, wortel).map((n) => n.eis)).toEqual([ex('c'), ex('d')]);
  });

  it('noemt alle voorliggende eisen die bij de knoop faalden', () => {
    const { g, wortel } = rapport([['k1', 'a'], ['k1', 'x']]);
    expect(leidNietVastgesteldAf(SHAPES, g, wortel).find((n) => n.eis === ex('d'))?.door).toEqual([ex('a'), ex('x')]);
  });

  it('zonder dct:requires is niets niet vastgesteld', () => {
    const { g, wortel } = rapport([['k1', 'a']]);
    expect(leidNietVastgesteldAf(new Store(), g, wortel)).toEqual([]);
  });
});
