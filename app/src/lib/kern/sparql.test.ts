import { describe, expect, it } from 'vitest';
import { selecteerEen } from './sparql';

// Reference values computed with Python's math module (as tools/conformiteit.py).
const GEVALLEN: [string, number][] = [
  ['math:pow(2, 10)', 1024],
  ['math:pow(2, 0.5)', 1.4142135623730951],
  ['math:sqrt(5000)', 70.71067811865476],
  ['math:exp(1)', 2.718281828459045],
  ['math:exp10(3)', 1000],
  ['math:log(10)', 2.302585092994046],
  ['math:log10(5000)', 3.6989700043360187],
  ['math:sin(1)', 0.8414709848078965],
  ['math:cos(1)', 0.5403023058681398],
  ['math:tan(1)', 1.5574077246549023],
  ['math:asin(0.5)', 0.5235987755982989],
  ['math:acos(0.5)', 1.0471975511965979],
  ['math:atan(1)', 0.7853981633974483],
  ['math:atan2(1, 2)', 0.4636476090008061],
  ['math:pi()', 3.141592653589793],
];

const query = (expr: string) => `PREFIX math: <http://www.w3.org/2005/xpath-functions/math#> SELECT (${expr} AS ?x) {}`;

describe('math:-functies', () => {
  it.each(GEVALLEN)('%s is bitgelijk aan Python', async (expr, verwacht) => {
    const t = await selecteerEen(query(expr));
    expect(t?.termType).toBe('Literal');
    expect(Number(t?.value)).toBe(verwacht);
  });

  it('geeft xsd:double', async () => {
    const t = await selecteerEen(query('math:sqrt(4)'));
    expect(t?.termType === 'Literal' && t.datatype.value).toBe('http://www.w3.org/2001/XMLSchema#double');
  });

  it('een onbekende functie is een fout, geen stille uitkomst', async () => {
    await expect(selecteerEen(query('math:bestaatniet(1)'))).rejects.toThrow();
  });
});

// DM-039: an expression that is not computable is a SPARQL error, as in rdflib
// (tools/conformiteit.py). BIND then leaves ?x unbound, COALESCE takes the fallback.
const PREFIXEN = 'PREFIX math: <http://www.w3.org/2005/xpath-functions/math#> PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>';
const bind = (expr: string) => `${PREFIXEN} SELECT ?x WHERE { BIND (${expr} AS ?x) }`;
const XSD = 'http://www.w3.org/2001/XMLSchema#';

describe('rekenfouten (DM-039)', () => {
  it.each([
    'math:sqrt(-1)',
    'math:log(-1)',
    'math:log(0)',
    'math:log10(0)',
    'math:pow(-8, 0.5)',
    'math:pow(0, -1)',
    'math:exp(1000)',
    'math:sqrt("4")',
    'math:sqrt(true)',
    '1.0E0 / 0',
    '0.0E0 / 0',
    '1 / 0.0E0',
    '-1.0E0 / 0.0',
    '"1"^^xsd:float / 0',
    '"5"^^xsd:int / 0.0E0',
    '1 / 0',
    '1.0 / 0',
  ])('%s is niet uit te rekenen: geen waarde', async (expr) => {
    expect(await selecteerEen(bind(expr))).toBeUndefined();
  });

  it.each([
    ['!(math:sqrt(-1) > 10)'],
    ['math:sqrt(-1) != 5'],
    ['1.0E0 / 0 >= 0'],
    ['!(math:log10(0) > 2)'],
  ])('COALESCE(%s, false) is false', async (voorwaarde) => {
    const t = await selecteerEen(bind(`COALESCE(${voorwaarde}, false)`));
    expect(t?.value).toBe('false');
  });

  it.each([
    ['1.0E0 / 4', '0.25', 'double'],
    ['1 / 4.0E0', '0.25', 'double'],
    ['"1"^^xsd:float / 4', '0.25', 'float'],
    ['"1"^^xsd:float / 4.0E0', '0.25', 'double'],
    ['"7"^^xsd:int / 2.0E0', '3.5', 'double'],
    ['1 / 4', '0.25', 'decimal'],
    ['math:sqrt(0)', '0', 'double'],
  ])('%s blijft %s (xsd:%s)', async (expr, waarde, type) => {
    const t = await selecteerEen(bind(expr));
    expect(t?.termType === 'Literal' && [Number(t.value), t.datatype.value]).toEqual([Number(waarde), XSD + type]);
  });
});
