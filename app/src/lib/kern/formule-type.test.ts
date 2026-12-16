import { readFileSync } from 'node:fs';
import { Parser } from 'n3';
import { describe, expect, it } from 'vitest';
import { castVoor, controleerType, ontleedFormule, ontleedVoorwaarde, type Datatypen, type Knoop, type Ontleding, type Typecontrole } from './formule';

const XSD = 'http://www.w3.org/2001/XMLSchema#';

// a, b, c: numbers; w, z: booleans; tekst: a string; d: no datatype yet.
const TABEL: Datatypen = {
  a: `${XSD}integer`,
  b: `${XSD}decimal`,
  c: 'xsd:double',
  w: `${XSD}boolean`,
  z: 'xsd:boolean',
  tekst: `${XSD}string`,
  d: undefined,
};

const boom = (o: Ontleding): Knoop => {
  if (!o.ok) throw new Error(`onverwachte syntaxfout: ${o.fout.melding}`);
  return o.boom;
};
const formule = (tekst: string, tabel: Datatypen = TABEL): Typecontrole => controleerType(boom(ontleedFormule(tekst)), tabel, 'getal');
const voorwaarde = (tekst: string, tabel: Datatypen = TABEL): Typecontrole =>
  controleerType(boom(ontleedVoorwaarde(tekst)), tabel, 'waarheidswaarde');
const fouten = (t: Typecontrole) => {
  if (t.ok) throw new Error(`verwachtte een typefout, kreeg ${t.type}`);
  return t.fouten;
};

describe('typen (Vocabulaire 4.3), per regel van de tabel', () => {
  it('getal en pi zijn getallen', () => {
    expect(formule('2')).toEqual({ ok: true, type: 'getal' });
    expect(formule('2,5')).toEqual({ ok: true, type: 'getal' });
    expect(formule('pi')).toEqual({ ok: true, type: 'getal' });
    expect(fouten(voorwaarde('pi'))[0]?.melding).toMatch(/voorwaarde is waar of onwaar/);
  });

  it('variabele: numeriek XSD-datatype is een getal', () => {
    expect(formule('a')).toEqual({ ok: true, type: 'getal' });
    expect(formule('b + c')).toEqual({ ok: true, type: 'getal' });
    for (const dt of ['float', 'long', 'int', 'short', 'byte', 'nonNegativeInteger', 'positiveInteger', 'negativeInteger', 'nonPositiveInteger', 'unsignedByte']) {
      expect(formule('x * 2', { x: `${XSD}${dt}` })).toEqual({ ok: true, type: 'getal' });
    }
  });

  it('variabele: xsd:boolean is een waarheidswaarde', () => {
    expect(voorwaarde('w')).toEqual({ ok: true, type: 'waarheidswaarde' });
    expect(voorwaarde('z')).toEqual({ ok: true, type: 'waarheidswaarde' });
    expect(fouten(formule('w'))[0]?.melding).toMatch(/formule geeft een getal/);
  });

  it('variabele: een ander datatype mag niet in een formule', () => {
    const f = fouten(formule('tekst + 1'));
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ variabele: 'tekst', positie: 0 });
    expect(f[0]?.melding).toMatch(/datatype string/);
    expect(fouten(formule('x', { x: 'http://example.org/eigen' }))[0]?.melding).toMatch(/datatype http:\/\/example.org\/eigen/);
    const t = formule('tekst + 1');
    expect(!t.ok && t.onvolledig).toBe(false);
  });

  it('variabele zonder bekend datatype: melding en de formule is onvolledig', () => {
    for (const t of [formule('d + 1'), formule('onbekend * 2')]) {
      expect(t.ok).toBe(false);
      if (t.ok) continue;
      expect(t.onvolledig).toBe(true);
      expect(t.fouten).toHaveLength(1);
      expect(t.fouten[0]?.melding).toMatch(/nog niet bekend/);
    }
    expect(fouten(formule('d + 1'))[0]).toMatchObject({ variabele: 'd', positie: 0 });
    // A known error next to an unknown type: not merely incomplete.
    const t = formule('d + (a < 1)');
    expect(!t.ok && t.onvolledig).toBe(false);
  });

  it('variabelen in een Map', () => {
    expect(formule('a + b', new Map([['a', `${XSD}integer`], ['b', 'xsd:decimal']]))).toEqual({ ok: true, type: 'getal' });
    expect(formule('a + b', new Map([['a', `${XSD}integer`]])).ok).toBe(false);
  });

  it.each(['+', '-', '*', '×', '/', '÷', '^'])('%s: getal, alle delen zijn getallen', (o) => {
    expect(formule(`a ${o} b`)).toEqual({ ok: true, type: 'getal' });
    const links = fouten(formule(`w ${o} b`));
    expect(links).toHaveLength(1);
    expect(links[0]?.melding).toMatch(/links staat iets dat waar of onwaar is/);
    expect(links[0]?.positie).toBe(2);
    expect(fouten(formule(`a ${o} w`))[0]?.melding).toMatch(/rechts staat iets dat waar of onwaar is/);
    expect(fouten(formule(`(a < 1) ${o} 2`))[0]?.melding).toMatch(/links/);
  });

  it('min-teken: getal, het deel is een getal', () => {
    expect(formule('-a')).toEqual({ ok: true, type: 'getal' });
    expect(fouten(formule('-w'))[0]?.melding).toMatch(/minteken/);
    expect(fouten(formule('-(a < b)'))[0]?.melding).toMatch(/minteken/);
  });

  it('functie: getal, het argument is een getal', () => {
    for (const fn of ['sqrt', 'sin', 'cos', 'tan', 'ln', 'log', 'exp', 'abs', 'round', 'floor', 'ceil']) {
      expect(formule(`${fn}(a)`)).toEqual({ ok: true, type: 'getal' });
      expect(fouten(formule(`${fn}(w)`))[0]?.melding).toMatch(new RegExp(`eerste argument van ${fn}`));
      expect(fouten(formule(`${fn}(a > 0)`))[0]?.melding).toMatch(/functie rekent met getallen/);
    }
  });

  it('vergelijking: waarheidswaarde, beide kanten zijn getallen', () => {
    for (const o of ['=', '<>', '<', '<=', '>', '>=']) {
      expect(voorwaarde(`a ${o} b + 1`)).toEqual({ ok: true, type: 'waarheidswaarde' });
      expect(fouten(voorwaarde(`w ${o} 1`))[0]?.melding).toMatch(/vergelijkt twee getallen, maar links/);
      expect(fouten(voorwaarde(`1 ${o} w`))[0]?.melding).toMatch(/vergelijkt twee getallen, maar rechts/);
    }
    // Two booleans are not compared either (4.3: both sides are numbers).
    expect(fouten(voorwaarde('w = z'))).toHaveLength(2);
  });

  it('and, or: waarheidswaarde, alle delen zijn waarheidswaarden', () => {
    for (const o of ['and', 'or']) {
      expect(voorwaarde(`w ${o} a > 1`)).toEqual({ ok: true, type: 'waarheidswaarde' });
      expect(fouten(voorwaarde(`a ${o} w`))[0]?.melding).toMatch(new RegExp(`Bij ${o} .* links staat een getal`));
      expect(fouten(voorwaarde(`w ${o} a + 1`))[0]?.melding).toMatch(/rechts staat een getal/);
    }
  });

  it('not: waarheidswaarde, het deel is een waarheidswaarde', () => {
    expect(voorwaarde('not w')).toEqual({ ok: true, type: 'waarheidswaarde' });
    expect(voorwaarde('not a < b')).toEqual({ ok: true, type: 'waarheidswaarde' });
    const f = fouten(voorwaarde('not a'));
    expect(f).toHaveLength(1);
    expect(f[0]?.melding).toMatch(/Na not/);
    expect(f[0]?.positie).toBe(0);
  });

  it('haakjes: het type van wat erin staat', () => {
    expect(formule('(a + b) * 2')).toEqual({ ok: true, type: 'getal' });
    expect(voorwaarde('(a < b)')).toEqual({ ok: true, type: 'waarheidswaarde' });
    expect(voorwaarde('(w or a > 1) and z')).toEqual({ ok: true, type: 'waarheidswaarde' });
    expect(fouten(formule('(a < b)'))[0]?.melding).toMatch(/formule geeft een getal/);
  });
});

describe('formule en voorwaarde als geheel (Vocabulaire 4.3)', () => {
  it('a + 1 is geen geldige voorwaarde', () => {
    const f = fouten(voorwaarde('a + 1'));
    expect(f).toHaveLength(1);
    expect(f[0]?.melding).toBe('Een voorwaarde is waar of onwaar, maar dit is een getal. Vergelijk het met iets, zoals a + 1 > 0.');
    expect(f[0]?.positie).toBe(2);
  });

  it('(a < b) * 2 is geen geldige formule', () => {
    const f = fouten(formule('(a < b) * 2'));
    expect(f).toHaveLength(1);
    expect(f[0]?.melding).toMatch(/Bij \* hoort aan beide kanten een getal, maar links/);
    expect(f[0]?.positie).toBe(8);
  });

  it('meldt alle fouten, niet alleen de eerste', () => {
    expect(fouten(formule('sqrt(w) + -z'))).toHaveLength(2);
  });

  it('de SPARQL-vertaling blijft gelijk (de controle hoort bij de invoer)', () => {
    const o = ontleedVoorwaarde('a + 1');
    expect(o.ok && o.sparql).toBe('?a + 1');
  });

  it('een boom zonder posities (niet uit de parser) geeft meldingen zonder positie', () => {
    const k: Knoop = { soort: 'bewerking', operator: '+', links: { soort: 'variabele', naam: 'a' }, rechts: { soort: 'getal', tekst: '1' } };
    const f = fouten(controleerType(k, TABEL, 'waarheidswaarde'));
    expect(f[0]?.positie).toBeUndefined();
  });
});

describe('functie (Vocabulaire 4.1), per vorm', () => {
  it('functienaam ( expressie )', () => {
    expect(formule('sqrt(a + b)')).toEqual({ ok: true, type: 'getal' });
    expect(boom(ontleedFormule('sqrt(a)'))).toEqual({ soort: 'functie', naam: 'sqrt', argumenten: [{ soort: 'variabele', naam: 'a' }] });
  });

  it('functienaam met twee argumenten is een syntaxfout', () => {
    const o = ontleedFormule('sqrt(a; b)');
    expect(!o.ok && o.fout.melding).toMatch(/sqrt heeft één argument/);
  });

  it('functienaam zonder argument is een syntaxfout', () => {
    expect(ontleedFormule('sqrt()').ok).toBe(false);
    expect(ontleedFormule('log()').ok).toBe(false);
  });

  it('log ( expressie )', () => {
    expect(formule('log(a)')).toEqual({ ok: true, type: 'getal' });
  });

  it('log ( expressie ; expressie )', () => {
    expect(formule('log(a; 2)')).toEqual({ ok: true, type: 'getal' });
    expect(fouten(formule('log(a; w)'))[0]?.melding).toMatch(/tweede argument van log/);
    const o = ontleedFormule('log(a; b; c)');
    expect(!o.ok && o.fout.melding).toMatch(/een of twee/);
  });
});

describe('referentievoorbeeld Diertransport', () => {
  // Variable -> sh:datatype, read from the attribute definitions in model.ttl.
  const model = readFileSync(new URL('../../../../voorbeelden/diertransport/model.ttl', import.meta.url), 'utf8');
  const quads = new Parser().parse(model);
  const SH = 'http://www.w3.org/ns/shacl#';
  const tabel: Record<string, string> = {};
  for (const q of quads.filter((q) => q.predicate.value === `${SH}datatype`)) {
    const pad = quads.find((p) => p.subject.equals(q.subject) && p.predicate.value === `${SH}path`);
    if (pad) tabel[pad.object.value.replace(/^.*[#/]/, '')] = q.object.value;
  }

  it('de datatypen komen uit model.ttl', () => {
    expect(tabel).toMatchObject({ aantal_dieren: `${XSD}integer`, totaalgewicht: `${XSD}decimal`, diernummer: `${XSD}string` });
  });

  it('de formule van de afleidingsregel blijft geldig', () => {
    expect(formule('totaalgewicht / aantal_dieren', tabel)).toEqual({ ok: true, type: 'getal' });
  });

  it('de voorwaarde van de consistentiecontrole blijft geldig', () => {
    expect(voorwaarde('gemiddeld_gewicht_per_dier <= 1000', tabel)).toEqual({ ok: true, type: 'waarheidswaarde' });
  });

  it('het diernummer (xsd:string) mag niet in een formule', () => {
    expect(fouten(formule('diernummer + 1', tabel))[0]?.variabele).toBe('diernummer');
  });
});

// ADR 0012 and Vocabulaire 4.3: the datatype of the computed attribute.
describe('uitkomst van een afleidingsregel (ADR 0012)', () => {
  const naar = (tekst: string, datatype: string | undefined): Typecontrole =>
    controleerType(boom(ontleedFormule(tekst)), TABEL, 'getal', { naam: 'uit', datatype });
  const AFRONDEN = 'Rond de uitkomst af met round, floor of ceil';

  it('a / b op een geheel attribuut geeft de melding, round(a / b) niet', () => {
    const f = fouten(naar('a / a', `${XSD}integer`));
    expect(f).toHaveLength(1);
    expect(f[0]?.melding).toContain(AFRONDEN);
    expect(f[0]?.positie).toBeUndefined();
    expect(naar('round(a / b)', `${XSD}integer`).ok).toBe(true);
    expect(naar('floor(c)', 'xsd:integer').ok).toBe(true);
    expect(naar('(ceil(a / 3))', `${XSD}nonNegativeInteger`).ok).toBe(true);
  });

  it('gehele getallen en gehele attributen met +, - en * blijven geheel', () => {
    expect(naar('a * 2 - (3 + a) + -a', `${XSD}integer`).ok).toBe(true);
    expect(naar('a * 2,5', `${XSD}integer`).ok).toBe(false);
    expect(naar('a + b', `${XSD}integer`).ok).toBe(false);
    expect(naar('a ^ 2', `${XSD}integer`).ok).toBe(false);
    expect(naar('abs(a)', `${XSD}integer`).ok).toBe(false);
    // round only as outermost operation (Vocabulaire 4.3).
    expect(naar('round(b) + 1', `${XSD}integer`).ok).toBe(false);
  });

  it('een decimaal, double of float attribuut neemt elke formule', () => {
    for (const d of ['decimal', 'double', 'float']) expect(naar('a / b ^ 2', XSD + d).ok).toBe(true);
  });

  it('zonder datatype is de formule onvolledig, met een ander datatype fout', () => {
    const o = naar('a + 1', undefined);
    expect(o.ok).toBe(false);
    expect(!o.ok && o.onvolledig).toBe(true);
    expect(fouten(o)[0]?.melding).toContain('Het datatype van uit is nog niet bekend');
    const s = naar('a + 1', `${XSD}string`);
    expect(!s.ok && s.onvolledig).toBe(false);
    expect(fouten(s)[0]?.melding).toContain('kan alleen een attribuut met een getal berekenen');
  });

  it('geldt niet voor een voorwaarde', () => {
    expect(controleerType(boom(ontleedVoorwaarde('a / b > 1')), TABEL, 'waarheidswaarde', { naam: 'uit', datatype: `${XSD}integer` }).ok).toBe(true);
  });
});

describe('castVoor (ADR 0012)', () => {
  it('geeft de cast naar het datatype, xsd:integer voor elk geheel type', () => {
    expect(castVoor(`${XSD}decimal`)).toBe('xsd:decimal');
    expect(castVoor('xsd:double')).toBe('xsd:double');
    expect(castVoor(`${XSD}float`)).toBe('xsd:float');
    expect(castVoor(`${XSD}integer`)).toBe('xsd:integer');
    expect(castVoor(`${XSD}positiveInteger`)).toBe('xsd:integer');
    expect(castVoor(`${XSD}string`)).toBeUndefined();
    expect(castVoor('https://example.org/x#decimal')).toBeUndefined();
  });
});
