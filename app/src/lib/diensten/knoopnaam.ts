// DM-053, DM-084: a node of test data in plain words. The app names nodes itself as a short
// prefix and a number ("t3", "di2"); screens and sentences show "Diertransport 3".

/** The number of a node name the app made ("3" for t3), or the name itself. */
export function knoopNummer(sleutel: string): string {
  return /^[a-z]+(\d+)$/.exec(sleutel)?.[1] ?? sleutel;
}

/** "Diertransport 3" for node t3; a name the app did not make stays as it is. */
export function knoopNaam(gegevensverzameling: string, sleutel: string): string {
  return gegevensverzameling ? `${gegevensverzameling} ${knoopNummer(sleutel)}` : sleutel;
}

/** The letters a node name starts with: "di" for di2. */
export const knoopBegin = (sleutel: string): string => sleutel.match(/^[a-z]+/)?.[0] ?? '';
