// Analysis facts (ADR 0004, PSA B7): which attributes a requirement or a
// derivation rule reads, and which attribute a rule computes, derived from the
// SPARQL in the package. Same definition as tools/configuratie.py:
// - leest: every triple pattern `$this <attribute> ...` in sh:select or in the
//   WHERE part of sh:construct, also inside (NOT) EXISTS; `$PATH` does not count;
// - berekent: `$this <attribute> ...` in the CONSTRUCT template.
// The facts live in memory only; they are never written to package or working file.
import { toAlgebra } from '@traqula/algebra-sparql-1-1';
import { Parser } from '@traqula/parser-sparql-1-1';
import type { Store } from 'n3';
import type * as RDF from '@rdfjs/types';
import { rdf, sh } from './namen';
import { prefixen } from './sparql';

export interface Analyse {
  /** Requirement or rule IRI -> attribute IRIs read, in order of first appearance. */
  leest: Map<string, string[]>;
  /** Rule IRI -> attribute IRIs computed. */
  berekent: Map<string, string[]>;
  /** Queries that could not be parsed: IRI -> message. */
  fouten: Map<string, string>;
}

interface Patroon {
  subject: RDF.Term;
  predicate: RDF.Term;
}

const isPatroon = (x: unknown): x is Patroon & { type: 'pattern' } =>
  typeof x === 'object' && x !== null && (x as { type?: unknown }).type === 'pattern';

/** All triple patterns in an algebra tree, in document order, including (NOT) EXISTS. */
function patronen(boom: unknown, uit: Patroon[] = []): Patroon[] {
  if (isPatroon(boom)) uit.push(boom);
  else if (Array.isArray(boom)) for (const x of boom) patronen(x, uit);
  else if (typeof boom === 'object' && boom !== null) {
    for (const [k, v] of Object.entries(boom)) if (k !== 'template') patronen(v, uit);
  }
  return uit;
}

/** Predicates of the patterns with subject `$this`, without duplicates, in order. */
function opThis(lijst: Patroon[]): string[] {
  const uit: string[] = [];
  for (const p of lijst) {
    if (p.subject.termType === 'Variable' && p.subject.value === 'this' && p.predicate.termType === 'NamedNode') {
      if (!uit.includes(p.predicate.value)) uit.push(p.predicate.value);
    }
  }
  return uit;
}

const parser = new Parser();
const melding = (e: unknown): string => (e instanceof Error ? e.message : String(e));

function algebra(store: Store, prefixesNode: RDF.Term | undefined, tekst: string): unknown {
  const query = [prefixen(store, prefixesNode), tekst].filter(Boolean).join('\n');
  return toAlgebra(parser.parse(query) as never);
}

/**
 * Like `algebra`, but a query that only breaks a validation rule (such as a
 * BIND to a variable that is already bound, which a rule that reads its own
 * result does) still gives its patterns. The error is recorded in `fouten`, so
 * a cycle through such a rule is still found.
 */
function algebraMild(
  store: Store,
  prefixesNode: RDF.Term | undefined,
  tekst: string,
  fout: (e: unknown) => void,
): unknown {
  try {
    return algebra(store, prefixesNode, tekst);
  } catch (e) {
    fout(e);
    const query = [prefixen(store, prefixesNode), tekst].filter(Boolean).join('\n');
    return toAlgebra(parser.parse(query, { skipValidation: true }) as never);
  }
}

/** Derive the analysis facts for all sh:sparql constraints and sh:SPARQLRule in `store`. */
export function analyseer(store: Store): Analyse {
  const leest = new Map<string, string[]>();
  const berekent = new Map<string, string[]>();
  const fouten = new Map<string, string>();
  const voegToe = (m: Map<string, string[]>, k: string, w: string[]) => {
    const lijst = m.get(k) ?? [];
    for (const x of w) if (!lijst.includes(x)) lijst.push(x);
    m.set(k, lijst);
  };

  for (const q of store.getQuads(null, sh('sparql'), null, null)) {
    const select = store.getObjects(q.object, sh('select'), null)[0];
    if (!select) continue;
    try {
      const prefixesNode = store.getObjects(q.object, sh('prefixes'), null)[0];
      const boom = algebraMild(store, prefixesNode, select.value, (e) => fouten.set(q.subject.value, melding(e)));
      voegToe(leest, q.subject.value, opThis(patronen(boom)));
    } catch (e) {
      fouten.set(q.subject.value, melding(e));
    }
  }

  for (const regel of store.getSubjects(rdf('type'), sh('SPARQLRule'), null)) {
    const construct = store.getObjects(regel, sh('construct'), null)[0];
    if (!construct) continue;
    try {
      const prefixesNode = store.getObjects(regel, sh('prefixes'), null)[0];
      const boom = algebraMild(store, prefixesNode, construct.value, (e) => fouten.set(regel.value, melding(e))) as {
        template?: Patroon[];
      };
      voegToe(berekent, regel.value, opThis(boom.template ?? []));
      voegToe(leest, regel.value, opThis(patronen(boom)));
    } catch (e) {
      fouten.set(regel.value, melding(e));
    }
  }
  return { leest, berekent, fouten };
}

