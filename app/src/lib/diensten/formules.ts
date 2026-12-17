// Analysis of a formula or condition as the user typed it (API 3.6, `analyseerFormule`):
// syntax (Vocabulaire 4.1), unknown variable names, and the type check of Vocabulaire 4.3
// with the datatypes of the attribute definitions (DM-027). Used by `bekijk*`, by the
// read functions and by the messages after saving, so all three say the same.
import { controleerType, type Knoop, ontleedFormule, ontleedVoorwaarde, type Ontleding } from '../kern/formule';
import type { Specificatie } from './specificatie';
import { t } from './termen';
import { variabelenVoorZin, zinFormule } from './teruglezen';
import type { FormuleAnalyse, FormuleFout, FormuleSoort, Id } from './typen';
import type { Variabelen } from './zinnen';

const lokaal = (iri: string): string => iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);

/** The datatype IRI of an attribute: the sh:datatype of its definition. */
export function datatypeVan(s: Specificatie, attribuut: string): string | undefined {
  const def = s.attributen.get(attribuut)?.definitie;
  return def ? s.spec.getObjects(def, t('sh', 'datatype'), null)[0]?.value : undefined;
}

/** Attribute IRI per variable name (the local name, PSA 4.1). */
export const attributenOpNaam = (s: Specificatie): Map<string, Id> => new Map([...s.attributen.keys()].map((a) => [lokaal(a), a]));

export interface Formulecontrole {
  analyse: FormuleAnalyse;
  ontleding: Ontleding;
  /** True if only a datatype is still missing (Vocabulaire 4.3: incomplete, not wrong). */
  onvolledig: boolean;
}

/** Lookups of the whole specification a formula check uses: made once when checking many (DM-087). */
export interface Formulecontext {
  opNaam: Map<string, Id>;
  zinVariabelen: () => Variabelen;
}
export function formulecontext(s: Specificatie): Formulecontext {
  let zin: Variabelen | undefined;
  return { opNaam: attributenOpNaam(s), zinVariabelen: () => (zin ??= variabelenVoorZin(s)) };
}

/**
 * Analyse `tekst` as a formula (number) or condition (true or false). For a formula,
 * `berekend` is the attribute the rule computes: its datatype must be numeric, and an
 * integer one needs an integer result (Vocabulaire 4.3, ADR 0012). Pass `context` only
 * while `s` does not change in between.
 */
export function controleerFormule(s: Specificatie, tekst: string, soort: FormuleSoort, berekend?: Id | null, context?: Formulecontext): Formulecontrole {
  const ontleding = soort === 'formule' ? ontleedFormule(tekst) : ontleedVoorwaarde(tekst);
  const leeg = { geldig: false, variabelen: [], zin: '', alleenSparql: null };
  if (!tekst.trim()) {
    return { ontleding, onvolledig: true, analyse: { ...leeg, fouten: [{ begin: 0, eind: 0, tekst: soort === 'formule' ? 'De formule is leeg.' : 'De voorwaarde is leeg.', oordeel: 'Blokkade' }] } };
  }
  if (!ontleding.ok) {
    const p = Math.min(ontleding.fout.positie, tekst.length);
    return { ontleding, onvolledig: false, analyse: { ...leeg, fouten: [{ begin: p, eind: Math.min(tekst.length, p + 1), tekst: ontleding.fout.melding, oordeel: 'Blokkade' }] } };
  }
  const opNaam = context?.opNaam ?? attributenOpNaam(s);
  const positie = (naam: string): number => {
    const m = new RegExp(`(?<![A-Za-z0-9_])${naam}(?![A-Za-z0-9_])`).exec(tekst);
    return m ? m.index : 0;
  };
  const fouten: FormuleFout[] = ontleding.variabelen
    .filter((v) => !opNaam.has(v))
    .map((v) => ({ begin: positie(v), eind: positie(v) + v.length, tekst: `Er is geen attribuut met de variabelenaam ${v}.`, oordeel: 'Blokkade' }));
  let onvolledig = false;
  if (fouten.length === 0) {
    const datatypen = new Map(ontleding.variabelen.map((v) => [v, datatypeVan(s, opNaam.get(v) ?? '')]));
    const uitkomst = soort === 'formule' && berekend ? { naam: lokaal(berekend), datatype: datatypeVan(s, berekend) } : undefined;
    const type = controleerType(ontleding.boom, datatypen, soort === 'formule' ? 'getal' : 'waarheidswaarde', uitkomst);
    if (!type.ok) {
      onvolledig = type.onvolledig;
      for (const f of type.fouten) {
        const begin = f.variabele ? positie(f.variabele) : Math.min(f.positie ?? 0, tekst.length);
        // A message without position or variable is about the whole formula (ADR 0012).
        const heel = !f.variabele && f.positie === undefined;
        const eind = f.variabele ? begin + f.variabele.length : heel ? tekst.length : Math.min(tekst.length, begin + 1);
        // Incomplete is not wrong (Vocabulaire 4.3), but it stops the export all the same,
        // so its verdict is Blokkade (ADR 0010: the verdict says what a message does to the export).
        fouten.push({ begin, eind, tekst: f.melding, oordeel: 'Blokkade' });
      }
    }
  }
  return {
    ontleding,
    onvolledig,
    analyse: {
      geldig: fouten.length === 0,
      fouten,
      variabelen: ontleding.variabelen.flatMap((v) => {
        const a = opNaam.get(v);
        return a ? [s.verwijzing(a)] : [];
      }),
      zin: fouten.length === 0 ? zinFormule(ontleding.boom, soort, context ? context.zinVariabelen() : variabelenVoorZin(s)) : '',
      alleenSparql: null,
    },
  };
}

/** What a condition computes with a used attribute that can fail on its value (ADR 0016). */
export interface Risicodeel {
  soort: 'deling' | 'macht' | 'wortel' | 'logaritme';
  /** The variable name of the used attribute. */
  variabele: string;
}

const variabelenIn = (k: Knoop): string[] => {
  switch (k.soort) {
    case 'variabele':
      return [k.naam];
    case 'functie':
      return k.argumenten.flatMap(variabelenIn);
    case 'bewerking':
      return [...variabelenIn(k.links), ...variabelenIn(k.rechts)];
    case 'min':
    case 'niet':
      return variabelenIn(k.operand);
    default:
      return [];
  }
};

/**
 * The parts of a condition that can fail with the value of a used attribute (ADR 0016): the
 * divisor of `/`, the argument of sqrt, ln and log (both arguments of `log(x; b)`), and the
 * base and exponent of `^`. The tested attribute (`getoetst`, a variable name) does not count:
 * its requirements are not in dct:requires (PSA 4.7). One entry per kind and variable.
 */
export function risicodelen(boom: Knoop, getoetst?: string): Risicodeel[] {
  const uit = new Map<string, Risicodeel>();
  const voeg = (soort: Risicodeel['soort'], k: Knoop) => {
    for (const v of variabelenIn(k)) if (v !== getoetst) uit.set(`${soort} ${v}`, { soort, variabele: v });
  };
  const loop = (k: Knoop): void => {
    if (k.soort === 'bewerking') {
      if (k.operator === '/') voeg('deling', k.rechts);
      if (k.operator === '^') {
        voeg('macht', k.links);
        voeg('macht', k.rechts);
      }
      loop(k.links);
      loop(k.rechts);
    } else if (k.soort === 'functie') {
      if (k.naam === 'sqrt') k.argumenten.forEach((a) => voeg('wortel', a));
      if (k.naam === 'ln' || k.naam === 'log') k.argumenten.forEach((a) => voeg('logaritme', a));
      k.argumenten.forEach(loop);
    } else if (k.soort === 'min' || k.soort === 'niet') loop(k.operand);
  };
  loop(boom);
  return [...uit.values()];
}

const RISICOWERKWOORD: Record<Risicodeel['soort'], string> = {
  deling: 'deelt door',
  macht: 'rekent een macht met',
  wortel: 'neemt de wortel van',
  logaritme: 'neemt de logaritme van',
};

/**
 * The message of ADR 0016, in plain words and without the word Waarschuwing (besluit 7):
 * the consequence (two messages for one error) and the way out (a derivation rule).
 */
export function risicoTekst(soort: Risicodeel['soort'], naam: string): string {
  const n = `‘${naam}’`;
  const deel = soort === 'deling' ? 'die deling' : soort === 'macht' ? 'die macht' : soort === 'wortel' ? 'die wortel' : 'die logaritme';
  return `Deze voorwaarde ${RISICOWERKWOORD[soort]} ${n}. Is ${n} fout, dan krijgt de leverancier twee meldingen voor één fout. Reken ${deel} eerst uit met een afleidingsregel en gebruik die uitkomst hier.`;
}
