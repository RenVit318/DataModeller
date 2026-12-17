// Whether a kind of check fits the tested attribute (DM-055, DM-060, DM-074): through which
// stream the attribute comes in (ADR 0004, dm:stroomtype) and its datatype (PSA 4.1). The
// same rule filters `soortenControle` and gives the message on a saved requirement whose
// kind does not fit. The datatype part follows the SHACL constraint components of the kind:
// a kind with only lengths or a pattern needs text, one with only bounds needs something that
// can be ordered. A kind with other components too (Externe beoordeling: sh:in) fits any.
import type { CatalogusSoort } from './catalogus';
import { lokaleNaam, type Specificatie } from './specificatie';
import { NS } from './termen';
import type { DatatypeCode } from './typen';

const TEKST: DatatypeCode[] = ['tekst', 'webadres'];
const ORDENBAAR: DatatypeCode[] = ['geheelGetal', 'decimaal', 'hoeveelheid', 'bedrag', 'datum', 'datumTijd'];
const OP_TEKST = ['PatternConstraintComponent', 'MinLengthConstraintComponent', 'MaxLengthConstraintComponent'].map((x) => NS.sh + x);
const OP_VOLGORDE = ['MinInclusiveConstraintComponent', 'MaxInclusiveConstraintComponent', 'MinExclusiveConstraintComponent', 'MaxExclusiveConstraintComponent'].map((x) => NS.sh + x);

/** The datatypes a kind of check fits, or null if it fits every datatype. */
export function datatypenVoor(k: CatalogusSoort): DatatypeCode[] | null {
  const cs = k.constraintComponenten;
  if (cs.length === 0) return null;
  if (cs.every((c) => OP_TEKST.includes(c))) return TEKST;
  if (cs.every((c) => OP_VOLGORDE.includes(c))) return ORDENBAAR;
  return null;
}

/**
 * A kind runs on the stream named by its stream types. Most test an attribute of that stream
 * itself (Bericht kinds, Externe beoordeling). A kind that reads an attribute of an external
 * stream (a parameter for an attribute, such as the requested yes/no of a Referentiecontrole)
 * tests a value from the message against that stream: it fits an attribute that comes in
 * through a message, when the specification has such an external stream (DM-055).
 */
export function pastBijStroom(s: Specificatie, attribuut: string, k: CatalogusSoort): boolean {
  const kanalen = new Set(s.attributen.get(attribuut)?.input.map((x) => x.kanaal ?? 'Bericht') ?? []);
  const leestExtern = !k.stroomtypen.includes('Bericht') && k.parameters.some((p) => p.soort === 'attribuut');
  if (!leestExtern) return k.stroomtypen.some((st) => kanalen.has(st));
  return kanalen.has('Bericht') && s.stromen.some((x) => x.kanaal !== null && k.stroomtypen.includes(x.kanaal));
}

export function pastBijDatatype(s: Specificatie, attribuut: string, k: CatalogusSoort): boolean {
  const passend = datatypenVoor(k);
  return passend === null || !s.attributen.has(attribuut) || passend.includes(s.attribuutInvoer(attribuut).datatype);
}

export const past = (s: Specificatie, attribuut: string, k: CatalogusSoort): boolean => pastBijStroom(s, attribuut, k) && pastBijDatatype(s, attribuut, k);

const DATATYPENAAM: Partial<Record<DatatypeCode, string>> = {
  janee: 'ja/nee',
  geheelGetal: 'een geheel getal',
  decimaal: 'een decimaal getal',
  hoeveelheid: 'een hoeveelheid',
  bedrag: 'een bedrag',
  tekst: 'een tekst',
  datum: 'een datum',
  datumTijd: 'een datum met tijd',
  duur: 'een duur',
  webadres: 'een webadres',
  waardelijst: 'een waarde uit een waardelijst',
  verwijzing: 'een verwijzing',
};

/**
 * Why a kind does not fit the attribute, in plain Dutch, or null if it fits. Only for an
 * attribute that comes in: a requirement on one that does not has its own message (PSA 4.2).
 */
export function waaromPastNiet(s: Specificatie, attribuut: string, k: CatalogusSoort): string | null {
  const info = s.attributen.get(attribuut);
  if (!info || info.input.length === 0) return null;
  const naam = s.naam(attribuut) || lokaleNaam(attribuut);
  if (!pastBijDatatype(s, attribuut, k)) {
    const wat = DATATYPENAAM[s.attribuutInvoer(attribuut).datatype] ?? 'dit datatype';
    const nodig = datatypenVoor(k) === TEKST ? 'alleen bij een tekst of webadres' : 'alleen bij een getal, hoeveelheid, bedrag of datum';
    return `${k.naam} past niet bij ${naam}: dat is ${wat}, en ${k.naam} past ${nodig}. Kies een andere soort controle.`;
  }
  if (!pastBijStroom(s, attribuut, k)) {
    return `${k.naam} past niet bij ${naam}: die soort hoort bij een andere stroom dan waarlangs ${naam} binnenkomt. Kies een andere soort controle.`;
  }
  return null;
}
