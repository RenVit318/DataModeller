import { describe, expect, it } from 'vitest';
import { maakConcepten, wanneer } from './concepten';

/** A Storage in memory, as the browser's local storage. */
function geheugen(): Storage {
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

describe('concepten (DM-064)', () => {
  it('bewaart, leest en wist per specificatie', async () => {
    const s = geheugen();
    const a = maakConcepten(Promise.resolve('spec-a'), s);
    const b = maakConcepten(Promise.resolve('spec-b'), s);
    await a.bewaar({ sleutel: 'stroom:x', wat: 'stroom X', plek: { scherm: 'stromen', soort: 'stroom', id: 'x' }, invoer: { naam: 'X' } });
    await a.bewaar({ sleutel: 'eis:nieuw', wat: 'de nieuwe kwaliteitseis', plek: { scherm: 'eisen' }, invoer: {} });
    expect((await a.lees('stroom:x'))?.invoer).toEqual({ naam: 'X' });
    expect(await b.lees('stroom:x')).toBeNull();
    expect((await a.alle()).map((c) => c.sleutel).sort()).toEqual(['eis:nieuw', 'stroom:x']);
    expect(await b.alle()).toEqual([]);
    await a.wis('stroom:x');
    expect(await a.lees('stroom:x')).toBeNull();
  });

  it('doet niets zolang de specificatie niet bekend is of zonder opslag', async () => {
    const s = geheugen();
    const zonderId = maakConcepten(Promise.resolve(null), s);
    await zonderId.bewaar({ sleutel: 'k', wat: 'w', plek: { scherm: 'overzicht' }, invoer: 1 });
    expect(s.length).toBe(0);
    const zonderOpslag = maakConcepten(Promise.resolve('spec'), null);
    await zonderOpslag.bewaar({ sleutel: 'k', wat: 'w', plek: { scherm: 'overzicht' }, invoer: 1 });
    expect(await zonderOpslag.alle()).toEqual([]);
  });

  it('slaat een onleesbaar concept over', async () => {
    const s = geheugen();
    s.setItem('datamodeller:concept:spec:kapot', '{');
    const c = maakConcepten(Promise.resolve('spec'), s);
    expect(await c.lees('kapot')).toBeNull();
    expect(await c.alle()).toEqual([]);
  });

  it('noemt het moment in gewone taal', () => {
    const nu = new Date(2026, 11, 17, 10, 0);
    expect(wanneer(new Date(2026, 11, 17, 9, 5).toISOString(), nu)).toBe('vandaag om 09:05');
    expect(wanneer(new Date(2026, 11, 16, 14, 30).toISOString(), nu)).toBe('16 december om 14:30');
  });
});
