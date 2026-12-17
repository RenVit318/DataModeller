import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GERESERVEERD, ontleedFormule, ontleedVoorwaarde, type Ontleding } from './formule';
import { selecteerEen } from './sparql';

const sparql = (o: Ontleding): string => {
  if (!o.ok) throw new Error(`onverwachte fout: ${o.fout.melding} (positie ${o.fout.positie})`);
  return o.sparql;
};
const f = (tekst: string) => sparql(ontleedFormule(tekst));
const v = (tekst: string) => sparql(ontleedVoorwaarde(tekst));
const fout = (o: Ontleding) => {
  if (o.ok) throw new Error(`verwachtte een fout, kreeg ${o.sparql}`);
  return o.fout;
};

/** Evaluate a translated expression with Comunica (with math:), variables bound by VALUES. */
async function reken(expr: string, waarden: Record<string, string> = {}): Promise<string | undefined> {
  const namen = Object.keys(waarden);
  const values = namen.length ? `VALUES (${namen.map((n) => `?${n}`).join(' ')}) { (${namen.map((n) => waarden[n]).join(' ')}) }` : '';
  const q = `PREFIX math: <http://www.w3.org/2005/xpath-functions/math#> SELECT (${expr} AS ?x) { ${values} }`;
  return (await selecteerEen(q))?.value;
}

describe('grammatica (Vocabulaire 4.1), per regel', () => {
  it('expressie / of: or is links-associatief', () => {
    expect(v('a or b or c')).toBe('?a || ?b || ?c');
  });

  it('en: and bindt sterker dan or', () => {
    expect(v('a or b and c')).toBe('?a || ?b && ?c');
    expect(v('(a or b) and c')).toBe('(?a || ?b) && ?c');
  });

  it('niet: not geldt voor de hele vergelijking', () => {
    expect(v('not a < b')).toBe('!(?a < ?b)');
    expect(v('not a')).toBe('!?a');
    expect(v('a and not b = 1')).toBe('?a && !(?b = 1)');
  });

  it('vergelijking: hoogstens één vergelijker', () => {
    expect(v('a + 1 >= b * 2')).toBe('?a + 1 >= ?b * 2');
    expect(fout(ontleedVoorwaarde('0 < a < 10')).melding).toMatch(/and/);
  });

  it('vergelijker: alle zes', () => {
    expect(['=', '<>', '<', '<=', '>', '>='].map((o) => v(`a ${o} b`))).toEqual([
      '?a = ?b',
      '?a != ?b',
      '?a < ?b',
      '?a <= ?b',
      '?a > ?b',
      '?a >= ?b',
    ]);
  });

  it('som: + en - zijn links-associatief', () => {
    expect(f('a - b - c')).toBe('?a - ?b - ?c');
    expect(f('a - (b - c)')).toBe('?a - (?b - ?c)');
    expect(f('a + b - c')).toBe('?a + ?b - ?c');
  });

  it('term: * en / binden sterker dan + en -; × en ÷ zijn * en /', () => {
    expect(f('a + b * c')).toBe('?a + ?b * ?c');
    expect(f('(a + b) * c')).toBe('(?a + ?b) * ?c');
    expect(f('a / b / c')).toBe('?a / ?b / ?c');
    expect(f('a / (b * c)')).toBe('?a / (?b * ?c)');
    expect(f('a × b ÷ c')).toBe('?a * ?b / ?c');
  });

  it('factor: min-teken voor een term', () => {
    expect(f('-a')).toBe('-?a');
    expect(f('-a * b')).toBe('-?a * ?b');
    expect(f('a * -b')).toBe('?a * -?b');
    expect(f('a - -b')).toBe('?a - -?b');
    expect(f('-(a + b)')).toBe('-(?a + ?b)');
    expect(fout(ontleedFormule('--a')).melding).toMatch(/mintekens/);
  });

  it('macht: ^ is rechts-associatief en het min-teken geldt voor de hele macht', () => {
    expect(f('2^3^2')).toBe('math:pow(2, math:pow(3, 2))');
    expect(f('-2^2')).toBe('-math:pow(2, 2)');
    expect(f('2^-1')).toBe('math:pow(2, -1)');
    expect(f('(a + b)^2')).toBe('math:pow(?a + ?b, 2)');
  });

  it('basis: getal, constante, functie, variabele en haakjes', () => {
    expect(f('42')).toBe('42');
    expect(f('pi')).toBe('math:pi()');
    expect(f('sqrt(a)')).toBe('math:sqrt(?a)');
    expect(f('aantal_dieren')).toBe('?aantal_dieren');
    expect(f('((a))')).toBe('?a');
    expect(fout(ontleedFormule('(a + b')).melding).toMatch(/haakje sluiten/);
    expect(fout(ontleedFormule('a + b)')).melding).toMatch(/haakje sluiten zonder/);
  });

  it('functie: argumenten gescheiden door een puntkomma', () => {
    expect(f('log(x; 2)')).toBe('(math:log(?x) / math:log(2))');
    expect(f('log(8; 2,5)')).toBe('(math:log(8) / math:log(2.5))');
    expect(fout(ontleedFormule('sqrt(a; b)')).melding).toMatch(/één argument/);
    expect(fout(ontleedFormule('log(a; b; c)')).melding).toMatch(/een of twee/);
    expect(fout(ontleedFormule('sqrt a')).melding).toMatch(/haakje openen/);
    expect(fout(ontleedFormule('max(a)')).melding).toMatch(/geen bekende functie/);
  });

  it('functienaam: alle elf', () => {
    const namen = ['sqrt', 'sin', 'cos', 'tan', 'ln', 'log', 'exp', 'abs', 'round', 'floor', 'ceil'];
    expect(namen.map((n) => ontleedFormule(`${n}(1)`).ok)).toEqual(namen.map(() => true));
  });

  it('getal: decimale komma; een punt geeft een duidelijke melding', () => {
    expect(f('2,5')).toBe('2.5');
    expect(f('1000')).toBe('1000');
    expect(f('a * 0,25')).toBe('?a * 0.25');
    const punt = fout(ontleedFormule('2.5'));
    expect(punt.melding).toMatch(/komma als decimaalteken/);
    expect(punt.positie).toBe(1);
    expect(fout(ontleedFormule('2,')).melding).toMatch(/Na de komma/);
  });

  it('variabele: kleine letters, cijfers en _; gereserveerde woorden zijn geen naam', () => {
    expect(f('a1_b')).toBe('?a1_b');
    expect(fout(ontleedFormule('Aantal')).melding).toMatch(/kleine letter/);
    expect(fout(ontleedFormule('_a')).melding).toMatch(/kleine letter/);
    expect(fout(ontleedFormule('2a')).melding).toMatch(/operator/);
    for (const w of GERESERVEERD.filter((w) => !['pi', 'not'].includes(w))) {
      expect(ontleedFormule(`${w} + 1`).ok).toBe(false);
    }
    expect(ontleedVoorwaarde('not').ok).toBe(false);
    for (const w of ['value', 'this']) {
      expect(GERESERVEERD).toContain(w);
      expect(fout(ontleedFormule(`${w} * 2`)).melding).toMatch(/gereserveerd: de controle gebruikt die naam zelf/);
      expect(fout(ontleedVoorwaarde(`a < ${w}`)).melding).toMatch(/gereserveerd/);
    }
    expect(f('values + this_x')).toBe('?values + ?this_x');
    expect(GERESERVEERD).toEqual(expect.arrayContaining(['pi', 'and', 'or', 'not', 'sqrt', 'ceil']));
  });

  it('niveau: een formule is een som, een voorwaarde een expressie', () => {
    expect(fout(ontleedFormule('a < 1')).melding).toMatch(/hoort in een voorwaarde/);
    expect(fout(ontleedFormule('a and b')).melding).toMatch(/hoort in een voorwaarde/);
    expect(v('a < 1')).toBe('?a < 1');
  });

  it('fouten: lege invoer, onbekend teken, positie', () => {
    expect(fout(ontleedFormule('')).melding).toMatch(/te vroeg/);
    expect(fout(ontleedFormule('a +')).positie).toBe(3);
    const teken = fout(ontleedFormule('a % b'));
    expect(teken).toEqual({ melding: 'Het teken "%" kent de formule niet.', positie: 2 });
    expect(fout(ontleedFormule('log(8, 2)')).melding).toMatch(/puntkomma/);
  });
});

describe('vertaaltabel (Vocabulaire 4.2), per regel', () => {
  it.each([
    ['a + b', '?a + ?b'],
    ['a - b', '?a - ?b'],
    ['a * b', '?a * ?b'],
    ['a / b', '?a / ?b'],
    ['a × b', '?a * ?b'],
    ['a ÷ b', '?a / ?b'],
    ['a ^ b', 'math:pow(?a, ?b)'],
    ['sqrt(x)', 'math:sqrt(?x)'],
    ['sin(x)', 'math:sin(?x)'],
    ['cos(x)', 'math:cos(?x)'],
    ['tan(x)', 'math:tan(?x)'],
    ['ln(x)', 'math:log(?x)'],
    ['log(x)', 'math:log10(?x)'],
    ['log(x; b)', '(math:log(?x) / math:log(?b))'],
    ['exp(x)', 'math:exp(?x)'],
    ['pi', 'math:pi()'],
    ['abs(x)', 'ABS(?x)'],
    ['round(x)', 'ROUND(?x)'],
    ['floor(x)', 'FLOOR(?x)'],
    ['ceil(x)', 'CEIL(?x)'],
    ['2,5', '2.5'],
    ['variabelenaam', '?variabelenaam'],
  ])('formule %s wordt %s', (tekst, verwacht) => {
    expect(f(tekst)).toBe(verwacht);
  });

  it.each([
    ['a = b', '?a = ?b'],
    ['a <> b', '?a != ?b'],
    ['a < b', '?a < ?b'],
    ['a <= b', '?a <= ?b'],
    ['a > b', '?a > ?b'],
    ['a >= b', '?a >= ?b'],
    ['a and b', '?a && ?b'],
    ['a or b', '?a || ?b'],
    ['not a', '!?a'],
  ])('voorwaarde %s wordt %s', (tekst, verwacht) => {
    expect(v(tekst)).toBe(verwacht);
  });
});

describe('lijst van gebruikte variabelen', () => {
  it('in volgorde van eerste gebruik, zonder dubbele', () => {
    const p = ontleedVoorwaarde('b * a + log(b; c) > a or not d');
    expect(p.ok && p.variabelen).toEqual(['b', 'a', 'c', 'd']);
  });

  it('pi en functienamen zijn geen variabelen', () => {
    const o = ontleedFormule('pi * sqrt(r)');
    expect(o.ok && o.variabelen).toEqual(['r']);
  });

  it('een formule zonder variabelen', () => {
    const o = ontleedFormule('1 + 1');
    expect(o.ok && o.variabelen).toEqual([]);
  });
});

describe('referentievoorbeeld Diertransport', () => {
  const shapes = readFileSync(new URL('../../../../voorbeelden/diertransport/shapes.ttl', import.meta.url), 'utf8');

  it('de formule van de afleidingsregel geeft de BIND uit shapes.ttl', () => {
    const o = ontleedFormule('totaalgewicht / aantal_dieren');
    expect(o.ok && o.variabelen).toEqual(['totaalgewicht', 'aantal_dieren']);
    expect(shapes).toContain(`BIND (xsd:decimal(${f('totaalgewicht / aantal_dieren')}) AS ?gemiddeld_gewicht_per_dier)`);
    expect(shapes).toContain('rdfs:comment "Formule: totaalgewicht / aantal_dieren"@nl');
  });

  it('de voorwaarde van de consistentiecontrole geeft de FILTER uit shapes.ttl', () => {
    const o = ontleedVoorwaarde('gemiddeld_gewicht_per_dier <= 1000');
    expect(o.ok && o.variabelen).toEqual(['gemiddeld_gewicht_per_dier']);
    expect(shapes).toContain(`FILTER (!COALESCE(${v('gemiddeld_gewicht_per_dier <= 1000')}, false))`);
  });
});

describe('vertaling rekent zoals bedoeld (Comunica met math:)', () => {
  it.each([
    ['2^3^2', {}, 512],
    ['-2^2', {}, -4],
    ['(-2)^2', {}, 4],
    ['2^-1', {}, 0.5],
    ['log(8; 2)', {}, 3],
    ['log(1000)', {}, 3],
    ['ln(exp(2))', {}, 2],
    ['round(2,5)', {}, 3],
    ['floor(-2,5)', {}, -3],
    ['ceil(2,1)', {}, 3],
    ['abs(-3)', {}, 3],
    ['10 - 4 - 3', {}, 3],
    ['24 / 4 / 2', {}, 3],
    ['2 + 3 × 4 ÷ 2', {}, 8],
    ['a / b', { a: '6000', b: '20' }, 300],
    ['a * -b', { a: '2', b: '3' }, -6],
  ] as [string, Record<string, string>, number][])('%s', async (tekst, waarden, verwacht) => {
    expect(Number(await reken(f(tekst), waarden))).toBeCloseTo(verwacht, 12);
  });

  it.each([
    ['not 1 > 2', 'true'],
    ['1 < 2 and not (2 < 1 or 3 < 1)', 'true'],
    ['1 <> 1 or 1 = 1', 'true'],
    ['(1 < 2) = (2 < 3)', 'true'],
    ['a <= 1000', 'false'],
  ])('%s', async (tekst, verwacht) => {
    expect(await reken(v(tekst), { a: '1200' })).toBe(verwacht);
  });
});
