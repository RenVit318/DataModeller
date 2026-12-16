// Integration test: the app core runs the reference example (and the small
// math suite from DM-001) with the same outcomes as tools/conformiteit.py.
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'n3';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ExpressionError, ExtensionFunctionError } from '@comunica/utils-expression-evaluator';
import { draaiManifest, type TestgevalUitkomst } from '../../src/lib/kern';
import { delingCache } from '../../src/lib/kern/rekenfouten';
import { mathFuncties } from '../../src/lib/kern/sparql';
import { leesMap } from '../bestanden';

const voorbeelden = leesMap(fileURLToPath(new URL('../../../voorbeelden', import.meta.url)));
const fixtures = leesMap(fileURLToPath(new URL('../fixtures', import.meta.url)));

const verslag = (u: TestgevalUitkomst[]) =>
  u.filter((t) => !t.geslaagd).map((t) => ({ naam: t.naam, fout: t.fout, verwacht: t.verwacht, gekregen: t.gekregen }));

describe('voorbeeld Diertransport', () => {
  it('alle testgevallen geven de verwachte uitkomst', async () => {
    const uitkomst = await draaiManifest(voorbeelden, 'diertransport/tests/manifest.ttl');
    expect(uitkomst).toHaveLength(9);
    expect(verslag(uitkomst)).toEqual([]);
  });

  it('zonder sh:condition op de afleidingsregel faalt het juiste testgeval (mutatie)', async () => {
    const pad = 'diertransport/shapes.ttl';
    const origineel = voorbeelden[pad] ?? '';
    const gemuteerd = origineel.replace(/\n\s*sh:condition [^;]+;/, '');
    expect(gemuteerd).not.toBe(origineel);
    const uitkomst = await draaiManifest({ ...voorbeelden, [pad]: gemuteerd }, 'diertransport/tests/manifest.ttl');
    expect(uitkomst.filter((t) => !t.geslaagd).map((t) => t.naam)).toEqual(['gewicht-niet-vastgesteld-boven-maximum']);
  });

  it('leidt "niet vastgesteld" af via dct:requires, in het verwachte en het gekregen rapport (DM-008)', async () => {
    const uitkomst = await draaiManifest(voorbeelden, 'diertransport/tests/manifest.ttl');
    const nietVastgesteld = (u: TestgevalUitkomst, kant: 'verwacht' | 'gekregen') =>
      (u[kant]?.nietVastgesteld ?? []).map((n) => `${u.naam}: ${n.eis.split('#')[1]} bij ${n.knoop.split('#')[1]} door ${n.door.map((d) => d.split('#')[1]).join(', ')}`);
    const verwacht = [
      'gewicht-niet-vastgesteld: eis-gewicht-per-dier bij t2 door eis-aantal-dieren',
      'gewicht-niet-vastgesteld-boven-maximum: eis-gewicht-per-dier bij t5 door eis-aantal-dieren',
      // aantal-faalt uses the same test data as gewicht-niet-vastgesteld.
      'aantal-faalt: eis-gewicht-per-dier bij t2 door eis-aantal-dieren',
    ].sort();
    expect(uitkomst.flatMap((u) => nietVastgesteld(u, 'gekregen')).sort()).toEqual(verwacht);
    expect(uitkomst.flatMap((u) => nietVastgesteld(u, 'verwacht')).sort()).toEqual(verwacht);
    expect(uitkomst.find((u) => u.naam === 'gewicht-niet-vastgesteld')?.onderwerp).toBe('https://example.org/diertransport#eis-gewicht-per-dier');
  });

  it('zonder dct:requires op de gewichtseis is niets niet vastgesteld, maar het rapport blijft gelijk (mutatie)', async () => {
    const pad = 'diertransport/shapes.ttl';
    const origineel = voorbeelden[pad] ?? '';
    const gemuteerd = origineel.replace(/\n\s*dct:requires [^;]+;/, '');
    expect(gemuteerd).not.toBe(origineel);
    const uitkomst = await draaiManifest({ ...voorbeelden, [pad]: gemuteerd }, 'diertransport/tests/manifest.ttl');
    expect(verslag(uitkomst)).toEqual([]);
    expect(uitkomst.flatMap((u) => u.gekregen?.nietVastgesteld ?? [])).toEqual([]);
  });

  it('draait alleen de gekozen testgevallen', async () => {
    const uitkomst = await draaiManifest(voorbeelden, 'diertransport/tests/manifest.ttl', (_iri, onderwerp) =>
      onderwerp === 'https://example.org/diertransport#eis-diernummer-bestaat',
    );
    expect(uitkomst.map((u) => u.naam)).toEqual(['bestaat-slaagt', 'bestaat-faalt']);
  });

  it('een ontbrekend bestand geeft een fout bij dat testgeval, de rest draait door', async () => {
    const zonder = Object.fromEntries(Object.entries(voorbeelden).filter(([p]) => p !== 'diertransport/tests/data/dier-bekend.ttl'));
    const uitkomst = await draaiManifest(zonder, 'diertransport/tests/manifest.ttl');
    expect(uitkomst.filter((u) => !u.geslaagd).map((u) => [u.naam, u.fout])).toEqual([
      ['bestaat-slaagt', 'Error: Bestand ontbreekt: diertransport/tests/data/dier-bekend.ttl'],
    ]);
  });
});

describe('voorbeeld Melkvee-emissies (DM-063)', () => {
  it('alle testgevallen geven de verwachte uitkomst', async () => {
    const uitkomst = await draaiManifest(voorbeelden, 'melkvee-emissies/tests/manifest.ttl');
    expect(uitkomst).toHaveLength(16);
    expect(verslag(uitkomst)).toEqual([]);
  });

  it('leidt "niet vastgesteld" af via dct:requires over twee afleidingen heen', async () => {
    const uitkomst = await draaiManifest(voorbeelden, 'melkvee-emissies/tests/manifest.ttl');
    const geval = uitkomst.find((u) => u.naam === 'zonder-grond-wordt-de-ammoniakemissie-per-hectare-niet-berekend');
    const nv = (geval?.gekregen?.nietVastgesteld ?? []).map((n) => `${n.eis.split('#')[1]} door ${n.door.map((d) => d.split('#')[1]).join(', ')}`);
    expect(nv).toEqual(['eis-ammoniakemissie-per-hectare-plausibel door eis-oppervlakte-groter-dan-nul']);
  });
});

describe('testsuite Soorten controle (DM-015)', () => {
  it('alle testgevallen geven de verwachte uitkomst', async () => {
    const uitkomst = await draaiManifest(voorbeelden, 'soorten-controle/tests/manifest.ttl');
    expect(uitkomst).toHaveLength(57);
    expect(verslag(uitkomst)).toEqual([]);
  });
});

describe('rekenfouten gelijk aan de referentie-engine (DM-039, mutaties)', () => {
  const MATH = 'http://www.w3.org/2005/xpath-functions/math#';
  const manifest = 'soorten-controle/tests/manifest.ttl';
  const gefaald = async () => (await draaiManifest(voorbeelden, manifest)).filter((u) => !u.geslaagd).map((u) => u.naam).sort();

  it('met de oude math:-functies (NaN en INF in plaats van een fout) falen de testgevallen met sqrt, ln en log', async () => {
    const nieuw = { ...mathFuncties };
    const oud = (fn: (x: number) => number) => async (a: RDF.Term[]) =>
      DataFactory.literal(String(fn(Number(a[0]?.value))), DataFactory.namedNode('http://www.w3.org/2001/XMLSchema#double'));
    Object.assign(mathFuncties, { [MATH + 'sqrt']: oud(Math.sqrt), [MATH + 'log']: oud(Math.log), [MATH + 'log10']: oud(Math.log10) });
    try {
      // meting-nul still passes: the old functions wrote ln(0) as "-Infinity"^^xsd:double,
      // an invalid lexical form, so the comparison failed by accident. Since ADR 0012 the
      // rule casts that literal with xsd:double(...), which is an error for an invalid
      // lexical form, so the rule writes no value and afleiding-meting-nul passes too.
      expect(await gefaald()).toEqual(['afleiding-meting-negatief', 'meting-negatief']);
    } finally {
      Object.assign(mathFuncties, nieuw);
    }
  });

  it('met de deling van Comunica (INF bij een double gedeeld door nul) falen de testgevallen met nul sensoren', async () => {
    const eigen = delingCache['/'] ?? {};
    delete delingCache['/'];
    try {
      expect(await gefaald()).toEqual(['afleiding-meting-geen-sensoren', 'meting-geen-sensoren']);
    } finally {
      delingCache['/'] = eigen;
    }
  });

  it('zonder ExtensionFunctionError als SPARQL-fout breken de testgevallen met sqrt, ln en log af', async () => {
    Object.setPrototypeOf(ExtensionFunctionError.prototype, Error.prototype);
    try {
      const uitkomst = await draaiManifest(voorbeelden, manifest);
      const fout = uitkomst.filter((u) => u.fout).map((u) => u.naam).sort();
      expect(fout).toEqual(['afleiding-meting-negatief', 'afleiding-meting-nul', 'meting-negatief', 'meting-nul']);
    } finally {
      Object.setPrototypeOf(ExtensionFunctionError.prototype, ExpressionError.prototype);
    }
  });

  it('na de mutaties slaagt alles weer', async () => {
    expect(await gefaald()).toEqual([]);
  });
});

describe('rekensuite uit DM-001 (math: in regels en sh:sparql, sh:order)', () => {
  it('alle testgevallen geven de verwachte uitkomst', async () => {
    const uitkomst = await draaiManifest(fixtures, 'rekenen/tests/manifest.ttl');
    expect(uitkomst).toHaveLength(3);
    expect(verslag(uitkomst)).toEqual([]);
  });
});
