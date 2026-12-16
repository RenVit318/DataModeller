// sh:minLength and sh:maxLength counted in characters (Unicode code points),
// as SHACL defines them via SPARQL STRLEN. shacl-engine 1.1.6 uses
// String.length, which counts UTF-16 code units, so a character outside the
// Basic Multilingual Plane (such as an emoji) counts twice there.
// This file mirrors shacl-engine/lib/validations/string.js (MIT) and plugs
// into the public `validations` option of the Validator.

// @ts-expect-error: internal module of shacl-engine, no types
import * as ns from 'shacl-engine/lib/namespaces.js';
import type * as RDF from '@rdfjs/types';

/** Number of characters (code points) in a string, like SPARQL STRLEN. */
export function aantalTekens(tekst: string): number {
  let n = 0;
  for (const _ of tekst) n++; // eslint-disable-line @typescript-eslint/no-unused-vars
  return n;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- shacl-engine internals are untyped */
function compileLengte(soort: 'min' | 'max') {
  const pred = soort === 'min' ? ns.sh.minLength : ns.sh.maxLength;
  const component = soort === 'min' ? ns.sh.MinLengthConstraintComponent : ns.sh.MaxLengthConstraintComponent;
  return (shape: any) => {
    const grens = parseInt(shape.ptr.out([pred]).value);
    const args = soort === 'min' ? { minLength: grens } : { maxLength: grens };
    const tekst = soort === 'min' ? 'Value has less than {$minLength} characters' : 'Value has more than {$maxLength} characters';
    return {
      generic: (context: any) => {
        const waarde = context.valueOrNode;
        const n = aantalTekens(waarde.value);
        const result = waarde.term.termType !== 'BlankNode' && (soort === 'min' ? n >= grens : n <= grens);
        context.test(result, component, { args, message: [context.factory.literal(tekst)], value: waarde });
      },
    };
  };
}

export const lengteValidations = new Map<RDF.Term, unknown>([
  [ns.sh.minLength, compileLengte('min')],
  [ns.sh.maxLength, compileLengte('max')],
]);
