// Validation with shacl-engine. sh:sparql goes through our own engine with the
// math: functions instead of shacl-engine's module (ADR 0001, O2).
import { Store } from 'n3';
import { Validator } from 'shacl-engine';
import { factory } from './laden';
import { mathSparqlValidations } from './sparql-math';

export function maakValidator(shapes: Store): Validator {
  return new Validator(shapes, { factory, validations: mathSparqlValidations });
}

/** Validate the data graph; returns the validation report as a store. */
export async function valideer(data: Store, shapes: Store): Promise<Store> {
  const rapport = await maakValidator(shapes).validate({ dataset: data });
  return rapport.dataset as Store;
}
