// Files from and to the user's disk (DM-009, API 3.1 `leesBestanden` and 3.10 `bewaarExport`).
// The package is a folder (PSA 5.1); the working file goes next to it as app/werkbestand.ttl,
// as in voorbeelden/diertransport/, and is not part of the package (it is no dct:hasPart).
import { dienstFout } from './fout';
import type { Bestanden, Export } from './typen';
import { maakZip } from './zip';

export const WERKBESTAND = 'app/werkbestand.ttl';

/** What leesBestanden needs of a File: in a browser a File, in tests a plain object. */
export interface GekozenBestand {
  name: string;
  webkitRelativePath: string;
  text(): Promise<string>;
}

/**
 * A chosen folder to text. Paths come from webkitRelativePath, with the folder of pakket.ttl
 * as root (the shallowest one if there are several); other files outside it and files that
 * are not Turtle are left out.
 */
export async function leesBestanden(bestanden: ArrayLike<GekozenBestand>): Promise<{ pakket: Bestanden; werkbestand?: string }> {
  const lijst = Array.from(bestanden);
  if (lijst.length === 0 || lijst.some((b) => !b.webkitRelativePath))
    throw dienstFout('ongeldig-bestand', 'Kies de map van het pakket, niet losse bestanden.');
  const paden = lijst.map((b) => b.webkitRelativePath.split('\\').join('/'));
  const wortels = paden
    .filter((p) => p === 'pakket.ttl' || p.endsWith('/pakket.ttl'))
    .map((p) => p.slice(0, p.length - 'pakket.ttl'.length))
    .sort((a, b) => a.split('/').length - b.split('/').length);
  const wortel = wortels[0];
  if (wortel === undefined) throw dienstFout('ongeldig-bestand', 'In deze map staat geen pakket.ttl.');

  const pakket: Bestanden = {};
  let werkbestand: string | undefined;
  for (const [i, b] of lijst.entries()) {
    const pad = paden[i] ?? '';
    if (!pad.startsWith(wortel) || !pad.endsWith('.ttl')) continue;
    const relatief = pad.slice(wortel.length);
    let tekst: string;
    try {
      tekst = await b.text();
    } catch {
      throw dienstFout('ongeldig-bestand', `${relatief} is niet te lezen.`);
    }
    if (relatief === WERKBESTAND) werkbestand = tekst;
    else pakket[relatief] = tekst;
  }
  return werkbestand === undefined ? { pakket } : { pakket, werkbestand };
}

/** The files of an export in one folder: the package, and apart from it the working file. */
export const exportBestanden = (uitkomst: Export): Bestanden => ({ ...uitkomst.pakket, [WERKBESTAND]: uitkomst.werkbestand });

/** Folder name: the package name in lower case with hyphens, and the version. */
export function mapnaam(naam: string, versie: string): string {
  const basis = naam
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${basis || 'specificatie'}-${versie}`;
}

interface MapSchrijver {
  getDirectoryHandle(naam: string, opties: { create: boolean }): Promise<MapSchrijver>;
  getFileHandle(naam: string, opties: { create: boolean }): Promise<{
    createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
  }>;
}

type MetMapkiezer = { showDirectoryPicker?: (opties?: { mode?: 'readwrite' }) => Promise<MapSchrijver> };

async function schrijfInMap(map: MapSchrijver, bestanden: Bestanden): Promise<void> {
  for (const [pad, tekst] of Object.entries(bestanden)) {
    const delen = pad.split('/');
    const naam = delen.pop() ?? pad;
    let doel = map;
    for (const deel of delen) doel = await doel.getDirectoryHandle(deel, { create: true });
    const w = await (await doel.getFileHandle(naam, { create: true })).createWritable();
    await w.write(tekst);
    await w.close();
  }
}

/**
 * Save an export: into a folder the user picks where the browser can (File System Access API),
 * else as a ZIP download with the folder inside. A cancelled folder choice saves nothing.
 */
export async function bewaarOpSchijf(uitkomst: Export, naam: string): Promise<void> {
  const bestanden = exportBestanden(uitkomst);
  const map = mapnaam(naam, uitkomst.versie);
  const venster = (typeof window === 'undefined' ? undefined : window) as (Window & MetMapkiezer) | undefined;
  try {
    if (venster?.showDirectoryPicker) {
      let gekozen: MapSchrijver;
      try {
        gekozen = await venster.showDirectoryPicker({ mode: 'readwrite' });
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        throw e;
      }
      await schrijfInMap(await gekozen.getDirectoryHandle(map, { create: true }), bestanden);
      return;
    }
    if (typeof document === 'undefined') throw new Error('Geen browser om het bestand in te bewaren.');
    const zip = maakZip(Object.fromEntries(Object.entries(bestanden).map(([p, t]) => [`${map}/${p}`, t])));
    const url = URL.createObjectURL(new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${map}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    throw dienstFout('opslag', `De export is niet bewaard: ${e instanceof Error ? e.message : String(e)}`);
  }
}
