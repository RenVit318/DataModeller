// DM-087: the manifest and test data stores are shared between a specification and its
// copy, and their Turtle is kept per store. That is only right when no change writes to a
// store an earlier version still holds, and when the kept Turtle equals a fresh write.
import { fileURLToPath } from 'node:url';
import { Store } from 'n3';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, maakDiensten, specificatieVan } from '../../src/lib/diensten';
import { momentopname } from '../../src/lib/diensten/momentopname';
import type { Specificatie } from '../../src/lib/diensten/specificatie';
import { verdeel } from '../../src/lib/kern/generator';
import { leesMap } from '../bestanden';
import { ex } from './diertransport';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));

let d: Dienstenlaag;
beforeEach(async () => {
  d = maakDiensten();
  await d.openPakket(pakket, alles['app/werkbestand.ttl']);
});

const inhoud = (store: Store) =>
  store
    .getQuads(null, null, null, null)
    .map((q) => `${q.subject.value} ${q.predicate.value} ${q.object.termType}:${q.object.value}`)
    .sort()
    .join('\n');
const stand = (s: Specificatie) => ({ manifest: inhoud(s.manifest), data: Object.fromEntries([...s.data].map(([p, st]) => [p, inhoud(st)])) });

/** Run a change; the version before it must be unchanged, and the kept Turtle a fresh write. */
async function wijzig(stap: string, f: () => Promise<unknown>) {
  await momentopname(specificatieVan(d) as Specificatie);
  const voor = specificatieVan(d) as Specificatie;
  const was = stand(voor);
  await f();
  expect(stand(voor), stap).toEqual(was);
  const s = specificatieVan(d) as Specificatie;
  const vers = verdeel(new Store(s.spec.getQuads(null, null, null, null)), {
    manifest: s.manifest,
    testbestanden: new Map([...s.data]),
    werkbestand: s.werkbestand,
  });
  const bewaard = momentopname(s).pakket;
  for (const [pad, tekst] of Object.entries(vers.pakket)) expect(bewaard[pad], `${stap}: ${pad}`).toBe(tekst);
}

describe('gedeelde stores en bewaarde Turtle (DM-087)', () => {
  it('blijven juist bij elke wijziging van testgevallen, testgegevens en namen', async () => {
    const [testgegevens] = await d.lijstTestgegevens();
    const id = testgegevens?.id ?? '';
    const eis = ex('eis-aantal-dieren');
    const nieuw = { naam: 'Nieuw geval', onderwerp: eis, testgegevens: id, verwachting: { soort: 'slaagt' as const }, toelichting: '' };
    let gemaakt = '';
    await wijzig('testgeval toegevoegd', async () => (gemaakt = (await d.maakTestgeval(nieuw)).id));
    await wijzig('testgeval gewijzigd', () => d.wijzigTestgeval(gemaakt, { ...nieuw, naam: 'Ander geval', toelichting: 'Uitleg.' }));
    await wijzig('testgeval verwijderd', () => d.verwijderTestgeval(gemaakt));
    const gegevens = await d.leesTestgegevens(id);
    await wijzig('testgegevens gewijzigd', () => d.wijzigTestgegevens(id, { ...gegevens.invoer, naam: `${gegevens.invoer.naam} 2` }));
    await wijzig('variabelenaam gewijzigd', () => d.wijzigVariabelenaam(ex('aantal_dieren'), 'dieren'));
    await wijzig('eis met testgevallen verwijderd', () => d.verwijderEis(eis));
    await wijzig('bestaand testgeval verwijderd', async () => {
      const [groep] = await d.lijstTestgevallen();
      const eerste = groep?.testgevallen[0]?.testgeval.id;
      expect(eerste).toBeDefined();
      await d.verwijderTestgeval(eerste ?? '');
    });
  });
});
