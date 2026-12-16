// Namespace and prefixes in the SPARQL the app writes (ADR 0011). Shared by the generator
// and the services layer, so both write an IRI the same way:
// - the namespace of the specification is that of the package IRI (dct:Standard);
// - a SPARQL text uses only the prefixes of the sh:declare on the node its own sh:prefixes
//   points to (with owl:imports), as SHACL 5.2.1 requires;
// - a prefix it needs that is missing there (ex, math, xsd) is declared on that node,
//   unless the prefix name is already taken for another namespace: then the IRI is written
//   in full. Existing declarations are never renamed or removed.
import type * as RDF from '@rdfjs/types';
import { DataFactory, type Store } from 'n3';

const { namedNode, literal, blankNode } = DataFactory;

const SH = 'http://www.w3.org/ns/shacl#';
const OWL = 'http://www.w3.org/2002/07/owl#';
const RDF_NS = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const DCT = 'http://purl.org/dc/terms/';
export const MATH = 'http://www.w3.org/2005/xpath-functions/math#';
export const XSD = 'http://www.w3.org/2001/XMLSchema#';

/** The namespace of an IRI: up to and including the last `#` or `/`. */
export function namespaceVanIri(x: string): string {
  return x.slice(0, Math.max(x.lastIndexOf('#'), x.lastIndexOf('/')) + 1);
}

/** The namespace of the specification (ADR 0011 point 1): that of the package IRI, or null without one. */
export function namespaceVanPakket(store: Store): string | null {
  const pakket = store.getSubjects(namedNode(RDF_NS + 'type'), namedNode(DCT + 'Standard'), null)[0];
  return pakket ? namespaceVanIri(pakket.value) : null;
}

/** A local name that is valid after `prefix:` (the rule of the generator, DM-006). */
export const isLokaleNaam = (l: string): boolean => /^[A-Za-z_][A-Za-z0-9_-]*$/.test(l);

/** Prefix -> namespace of the sh:declare on `knoop` and the nodes it imports; the first declaration of a prefix wins. */
export function declaratiesOp(store: Store, knoop: RDF.Term | null): Map<string, string> {
  const uit = new Map<string, string>();
  const gezien = new Set<string>();
  const bezoek = (n: RDF.Term) => {
    if (gezien.has(n.value)) return;
    gezien.add(n.value);
    for (const d of store.getObjects(n, namedNode(SH + 'declare'), null)) {
      const p = store.getObjects(d, namedNode(SH + 'prefix'), null)[0]?.value;
      const ns = store.getObjects(d, namedNode(SH + 'namespace'), null)[0]?.value;
      if (p !== undefined && ns && !uit.has(p)) uit.set(p, ns);
    }
    for (const imp of store.getObjects(n, namedNode(OWL + 'imports'), null)) bezoek(imp);
  };
  if (knoop) bezoek(knoop);
  return uit;
}

export interface Schrijver {
  /** The IRI as `prefix:lokaal` per the declarations of the node, or `<iri>`. */
  naam: (x: string) => string;
  /** Add the declarations that `naam` needed and that were missing (ADR 0011 point 3). */
  bevestig: () => void;
}

/**
 * How to write IRIs in a SPARQL text whose sh:prefixes points to `knoop`. A missing prefix
 * is only declared on `bevestig`, so a text that is not written in the end adds nothing.
 */
export function schrijverVoor(store: Store, knoop: RDF.Term | null, namespace: string): Schrijver {
  const bestaand = declaratiesOp(store, knoop);
  const nodig = new Map<string, string>();
  const standaard: [string, string][] = [
    ['ex', namespace],
    ['math', MATH],
    ['xsd', XSD],
  ];
  const naam = (x: string): string => {
    const best = [...bestaand].filter(([, ns]) => x.startsWith(ns) && isLokaleNaam(x.slice(ns.length))).sort((a, b) => b[1].length - a[1].length)[0];
    if (best) return `${best[0]}:${x.slice(best[1].length)}`;
    if (knoop) {
      const s = standaard.filter(([, ns]) => ns && x.startsWith(ns) && isLokaleNaam(x.slice(ns.length))).sort((a, b) => b[1].length - a[1].length)[0];
      // A prefix name already in use for another namespace: write the IRI in full.
      if (s && !bestaand.has(s[0]) && (nodig.get(s[0]) ?? s[1]) === s[1]) {
        nodig.set(s[0], s[1]);
        return `${s[0]}:${x.slice(s[1].length)}`;
      }
    }
    return `<${x}>`;
  };
  const bevestig = () => {
    if (!knoop) return;
    for (const [p, ns] of nodig) {
      if (declaratiesOp(store, knoop).has(p)) continue;
      const d = blankNode();
      store.addQuad(knoop as RDF.Quad_Subject, namedNode(SH + 'declare'), d);
      store.addQuad(d, namedNode(SH + 'prefix'), literal(p, namedNode(XSD + 'string')));
      store.addQuad(d, namedNode(SH + 'namespace'), literal(ns, namedNode(XSD + 'anyURI')));
    }
    nodig.clear();
  };
  return { naam, bevestig };
}

/**
 * Write the functions of a translated formula (Vocabulaire 4.2, `math:` in `naarSparql`)
 * with `naam`. A formula has no strings or IRIs of its own, so `math:` only occurs as a function.
 */
export function metFunctienamen(sparql: string, naam: (x: string) => string): string {
  return sparql.replace(/\bmath:([A-Za-z][A-Za-z0-9]*)(?=\()/g, (_, f: string) => naam(MATH + f));
}
