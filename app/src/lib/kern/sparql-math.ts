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
import { engine, queryContext } from './sparql';

/* eslint-disable @typescript-eslint/no-explicit-any -- shacl-engine internals are untyped */
function stringifyPrefixes(ptr: any, prefixes: string[] = []): string[] {
  for (const imports of ptr.out([ns.owl.imports])) stringifyPrefixes(imports, prefixes);
  for (const declare of ptr.out([ns.sh.declare])) {
    prefixes.push(`PREFIX ${declare.out([ns.sh.prefix]).value}: <${declare.out([ns.sh.namespace]).value}>`);
  }
  return prefixes;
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
      const stream = await engine.queryBindings(query, queryContext(store, { this: context.focusNode.term }) as never);
      const rows = await stream.toArray();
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
