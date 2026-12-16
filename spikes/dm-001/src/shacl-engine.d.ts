// Minimal type declarations for shacl-engine 1.x (the package ships no types).
declare module 'shacl-engine' {
  import type * as RDF from '@rdfjs/types';

  export interface ValidatorOptions {
    factory: unknown;
    validations?: Map<RDF.Term, unknown>;
    targetResolvers?: Map<RDF.Term, unknown>;
    debug?: boolean;
    details?: boolean;
  }

  export interface Report {
    conforms: boolean;
    dataset: RDF.DatasetCore;
    term: RDF.Term;
  }

  export class Validator {
    constructor(shapes: RDF.DatasetCore, options: ValidatorOptions);
    validate(
      data: { dataset: RDF.DatasetCore; terms?: Iterable<RDF.Term> },
      shapes?: { terms?: Iterable<RDF.Term> },
    ): Promise<Report>;
  }
}

declare module 'shacl-engine/sparql.js' {
  import type * as RDF from '@rdfjs/types';
  export const validations: Map<RDF.Term, unknown>;
  export const targetResolvers: Map<RDF.Term, unknown>;
}
