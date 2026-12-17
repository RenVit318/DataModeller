// One shared Comunica engine with the XPath math: functions registered as
// extension functions (ADR 0001). Used for rules and for sh:sparql.
import { QueryEngine } from '@comunica/query-sparql-rdfjs-lite';
import { toAlgebra } from '@traqula/algebra-sparql-1-2';
import { Parser } from '@traqula/parser-sparql-1-2';
import { AstFactory } from '@traqula/rules-sparql-1-2';
import { DataFactory as AlgebraFabriek } from 'rdf-data-factory';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import type * as RDF from '@rdfjs/types';
import { DataFactory, Store } from 'n3';
import { delingCache } from './rekenfouten';
import { NS, isNumeriek, owl, sh } from './namen';

const { namedNode, literal, variable } = DataFactory;

type ExtFn = (args: RDF.Term[]) => Promise<RDF.Term>;

const dbl = (n: number): RDF.Literal => literal(String(n), namedNode(NS.xsd + 'double'));
const num = (t: RDF.Term | undefined): number => {
  if (t?.termType !== 'Literal' || !isNumeriek(t)) throw new Error(`math: geen getal: ${t?.value}`);
  const tekst = t.value.trim();
  const n = Number(tekst.replace(/^(-|\+)?INF$/, '$1Infinity'));
  if (Number.isNaN(n) && tekst !== 'NaN') throw new Error(`math: geen getal: ${t.value}`);
  return n;
};
/**
 * A result that is not a finite number is an error, not NaN or INF: outside its
 * domain (sqrt or ln of a negative number, log(0)) a function is not computable
 * (Vocabulaire 3.1), as in tools/conformiteit.py. Comunica turns the error into an
 * expression error, so COALESCE and BIND handle it as SPARQL prescribes.
 */
const eindig = (n: number): RDF.Literal => {
  if (!Number.isFinite(n)) throw new Error('math: niet uit te rekenen');
  return dbl(n);
};
const f1 = (fn: (x: number) => number): ExtFn => async (a) => eindig(fn(num(a[0])));
const f2 = (fn: (x: number, y: number) => number): ExtFn => async (a) => eindig(fn(num(a[0]), num(a[1])));

/** The XPath math: functions (https://www.w3.org/2005/xpath-functions/math#). */
export const mathFuncties: Record<string, ExtFn> = {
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

/** Comunica's cache of overload resolutions (KeysInitQuery.functionArgumentsCache). */
const FUNCTIE_CACHE = '@comunica/actor-init-query:functionArgumentsCache';

/** Creating an engine is expensive, so the core shares one. */
export const engine = new QueryEngine();

/**
 * A query parsed once (DM-087). The same sh:sparql and rule queries run for every focus
 * node and test case, and Comunica parsed the text each time: about a third of a small
 * query. Parsed as Comunica's own parse actor does (same parser, options and term factory),
 * but without its default prefixes: a query that needs one of those, or does not parse,
 * stays text, so Comunica handles it exactly as before.
 */
type Vraag = string | ReturnType<typeof toAlgebra>;
const ontleder = new Parser();
const fabriek = new AlgebraFabriek();
const ontleed = new Map<string, Vraag>();
export function vraag(query: string): Vraag {
  let v = ontleed.get(query);
  if (v === undefined) {
    try {
      v = toAlgebra(ontleder.parse(query, { astFactory: new AstFactory() }) as never, { quads: true, blankToVariable: true, dataFactory: fabriek } as never);
    } catch {
      v = query;
    }
    // Queries change while a user edits; keep the memory bounded.
    if (ontleed.size >= 10_000) ontleed.clear();
    ontleed.set(query, v);
  }
  return v;
}

export function queryContext(store: RDF.DatasetCore, initieel?: Record<string, RDF.Term>): Record<string, unknown> {
  const ctx: Record<string, unknown> = {
    sources: [store],
    extensionFunctions: mathFuncties,
    [FUNCTIE_CACHE]: delingCache,
  };
  if (initieel) {
    const bf = new BindingsFactory(DataFactory as never);
    ctx.initialBindings = bf.bindings(Object.entries(initieel).map(([k, v]) => [variable(k), v]));
  }
  return ctx;
}

/** PREFIX lines for the sh:declare nodes reachable via sh:prefixes and owl:imports. */
export function prefixen(shapes: Store, prefixesNode: RDF.Term | undefined): string {
  const out: string[] = [];
  const bezoek = (n: RDF.Term) => {
    for (const imp of shapes.getObjects(n, owl('imports'), null)) bezoek(imp);
    for (const d of shapes.getObjects(n, sh('declare'), null)) {
      const p = shapes.getObjects(d, sh('prefix'), null)[0];
      const ns = shapes.getObjects(d, sh('namespace'), null)[0];
      if (p && ns) out.push(`PREFIX ${p.value}: <${ns.value}>`);
    }
  };
  if (prefixesNode) bezoek(prefixesNode);
  return out.join('\n');
}

/** Evaluate a SELECT with variable ?x on an empty store; returns the first ?x. */
export async function selecteerEen(query: string): Promise<RDF.Term | undefined> {
  const rijen = await (await engine.queryBindings(query, queryContext(new Store()) as never)).toArray();
  return rijen[0]?.get('x') ?? undefined;
}
