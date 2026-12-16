// Reasons for derived data (`Afgeleid.waarom`, PSA 8.1 and 8.4) and summaries of visualisations (PSA 7).
// Interim: API 1 point 6 says sentences come from the Mustache templates in
// app/configuratie/, which the designer writes in DM-013. Until then these few
// reasons are plain code, so the role table can show its "Waarom" column.
import type { Kanaal, Rol } from './typen';

/** PSA 8.4, column "Waarom", e.g. "Komt via geen enkele stroom binnen en staat in het dataproduct. Wordt berekend met de afleidingsregel Gemiddeld gewicht per dier." */
export function waaromRol(binnenVia: string | null, output: boolean, regels: string[] | null): string {
  const binnen = binnenVia ? `Komt binnen via de stroom ${binnenVia}` : 'Komt via geen enkele stroom binnen';
  const uit = output ? 'staat in het dataproduct' : 'staat niet in het dataproduct';
  let zin = `${binnen} en ${uit}.`;
  if (regels !== null) {
    if (regels.length === 0) zin += ' Er is nog geen afleidingsregel die het berekent.';
    else if (regels.length === 1) zin += ` Wordt berekend met de afleidingsregel ${regels[0]}.`;
    else zin += ` Wordt berekend met meer dan één afleidingsregel: ${regels.join(', ')}.`;
  }
  return zin;
}

export function waaromKanaal(stromen: string[]): string {
  if (stromen.length === 0) return 'Het attribuut staat in geen enkele inputstroom.';
  if (stromen.length === 1) return `Het attribuut staat in de stroom ${stromen[0]}.`;
  return `Het attribuut staat in meer stromen: ${stromen.join(', ')}. De berichtstroom gaat voor.`;
}

const ROLWOORD: Record<Rol, string> = {
  Doorgeleverd: 'doorgeleverd',
  'Alleen input': 'alleen input',
  'Intern berekend': 'intern berekend',
  Berekend: 'berekend',
};
const KANAALWOORD: Record<Kanaal, string> = { Bericht: 'een bericht', Opvraging: 'een opvraging', Deskundigenbeoordeling: 'een deskundigenbeoordeling' };

const opsomming = (delen: string[]): string => (delen.length < 2 ? (delen[0] ?? '') : `${delen.slice(0, -1).join(', ')} en ${delen.at(-1)}`);
const aantal = (n: number, enkel: string, meer: string): string => `${n} ${n === 1 ? enkel : meer}`;

/**
 * Text summary of the table of streams and attributes (`RolTabel.samenvatting`, PSA 7), e.g.
 * "6 attributen: 3 doorgeleverd, 2 alleen input en 1 berekend. 1 attribuut komt binnen via een opvraging."
 */
export function samenvattingRollen(rijen: { rol: Rol; kanaal: Kanaal | null; consistentie: number }[]): string {
  if (rijen.length === 0) return 'Er zijn nog geen attributen.';
  const rollen = (Object.keys(ROLWOORD) as Rol[])
    .map((r) => [r, rijen.filter((x) => x.rol === r).length] as const)
    .filter(([, n]) => n > 0)
    .map(([r, n]) => `${n} ${ROLWOORD[r]}`);
  const zinnen = [`${aantal(rijen.length, 'attribuut', 'attributen')}: ${opsomming(rollen)}.`];
  for (const k of ['Opvraging', 'Deskundigenbeoordeling'] as const) {
    const n = rijen.filter((x) => x.kanaal === k).length;
    if (n > 0) zinnen.push(`${aantal(n, 'attribuut komt', 'attributen komen')} binnen via ${KANAALWOORD[k]}.`);
  }
  const fout = rijen.filter((x) => x.consistentie > 0).length;
  if (fout > 0) zinnen.push(`${aantal(fout, 'attribuut heeft', 'attributen hebben')} een melding over de consistentie.`);
  return zinnen.join(' ');
}
