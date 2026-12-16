// "Niet vastgesteld" (PSA 4.5, 4.7, B8): derived after validation from the report
// and dct:requires. A requirement that relies through dct:requires on a requirement
// or definition that failed for the same node, and gives no result itself at that
// node, has a measurement without a value: it is not determined.
import type * as RDF from '@rdfjs/types';
import { DataFactory, type Store } from 'n3';
import { sh } from './namen';

const dctRequires = DataFactory.namedNode('http://purl.org/dc/terms/requires');

export interface NietVastgesteld {
  /** The requirement that is not determined. */
  eis: string;
  /** The focus node, as an IRI (or blank node label). */
  knoop: string;
  /** The requirements or definitions it relies on that failed, or were not determined themselves, at that node. */
  door: string[];
}

/**
 * Derive the requirements that are not determined, per focus node, from a
 * validation report (`wortel` is its sh:ValidationReport node, in `rapport`)
 * and the dct:requires statements in `shapes`. The derivation is transitive:
 * a requirement that relies on a requirement that is not determined at a node
 * is not determined there either. Sorted by requirement, then node.
 */
export function leidNietVastgesteldAf(shapes: Store, rapport: Store, wortel: RDF.Term): NietVastgesteld[] {
  // node -> shapes that gave a result there
  const gefaald = new Map<string, Set<string>>();
  for (const r of rapport.getObjects(wortel, sh('result'), null)) {
    const knoop = rapport.getObjects(r, sh('focusNode'), null)[0]?.value;
    const bron = rapport.getObjects(r, sh('sourceShape'), null)[0]?.value;
    if (knoop === undefined || bron === undefined) continue;
    let s = gefaald.get(knoop);
    if (!s) gefaald.set(knoop, (s = new Set()));
    s.add(bron);
  }

  const vereist = new Map<string, string[]>();
  for (const q of shapes.match(null, dctRequires, null)) {
    const lijst = vereist.get(q.subject.value) ?? [];
    lijst.push(q.object.value);
    vereist.set(q.subject.value, lijst);
  }

  const uit = new Map<string, NietVastgesteld>();
  for (const [knoop, fouten] of gefaald) {
    // Fixed point: a newly undetermined requirement can make another one undetermined.
    let gewijzigd = true;
    while (gewijzigd) {
      gewijzigd = false;
      for (const [eis, voorliggend] of vereist) {
        if (fouten.has(eis) || uit.has(`${eis}\n${knoop}`)) continue;
        const door = voorliggend.filter((v) => fouten.has(v) || uit.has(`${v}\n${knoop}`));
        if (door.length === 0) continue;
        uit.set(`${eis}\n${knoop}`, { eis, knoop, door: [...new Set(door)].sort() });
        gewijzigd = true;
      }
    }
  }
  return [...uit.values()].sort((a, b) => a.eis.localeCompare(b.eis) || a.knoop.localeCompare(b.knoop));
}
