// Test helper: compare the RDF of two specifications as graphs (isomorphism), with a
// renaming of IRIs. Blank nodes are compared by their content, recursively; that is
// enough for the tree-shaped blank nodes of a package (lists, sh:sparql, mf:action,
// mf:result, sh:declare, odrl:permission).
import type * as RDF from '@rdfjs/types';
import type { Store } from 'n3';
import { BASIS, type Specificatie } from '../../src/lib/diensten/specificatie';

const RDF_NS = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const RDFS = 'http://www.w3.org/2000/01/rdf-schema#';
const OWL = 'http://www.w3.org/2002/07/owl#';
const DCT = 'http://purl.org/dc/terms/';
const DCAT = 'http://www.w3.org/ns/dcat#';

/**
 * Triples the services do not make, with the reason:
 * - file headers (`<> a owl:Ontology ; rdfs:label ... ; owl:imports ...`) and `dct:hasPart`:
 *   the files are made by the generator (DM-006, PSA 5.1);
 * - `dcat:version` and `dct:issued` of the package: set at export (API 3.2, 3.10);
 * - `rdfs:label` of the node shapes of a stream: written by hand in the example; the form
 *   of a stream has no field for it (API 3.3), so the app makes its own label.
 */
export function uitgesloten(q: RDF.Quad, store: Store): boolean {
  const s = q.subject.value;
  const p = q.predicate.value;
  const isBestand = q.subject.termType === 'NamedNode' && s.startsWith(BASIS) && !s.includes('#');
  if (isBestand && (p === RDFS + 'label' || p === OWL + 'imports' || (p === RDF_NS + 'type' && q.object.value === OWL + 'Ontology'))) return true;
  if (p === DCT + 'hasPart' || p === DCAT + 'version' || p === DCT + 'issued') return true;
  if (p === RDFS + 'label' && store.getSubjects(DCT + 'conformsTo', q.subject, null).some((h) => store.getObjects(h, DCT + 'type', null).length > 0)) {
    return true;
  }
  return false;
}

function term(t: RDF.Term, store: Store, naam: (x: string) => string, diepte = 0): string {
  if (t.termType === 'NamedNode') return `<${naam(t.value)}>`;
  if (t.termType === 'Literal') return `${JSON.stringify(t.value)}@${t.language}^^${t.datatype.value}`;
  if (t.termType === 'BlankNode') {
    if (diepte > 20) return '[...]';
    const delen = store
      .getQuads(t, null, null, null)
      .map((q) => `${naam(q.predicate.value)} ${term(q.object, store, naam, diepte + 1)}`)
      .sort();
    return `[ ${delen.join(' ; ')} ]`;
  }
  return t.value;
}

/** Sorted lines "subject predicate object" of a store, blank nodes inlined. */
export function regels(store: Store, naam: (x: string) => string = (x) => x): string[] {
  return store
    .getQuads(null, null, null, null)
    .filter((q) => q.subject.termType !== 'BlankNode' || store.getQuads(null, null, q.subject, null).length === 0)
    .filter((q) => !uitgesloten(q, store))
    .map((q) => `${term(q.subject, store, naam)} <${naam(q.predicate.value)}> ${term(q.object, store, naam)}`)
    .sort();
}

/** The whole specification per file group: the package, the manifest, each test file, the working file. */
export function graaf(s: Specificatie, hernoem: Map<string, string> = new Map()): Record<string, string[]> {
  const naam = (x: string): string => {
    const n = hernoem.get(x);
    if (n !== undefined) return n;
    const hekje = x.indexOf('#');
    if (hekje > 0 && hernoem.has(x.slice(0, hekje))) return (hernoem.get(x.slice(0, hekje)) ?? '') + x.slice(hekje);
    return x;
  };
  const uit: Record<string, string[]> = {
    pakket: regels(s.spec, naam),
    'tests/manifest.ttl': regels(s.manifest, naam),
    'app/werkbestand.ttl': regels(s.werkbestand, naam),
  };
  for (const [pad, store] of s.data) uit[naam(BASIS + pad).slice(BASIS.length)] = regels(store, naam);
  return uit;
}
