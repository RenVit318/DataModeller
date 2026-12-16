// Reasons for derived data (`Afgeleid.waarom`, PSA 8.1 and 8.4).
// Interim: API 1 point 6 says sentences come from the Mustache templates in
// app/configuratie/, which the designer writes in DM-013. Until then these few
// reasons are plain code, so the role table can show its "Waarom" column.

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
