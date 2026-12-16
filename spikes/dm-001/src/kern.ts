// DM-001 technical spike: run the Diertransport reference example with
// N3.js (store), Comunica (SPARQL, with math: extension functions) and
// shacl-engine (SHACL Core + SPARQL-based constraints). SHACL-AF rules
// (sh:SPARQLRule with sh:condition and sh:order) are executed by own code,
// as PSA 6 prescribes. Runs unchanged in Node and in the browser: all input
// files are passed in as strings, so there is no file or network access.

import { QueryEngine } from '@comunica/query-sparql-rdfjs-lite';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { DataFactory, Parser, Store } from 'n3';
import type * as RDF from '@rdfjs/types';
import { Validator } from 'shacl-engine';
import { validations as stockSparqlValidations } from 'shacl-engine/sparql.js';
import { mathSparqlValidations } from './sparql-math.js';

const { namedNode, literal, variable } = DataFactory;

export const NS = {
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  owl: 'http://www.w3.org/2002/07/owl#',
  sh: 'http://www.w3.org/ns/shacl#',
  mf: 'http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#',
  sht: 'http://www.w3.org/ns/shacl-test#',
  math: 'http://www.w3.org/2005/xpath-functions/math#',
} as const;

const rdf = (l: string) => namedNode(NS.rdf + l);
const sh = (l: string) => namedNode(NS.sh + l);
const owl = (l: string) => namedNode(NS.owl + l);
const mf = (l: string) => namedNode(NS.mf + l);
const sht = (l: string) => namedNode(NS.sht + l);

/** Relative path (e.g. "diertransport/tests/manifest.ttl") -> Turtle text. */
export type Files = Record<string, string>;

const BASE = 'file:///';
export const pathToIri = (path: string): string => BASE + path;

function iriToPath(iri: string): string {
  if (!iri.startsWith(BASE)) throw new Error(`Onbekende bron: ${iri}`);
  // Normalise "a/b/../c" segments produced by relative IRIs.
  const out: string[] = [];
  for (const seg of iri.slice(BASE.length).split('/')) {
    if (seg === '..') out.pop();
    else if (seg !== '.') out.push(seg);
  }
  return out.join('/');
}

/** RDF/JS factory for shacl-engine: N3's DataFactory plus dataset(). */
export const factory = {
  ...DataFactory,
  dataset: (quads?: RDF.Quad[]) => new Store(quads),
};

// ---------------------------------------------------------------- loading

/** Parse a Turtle file and follow owl:imports (relative files only). */
export function load(files: Files, path: string, seen = new Set<string>(), into = new Store()): Store {
  if (seen.has(path)) return into;
  seen.add(path);
  const text = files[path];
  if (text === undefined) throw new Error(`Bestand ontbreekt: ${path}`);
  const quads = new Parser({ baseIRI: pathToIri(path) }).parse(text);
  // Load into the default graph, as rdflib does.
  for (const q of quads) into.addQuad(q.subject, q.predicate, q.object);
  for (const q of quads) {
    if (q.predicate.equals(owl('imports'))) load(files, iriToPath(q.object.value), seen, into);
  }
  return into;
}

// ---------------------------------------------------------- math: funcs

type ExtFn = (args: RDF.Term[]) => Promise<RDF.Term>;

const dbl = (n: number): RDF.Literal => literal(String(n), namedNode(NS.xsd + 'double'));
const num = (t: RDF.Term | undefined): number => {
  if (!t || t.termType !== 'Literal') throw new Error('math: verwacht een getal');
  const n = Number(t.value);
  if (Number.isNaN(n) && t.value !== 'NaN') throw new Error(`math: geen getal: ${t.value}`);
  return n;
};
const f1 = (fn: (x: number) => number): ExtFn => async (a) => dbl(fn(num(a[0])));
const f2 = (fn: (x: number, y: number) => number): ExtFn => async (a) => dbl(fn(num(a[0]), num(a[1])));

/** The XPath math: functions, registered as Comunica extension functions. */
export const mathFunctions: Record<string, ExtFn> = {
  [NS.math + 'pi']: async () => dbl(Math.PI),
  [NS.math + 'pow']: f2(Math.pow),
  [NS.math + 'sqrt']: f1(Math.sqrt),
  [NS.math + 'exp']: f1(Math.exp),
  [NS.math + 'exp10']: f1((x) => 10 ** x),
  [NS.math + 'log']: f1(Math.log),
  [NS.math + 'log10']: f1(Math.log10),
  [NS.math + 'sin']: f1(Math.sin),
  [NS.math + 'cos']: f1(Math.cos),
  [NS.math + 'tan']: f1(Math.tan),
  [NS.math + 'asin']: f1(Math.asin),
  [NS.math + 'acos']: f1(Math.acos),
  [NS.math + 'atan']: f1(Math.atan),
  [NS.math + 'atan2']: f2(Math.atan2),
};

/** One shared Comunica engine (creating one is expensive). */
export const engine = new QueryEngine();

export function queryContext(store: RDF.DatasetCore, initial?: Record<string, RDF.Term>) {
  const ctx: Record<string, unknown> = { sources: [store], extensionFunctions: mathFunctions };
  if (initial) {
    const bf = new BindingsFactory(DataFactory as never);
    ctx.initialBindings = bf.bindings(Object.entries(initial).map(([k, v]) => [variable(k), v]));
  }
  return ctx;
}

/** sh:declare prefixes reachable through sh:prefixes (incl. owl:imports). */
export function prefixDecls(shapes: Store, prefixesNode: RDF.Term | undefined): string {
  const out: string[] = [];
  const visit = (n: RDF.Term) => {
    for (const imp of shapes.getObjects(n, owl('imports'), null)) visit(imp);
    for (const d of shapes.getObjects(n, sh('declare'), null)) {
      const p = shapes.getObjects(d, sh('prefix'), null)[0];
      const ns = shapes.getObjects(d, sh('namespace'), null)[0];
      if (p && ns) out.push(`PREFIX ${p.value}: <${ns.value}>`);
    }
  };
  if (prefixesNode) visit(prefixesNode);
  return out.join('\n');
}

// ---------------------------------------------------------------- rules

export type SparqlMode = 'stock' | 'math';

function newValidator(shapes: Store, mode: SparqlMode): Validator {
  return new Validator(shapes, {
    factory,
    validations: mode === 'stock' ? stockSparqlValidations : mathSparqlValidations,
  });
}

function targetsOf(data: Store, shapes: Store, shape: RDF.Term): RDF.Term[] {
  const out = new Map<string, RDF.Term>();
  for (const c of shapes.getObjects(shape, sh('targetClass'), null)) {
    for (const s of data.getSubjects(rdf('type'), c, null)) out.set(s.value + s.termType, s);
  }
  for (const n of shapes.getObjects(shape, sh('targetNode'), null)) out.set(n.value + n.termType, n);
  return [...out.values()];
}

export interface RuleLog { rule: string; focus: string; ran: boolean; added: number }

/**
 * Execute sh:SPARQLRule rules (SHACL-AF 8.3) on the data graph, in sh:order.
 * For each target node of the shape that has the rule, the rule runs only if
 * the node conforms to every sh:condition shape; then the sh:construct is
 * evaluated with $this pre-bound and the result is added to the data graph.
 */
export async function runRules(data: Store, shapes: Store, mode: SparqlMode): Promise<RuleLog[]> {
  const rules: { rule: RDF.Term; shape: RDF.Term; order: number }[] = [];
  for (const q of shapes.match(null, sh('rule'), null)) {
    if (!shapes.has(DataFactory.quad(q.object as RDF.Quad_Subject, rdf('type'), sh('SPARQLRule')))) {
      throw new Error(`Alleen sh:SPARQLRule wordt ondersteund: ${q.object.value}`);
    }
    if (shapes.getObjects(q.object, sh('deactivated'), null).some((t) => t.value === 'true')) continue;
    const order = Number(shapes.getObjects(q.object, sh('order'), null)[0]?.value ?? 0);
    rules.push({ rule: q.object, shape: q.subject, order });
  }
  rules.sort((a, b) => a.order - b.order);

  const log: RuleLog[] = [];
  const validator = newValidator(shapes, mode);
  for (const { rule, shape } of rules) {
    const conditions = shapes.getObjects(rule, sh('condition'), null);
    const construct = shapes.getObjects(rule, sh('construct'), null)[0]?.value;
    if (!construct) throw new Error(`Regel zonder sh:construct: ${rule.value}`);
    const query = prefixDecls(shapes, shapes.getObjects(rule, sh('prefixes'), null)[0]) + '\n' + construct;
    const pending: RDF.Quad[] = [];
    for (const focus of targetsOf(data, shapes, shape)) {
      let ok = true;
      for (const c of conditions) {
        const report = await validator.validate({ dataset: data, terms: [focus] }, [{ terms: [c] }] as never);
        if (!report.conforms) { ok = false; break; }
      }
      let added = 0;
      if (ok) {
        const quads = await (await engine.queryQuads(query, queryContext(data, { this: focus }) as never)).toArray();
        pending.push(...quads);
        added = quads.length;
      }
      log.push({ rule: rule.value, focus: focus.value, ran: ok, added });
    }
    // Add after evaluating all focus nodes of this rule, before the next rule.
    for (const q of pending) data.addQuad(q.subject, q.predicate, q.object);
  }
  return log;
}

// ------------------------------------------------------------ validation

export async function validate(data: Store, shapes: Store, mode: SparqlMode): Promise<Store> {
  const report = await newValidator(shapes, mode).validate({ dataset: data });
  return report.dataset as Store;
}

// ------------------------------------------------------------ comparison

const KEYS = ['focusNode', 'resultPath', 'resultSeverity', 'sourceShape', 'sourceConstraintComponent', 'value'];

/** Compare literals by value (0 and "0"^^xsd:integer, 20000.0 and 20000.00). */
function norm(t: RDF.Term | undefined): string {
  if (!t) return '-';
  if (t.termType !== 'Literal') return `<${t.value}>`;
  const dt = t.datatype.value.slice(NS.xsd.length);
  if (t.datatype.value.startsWith(NS.xsd) && /^(integer|decimal|double|float|int|long|short|byte|nonNegativeInteger|positiveInteger|nonPositiveInteger|negativeInteger|unsigned\w+)$/.test(dt)) {
    return `num:${Number(t.value)}`;
  }
  if (dt === 'boolean') return `bool:${t.value === 'true' || t.value === '1'}`;
  return `lit:${JSON.stringify(t.value)}@${t.language}^^${t.datatype.value}`;
}

function resultKeys(g: Store, root: RDF.Term): string[] {
  return g.getObjects(root, sh('result'), null)
    .map((r) => KEYS.map((k) => norm(g.getObjects(r, sh(k), null)[0])).join(' | '))
    .sort();
}

function conformsOf(g: Store, root: RDF.Term): boolean {
  return g.getObjects(root, sh('conforms'), null)[0]?.value === 'true';
}

// ------------------------------------------------------------ test runner

export interface CaseResult {
  name: string;
  ok: boolean;
  expected: { conforms: boolean; results: string[] };
  actual: { conforms: boolean; results: string[] } | null;
  error?: string;
  rules: RuleLog[];
}

function listItems(g: Store, head: RDF.Term): RDF.Term[] {
  const out: RDF.Term[] = [];
  let n = head;
  while (n.value !== NS.rdf + 'nil') {
    out.push(g.getObjects(n, rdf('first'), null)[0]!);
    n = g.getObjects(n, rdf('rest'), null)[0]!;
  }
  return out;
}

/** Run all test cases of a W3C SHACL test-suite style manifest. */
export async function runManifest(files: Files, manifestPath: string, mode: SparqlMode = 'stock'): Promise<CaseResult[]> {
  const m = load(files, manifestPath);
  const root = m.getSubjects(rdf('type'), mf('Manifest'), null)[0]!;
  const out: CaseResult[] = [];
  for (const test of listItems(m, m.getObjects(root, mf('entries'), null)[0]!)) {
    const action = m.getObjects(test, mf('action'), null)[0]!;
    const data = load(files, iriToPath(m.getObjects(action, sht('dataGraph'), null)[0]!.value));
    const shapes = load(files, iriToPath(m.getObjects(action, sht('shapesGraph'), null)[0]!.value));
    const expectedNode = m.getObjects(test, mf('result'), null)[0]!;

    const name = test.value.split('#').pop()!;
    const expected = { conforms: conformsOf(m, expectedNode), results: resultKeys(m, expectedNode) };
    try {
      const rules = await runRules(data, shapes, mode);
      const report = await validate(data, shapes, mode);
      const rroot = report.getSubjects(rdf('type'), sh('ValidationReport'), null)[0]!;
      const actual = { conforms: conformsOf(report, rroot), results: resultKeys(report, rroot) };
      const ok = expected.conforms === actual.conforms && JSON.stringify(expected.results) === JSON.stringify(actual.results);
      out.push({ name, ok, expected, actual, rules });
    } catch (e) {
      out.push({ name, ok: false, expected, actual: null, error: String(e).split('\n')[0], rules: [] });
    }
  }
  return out;
}

/** Evaluate a single SELECT with the math: functions; used by the math check. */
export async function selectOne(query: string): Promise<RDF.Term | undefined> {
  const bindings = await (await engine.queryBindings(query, queryContext(new Store()) as never)).toArray();
  return bindings[0]?.get('x') ?? undefined;
}
