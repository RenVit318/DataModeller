// Integration test DM-007: the dependencies derived from the example match
// the sh:condition, sh:order and dct:requires written in shapes.ttl, and a
// cycle between rules blocks the export.
import { fileURLToPath } from 'node:url';
import { DataFactory, type Store } from 'n3';
import { describe, expect, it } from 'vitest';
import { laad } from '../../src/lib/kern';
import {
  DCT,
  blokkeertExport,
  leesAfhankelijkheidsinvoer,
  leidAfhankelijkhedenAf,
  pasAfhankelijkhedenToe,
} from '../../src/lib/kern/afhankelijkheden';
import { leesMap } from '../bestanden';

const { namedNode } = DataFactory;
const voorbeelden = leesMap(fileURLToPath(new URL('../../../voorbeelden', import.meta.url)));
const EX = 'https://example.org/diertransport#';
const SH = 'http://www.w3.org/ns/shacl#';
const PREDICATEN = [SH + 'condition', SH + 'order', DCT + 'requires'];

const laadVoorbeeld = (bestanden = voorbeelden): Store => {
  const s = laad(bestanden, 'diertransport/shapes.ttl');
  laad(bestanden, 'diertransport/shapes-extern.ttl', new Set(), s);
  return s;
};
const afhankelijkheidsdrietallen = (s: Store): string[] =>
  PREDICATEN.flatMap((p) => s.getQuads(null, namedNode(p), null, null))
    .map((q) => `${q.subject.value} ${q.predicate.value} ${q.object.value}`)
    .sort();

describe('afhankelijkheden van het voorbeeld Diertransport', () => {
  // PSA 4.7 also gives the reference check in shapes-extern.ttl a dct:requires
  // to the Blokkade definition of the attribute it reads from the register.
  // The example does not have that triple: the difference is reported in the
  // pull request for DM-007 and not resolved here.
  const VERSCHIL = `${EX}eis-diernummer-bestaat ${DCT}requires ${EX}def-dier_bestaat_in_register`;

  it('leidt dezelfde condities, volgorde en dct:requires af als in het voorbeeld, op één verschil na', () => {
    const origineel = laadVoorbeeld();
    const verwacht = afhankelijkheidsdrietallen(origineel);
    expect(verwacht).toHaveLength(7);

    const afgeleid = laadVoorbeeld();
    for (const p of PREDICATEN) afgeleid.removeQuads(afgeleid.getQuads(null, namedNode(p), null, null));
    const afh = leidAfhankelijkhedenAf(leesAfhankelijkheidsinvoer(afgeleid));
    pasAfhankelijkhedenToe(afgeleid, afh);

    expect(afhankelijkheidsdrietallen(afgeleid)).toEqual([...verwacht, VERSCHIL].sort());
    expect(blokkeertExport(afh)).toBe(false);
    // Same quads otherwise, including the literal datatype of sh:order.
    expect(afgeleid.size).toBe(origineel.size + 1);
    const zonderBlanco = [...origineel].filter((q) => q.subject.termType !== 'BlankNode' && q.object.termType !== 'BlankNode');
    for (const q of zonderBlanco) expect(afgeleid.has(q), `${q.subject.value} ${q.predicate.value}`).toBe(true);
  });

  it('geeft voor shapes.ttl precies de condities, volgorde en dct:requires van het voorbeeld', () => {
    const afh = leidAfhankelijkhedenAf(leesAfhankelijkheidsinvoer(laadVoorbeeld()));
    expect(afh.condities.get(EX + 'afl-gemiddeld-gewicht')).toEqual(
      ['def-aantal_dieren', 'def-totaalgewicht', 'eis-aantal-dieren'].map((l) => EX + l),
    );
    expect(afh.volgorde.get(EX + 'afl-gemiddeld-gewicht')).toBe(1);
    expect(afh.vereist.get(EX + 'eis-gewicht-per-dier')).toEqual(
      ['def-aantal_dieren', 'def-totaalgewicht', 'eis-aantal-dieren'].map((l) => EX + l),
    );
    expect(afh.vereist.get(EX + 'eis-aantal-dieren')).toEqual([]);
  });

  it('blokkeert de export als een tweede regel een kringloop maakt (mutatie)', () => {
    const pad = 'diertransport/shapes.ttl';
    const extra = `
ex:Verwerking-Diertransport sh:rule ex:afl-terug .
ex:afl-terug a sh:SPARQLRule ;
    sh:prefixes ex:prefixen ;
    sh:construct """
        CONSTRUCT { $this ex:totaalgewicht ?totaalgewicht }
        WHERE {
            $this ex:gemiddeld_gewicht_per_dier ?gemiddeld_gewicht_per_dier ;
                  ex:aantal_dieren ?aantal_dieren .
            BIND ((?gemiddeld_gewicht_per_dier * ?aantal_dieren) AS ?totaalgewicht)
        }""" .
`;
    const s = laadVoorbeeld({ ...voorbeelden, [pad]: (voorbeelden[pad] ?? '') + extra });
    const afh = leidAfhankelijkhedenAf(leesAfhankelijkheidsinvoer(s));
    expect(afh.kringlopen).toEqual([
      {
        regels: [EX + 'afl-gemiddeld-gewicht', EX + 'afl-terug'],
        attributen: [EX + 'gemiddeld_gewicht_per_dier', EX + 'totaalgewicht'],
      },
    ]);
    expect(blokkeertExport(afh)).toBe(true);
  });
});
