// Formula parser (Vocabulaire 4.1) and translation to SPARQL (Vocabulaire 4.2).
//
// A derivation rule has a formula at the level `som` (a number); a
// consistency check has a condition at the level `expressie` (true or false).
// The parser is a recursive-descent parser with one function per grammar rule.
// The SPARQL output uses only the parentheses that SPARQL precedence needs,
// so `totaalgewicht / aantal_dieren` becomes `?totaalgewicht / ?aantal_dieren`
// as in the reference example.

/** Syntax tree of a formula or condition. */
export type Knoop =
  | { soort: 'getal'; tekst: string }
  | { soort: 'constante'; naam: 'pi' }
  | { soort: 'variabele'; naam: string }
  | { soort: 'functie'; naam: Functienaam; argumenten: Knoop[] }
  | { soort: 'bewerking'; operator: Operator; links: Knoop; rechts: Knoop }
  | { soort: 'min'; operand: Knoop }
  | { soort: 'niet'; operand: Knoop };

export type Vergelijker = '=' | '<>' | '<' | '<=' | '>' | '>=';
export type Operator = 'or' | 'and' | Vergelijker | '+' | '-' | '*' | '/' | '^';

export const FUNCTIENAMEN = ['sqrt', 'sin', 'cos', 'tan', 'ln', 'log', 'exp', 'abs', 'round', 'floor', 'ceil'] as const;
export type Functienaam = (typeof FUNCTIENAMEN)[number];

/**
 * Names the SHACL-SPARQL around a formula already uses: `$this` (the focus node; in SPARQL
 * `$this` and `?this` are the same variable) and `?value` (the tested value in the templates,
 * `$this $PATH ?value`). A variable with one of these names would bind the wrong value.
 */
export const SJABLOONNAMEN = ['value', 'this'] as const;

/** Words that are not valid variable names (Vocabulaire 4.1, plus the template names above). */
export const GERESERVEERD: readonly string[] = [...FUNCTIENAMEN, 'pi', 'and', 'or', 'not', ...SJABLOONNAMEN];

/** A syntax error, in plain Dutch, with the 0-based position in the input. */
export interface Formulefout {
  melding: string;
  positie: number;
}

export type Ontleding =
  | {
      ok: true;
      boom: Knoop;
      /** The SPARQL expression (Vocabulaire 4.2). */
      sparql: string;
      /** Variable names in order of first use, without duplicates. */
      variabelen: string[];
    }
  | { ok: false; fout: Formulefout };

/** Parse a formula of a derivation rule (level `som`). */
export function ontleedFormule(tekst: string): Ontleding {
  return ontleed(tekst, 'som');
}

/** Parse a condition of a consistency check (level `expressie`). */
export function ontleedVoorwaarde(tekst: string): Ontleding {
  return ontleed(tekst, 'expressie');
}

function ontleed(tekst: string, niveau: 'som' | 'expressie'): Ontleding {
  try {
    const p = new Parser(lees(tekst), tekst.length);
    const boom = niveau === 'som' ? p.som() : p.expressie();
    p.einde(niveau);
    return { ok: true, boom, sparql: naarSparql(boom), variabelen: variabelen(boom) };
  } catch (e) {
    if (e instanceof FormuleFout) return { ok: false, fout: { melding: e.message, positie: e.positie } };
    throw e;
  }
}

class FormuleFout extends Error {
  constructor(
    melding: string,
    readonly positie: number,
  ) {
    super(melding);
  }
}

// ---------------------------------------------------------------- lexer

type Token =
  | { soort: 'getal'; tekst: string; positie: number }
  | { soort: 'naam'; tekst: string; positie: number }
  | { soort: 'teken'; tekst: string; positie: number };

const TEKENS = ['<>', '<=', '>=', '=', '<', '>', '+', '-', '*', '×', '/', '÷', '^', '(', ')', ';'];

function lees(tekst: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < tekst.length) {
    const c = tekst.charAt(i);
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(c)) {
      const m = /^[0-9]+(,[0-9]+)?/.exec(tekst.slice(i));
      const getal = m?.[0] ?? c;
      const na = tekst.charAt(i + getal.length);
      if (na === '.' && /[0-9]/.test(tekst.charAt(i + getal.length + 1))) {
        throw new FormuleFout(`Gebruik een komma als decimaalteken, zoals ${getal},${tekst.charAt(i + getal.length + 1)}.`, i + getal.length);
      }
      if (na === ',') throw new FormuleFout('Na de komma in een getal moet een cijfer staan. Scheid de argumenten van een functie met een puntkomma (;).', i + getal.length);
      if (/[a-zA-Z_]/.test(na)) throw new FormuleFout(`Na het getal ${getal} staat direct een letter; zet er een operator tussen, zoals *.`, i + getal.length);
      tokens.push({ soort: 'getal', tekst: getal, positie: i });
      i += getal.length;
      continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      const m = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(tekst.slice(i));
      const naam = m?.[0] ?? c;
      if (!/^[a-z][a-z0-9_]*$/.test(naam)) {
        throw new FormuleFout(`"${naam}" is geen geldige naam: een naam begint met een kleine letter en bevat alleen kleine letters, cijfers en _.`, i);
      }
      tokens.push({ soort: 'naam', tekst: naam, positie: i });
      i += naam.length;
      continue;
    }
    const teken = TEKENS.find((t) => tekst.startsWith(t, i));
    if (teken) {
      tokens.push({ soort: 'teken', tekst: teken, positie: i });
      i += teken.length;
      continue;
    }
    if (c === ',') throw new FormuleFout('Een komma hoort alleen in een getal; scheid de argumenten van een functie met een puntkomma (;).', i);
    throw new FormuleFout(`Het teken "${c}" kent de formule niet.`, i);
  }
  return tokens;
}

// --------------------------------------------------------------- parser

// Position in the input of each node the parser made: the operator for an
// operation, otherwise the first token. Kept outside the tree so that trees
// stay plain data; the type check uses it for the position of a message.
const POSITIES = new WeakMap<Knoop, number>();

function plaats<K extends Knoop>(knoop: K, positie: number): K {
  POSITIES.set(knoop, positie);
  return knoop;
}

const VERGELIJKERS: readonly string[] = ['=', '<>', '<', '<=', '>', '>='];

class Parser {
  private i = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly lengte: number,
  ) {}

  private get huidig(): Token | undefined {
    return this.tokens[this.i];
  }

  private positie(): number {
    return this.huidig?.positie ?? this.lengte;
  }

  private is(soort: Token['soort'], tekst?: string): boolean {
    const t = this.huidig;
    return t !== undefined && t.soort === soort && (tekst === undefined || t.tekst === tekst);
  }

  private neem(): Token {
    const t = this.huidig;
    if (!t) throw new FormuleFout('De formule houdt te vroeg op.', this.lengte);
    this.i++;
    return t;
  }

  private verwacht(tekst: string, melding: string): void {
    if (!this.is('teken', tekst)) throw new FormuleFout(melding, this.positie());
    this.i++;
  }

  einde(niveau: 'som' | 'expressie'): void {
    const t = this.huidig;
    if (!t) return;
    if (niveau === 'som' && (VERGELIJKERS.includes(t.tekst) || ['and', 'or', 'not'].includes(t.tekst))) {
      throw new FormuleFout(`Een formule geeft een getal; "${t.tekst}" hoort in een voorwaarde.`, t.positie);
    }
    if (t.tekst === ')') throw new FormuleFout('Er staat een haakje sluiten zonder haakje openen.', t.positie);
    throw new FormuleFout(`Onverwacht "${t.tekst}": hier verwachtte de formule een operator of het einde.`, t.positie);
  }

  // expressie = of ;
  expressie(): Knoop {
    return this.of();
  }

  // of = en { "or" en } ;
  private of(): Knoop {
    let links = this.en();
    while (this.is('naam', 'or')) {
      const p = this.neem().positie;
      links = plaats({ soort: 'bewerking', operator: 'or', links, rechts: this.en() }, p);
    }
    return links;
  }

  // en = niet { "and" niet } ;
  private en(): Knoop {
    let links = this.niet();
    while (this.is('naam', 'and')) {
      const p = this.neem().positie;
      links = plaats({ soort: 'bewerking', operator: 'and', links, rechts: this.niet() }, p);
    }
    return links;
  }

  // niet = [ "not" ] vergelijking ;
  private niet(): Knoop {
    if (this.is('naam', 'not')) {
      const p = this.neem().positie;
      return plaats({ soort: 'niet', operand: this.vergelijking() }, p);
    }
    return this.vergelijking();
  }

  // vergelijking = som [ vergelijker som ] ;
  private vergelijking(): Knoop {
    const links = this.som();
    const t = this.huidig;
    if (t?.soort === 'teken' && VERGELIJKERS.includes(t.tekst)) {
      this.i++;
      const rechts = this.som();
      const volgend = this.huidig;
      if (volgend?.soort === 'teken' && VERGELIJKERS.includes(volgend.tekst)) {
        throw new FormuleFout('Twee vergelijkingen achter elkaar kan niet; verbind ze met and, zoals 0 < a and a < 10.', volgend.positie);
      }
      return plaats({ soort: 'bewerking', operator: t.tekst as Vergelijker, links, rechts }, t.positie);
    }
    return links;
  }

  // som = term { ( "+" | "-" ) term } ;
  som(): Knoop {
    let links = this.term();
    while (this.is('teken', '+') || this.is('teken', '-')) {
      const t = this.neem();
      const operator = t.tekst as '+' | '-';
      links = plaats({ soort: 'bewerking', operator, links, rechts: this.term() }, t.positie);
    }
    return links;
  }

  // term = factor { ( "*" | "×" | "/" | "÷" ) factor } ;
  private term(): Knoop {
    let links = this.factor();
    while (['*', '×', '/', '÷'].some((o) => this.is('teken', o))) {
      const t = this.neem();
      const operator = t.tekst === '*' || t.tekst === '×' ? '*' : '/';
      links = plaats({ soort: 'bewerking', operator, links, rechts: this.factor() }, t.positie);
    }
    return links;
  }

  // factor = [ "-" ] macht ;
  private factor(): Knoop {
    if (this.is('teken', '-')) {
      const p = this.neem().positie;
      if (this.is('teken', '-')) throw new FormuleFout('Twee mintekens achter elkaar kan niet; gebruik haakjes, zoals -(-a).', this.positie());
      return plaats({ soort: 'min', operand: this.macht() }, p);
    }
    return this.macht();
  }

  // macht = basis [ "^" factor ] ;  (right-associative through factor)
  private macht(): Knoop {
    const basis = this.basis();
    if (this.is('teken', '^')) {
      const p = this.neem().positie;
      return plaats({ soort: 'bewerking', operator: '^', links: basis, rechts: this.factor() }, p);
    }
    return basis;
  }

  // basis = getal | constante | functie | variabele | "(" expressie ")" ;
  private basis(): Knoop {
    const t = this.huidig;
    if (!t) throw new FormuleFout('De formule houdt te vroeg op: hier verwachtte de formule een getal, naam of haakje.', this.lengte);
    if (t.soort === 'getal') {
      this.i++;
      return plaats({ soort: 'getal', tekst: t.tekst }, t.positie);
    }
    if (t.soort === 'teken' && t.tekst === '(') {
      this.i++;
      const binnen = this.expressie();
      this.verwacht(')', 'Hier ontbreekt een haakje sluiten.');
      return binnen;
    }
    if (t.soort === 'naam') {
      if (t.tekst === 'pi') {
        this.i++;
        return plaats({ soort: 'constante', naam: 'pi' }, t.positie);
      }
      if ((FUNCTIENAMEN as readonly string[]).includes(t.tekst)) return this.functie();
      if ((SJABLOONNAMEN as readonly string[]).includes(t.tekst)) {
        throw new FormuleFout(`"${t.tekst}" is gereserveerd: de controle gebruikt die naam zelf. Geef het attribuut een andere variabelenaam.`, t.positie);
      }
      if (GERESERVEERD.includes(t.tekst)) {
        throw new FormuleFout(`"${t.tekst}" staat hier verkeerd: het is een gereserveerd woord, geen getal of naam.`, t.positie);
      }
      this.i++;
      if (this.is('teken', '(')) throw new FormuleFout(`"${t.tekst}" is geen bekende functie. Bekend zijn: ${FUNCTIENAMEN.join(', ')}.`, t.positie);
      return plaats({ soort: 'variabele', naam: t.tekst }, t.positie);
    }
    throw new FormuleFout(`Onverwacht "${t.tekst}": hier verwachtte de formule een getal, naam of haakje.`, t.positie);
  }

  // functie = functienaam "(" expressie ")"
  //         | "log" "(" expressie [ ";" expressie ] ")" ;
  // Parsed as a list of arguments so that a wrong count gets a clear message.
  private functie(): Knoop {
    const t = this.neem();
    const naam = t.tekst as Functienaam;
    this.verwacht('(', `Na de functie ${naam} hoort een haakje openen, zoals ${naam}(x).`);
    const argumenten = [this.expressie()];
    while (this.is('teken', ';')) {
      this.i++;
      argumenten.push(this.expressie());
    }
    this.verwacht(')', 'Hier ontbreekt een haakje sluiten, of een puntkomma tussen de argumenten.');
    const maximum = naam === 'log' ? 2 : 1;
    if (argumenten.length > maximum) {
      const uitleg = naam === 'log' ? 'log heeft een of twee argumenten: log(x) of log(x; grondtal)' : `${naam} heeft één argument`;
      throw new FormuleFout(`Te veel argumenten: ${uitleg}.`, t.positie);
    }
    return plaats({ soort: 'functie', naam, argumenten }, t.positie);
  }
}

// ---------------------------------------------------------- translation

const SPARQL_OPERATOR: Record<Operator, string> = {
  or: '||',
  and: '&&',
  '=': '=',
  '<>': '!=',
  '<': '<',
  '<=': '<=',
  '>': '>',
  '>=': '>=',
  '+': '+',
  '-': '-',
  '*': '*',
  '/': '/',
  '^': 'math:pow',
};

// SPARQL 1.1 precedence (grammar rules [111]-[119]), low to high.
const NIVEAU: Record<Exclude<Operator, '^'>, number> = {
  or: 1,
  and: 2,
  '=': 3,
  '<>': 3,
  '<': 3,
  '<=': 3,
  '>': 3,
  '>=': 3,
  '+': 4,
  '-': 4,
  '*': 5,
  '/': 5,
};
const UNAIR = 6;
const PRIMAIR = 7;

const FUNCTIE_SPARQL: Record<Functienaam, string> = {
  sqrt: 'math:sqrt',
  sin: 'math:sin',
  cos: 'math:cos',
  tan: 'math:tan',
  ln: 'math:log',
  log: 'math:log10',
  exp: 'math:exp',
  abs: 'ABS',
  round: 'ROUND',
  floor: 'FLOOR',
  ceil: 'CEIL',
};

/**
 * Translate a syntax tree to a SPARQL expression (Vocabulaire 4.2). The
 * result uses the prefix `math:` for http://www.w3.org/2005/xpath-functions/math#.
 */
export function naarSparql(boom: Knoop): string {
  return vertaal(boom).tekst;
}

function vertaal(k: Knoop): { tekst: string; niveau: number } {
  switch (k.soort) {
    case 'getal':
      return { tekst: k.tekst.replace(',', '.'), niveau: PRIMAIR };
    case 'constante':
      return { tekst: 'math:pi()', niveau: PRIMAIR };
    case 'variabele':
      return { tekst: `?${k.naam}`, niveau: PRIMAIR };
    case 'functie': {
      const args = k.argumenten.map((a) => vertaal(a).tekst);
      if (k.naam === 'log' && args.length === 2) {
        return { tekst: `(math:log(${args[0]}) / math:log(${args[1]}))`, niveau: PRIMAIR };
      }
      return { tekst: `${FUNCTIE_SPARQL[k.naam]}(${args.join(', ')})`, niveau: PRIMAIR };
    }
    case 'min':
      return { tekst: `-${operand(k.operand)}`, niveau: UNAIR };
    case 'niet':
      return { tekst: `!${operand(k.operand)}`, niveau: UNAIR };
    case 'bewerking': {
      if (k.operator === '^') {
        return { tekst: `math:pow(${vertaal(k.links).tekst}, ${vertaal(k.rechts).tekst})`, niveau: PRIMAIR };
      }
      const n = NIVEAU[k.operator];
      // Left-associative operators; comparisons do not chain in SPARQL, so a
      // comparison operand at the same level also needs parentheses.
      const links = vertaal(k.links);
      const rechts = vertaal(k.rechts);
      const l = links.niveau > n || (links.niveau === n && n !== 3) ? links.tekst : `(${links.tekst})`;
      const r = rechts.niveau > n ? rechts.tekst : `(${rechts.tekst})`;
      return { tekst: `${l} ${SPARQL_OPERATOR[k.operator]} ${r}`, niveau: n };
    }
  }
}

// A SPARQL unary operator applies to a PrimaryExpression only.
function operand(k: Knoop): string {
  const v = vertaal(k);
  return v.niveau >= PRIMAIR ? v.tekst : `(${v.tekst})`;
}

/** Variable names in order of first use, without duplicates. */
export function variabelen(boom: Knoop): string[] {
  const namen: string[] = [];
  const bezoek = (k: Knoop): void => {
    switch (k.soort) {
      case 'variabele':
        if (!namen.includes(k.naam)) namen.push(k.naam);
        return;
      case 'functie':
        k.argumenten.forEach(bezoek);
        return;
      case 'bewerking':
        bezoek(k.links);
        bezoek(k.rechts);
        return;
      case 'min':
      case 'niet':
        bezoek(k.operand);
        return;
      default:
        return;
    }
  };
  bezoek(boom);
  return namen;
}

// ----------------------------------------------------------- type check

/** Type of a part of a formula or condition (Vocabulaire 4.3). */
export type Formuletype = 'getal' | 'waarheidswaarde';

/**
 * Datatype per variable name: the IRI of the attribute's `sh:datatype`, full
 * (http://www.w3.org/2001/XMLSchema#integer) or with the prefix xsd:. A
 * variable that is missing or undefined has no known datatype yet.
 */
export type Datatypen = ReadonlyMap<string, string | undefined> | Readonly<Record<string, string | undefined>>;

/** A type error, in plain Dutch; the position is in the parsed input when known. */
export interface Typefout {
  melding: string;
  positie?: number;
  /** The variable the message is about, if any. */
  variabele?: string;
}

export type Typecontrole =
  | { ok: true; type: Formuletype }
  | {
      ok: false;
      fouten: Typefout[];
      /**
       * True when the only problem is a variable whose datatype is not known
       * yet: the formula is incomplete rather than wrong (Vocabulaire 4.3).
       */
      onvolledig: boolean;
    };

const XSD = 'http://www.w3.org/2001/XMLSchema#';

// XSD 1.1 numeric datatypes: decimal, float, double and those derived from
// decimal (integer and its subtypes).
const NUMERIEK: readonly string[] = [
  'decimal',
  'float',
  'double',
  'integer',
  'nonPositiveInteger',
  'negativeInteger',
  'long',
  'int',
  'short',
  'byte',
  'nonNegativeInteger',
  'unsignedLong',
  'unsignedInt',
  'unsignedShort',
  'unsignedByte',
  'positiveInteger',
];

function xsdNaam(datatype: string): string | undefined {
  if (datatype.startsWith(XSD)) return datatype.slice(XSD.length);
  if (datatype.startsWith('xsd:')) return datatype.slice(4);
  return undefined;
}

function datatypeVan(datatypen: Datatypen, naam: string): string | undefined {
  if (datatypen instanceof Map) return (datatypen as ReadonlyMap<string, string | undefined>).get(naam);
  const tabel = datatypen as Readonly<Record<string, string | undefined>>;
  return Object.prototype.hasOwnProperty.call(tabel, naam) ? tabel[naam] : undefined;
}

/**
 * Check the types in a syntax tree (Vocabulaire 4.3). `verwacht` is
 * 'getal' for the formula of a derivation rule and 'waarheidswaarde' for the
 * condition of a consistency check. The translation to SPARQL does not
 * depend on this check; the check belongs to the input.
 */
export function controleerType(boom: Knoop, datatypen: Datatypen, verwacht: Formuletype, uitkomst?: Regeluitkomst): Typecontrole {
  const fouten: Typefout[] = [];
  let onbekend = 0;
  const meld = (melding: string, k: Knoop, variabele?: string): void => {
    const positie = POSITIES.get(k);
    fouten.push({ melding, ...(positie === undefined ? {} : { positie }), ...(variabele === undefined ? {} : { variabele }) });
  };

  // Returns the type of a part, or undefined when a variable in it has no
  // usable type; then no further message is given about that part.
  const typeVan = (k: Knoop): Formuletype | undefined => {
    switch (k.soort) {
      case 'getal':
      case 'constante':
        return 'getal';
      case 'variabele': {
        const datatype = datatypeVan(datatypen, k.naam);
        if (datatype === undefined) {
          onbekend++;
          meld(`Het datatype van ${k.naam} is nog niet bekend; geef het attribuut eerst een datatype. Tot dan is de formule onvolledig.`, k, k.naam);
          return undefined;
        }
        const xsd = xsdNaam(datatype);
        if (xsd !== undefined && NUMERIEK.includes(xsd)) return 'getal';
        if (xsd === 'boolean') return 'waarheidswaarde';
        meld(`${k.naam} heeft het datatype ${xsd ?? datatype}; in een formule kunnen alleen attributen met een getal of met waar of onwaar.`, k, k.naam);
        return undefined;
      }
      case 'functie':
        k.argumenten.forEach((a, i) => {
          eis(a, 'getal', `Een functie rekent met getallen, maar het ${i === 0 ? 'eerste' : 'tweede'} argument van ${k.naam} is waar of onwaar.`, k);
        });
        return 'getal';
      case 'min':
        eis(k.operand, 'getal', 'Een minteken hoort voor een getal, maar hier staat iets dat waar of onwaar is.', k);
        return 'getal';
      case 'niet':
        eis(k.operand, 'waarheidswaarde', 'Na not hoort iets dat waar of onwaar is, zoals een vergelijking, maar hier staat een getal.', k);
        return 'waarheidswaarde';
      case 'bewerking': {
        const o = k.operator;
        if (o === 'and' || o === 'or') {
          const uitleg = `Bij ${o} hoort aan beide kanten iets dat waar of onwaar is, zoals een vergelijking`;
          eis(k.links, 'waarheidswaarde', `${uitleg}, maar links staat een getal.`, k);
          eis(k.rechts, 'waarheidswaarde', `${uitleg}, maar rechts staat een getal.`, k);
          return 'waarheidswaarde';
        }
        if (VERGELIJKERS.includes(o)) {
          const uitleg = `Een vergelijking met ${o} vergelijkt twee getallen`;
          eis(k.links, 'getal', `${uitleg}, maar links staat iets dat waar of onwaar is.`, k);
          eis(k.rechts, 'getal', `${uitleg}, maar rechts staat iets dat waar of onwaar is.`, k);
          return 'waarheidswaarde';
        }
        const uitleg = `Bij ${o} hoort aan beide kanten een getal`;
        eis(k.links, 'getal', `${uitleg}, maar links staat iets dat waar of onwaar is.`, k);
        eis(k.rechts, 'getal', `${uitleg}, maar rechts staat iets dat waar of onwaar is.`, k);
        return 'getal';
      }
    }
  };

  // Check that part `k` has type `type`; the message points at `waar`
  // (the operator) or else at the part itself.
  const eis = (k: Knoop, type: Formuletype, melding: string, waar: Knoop = k): void => {
    const t = typeVan(k);
    if (t !== undefined && t !== type) meld(melding, waar);
  };

  const type = typeVan(boom);
  if (type !== undefined && type !== verwacht) {
    meld(
      verwacht === 'getal'
        ? 'Een formule geeft een getal, maar dit is waar of onwaar. Een vergelijking of and, or en not horen in een voorwaarde.'
        : 'Een voorwaarde is waar of onwaar, maar dit is een getal. Vergelijk het met iets, zoals a + 1 > 0.',
      boom,
    );
  }
  // The computed attribute of a rule (ADR 0012, Vocabulaire 4.3): its datatype gives the cast,
  // and an integer attribute needs a formula with an integer result. These messages are about
  // the whole formula, so they carry no position and no variable.
  if (uitkomst && verwacht === 'getal') {
    if (uitkomst.datatype === undefined) {
      onbekend++;
      fouten.push({
        melding: `Het datatype van ${uitkomst.naam} is nog niet bekend; geef het attribuut eerst een datatype. Tot dan is de formule onvolledig.`,
      });
    } else if (castVoor(uitkomst.datatype) === undefined) {
      fouten.push({
        melding: `${uitkomst.naam} heeft het datatype ${xsdNaam(uitkomst.datatype) ?? uitkomst.datatype}; een formule kan alleen een attribuut met een getal berekenen.`,
      });
    } else if (type === 'getal' && isGeheelDatatype(uitkomst.datatype) && !geeftGeheelGetal(boom, datatypen)) {
      fouten.push({
        melding: `${uitkomst.naam} is een geheel getal, maar deze formule kan een uitkomst met decimalen geven. Rond de uitkomst af met round, floor of ceil.`,
      });
    }
  }
  if (fouten.length > 0) {
    return { ok: false, fouten, onvolledig: fouten.length === onbekend };
  }
  return { ok: true, type: type ?? verwacht };
}

/** The attribute a rule computes: its variable name and its sh:datatype (undefined if not known yet). */
export interface Regeluitkomst {
  naam: string;
  datatype: string | undefined;
}

const GEHEEL: readonly string[] = NUMERIEK.filter((x) => !['decimal', 'float', 'double'].includes(x));

/** True for xsd:integer and the datatypes derived from it (full IRI or xsd: prefix). */
export function isGeheelDatatype(datatype: string): boolean {
  const x = xsdNaam(datatype);
  return x !== undefined && GEHEEL.includes(x);
}

/**
 * The XSD cast around the formula of a rule whose computed attribute has this datatype
 * (ADR 0012), as a prefixed name: xsd:decimal, xsd:double or xsd:float as such, xsd:integer
 * for integer and every type derived from it (SPARQL 1.1 only defines casts to the XSD
 * types of 17.1; casting an integer value to xsd:integer changes nothing). Undefined for a
 * datatype that is not numeric.
 */
export function castVoor(datatype: string): string | undefined {
  const x = xsdNaam(datatype);
  if (x === undefined || !NUMERIEK.includes(x)) return undefined;
  return GEHEEL.includes(x) ? 'xsd:integer' : `xsd:${x}`;
}

/**
 * Vocabulaire 4.3: a formula gives an integer if it has only integer numbers and integer
 * attributes with +, - (also the minus sign) and *, or if its outermost operation is round,
 * floor or ceil. Parentheses are not in the tree, so `(round(a / b))` counts as well.
 */
export function geeftGeheelGetal(boom: Knoop, datatypen: Datatypen): boolean {
  if (boom.soort === 'functie') return ['round', 'floor', 'ceil'].includes(boom.naam);
  const geheel = (k: Knoop): boolean => {
    switch (k.soort) {
      case 'getal':
        return /^[0-9]+$/.test(k.tekst);
      case 'variabele': {
        const d = datatypeVan(datatypen, k.naam);
        return d !== undefined && isGeheelDatatype(d);
      }
      case 'min':
        return geheel(k.operand);
      case 'bewerking':
        return ['+', '-', '*'].includes(k.operator) && geheel(k.links) && geheel(k.rechts);
      default:
        return false;
    }
  };
  return geheel(boom);
}
