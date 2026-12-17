// DM-053: the app names the nodes of test data itself and shows them in plain language, so
// the user never types or looks up a node name such as "t1".
import type { Id, Knoop, TestFormulier } from '../diensten';

/** A node name in use: its name and the data collection it belongs to. */
export interface BezetteKnoop {
  sleutel: string;
  gegevensverzameling: Id;
}

const letters = (s: string) => s.match(/^[a-z]+/)?.[0] ?? '';

/**
 * A free node name for a data collection, unique over all test data of the specification so an
 * expected message points at one node only. The name is a short prefix of the collection's
 * name and the next free number, e.g. "d3" for a third Diertransport. Each collection keeps
 * its own prefix ("d" for Diertransport, "di" for Dier), so the number counts per collection.
 */
export function vrijeSleutel(bezet: Iterable<BezetteKnoop>, gegevensverzameling: Id, naam: string): string {
  const knopen = [...bezet];
  const sleutels = new Set(knopen.map((k) => k.sleutel));
  const eigen = knopen.find((k) => k.gegevensverzameling === gegevensverzameling && letters(k.sleutel));
  let begin = eigen ? letters(eigen.sleutel) : '';
  if (!begin) {
    const anderen = new Set(knopen.filter((k) => k.gegevensverzameling !== gegevensverzameling).map((k) => letters(k.sleutel)));
    const slug = naam.toLowerCase().replace(/[^a-z]/g, '') || 'k';
    for (let i = 1; !begin || anderen.has(begin); i++) begin = i <= slug.length ? slug.slice(0, i) : `${slug}${'x'.repeat(i - slug.length)}`;
  }
  let n = 1;
  while (sleutels.has(`${begin}${n}`)) n++;
  return `${begin}${n}`;
}

/** "Diertransport 3" for node t3; a name the app did not make stays as it is. */
export function knoopNaam(gegevensverzameling: string, sleutel: string): string {
  const nummer = /^[a-z]+(\d+)$/.exec(sleutel)?.[1];
  return `${gegevensverzameling} ${nummer ?? sleutel}`;
}

/**
 * The values a new node starts with: a required yes/no field that the supplier fills is "Ja"
 * rather than empty, so the form does not start with a value the delivery would never have.
 * A value requested from another party ("alsof opgevraagd bij") stays empty: test data often
 * leave it out because the test does not need it, as in the example Diertransport.
 * "Niet ingevuld" stays a choice, for test data about a missing value.
 */
export function beginWaarden(formulier: TestFormulier, gegevensverzameling: Id): Knoop['waarden'] {
  const groep = formulier.perGegevensverzameling.find((g) => g.gegevensverzameling.id === gegevensverzameling);
  return (groep?.velden ?? [])
    .filter((v) => v.soort === 'janee' && v.verplicht && !v.wordtBerekend && !v.alsofOpgevraagdBij)
    .map((v) => ({ attribuut: v.attribuut.id, waarden: [{ soort: 'janee' as const, waarde: true }] }));
}
