// Whether a kind of check fits the tested attribute (DM-055, DM-060, DM-074): through which
// stream the attribute comes in (ADR 0004, dm:stroomtype) and its datatype (PSA 4.1). The
// same rule filters `soortenControle` and gives the message on a saved requirement whose
// kind does not fit. The datatype part follows the SHACL constraint components of the kind:
// a kind with only lengths or a pattern needs text, one with only bounds needs something that
// can be ordered. A kind with other components too (Externe beoordeling: sh:in) fits any.
import type { CatalogusSoort } from './catalogus';
import { lokaleNaam, type Specificatie } from './specificatie';
import { NS } from './termen';
import type { DatatypeCode, Kanaal } from './typen';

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
  if (!pastBijStroom(s, attribuut, k)) return waaromAndereStroom(s, naam, info.input, k);
  return null;
}

/** What a stream of a channel brings, in plain words (DM-085). */
const OVER: Record<Kanaal, string> = {
  Bericht: 'een bericht van de leverancier',
  Opvraging: 'een opvraging bij een andere partij',
  Deskundigenbeoordeling: 'het oordeel van een deskundige',
};
const opsomming = (xs: string[], en = 'en'): string => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} ${en} ${xs[xs.length - 1]}`);

/**
 * Why a kind belongs to another stream (DM-085): the streams the attribute comes in through,
 * what they bring, and what the kind is about, so the user sees which choice would fit.
 */
function waaromAndereStroom(s: Specificatie, naam: string, input: { iri: string; kanaal: Kanaal | null }[], k: CatalogusSoort): string {
  const stromen = input.map((x) => `‘${s.naam(x.iri) || lokaleNaam(x.iri)}’ (${OVER[x.kanaal ?? 'Bericht']})`);
  const via = `${naam} komt binnen via ${stromen.length > 1 ? 'de stromen' : 'de stroom'} ${opsomming(stromen)}`;
  const extern = k.stroomtypen.filter((st): st is Exclude<Kanaal, 'Bericht'> => st !== 'Bericht');
  const leestExtern = !k.stroomtypen.includes('Bericht') && k.parameters.some((p) => p.soort === 'attribuut');
  if (leestExtern) {
    const viaBericht = input.some((x) => (x.kanaal ?? 'Bericht') === 'Bericht');
    const wat = opsomming(extern.map((st) => OVER[st]), 'of');
    return viaBericht
      ? `${k.naam} past niet bij ${naam}: ${k.naam} toetst een waarde uit het bericht tegen ${wat}, en die stroom is er nog niet. Neem eerst een stroom op voor ${wat}.`
      : `${k.naam} past niet bij ${naam}: ${via}, en ${k.naam} toetst een waarde uit een bericht van de leverancier. Kies een attribuut uit het bericht, of een andere soort controle.`;
  }
  const over = opsomming(k.stroomtypen.map((st) => OVER[st]), 'of');
  return `${k.naam} past niet bij ${naam}: ${via}, en ${k.naam} gaat over ${over}. Kies een andere soort controle.`;
}
