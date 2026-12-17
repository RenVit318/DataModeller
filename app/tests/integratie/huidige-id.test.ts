// DM-076: the id of the open specification comes from the services (`huidigeId`), not from
// the most recent entry of `recenteSpecificaties`, which can be another specification (a
// second tab on the same storage, or one opened later and closed again).
import { describe, expect, it } from 'vitest';
import { geheugenOpslag, maakDiensten } from '../../src/lib/diensten';
import type { Navigatie } from '../../src/lib/schermen/context';
import { maakConcepten } from '../../src/lib/schermen/concepten';

/** A Storage in memory, as localStorage. */
function geheugenStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

describe('huidigeId (DM-076)', () => {
  it('is null zonder geopende specificatie', async () => {
    expect(await maakDiensten({ opslag: geheugenOpslag() }).huidigeId()).toBeNull();
  });

  it('geeft de geopende specificatie, ook als een andere recenter is', async () => {
    const opslag = geheugenOpslag();
    let klok = Date.parse('2026-12-17T09:00:00Z');
    const nu = () => new Date((klok += 60_000));
    const a = maakDiensten({ opslag, nu });
    await a.nieuweSpecificatie({ naam: 'Eerste' });
    const eerste = await a.huidigeId();
    // A second tab on the same storage opens another specification: that one is now the newest.
    const b = maakDiensten({ opslag, nu });
    await b.nieuweSpecificatie({ naam: 'Tweede' });
    const recent = await a.recenteSpecificaties();
    expect(recent.map((r) => r.naam)).toEqual(['Tweede', 'Eerste']);
    expect(eerste).toBe(recent[1]?.id);
    expect(await a.huidigeId()).toBe(eerste);
    expect(await b.huidigeId()).toBe(recent[0]?.id);
    // Changing the first one keeps its id.
    await a.maakGegevensverzameling({ naam: 'Bedrijf', definitie: '' });
    expect(await a.huidigeId()).toBe(eerste);
  });

  it('volgt openRecent', async () => {
    const opslag = geheugenOpslag();
    const a = maakDiensten({ opslag });
    await a.nieuweSpecificatie({ naam: 'Eerste' });
    const eerste = await a.huidigeId();
    await a.nieuweSpecificatie({ naam: 'Tweede' });
    expect(await a.huidigeId()).not.toBe(eerste);
    await a.openRecent(eerste ?? '');
    expect(await a.huidigeId()).toBe(eerste);
  });

  it('concepten horen bij de geopende specificatie, niet bij de recentste', async () => {
    const opslag = geheugenOpslag();
    const storage = geheugenStorage();
    const a = maakDiensten({ opslag });
    await a.nieuweSpecificatie({ naam: 'Eerste' });
    const b = maakDiensten({ opslag });
    await b.nieuweSpecificatie({ naam: 'Tweede' });
    const vanA = maakConcepten(a.huidigeId(), storage);
    const vanB = maakConcepten(b.huidigeId(), storage);
    await vanA.bewaar({ sleutel: 'attribuut-nieuw', wat: 'het nieuwe attribuut', plek: { scherm: 'overzicht' } as Navigatie, invoer: { naam: 'Kenteken' } });
    expect((await vanA.alle()).map((c) => c.sleutel)).toEqual(['attribuut-nieuw']);
    expect(await vanB.alle()).toEqual([]);
  });
});
