// Validation with shacl-engine. sh:sparql goes through our own engine with the
// math: functions instead of shacl-engine's module (ADR 0001, O2);
// sh:minLength/sh:maxLength count characters instead of UTF-16 units (DM-031).
import { Store } from 'n3';
import { Validator } from 'shacl-engine';
import { factory } from './laden';
import { lengteValidations } from './lengte';
import { mathSparqlValidations } from './sparql-math';

const validations = new Map([...mathSparqlValidations, ...lengteValidations]);

export function maakValidator(shapes: Store): Validator {
  return new Validator(shapes, { factory, validations });
}

/** Validate the data graph; returns the validation report as a store. */
export async function valideer(data: Store, shapes: Store, validator: Validator = maakValidator(shapes)): Promise<Store> {
  const rapport = await validator.validate({ dataset: data });
  return rapport.dataset as Store;
}
