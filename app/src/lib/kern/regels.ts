// Execution of derivation rules (sh:SPARQLRule, SHACL-AF 8.3) in own code,
// since shacl-engine does not run SHACL rules (PSA 6, B29).
import type * as RDF from '@rdfjs/types';
import { DataFactory, Store } from 'n3';
import { rdf, sh } from './namen';
import { engine, prefixen, queryContext, vraag } from './sparql';
import type { Validator } from 'shacl-engine';
import { maakValidator } from './valideren';

export interface RegelLog {
  regel: string;
  focus: string;
  uitgevoerd: boolean;
  toegevoegd: number;
}

function doelknopen(data: Store, shapes: Store, shape: RDF.Term): RDF.Term[] {
  const out = new Map<string, RDF.Term>();
  for (const c of shapes.getObjects(shape, sh('targetClass'), null)) {
    for (const s of data.getSubjects(rdf('type'), c, null)) out.set(s.termType + s.value, s);
  }
  for (const n of shapes.getObjects(shape, sh('targetNode'), null)) out.set(n.termType + n.value, n);
  return [...out.values()];
}

/**
 * Run all active sh:SPARQLRule rules on the data graph, in sh:order. A rule
 * runs for a target node of its shape only if that node conforms to every
 * sh:condition shape; the sh:construct is evaluated with $this pre-bound.
 * New triples are added after all target nodes of a rule, before the next
 * rule. One pass, no fixed-point iteration (as pySHACL by default).
 */
export async function voerRegelsUit(data: Store, shapes: Store, validator?: Validator): Promise<RegelLog[]> {
  const regels: { regel: RDF.Term; shape: RDF.Term; volgorde: number }[] = [];
  for (const q of shapes.match(null, sh('rule'), null)) {
    if (!shapes.has(DataFactory.quad(q.object as RDF.Quad_Subject, rdf('type'), sh('SPARQLRule')))) {
      throw new Error(`Alleen sh:SPARQLRule wordt ondersteund: ${q.object.value}`);
    }
    if (shapes.getObjects(q.object, sh('deactivated'), null).some((t) => t.value === 'true')) continue;
    const volgorde = Number(shapes.getObjects(q.object, sh('order'), null)[0]?.value ?? 0);
    regels.push({ regel: q.object, shape: q.subject, volgorde });
  }
  regels.sort((a, b) => a.volgorde - b.volgorde);

  const log: RegelLog[] = [];
  validator ??= maakValidator(shapes);
  for (const { regel, shape } of regels) {
    const condities = shapes.getObjects(regel, sh('condition'), null);
    const construct = shapes.getObjects(regel, sh('construct'), null)[0]?.value;
    if (!construct) throw new Error(`Regel zonder sh:construct: ${regel.value}`);
    const query = prefixen(shapes, shapes.getObjects(regel, sh('prefixes'), null)[0]) + '\n' + construct;
    const nieuw: RDF.Quad[] = [];
    for (const focus of doelknopen(data, shapes, shape)) {
      let voldaan = true;
      for (const c of condities) {
        const rapport = await validator.validate({ dataset: data, terms: [focus] }, [{ terms: [c] }] as never);
        if (!rapport.conforms) {
          voldaan = false;
          break;
        }
      }
      let toegevoegd = 0;
      if (voldaan) {
        const quads = await (await engine.queryQuads(vraag(query) as never, queryContext(data, { this: focus }) as never)).toArray();
        nieuw.push(...quads);
        toegevoegd = quads.length;
      }
      log.push({ regel: regel.value, focus: focus.value, uitgevoerd: voldaan, toegevoegd });
    }
    for (const q of nieuw) data.addQuad(q.subject, q.predicate, q.object);
  }
  return log;
}
