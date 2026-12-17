// Analysis of a formula or condition as the user typed it (API 3.6, `analyseerFormule`):
// syntax (Vocabulaire 4.1), unknown variable names, and the type check of Vocabulaire 4.3
// with the datatypes of the attribute definitions (DM-027). Used by `bekijk*`, by the
// read functions and by the messages after saving, so all three say the same.
import { controleerType, ontleedFormule, ontleedVoorwaarde, type Ontleding } from '../kern/formule';
import type { Specificatie } from './specificatie';
import { t } from './termen';
import { variabelenVoorZin, zinFormule } from './teruglezen';
import type { FormuleAnalyse, FormuleFout, FormuleSoort, Id } from './typen';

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

/**
 * Analyse `tekst` as a formula (number) or condition (true or false). For a formula,
 * `berekend` is the attribute the rule computes: its datatype must be numeric, and an
 * integer one needs an integer result (Vocabulaire 4.3, ADR 0012).
 */
export function controleerFormule(s: Specificatie, tekst: string, soort: FormuleSoort, berekend?: Id | null): Formulecontrole {
  const ontleding = soort === 'formule' ? ontleedFormule(tekst) : ontleedVoorwaarde(tekst);
  const leeg = { geldig: false, variabelen: [], zin: '', alleenSparql: null };
  if (!tekst.trim()) {
    return { ontleding, onvolledig: true, analyse: { ...leeg, fouten: [{ begin: 0, eind: 0, tekst: soort === 'formule' ? 'De formule is leeg.' : 'De voorwaarde is leeg.', oordeel: 'Blokkade' }] } };
  }
  if (!ontleding.ok) {
    const p = Math.min(ontleding.fout.positie, tekst.length);
    return { ontleding, onvolledig: false, analyse: { ...leeg, fouten: [{ begin: p, eind: Math.min(tekst.length, p + 1), tekst: ontleding.fout.melding, oordeel: 'Blokkade' }] } };
  }
  const opNaam = attributenOpNaam(s);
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
      zin: fouten.length === 0 ? zinFormule(ontleding.boom, soort, variabelenVoorZin(s)) : '',
      alleenSparql: null,
    },
  };
}
