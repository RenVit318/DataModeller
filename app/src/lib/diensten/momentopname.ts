// The local copy of an open specification (DM-009, PSA B2): RDF only, as Turtle text in the
// files of PSA 5.1, so storing and reopening take the same path as opening a package, and
// the test runner finds the files it expects.
//
// It uses the generator's last step (`verdeel`): each subject to its file, the list of files
// in dct:hasPart. Unlike an export it changes and refuses nothing: no SPARQL from formulas,
// no dependencies, no version, and own terms stay (opslaan lukt altijd, API 1 point 5).
import { Store } from 'n3';
import { testbestandenVan, verdeel } from '../kern/generator';
import { turtleGeheugen } from './genereren';
import type { Specificatie } from './specificatie';
import type { Bestanden } from './typen';

const BASIS = 'file:///pakket/';

export interface Momentopname {
  pakket: Bestanden;
  /** Undefined when the package came without a working file and none was made since (PSA 5.1). */
  werkbestand?: string;
}

export function momentopname(spec: Specificatie): Momentopname {
  const testbestanden = new Map<string, Store>();
  /** Test files that are no valid Turtle: kept as they were, the test run reports them. */
  const onleesbaar: Bestanden = {};
  for (const pad of new Set([...testbestandenVan(spec.manifest, BASIS), ...spec.data.keys()])) {
    // A test file the manifest names but the package lacks stays missing, as it was.
    if (!spec.data.has(pad) && spec.bestanden?.[pad] === undefined) continue;
    try {
      testbestanden.set(pad, spec.testdata(pad));
    } catch {
      onleesbaar[pad] = spec.bestanden?.[pad] ?? '';
    }
  }
  const uit = verdeel(
    new Store(spec.spec.getQuads(null, null, null, null)),
    { manifest: spec.manifest, testbestanden, werkbestand: spec.werkbestand },
    { geheugen: turtleGeheugen },
  );
  const pakket = { ...uit.pakket, ...onleesbaar };
  const leeg = spec.zonderWerkbestand && spec.werkbestand.size === 0;
  return leeg ? { pakket } : { pakket, werkbestand: uit.werkbestand };
}
