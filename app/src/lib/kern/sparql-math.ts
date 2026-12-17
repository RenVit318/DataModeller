// SPARQL-based constraints (sh:sparql) for shacl-engine, evaluated with our own
// Comunica engine so that the math: extension functions are available.
// shacl-engine's own module (shacl-engine/sparql.js) uses a private Comunica
// instance without a way to pass extension functions (see ADR 0001, O2).
// This file mirrors shacl-engine/lib/validations/sparql.js (MIT) and plugs
// into the public `validations` option of the Validator.

// @ts-expect-error: internal module of shacl-engine, no types
import * as ns from 'shacl-engine/lib/namespaces.js';
// @ts-expect-error: internal module of shacl-engine, no types
import parsePath from 'shacl-engine/lib/parsePath.js';
// @ts-expect-error: internal module of shacl-engine, no types
import { bindingsToObject, stringifyPath } from 'shacl-engine/lib/sparql.js';
import type * as RDF from '@rdfjs/types';
import { engine, queryContext, vraag } from './sparql';

/* eslint-disable @typescript-eslint/no-explicit-any -- shacl-engine internals are untyped */
function stringifyPrefixes(ptr: any, prefixes: string[] = []): string[] {
  for (const imports of ptr.out([ns.owl.imports])) stringifyPrefixes(imports, prefixes);
  for (const declare of ptr.out([ns.sh.declare])) {
    prefixes.push(`PREFIX ${declare.out([ns.sh.prefix]).value}: <${declare.out([ns.sh.namespace]).value}>`);
  }
  return prefixes;
}

const termSleutel = (t: RDF.Term): string =>
  t.termType === 'Literal' ? `L${t.value}^^${t.datatype.value}@${t.language}` : `${t.termType.charAt(0)}${t.value}`;

/**
 * Rows of a SPARQL constraint per data graph content, for data graphs the caller marks with
 * `onthoudRijen` (DM-087): the result depends only on the query, the focus node and the
 * data, so after a change to one requirement the queries of all others come from here.
 */
const rijenGeheugen = new WeakMap<RDF.DatasetCore, Map<string, RDF.Bindings[]>>();
const perInhoud = new Map<string, Map<string, RDF.Bindings[]>>();
/** The content of a data graph as one key: exact terms, blank node labels included. */
function inhoudSleutel(g: RDF.DatasetCore): string {
  const regels: string[] = [];
  for (const q of g) regels.push(`${termSleutel(q.subject)} ${q.predicate.value} ${termSleutel(q.object)} ${termSleutel(q.graph)}`);
  return regels.sort().join('\n');
}
/**
 * Keep the rows of SPARQL constraints on `data` while `valideer` runs on it; the data must
 * not change in between. Returns the function that stops keeping them.
 */
export function onthoudRijen(data: RDF.DatasetCore): () => void {
  const k = inhoudSleutel(data);
  let rijen = perInhoud.get(k);
  if (!rijen) {
    // Bounded: data graphs change as the user edits test data.
    if (perInhoud.size >= 2000) perInhoud.clear();
    rijen = new Map();
    perInhoud.set(k, rijen);
  }
  rijenGeheugen.set(data, rijen);
  return () => rijenGeheugen.delete(data);
}

function compileSparql(shape: any) {
  const select: string = shape.sparql.out([ns.sh.select]).value;
  const prefixes = stringifyPrefixes(shape.sparql.out([ns.sh.prefixes]));
  const message = shape.sparql.out([ns.sh.message]).terms;
  const query = [...prefixes, select].filter(Boolean).join('\n').split('$PATH').join(stringifyPath(shape.path));
  const source = shape.sparql.terms;

  return {
    generic: async (context: any) => {
      const store = context.focusNode.dataset as RDF.DatasetCore;
      const focus = context.focusNode.term as RDF.Term;
      const eerder = rijenGeheugen.get(store);
      const sleutel = eerder ? `${termSleutel(focus)}\n${query}` : '';
      let rows = eerder?.get(sleutel);
      if (!rows) {
        const stream = await engine.queryBindings(vraag(query) as never, queryContext(store, { this: focus }) as never);
        rows = await stream.toArray();
        eerder?.set(sleutel, rows);
      }
      for (const row of rows) {
        const args = bindingsToObject(row);
        const path = row.has('path') && parsePath(context.focusNode.node([row.get('path')]));
        const value = context.focusNode.node([row.get('value') || context.focusNode.term]);
        context.violation(ns.sh.SPARQLConstraintComponent, { args, message, path, source, value });
      }
      if (rows.length === 0) context.debug(ns.sh.SPARQLConstraintComponent, { source });
    },
  };
}

export const mathSparqlValidations = new Map<RDF.Term, unknown>([[ns.sh.sparql, compileSparql]]);
