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

describe('testsuite Soorten controle (DM-015)', () => {
  it('alle testgevallen geven de verwachte uitkomst', async () => {
    const uitkomst = await draaiManifest(voorbeelden, 'soorten-controle/tests/manifest.ttl');
    expect(uitkomst).toHaveLength(47);
    expect(verslag(uitkomst)).toEqual([]);
  });
});

describe('rekensuite uit DM-001 (math: in regels en sh:sparql, sh:order)', () => {
  it('alle testgevallen geven de verwachte uitkomst', async () => {
    const uitkomst = await draaiManifest(fixtures, 'rekenen/tests/manifest.ttl');
    expect(uitkomst).toHaveLength(3);
    expect(verslag(uitkomst)).toEqual([]);
  });
});
