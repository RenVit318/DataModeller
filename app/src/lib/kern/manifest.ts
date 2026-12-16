// Runs the test cases of a manifest in the W3C SHACL test-suite format and
// compares each report with the expected one, as tools/conformiteit.py does.
// Starting point for the test runner of DM-008 ("niet vastgesteld" via
// dct:requires is not part of this yet).
import type * as RDF from '@rdfjs/types';
import type { Store } from 'n3';
import { type Bestanden, iriNaarPad, laad } from './laden';
import { NS, mf, rdf, sh, sht } from './namen';
import { type RegelLog, voerRegelsUit } from './regels';
import { valideer } from './valideren';

const SLEUTELS = ['focusNode', 'resultPath', 'resultSeverity', 'sourceShape', 'sourceConstraintComponent', 'value'];
const NUMERIEK = /^(integer|decimal|double|float|int|long|short|byte|nonNegativeInteger|positiveInteger|nonPositiveInteger|negativeInteger|unsigned\w+)$/;

/** Compare literals by value (0 and "0"^^xsd:integer, 20000.0 and 20000.00). */
function normaliseer(t: RDF.Term | undefined): string {
  if (!t) return '-';
  if (t.termType !== 'Literal') return `<${t.value}>`;
  const xsd = t.datatype.value.startsWith(NS.xsd) ? t.datatype.value.slice(NS.xsd.length) : '';
  if (NUMERIEK.test(xsd)) return `num:${Number(t.value)}`;
  if (xsd === 'boolean') return `bool:${t.value === 'true' || t.value === '1'}`;
  return `lit:${JSON.stringify(t.value)}@${t.language}^^${t.datatype.value}`;
}

/** One sorted line per sh:result, with the fields the comparison uses. */
export function resultaatSleutels(g: Store, wortel: RDF.Term): string[] {
  return g
    .getObjects(wortel, sh('result'), null)
    .map((r) => SLEUTELS.map((k) => normaliseer(g.getObjects(r, sh(k), null)[0])).join(' | '))
    .sort();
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
  resultaten: string[];
}

export interface TestgevalUitkomst {
  naam: string;
  geslaagd: boolean;
  verwacht: Uitkomst;
  gekregen: Uitkomst | null;
  fout?: string;
  regels: RegelLog[];
}

/** Run every test case in the manifest at `manifestPad` (a key of `bestanden`). */
export async function draaiManifest(bestanden: Bestanden, manifestPad: string): Promise<TestgevalUitkomst[]> {
  const m = laad(bestanden, manifestPad);
  const wortel = m.getSubjects(rdf('type'), mf('Manifest'), null)[0];
  if (!wortel) throw new Error(`Geen mf:Manifest in ${manifestPad}`);
  const out: TestgevalUitkomst[] = [];
  for (const test of lijst(m, eersteObject(m, wortel, mf('entries')))) {
    const naam = test.value.split('#').pop() ?? test.value;
    const verwachtKnoop = eersteObject(m, test, mf('result'));
    const verwacht = { conforms: voldoet(m, verwachtKnoop), resultaten: resultaatSleutels(m, verwachtKnoop) };
    try {
      const actie = eersteObject(m, test, mf('action'));
      const data = laad(bestanden, iriNaarPad(eersteObject(m, actie, sht('dataGraph')).value));
      const shapes = laad(bestanden, iriNaarPad(eersteObject(m, actie, sht('shapesGraph')).value));
      const regels = await voerRegelsUit(data, shapes);
      const rapport = await valideer(data, shapes);
      const rWortel = rapport.getSubjects(rdf('type'), sh('ValidationReport'), null)[0];
      if (!rWortel) throw new Error('Geen sh:ValidationReport');
      const gekregen = { conforms: voldoet(rapport, rWortel), resultaten: resultaatSleutels(rapport, rWortel) };
      const geslaagd =
        verwacht.conforms === gekregen.conforms && JSON.stringify(verwacht.resultaten) === JSON.stringify(gekregen.resultaten);
      out.push({ naam, geslaagd, verwacht, gekregen, regels });
    } catch (e) {
      out.push({ naam, geslaagd: false, verwacht, gekregen: null, fout: String(e).split('\n')[0], regels: [] });
    }
  }
  return out;
}
