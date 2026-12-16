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

/** Words that are not valid variable names (Vocabulaire 4.1). */
export const GERESERVEERD: readonly string[] = [...FUNCTIENAMEN, 'pi', 'and', 'or', 'not'];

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
      this.i++;
      links = { soort: 'bewerking', operator: 'or', links, rechts: this.en() };
    }
    return links;
  }

  // en = niet { "and" niet } ;
  private en(): Knoop {
    let links = this.niet();
    while (this.is('naam', 'and')) {
      this.i++;
      links = { soort: 'bewerking', operator: 'and', links, rechts: this.niet() };
    }
    return links;
  }

  // niet = [ "not" ] vergelijking ;
  private niet(): Knoop {
    if (this.is('naam', 'not')) {
      this.i++;
      return { soort: 'niet', operand: this.vergelijking() };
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
      return { soort: 'bewerking', operator: t.tekst as Vergelijker, links, rechts };
    }
    return links;
  }

  // som = term { ( "+" | "-" ) term } ;
  som(): Knoop {
    let links = this.term();
    while (this.is('teken', '+') || this.is('teken', '-')) {
      const operator = this.neem().tekst as '+' | '-';
      links = { soort: 'bewerking', operator, links, rechts: this.term() };
    }
    return links;
  }

  // term = factor { ( "*" | "×" | "/" | "÷" ) factor } ;
  private term(): Knoop {
    let links = this.factor();
    while (['*', '×', '/', '÷'].some((o) => this.is('teken', o))) {
      const o = this.neem().tekst;
      const operator = o === '*' || o === '×' ? '*' : '/';
      links = { soort: 'bewerking', operator, links, rechts: this.factor() };
    }
    return links;
  }

  // factor = [ "-" ] macht ;
  private factor(): Knoop {
    if (this.is('teken', '-')) {
      this.i++;
      if (this.is('teken', '-')) throw new FormuleFout('Twee mintekens achter elkaar kan niet; gebruik haakjes, zoals -(-a).', this.positie());
      return { soort: 'min', operand: this.macht() };
    }
    return this.macht();
  }

  // macht = basis [ "^" factor ] ;  (right-associative through factor)
  private macht(): Knoop {
    const basis = this.basis();
    if (this.is('teken', '^')) {
      this.i++;
      return { soort: 'bewerking', operator: '^', links: basis, rechts: this.factor() };
    }
    return basis;
  }

  // basis = getal | constante | functie | variabele | "(" expressie ")" ;
  private basis(): Knoop {
    const t = this.huidig;
    if (!t) throw new FormuleFout('De formule houdt te vroeg op: hier verwachtte de formule een getal, naam of haakje.', this.lengte);
    if (t.soort === 'getal') {
      this.i++;
      return { soort: 'getal', tekst: t.tekst };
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
        return { soort: 'constante', naam: 'pi' };
      }
      if ((FUNCTIENAMEN as readonly string[]).includes(t.tekst)) return this.functie();
      if (GERESERVEERD.includes(t.tekst)) {
        throw new FormuleFout(`"${t.tekst}" staat hier verkeerd: het is een gereserveerd woord, geen getal of naam.`, t.positie);
      }
      this.i++;
      if (this.is('teken', '(')) throw new FormuleFout(`"${t.tekst}" is geen bekende functie. Bekend zijn: ${FUNCTIENAMEN.join(', ')}.`, t.positie);
      return { soort: 'variabele', naam: t.tekst };
    }
    throw new FormuleFout(`Onverwacht "${t.tekst}": hier verwachtte de formule een getal, naam of haakje.`, t.positie);
  }

  // functie = functienaam "(" expressie { ";" expressie } ")" ;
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
    return { soort: 'functie', naam, argumenten };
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
