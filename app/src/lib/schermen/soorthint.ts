// DM-072: why only some kinds of check fit an attribute that does not come in through the
// message of the supplier, but is requested from another party (Opvraging) or judged by an
// expert (Deskundigenbeoordeling). The hint names the stream and the reason, in plain words.
import type { Kanaal, SoortControle } from '../diensten';

const VAN: Record<Exclude<Kanaal, 'Bericht'>, string> = {
  Opvraging: 'wordt opgevraagd bij een andere partij',
  Deskundigenbeoordeling: 'is het oordeel van een deskundige',
};

const opsomming = (namen: string[]) =>
  namen.length <= 1 ? (namen[0] ?? '') : `${namen.slice(0, -1).join(', ')} en ${namen[namen.length - 1]}`;
const tussen = (n: string) => `‘${n}’`;

/**
 * The hint under Soort controle for an attribute from an external stream, or null for one
 * from the message (the list then needs no reason beyond "the kinds that fit").
 */
export function externeHint(
  attribuut: string,
  stroom: { naam: string; kanaal: Kanaal | null } | null,
  passend: SoortControle[],
  alle: SoortControle[],
): string | null {
  if (!stroom || !stroom.kanaal || stroom.kanaal === 'Bericht' || passend.length === 0) return null;
  const namen = passend.map((s) => tussen(s.naam));
  const zin = [
    `${tussen(attribuut)} zit niet in het bericht van de leverancier: het ${VAN[stroom.kanaal]}, via de stroom ${tussen(stroom.naam)}.`,
    `Grenzen of een patroon op het bericht gaan er dus niet over; je legt vast welke antwoorden van die stroom goed zijn.`,
    `Daarom ${passend.length === 1 ? 'past' : 'passen'} hier alleen ${opsomming(namen)}.`,
  ];
  // Kinds that use this stream to check a value from the message, such as Referentiecontrole.
  const viaBericht = alle.filter((s) => s.stroomtypen.includes(stroom.kanaal as Kanaal) && !passend.some((p) => p.id === s.id));
  if (viaBericht.length) {
    zin.push(`Wil je een waarde uit het bericht tegen ${tussen(stroom.naam)} toetsen? Kies dan dat attribuut uit het bericht en ${opsomming(viaBericht.map((s) => tussen(s.naam)))}.`);
  }
  return zin.join(' ');
}
