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
