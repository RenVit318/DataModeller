// The package as the generator makes it (DM-040, PSA B13, B27): the test runner runs on
// these files, so a test run checks exactly what an export would hand over, and the
// reference engine (tools/conformiteit.py) can run on the same files. The export
// (DM-041) uses the same function with the version and date the user chose.
import type { Store } from 'n3';
import { genereer, testbestandenVan, type Generatie, type TurtleGeheugen } from '../kern/generator';
import { BASIS, type Specificatie } from './specificatie';
import { t } from './termen';

/**
 * Turtle of test data written before, per store: the services never change a test data store
 * once it is in a specification, they replace it (wijzigen.ts), so its text stays valid (DM-083).
 */
export const turtleGeheugen: TurtleGeheugen = new WeakMap();

export interface PakketOpties {
  /** dcat:version; default the version in the specification, or 0.0.0. */
  versie?: string;
  /** dct:issued (yyyy-mm-dd); default the date in the specification, or today. */
  datum?: string;
  /** Extra prefixes for the Turtle, as the generator takes them. */
  voorvoegsels?: Record<string, string>;
}

/**
 * Run the generator on the current state of `spec`. Test files the manifest names are
 * passed on when they could be read; one that was in the opened package but is no valid
 * Turtle goes in as it was, so its test cases report the error instead of running on
 * an empty graph. A test file that is missing stays missing.
 */
export function genereerPakket(spec: Specificatie, opties: PakketOpties = {}): Generatie {
  const paden = testbestandenVan(spec.manifest, BASIS);
  const testbestanden = new Map<string, Store>();
  for (const pad of paden) {
    const store = spec.data.get(pad);
    if (store) testbestanden.set(pad, store);
  }
  const versie = opties.versie ?? (spec.pakket ? spec.object(spec.pakket, t('dcat', 'version'))?.value : undefined) ?? '0.0.0';
  const datum =
    opties.datum ?? (spec.pakket ? spec.object(spec.pakket, t('dct', 'issued'))?.value : undefined) ?? new Date().toISOString().slice(0, 10);
  const g = genereer(
    { spec: spec.spec, manifest: spec.manifest, testbestanden, werkbestand: spec.werkbestand },
    { versie, datum, wortel: BASIS, geheugen: turtleGeheugen, ...(opties.voorvoegsels ? { voorvoegsels: opties.voorvoegsels } : {}) },
  );
  if (!g.ok) return g;
  for (const pad of paden) {
    const origineel = spec.bestanden?.[pad];
    if (!spec.data.has(pad) && origineel !== undefined) g.pakket[pad] = origineel;
  }
  return g;
}
