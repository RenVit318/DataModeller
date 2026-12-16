// SPARQL templates of the app configuration (app/configuratie/sjablonen.ttl, ADR 0004):
// reading them and filling them in with Mustache, without escaping (ADR 0004, 3).
import Mustache from 'mustache';
import { DataFactory, Parser, Store } from 'n3';
import sjablonenTekst from '../../../configuratie/sjablonen.ttl?raw';

const SJABLOON = 'https://w3id.org/datamodeller/sjabloon#';
const RDF_VALUE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#value';

export type SjabloonNaam = 'consistentiecontrole' | 'referentiecontrole' | 'afleidingsregel';

/** Template name -> template text (rdf:value), exactly as in the configuration. */
export function leesSjablonen(tekst: string = sjablonenTekst): Map<string, string> {
  const store = new Store(new Parser().parse(tekst));
  const uit = new Map<string, string>();
  for (const q of store.getQuads(null, DataFactory.namedNode(RDF_VALUE), null, null)) {
    if (q.subject.value.startsWith(SJABLOON)) uit.set(q.subject.value.slice(SJABLOON.length), q.object.value);
  }
  return uit;
}

export type SjabloonWaarde = string | boolean | Record<string, string | boolean>[];

/** Fill in a template: Mustache, no escaping, no partials. */
export function vulSjabloon(sjabloon: string, waarden: Record<string, SjabloonWaarde>): string {
  return Mustache.render(sjabloon, waarden, {}, { escape: (x: string) => x });
}

/** One attribute in a template list: the IRI as prefixed name and the variable name. */
export interface SjabloonAttribuut {
  iri: string;
  variabele: string;
}

/** sh:select of a consistency check (Vocabulaire 3.1). `gebruikt` excludes the tested attribute. */
export function consistentieSelect(
  sjablonen: Map<string, string>,
  w: { gebruikt: SjabloonAttribuut[]; voorwaarde: string; getoetst: string | false },
): string {
  return vulSjabloon(vereist(sjablonen, 'consistentiecontrole'), {
    gebruikt: w.gebruikt.map((a) => ({ ...a })),
    voorwaarde: w.voorwaarde,
    getoetst: w.getoetst,
  });
}

/** sh:select of a reference check (Vocabulaire 3.1); `opgevraagd` is a prefixed name. */
export function referentieSelect(sjablonen: Map<string, string>, opgevraagd: string): string {
  return vulSjabloon(vereist(sjablonen, 'referentiecontrole'), { opgevraagd });
}

/** sh:construct of a derivation rule (Vocabulaire 3.2), with `cast` around the formula (ADR 0012), e.g. xsd:decimal. */
export function regelConstruct(
  sjablonen: Map<string, string>,
  w: { berekend: SjabloonAttribuut; gelezen: SjabloonAttribuut[]; formule: string; cast: string },
): string {
  return vulSjabloon(vereist(sjablonen, 'afleidingsregel'), {
    berekend_iri: w.berekend.iri,
    berekend_variabele: w.berekend.variabele,
    gelezen: w.gelezen.map((a, i) => ({ ...a, eerste: i === 0, laatste: i === w.gelezen.length - 1 })),
    formule: w.formule,
    cast: w.cast,
  });
}

function vereist(sjablonen: Map<string, string>, naam: SjabloonNaam): string {
  const s = sjablonen.get(naam);
  if (s === undefined) throw new Error(`Sjabloon ${naam} ontbreekt in de configuratie.`);
  return s;
}
