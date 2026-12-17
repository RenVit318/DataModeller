// Runs the test cases of a manifest in the W3C SHACL test-suite format and
// compares each report with the expected one, as tools/conformiteit.py does.
// The test runner of DM-008: besides the comparison it derives "niet vastgesteld"
// from the report and dct:requires (PSA 4.7), and keeps the results themselves so
// the services can describe a difference in plain Dutch.
import type * as RDF from '@rdfjs/types';
import type { Store } from 'n3';
import { type Bestanden, iriNaarPad, laad } from './laden';
import { DataFactory } from 'n3';
import { NS, getalSleutel, isNumeriek, mf, rdf, sh, sht } from './namen';
import { leidNietVastgesteldAf, type NietVastgesteld } from './nietvastgesteld';
import { type RegelLog, voerRegelsUit } from './regels';
import { onthoudRijen } from './sparql-math';
import { maakValidator, valideer } from './valideren';
import type { Validator } from 'shacl-engine';

const SLEUTELS = ['focusNode', 'resultPath', 'resultSeverity', 'sourceShape', 'sourceConstraintComponent', 'value'];
/**
 * Key of one field of a result, as termsleutel in tools/conformiteit.py: literals by
 * value (0, "0"^^xsd:integer and 0.0E0 are equal; exact, without JS numbers), every
 * blank node equal to every other (labels mean nothing across graphs).
 */
function normaliseer(t: RDF.Term | undefined | null): string {
  if (!t) return '-';
  if (t.termType === 'BlankNode') return '_:';
  if (t.termType !== 'Literal') return `<${t.value}>`;
  if (isNumeriek(t)) {
    const sleutel = getalSleutel(t.value);
    if (sleutel !== null) return `num:${sleutel}`;
  }
  if (t.datatype.value === NS.xsd + 'boolean') return `bool:${t.value === 'true' || t.value === '1'}`;
  return `lit:${JSON.stringify(t.value)}@${t.language}^^${t.datatype.value}`;
}

/** One sh:result, with the fields the comparison uses (PSA 4.6). */
export interface Resultaat {
  /** The fields joined, with literals by value: equal keys mean equal results. */
  sleutel: string;
  knoop: string;
  attribuut: string | null;
  oordeel: string | null;
  eis: string | null;
  component: string | null;
  waarde: RDF.Term | null;
}

/** The results of a report, sorted by key. */
export function resultaten(g: Store, wortel: RDF.Term): Resultaat[] {
  const veld = (r: RDF.Term, k: string) => g.getObjects(r, sh(k), null)[0] ?? null;
  return g
    .getObjects(wortel, sh('result'), null)
    .map((r) => ({
      sleutel: SLEUTELS.map((k) => normaliseer(veld(r, k))).join(' | '),
      knoop: veld(r, 'focusNode')?.value ?? '',
      attribuut: veld(r, 'resultPath')?.value ?? null,
      oordeel: veld(r, 'resultSeverity')?.value ?? null,
      eis: veld(r, 'sourceShape')?.value ?? null,
      component: veld(r, 'sourceConstraintComponent')?.value ?? null,
      waarde: veld(r, 'value'),
    }))
    .sort((a, b) => (a.sleutel < b.sleutel ? -1 : a.sleutel > b.sleutel ? 1 : 0));
}

/** One sorted line per sh:result, with the fields the comparison uses. */
export function resultaatSleutels(g: Store, wortel: RDF.Term): string[] {
  return resultaten(g, wortel).map((r) => r.sleutel);
}

const voldoet = (g: Store, wortel: RDF.Term): boolean => g.getObjects(wortel, sh('conforms'), null)[0]?.value === 'true';

function eersteObject(g: Store, s: RDF.Term, p: RDF.NamedNode): RDF.Term {
  const o = g.getObjects(s, p, null)[0];
  if (!o) throw new Error(`${s.value} mist ${p.value}`);
  return o;
}

function lijst(g: Store, kop: RDF.Term): RDF.Term[] {
  const out: RDF.Term[] = [];
  let n = kop;
  while (n.value !== NS.rdf + 'nil') {
    out.push(eersteObject(g, n, rdf('first')));
    n = eersteObject(g, n, rdf('rest'));
  }
  return out;
}

export interface Uitkomst {
  conforms: boolean;
  /** Keys of the results (`Resultaat.sleutel`), sorted. */
  resultaten: string[];
  details: Resultaat[];
  /** Requirements not determined per node, derived with dct:requires (PSA 4.7). */
  nietVastgesteld: NietVastgesteld[];
}

export interface TestgevalUitkomst {
  /** IRI of the test case, resolved against the manifest's path (`padNaarIri`). */
  iri: string;
  naam: string;
  /** The requirement or rule tested (dct:subject), if given. */
  onderwerp: string | null;
  geslaagd: boolean;
  verwacht: Uitkomst;
  gekregen: Uitkomst | null;
  fout?: string;
  regels: RegelLog[];
}

/** Which test cases to run; called with the test case IRI and its dct:subject. */
export type TestKeuze = (iri: string, onderwerp: string | null) => boolean;

const dctSubject = DataFactory.namedNode('http://purl.org/dc/terms/subject');

function uitkomst(g: Store, wortel: RDF.Term, shapes: Store): Uitkomst {
  const details = resultaten(g, wortel);
  return {
    conforms: voldoet(g, wortel),
    resultaten: details.map((r) => r.sleutel),
    details,
    nietVastgesteld: leidNietVastgesteldAf(shapes, g, wortel),
  };
}

interface Geladen {
  /** Text of every file read, owl:imports included: the store holds while these are equal. */
  teksten: Map<string, string>;
  store: Store;
  validator?: Validator;
}
const geladen = new Map<string, Geladen>();
/**
 * The manifest and the shapes graphs, which a run only reads: loaded once and kept while
 * their files are unchanged, between test cases and between runs (DM-087). Data graphs get
 * the rules' triples, so those load anew for each test case.
 */
function gedeeld(bestanden: Bestanden, pad: string): Geladen {
  const eerder = geladen.get(pad);
  if (eerder && [...eerder.teksten].every(([p, t]) => bestanden[p] === t)) return eerder;
  const gezien = new Set<string>();
  const store = laad(bestanden, pad, gezien);
  const nieuw: Geladen = { teksten: new Map([...gezien].map((p) => [p, bestanden[p] ?? ''])), store };
  if (geladen.size >= 50) geladen.clear();
  geladen.set(pad, nieuw);
  return nieuw;
}

/**
 * Run the test cases in the manifest at `manifestPad` (a key of `bestanden`), all
 * of them or those `keuze` selects. Per test case: rules, then validation, then
 * the comparison of tools/conformiteit.py (sh:conforms and the result keys). A
 * test case that cannot run (missing file, invalid Turtle, a query error) gets
 * `fout` and is not passed. Only the expected report is read when the shapes
 * cannot be loaded, so `verwacht.nietVastgesteld` is then empty.
 */
export async function draaiManifest(bestanden: Bestanden, manifestPad: string, keuze?: TestKeuze): Promise<TestgevalUitkomst[]> {
  const m = gedeeld(bestanden, manifestPad).store;
  const wortel = m.getSubjects(rdf('type'), mf('Manifest'), null)[0];
  if (!wortel) throw new Error(`Geen mf:Manifest in ${manifestPad}`);
  const out: TestgevalUitkomst[] = [];
  const shapesVan = (pad: string) => {
    const g = gedeeld(bestanden, pad);
    g.validator ??= maakValidator(g.store);
    return { shapes: g.store, validator: g.validator };
  };
  for (const test of lijst(m, eersteObject(m, wortel, mf('entries')))) {
    const naam = test.value.split('#').pop() ?? test.value;
    const onderwerp = m.getObjects(test, dctSubject, null)[0]?.value ?? null;
    if (keuze && !keuze(test.value, onderwerp)) continue;
    const verwachtKnoop = eersteObject(m, test, mf('result'));
    let verwacht = uitkomst(m, verwachtKnoop, m);
    try {
      const actie = eersteObject(m, test, mf('action'));
      const { shapes, validator } = shapesVan(iriNaarPad(eersteObject(m, actie, sht('shapesGraph')).value));
      verwacht = uitkomst(m, verwachtKnoop, shapes);
      const data = laad(bestanden, iriNaarPad(eersteObject(m, actie, sht('dataGraph')).value));
      const regels = await voerRegelsUit(data, shapes, validator);
      // The data does not change during validation: keep its query rows for the next run.
      const stop = onthoudRijen(data);
      const rapport = await valideer(data, shapes, validator).finally(stop);
      const rWortel = rapport.getSubjects(rdf('type'), sh('ValidationReport'), null)[0];
      if (!rWortel) throw new Error('Geen sh:ValidationReport');
      const gekregen = uitkomst(rapport, rWortel, shapes);
      const geslaagd =
        verwacht.conforms === gekregen.conforms && JSON.stringify(verwacht.resultaten) === JSON.stringify(gekregen.resultaten);
      out.push({ iri: test.value, naam, onderwerp, geslaagd, verwacht, gekregen, regels });
    } catch (e) {
      out.push({ iri: test.value, naam, onderwerp, geslaagd: false, verwacht, gekregen: null, fout: String(e).split('\n')[0], regels: [] });
    }
  }
  return out;
}
