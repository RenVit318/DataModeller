// DM-039: the app compares reports as tools/conformiteit.py does (review 16-12, Z7).
import { DataFactory, Parser, Store } from 'n3';
import { describe, expect, it } from 'vitest';
import { resultaatSleutels } from './manifest';

const rapport = (resultaten: string): string[] => {
  const store = new Store(
    new Parser().parse(`@prefix sh: <http://www.w3.org/ns/shacl#> . @prefix ex: <https://example.org/#> .
      @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
      ex:r a sh:ValidationReport ; ${resultaten} .`),
  );
  return resultaatSleutels(store, DataFactory.namedNode('https://example.org/#r'));
};
const res = (waarde: string, knoop = 'ex:n') => `sh:result [ sh:focusNode ${knoop} ; sh:value ${waarde} ]`;

describe('rapporten vergelijken zoals tools/conformiteit.py', () => {
  it('een dubbel resultaat telt mee', () => {
    expect(rapport(`${res('1')} ; ${res('1')}`)).not.toEqual(rapport(res('1')));
    expect(rapport(`${res('1')} ; ${res('1')}`)).toHaveLength(2);
  });

  it('getallen op hun exacte waarde, ook boven 2^53', () => {
    expect(rapport(res('1000.0'))).toEqual(rapport(res('"1E3"^^xsd:double')));
    expect(rapport(res('0'))).toEqual(rapport(res('0.0E0')));
    expect(rapport(res('9007199254740993'))).not.toEqual(rapport(res('9007199254740992')));
  });

  it('elke lege knoop is gelijk aan elke andere', () => {
    expect(rapport(res('1', '_:a'))).toEqual(rapport(res('1', '[]')));
  });

  it('tekst op lexicale vorm, taal en datatype', () => {
    expect(rapport(res('"a"'))).not.toEqual(rapport(res('"a"@nl')));
    expect(rapport(res('"1"'))).not.toEqual(rapport(res('1')));
  });
});
