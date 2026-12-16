// The templates filled in with the values of the example give the SPARQL literals of
// voorbeelden/diertransport character for character (ADR 0004; also checked in Python
// by tools/configuratie.py).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DataFactory, Parser, Store } from 'n3';
import { describe, expect, it } from 'vitest';
import { consistentieSelect, leesSjablonen, referentieSelect, regelConstruct, vulSjabloon } from './sjablonen';

const SH = 'http://www.w3.org/ns/shacl#';
const voorbeeld = (pad: string) => {
  const tekst = readFileSync(fileURLToPath(new URL(`../../../../voorbeelden/diertransport/${pad}`, import.meta.url)), 'utf8');
  return new Store(new Parser().parse(tekst));
};
const literal = (pad: string, p: string) => voorbeeld(pad).getObjects(null, DataFactory.namedNode(SH + p), null).map((o) => o.value);
const sjablonen = leesSjablonen();

describe('sjablonen uit app/configuratie', () => {
  it('leest de drie sjablonen', () => {
    expect([...sjablonen.keys()].sort()).toEqual(['afleidingsregel', 'consistentiecontrole', 'referentiecontrole']);
  });

  it('consistentiecontrole geeft de sh:select van eis-gewicht-per-dier', () => {
    const uit = consistentieSelect(sjablonen, {
      gebruikt: [{ iri: 'ex:gemiddeld_gewicht_per_dier', variabele: 'gemiddeld_gewicht_per_dier' }],
      voorwaarde: '?gemiddeld_gewicht_per_dier <= 1000',
      getoetst: false,
    });
    expect([uit]).toEqual(literal('shapes.ttl', 'select'));
  });

  it('referentiecontrole geeft de sh:select van eis-diernummer-bestaat', () => {
    expect([referentieSelect(sjablonen, 'ex:dier_bestaat_in_register')]).toEqual(literal('shapes-extern.ttl', 'select'));
  });

  it('afleidingsregel geeft de sh:construct van afl-gemiddeld-gewicht', () => {
    const uit = regelConstruct(sjablonen, {
      berekend: { iri: 'ex:gemiddeld_gewicht_per_dier', variabele: 'gemiddeld_gewicht_per_dier' },
      gelezen: [
        { iri: 'ex:totaalgewicht', variabele: 'totaalgewicht' },
        { iri: 'ex:aantal_dieren', variabele: 'aantal_dieren' },
      ],
      formule: '?totaalgewicht / ?aantal_dieren',
      cast: 'xsd:decimal',
    });
    expect([uit]).toEqual(literal('shapes.ttl', 'construct'));
  });

  it('afleidingsregel met één gelezen attribuut eindigt die regel met een punt', () => {
    const uit = regelConstruct(sjablonen, {
      berekend: { iri: 'ex:b', variabele: 'b' },
      gelezen: [{ iri: 'ex:a', variabele: 'a' }],
      formule: '?a * 2',
      cast: 'xsd:integer',
    });
    expect(uit).toContain('\n            $this ex:a ?a .\n');
    expect(uit).toContain('BIND (xsd:integer(?a * 2) AS ?b)');
  });

  it('escapet niets', () => {
    expect(vulSjabloon('{{x}}', { x: '<a> & "b"' })).toBe('<a> & "b"');
  });
});
