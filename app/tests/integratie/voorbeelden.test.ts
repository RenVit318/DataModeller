// Integration test: the app core runs the reference example (and the small
// math suite from DM-001) with the same outcomes as tools/conformiteit.py.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { draaiManifest, type TestgevalUitkomst } from '../../src/lib/kern';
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
});

describe('testsuite Soorten controle (DM-015)', () => {
  // Known deviation from tools/conformiteit.py (finding DM-015): shacl-engine counts
  // sh:maxLength in UTF-16 code units, SHACL counts characters (STRLEN). Once the core
  // is fixed this list must become empty.
  const bekendeAfwijkingen = ['omschrijving-buiten-bmp'];

  it('alle testgevallen geven de verwachte uitkomst, op de bekende afwijkingen na', async () => {
    const uitkomst = await draaiManifest(voorbeelden, 'soorten-controle/tests/manifest.ttl');
    expect(uitkomst).toHaveLength(47);
    expect(uitkomst.filter((t) => !t.geslaagd).map((t) => t.naam)).toEqual(bekendeAfwijkingen);
  });
});

describe('rekensuite uit DM-001 (math: in regels en sh:sparql, sh:order)', () => {
  it('alle testgevallen geven de verwachte uitkomst', async () => {
    const uitkomst = await draaiManifest(fixtures, 'rekenen/tests/manifest.ttl');
    expect(uitkomst).toHaveLength(3);
    expect(verslag(uitkomst)).toEqual([]);
  });
});
