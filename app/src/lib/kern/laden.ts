// Loading Turtle files into an N3 store. All input is passed in as strings
// (relative path -> text), so the core does no file or network access.
import type * as RDF from '@rdfjs/types';
import { DataFactory, Parser, Store } from 'n3';
import { owl } from './namen';

/** Relative path (e.g. "diertransport/tests/manifest.ttl") -> Turtle text. */
export type Bestanden = Record<string, string>;

const BASE = 'file:///';
export const padNaarIri = (pad: string): string => BASE + pad;

/** Inverse of padNaarIri; normalises "a/b/../c" from relative IRIs. */
export function iriNaarPad(iri: string): string {
  if (!iri.startsWith(BASE)) throw new Error(`Onbekende bron: ${iri}`);
  const out: string[] = [];
  for (const seg of iri.slice(BASE.length).split('/')) {
    if (seg === '..') out.pop();
    else if (seg !== '.') out.push(seg);
  }
  return out.join('/');
}

/** RDF/JS factory for shacl-engine: N3's DataFactory plus dataset(). */
export const factory = {
  ...DataFactory,
  dataset: (quads?: RDF.Quad[]) => new Store(quads),
};

/**
 * Parse a Turtle file into the default graph and follow owl:imports to other
 * files in `bestanden` (shacl-engine only uses owl:imports for prefixes).
 */
export function laad(bestanden: Bestanden, pad: string, gezien = new Set<string>(), into = new Store()): Store {
  if (gezien.has(pad)) return into;
  gezien.add(pad);
  const tekst = bestanden[pad];
  if (tekst === undefined) throw new Error(`Bestand ontbreekt: ${pad}`);
  const quads = new Parser({ baseIRI: padNaarIri(pad) }).parse(tekst);
  for (const q of quads) into.addQuad(q.subject, q.predicate, q.object);
  for (const q of quads) {
    if (q.predicate.equals(owl('imports'))) laad(bestanden, iriNaarPad(q.object.value), gezien, into);
  }
  return into;
}
