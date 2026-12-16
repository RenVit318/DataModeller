// Sentence templates (app/configuratie/zinnen.ttl, PSA 7, API 1 point 6, DM-013).
// This module only loads the templates and fills them with plain data; which data
// each template gets is written next to the template. The wording lives in the
// configuration, not here: code only picks a template and passes names and numbers.
import { Parser, Store } from 'n3';
import zinnenTekst from '../../../configuratie/zinnen.ttl?raw';
import { type Sjabloongegevens, metPlaats, vulSjabloon } from '../kern/mustache';
import type { Knoop, Vergelijker } from '../kern/formule';
import type { Oordeel } from './typen';

const ZIN = 'https://w3id.org/datamodeller/zin#';
const RDF_VALUE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#value';
const RDFS_LABEL = 'http://www.w3.org/2000/01/rdf-schema#label';
const UNIT = 'http://qudt.org/vocab/unit/';

interface Zinnen {
  sjablonen: Map<string, string>;
  symbolen: Map<string, string>;
}

let geladen: Zinnen | null = null;

/** Read a templates file; exported for tests of other configurations. */
export function leesZinnen(tekst: string): Zinnen {
  const store = new Store(new Parser().parse(tekst));
  const sjablonen = new Map<string, string>();
  for (const q of store.getQuads(null, RDF_VALUE, null, null)) {
    if (q.subject.value.startsWith(ZIN)) sjablonen.set(q.subject.value.slice(ZIN.length), q.object.value);
  }
  const symbolen = new Map(
    store
      .getQuads(null, RDFS_LABEL, null, null)
      .filter((q) => q.subject.value.startsWith(UNIT))
      .map((q) => [q.subject.value, q.object.value]),
  );
  return { sjablonen, symbolen };
}

const zinnen = (): Zinnen => (geladen ??= leesZinnen(zinnenTekst));

/** Names of all templates, for tests. */
export const sjabloonnamen = (): string[] => [...zinnen().sjablonen.keys()];

export function heeftSjabloon(naam: string): boolean {
  return zinnen().sjablonen.has(naam);
}

/** Fill the template `zin:<naam>`. */
export function vul(naam: string, gegevens: Sjabloongegevens = {}): string {
  const s = zinnen().sjablonen.get(naam);
  if (s === undefined) throw new Error(`Geen zinssjabloon zin:${naam}`);
  return vulSjabloon(s, gegevens);
}

/** A name inside a sentence: first letter small, unless the first word has more capitals (BSN, I&R-register). */
export function inZin(naam: string): string {
  const eersteWoord = /^\S*/.exec(naam)?.[0] ?? '';
  if (/\p{Lu}/u.test(eersteWoord.slice(1))) return naam;
  return naam.slice(0, 1).toLowerCase() + naam.slice(1);
}

export const hoofdletter = (zin: string): string => (zin ? zin[0]?.toUpperCase() + zin.slice(1) : zin);

/** "a", "a en b", "a, b en c". */
export function lijstTekst(namen: string[]): string {
  return vul('lijst', { lijst: metPlaats(namen.map((naam) => ({ naam }))) });
}

/** Join clauses with "of". */
export function ofTekst(delen: string[]): string {
  return vul('of-lijst', { lijst: metPlaats(delen.map((tekst) => ({ tekst }))) });
}

/** How a QUDT unit reads after a number, such as "kg" (rdfs:label in zinnen.ttl); the local name for an unknown unit. */
export function eenheidSymbool(iri: string | undefined | null): string {
  if (!iri) return '';
  return zinnen().symbolen.get(iri) ?? iri.slice(Math.max(iri.lastIndexOf('/'), iri.lastIndexOf('#')) + 1);
}

export const oordeelTekst = (o: Oordeel): string => vul(`oordeel-${o}`);

// --- Formulas and conditions (Vocabulaire 4.1) ---------------------------------------------------

/** What a sentence needs of a variable: the attribute's name and the symbol of its unit. */
export type Variabelen = Readonly<Record<string, { naam: string; eenheid: string } | undefined>>;

const NIVEAU = { of: 1, en: 2, vergelijking: 3, som: 4, product: 5, unair: 6, primair: 7 } as const;

const OPERATOR: Record<'+' | '-' | '*' | '/', { sjabloon: string; niveau: number }> = {
  '+': { sjabloon: 'operator-plus', niveau: NIVEAU.som },
  '-': { sjabloon: 'operator-min', niveau: NIVEAU.som },
  '*': { sjabloon: 'operator-maal', niveau: NIVEAU.product },
  '/': { sjabloon: 'operator-gedeeld', niveau: NIVEAU.product },
};

const VERGELIJKING: Record<Vergelijker, string> = {
  '=': 'vergelijking-gelijk',
  '<>': 'vergelijking-ongelijk',
  '<': 'vergelijking-kleiner',
  '<=': 'vergelijking-kleinerGelijk',
  '>': 'vergelijking-groter',
  '>=': 'vergelijking-groterGelijk',
};

const TEGENDEEL: Record<Vergelijker, Vergelijker> = { '=': '<>', '<>': '=', '<': '>=', '<=': '>', '>': '<=', '>=': '<' };

const isVergelijker = (o: string): o is Vergelijker => o in VERGELIJKING;

interface Gelezen {
  tekst: string;
  niveau: number;
}

const haakjes = (g: Gelezen, minimaal: number): string => (g.niveau >= minimaal ? g.tekst : `(${g.tekst})`);

/** Unit symbol of a numeric expression, if it has one obvious unit. */
function eenheidVan(k: Knoop, v: Variabelen): string {
  switch (k.soort) {
    case 'variabele':
      return v[k.naam]?.eenheid ?? '';
    case 'min':
      return eenheidVan(k.operand, v);
    case 'functie':
      return ['abs', 'round', 'floor', 'ceil'].includes(k.naam) && k.argumenten[0] ? eenheidVan(k.argumenten[0], v) : '';
    case 'bewerking':
      return k.operator === '+' || k.operator === '-' ? eenheidVan(k.links, v) || eenheidVan(k.rechts, v) : '';
    default:
      return '';
  }
}

/** A number with the unit of the other side of a comparison: "1000 kg". */
function metEenheid(k: Knoop, eenheid: string, v: Variabelen): string {
  const tekst = leesGetal(k, v).tekst;
  return k.soort === 'getal' && eenheid ? `${tekst} ${eenheid}` : tekst;
}

function leesGetal(k: Knoop, v: Variabelen): Gelezen {
  switch (k.soort) {
    case 'getal':
      return { tekst: k.tekst, niveau: NIVEAU.primair };
    case 'constante':
      return { tekst: vul('constante-pi'), niveau: NIVEAU.primair };
    case 'variabele':
      return { tekst: v[k.naam]?.naam ?? k.naam, niveau: NIVEAU.primair };
    case 'functie': {
      const [a, b] = k.argumenten.map((x) => haakjes(leesGetal(x, v), NIVEAU.primair));
      return { tekst: vul(`functie-${k.naam}`, { a: a ?? '', b: b ?? '' }), niveau: NIVEAU.primair };
    }
    case 'min':
      return { tekst: vul('operator-negatief', { a: haakjes(leesGetal(k.operand, v), NIVEAU.unair) }), niveau: NIVEAU.unair };
    case 'niet':
      return leesVoorwaardeIntern(k, v, false);
    case 'bewerking': {
      if (k.operator === '^') {
        const a = haakjes(leesGetal(k.links, v), NIVEAU.primair);
        const b = haakjes(leesGetal(k.rechts, v), NIVEAU.primair);
        return { tekst: vul('operator-macht', { a, b }), niveau: NIVEAU.unair };
      }
      if (k.operator === '+' || k.operator === '-' || k.operator === '*' || k.operator === '/') {
        const { sjabloon, niveau } = OPERATOR[k.operator];
        // Left-associative, as in the grammar: a - (b - c) keeps its parentheses.
        const a = haakjes(leesGetal(k.links, v), niveau);
        const b = haakjes(leesGetal(k.rechts, v), niveau + 1);
        return { tekst: vul(sjabloon, { a, b }), niveau };
      }
      return leesVoorwaardeIntern(k, v, false);
    }
  }
}

function leesVoorwaardeIntern(k: Knoop, v: Variabelen, ontkend: boolean): Gelezen {
  if (k.soort === 'niet') return leesVoorwaardeIntern(k.operand, v, !ontkend);
  if (k.soort === 'bewerking' && isVergelijker(k.operator)) {
    const op = ontkend ? TEGENDEEL[k.operator] : k.operator;
    const eenheid = eenheidVan(k.links, v) || eenheidVan(k.rechts, v);
    const a = k.links.soort === 'getal' ? metEenheid(k.links, eenheid, v) : haakjes(leesGetal(k.links, v), NIVEAU.som);
    const b = k.rechts.soort === 'getal' ? metEenheid(k.rechts, eenheid, v) : haakjes(leesGetal(k.rechts, v), NIVEAU.som);
    return { tekst: vul(VERGELIJKING[op], { a, b }), niveau: NIVEAU.vergelijking };
  }
  if (k.soort === 'bewerking' && (k.operator === 'and' || k.operator === 'or')) {
    // De Morgan when negated: not (a and b) = not a or not b.
    const en = (k.operator === 'and') !== ontkend;
    const niveau = en ? NIVEAU.en : NIVEAU.of;
    const deel = (x: Knoop): string => {
      const g = leesVoorwaardeIntern(x, v, ontkend);
      // Mixed "en" and "of" always get parentheses, so the sentence cannot be read two ways.
      return g.niveau === niveau || g.niveau >= NIVEAU.vergelijking ? g.tekst : `(${g.tekst})`;
    };
    return { tekst: vul(en ? 'operator-en' : 'operator-of', { a: deel(k.links), b: deel(k.rechts) }), niveau };
  }
  if (k.soort === 'variabele') {
    return { tekst: vul(ontkend ? 'waarheid-nee' : 'waarheid-ja', { a: leesGetal(k, v).tekst }), niveau: NIVEAU.vergelijking };
  }
  const g = leesGetal(k, v);
  return ontkend ? { tekst: vul('waarheid-niet', { a: g.tekst }), niveau: NIVEAU.vergelijking } : g;
}

/** A formula read as a phrase: "totaalgewicht gedeeld door aantal dieren". */
export function leesFormule(boom: Knoop, v: Variabelen): string {
  return leesGetal(boom, v).tekst;
}

/**
 * A condition read as a subordinate clause, to follow "als":
 * "gemiddeld gewicht per dier ten hoogste 1000 kg is". With `ontkend` the clause
 * says when the condition is not met: "... hoger is dan 1000 kg".
 */
export function leesVoorwaarde(boom: Knoop, v: Variabelen, ontkend = false): string {
  return leesVoorwaardeIntern(boom, v, ontkend).tekst;
}
