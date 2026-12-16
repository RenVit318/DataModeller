// Entry for the browser test of DM-012: compares the specification the test entered through
// the UI, as the app keeps it in IndexedDB, with the example Diertransport. The renaming of
// the IRIs the app chooses itself comes from building the example through the services
// (DM-023), in memory, so the comparison is the same as in tests/integratie/diensten-wijzigen.
import { geheugenOpslag, indexedDbOpslag, maakDiensten, type Bestanden } from '../../src/lib/diensten';
import { Specificatie } from '../../src/lib/diensten/specificatie';
import { bouwVoorbeeld } from '../../tests/integratie/diertransport';
import { graaf } from '../../tests/integratie/graaf';

declare global {
  interface Window {
    vergelijkMetVoorbeeld: (pakket: Bestanden, werkbestand: string) => Promise<{ bestanden: string[]; verschillen: string[] }>;
  }
}

window.vergelijkMetVoorbeeld = async (pakket, werkbestand) => {
  const opslag = indexedDbOpslag();
  const [laatste] = await opslag.lijst();
  if (!laatste) throw new Error('Geen opgeslagen specificatie');
  const record = await opslag.lees(laatste.id);
  if (!record) throw new Error('Opgeslagen specificatie niet te lezen');
  const { hernoem } = await bouwVoorbeeld(maakDiensten({ opslag: geheugenOpslag() }));
  const verwacht = graaf(new Specificatie(pakket, werkbestand));
  const gekregen = graaf(new Specificatie(record.pakket, record.werkbestand), hernoem);
  const verschillen: string[] = [];
  for (const bestand of new Set([...Object.keys(verwacht), ...Object.keys(gekregen)])) {
    const a = new Set(verwacht[bestand] ?? []);
    const b = new Set(gekregen[bestand] ?? []);
    for (const r of a) if (!b.has(r)) verschillen.push(`${bestand} ontbreekt: ${r}`);
    for (const r of b) if (!a.has(r)) verschillen.push(`${bestand} extra: ${r}`);
  }
  return { bestanden: Object.keys(gekregen).sort(), verschillen };
};
