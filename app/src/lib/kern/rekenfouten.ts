// Calculation errors in Comunica as in rdflib (tools/conformiteit.py), so that an
// expression that is not computable is a SPARQL error in both engines (Vocabulaire
// 3.1): COALESCE then gives the fallback, FILTER drops the row, BIND leaves the
// variable unbound. Two places differ from SPARQL in Comunica out of the box.
//
// 1. An error thrown by an extension function (our math: functions) is wrapped in
// ExtensionFunctionError, which is not an ExpressionError, so it aborts the whole
// query instead of being a SPARQL error. rdflib treats it as a SPARQL error. We
// make ExtensionFunctionError a subclass of ExpressionError.
//
// 2. Division by zero with xsd:float or xsd:double is an error, as with integers and
// decimals. SPARQL (XPath op:numeric-divide) gives INF or NaN there, and Comunica
// follows that; rdflib, and so tools/conformiteit.py, gives an error. Vocabulaire
// 3.1 asks for an error: the condition is not computable and the requirement
// reports it; a rule computes no value.
//
// Comunica has no option to replace a built-in operator. It does look up the
// implementation of an operator per pair of argument datatypes in a cache that
// the query context may supply (functionArgumentsCache). We pre-fill that cache
// for "/" on every pair in which a float or a double takes part. Pairs of
// integers and decimals keep Comunica's own division, which already fails on 0.
import {
  ExpressionError,
  ExtensionFunctionError,
  double,
  float,
  isNonLexicalLiteral,
} from '@comunica/utils-expression-evaluator';
import { NS, NUMERIEKE_TYPEN } from './namen';

Object.setPrototypeOf(ExtensionFunctionError.prototype, ExpressionError.prototype);

interface Getal {
  dataType: string;
  typedValue: number;
}

/** The implementation Comunica calls: (evaluator) => (args) => term. */
const deel = () => (args: Getal[]) => {
  const [links, rechts] = args as [Getal, Getal];
  if (isNonLexicalLiteral(links as never) || isNonLexicalLiteral(rechts as never)) {
    throw new ExpressionError('Geen geldig getal');
  }
  if (rechts.typedValue === 0) throw new ExpressionError('Delen door nul');
  const uitkomst = links.typedValue / rechts.typedValue;
  // Type promotion as in SPARQL: double wins over float.
  return links.dataType === NS.xsd + 'double' || rechts.dataType === NS.xsd + 'double' ? double(uitkomst) : float(uitkomst);
};

type Cache = { func?: unknown; cache?: Record<string, Cache> };

function vul(): Record<string, Cache> {
  const zwevend = [NS.xsd + 'float', NS.xsd + 'double'];
  const links: Record<string, Cache> = {};
  for (const a of NUMERIEKE_TYPEN) {
    const rechts: Record<string, Cache> = {};
    for (const b of NUMERIEKE_TYPEN) {
      if (zwevend.includes(a) || zwevend.includes(b)) rechts[b] = { func: deel };
    }
    links[a] = { cache: rechts };
  }
  return { '/': { cache: links } };
}

/**
 * Comunica's function-argument cache with our division filled in. Shared by every
 * query, like Comunica's own default cache; Comunica adds its other resolutions.
 */
export const delingCache: Record<string, Cache> = vul();
