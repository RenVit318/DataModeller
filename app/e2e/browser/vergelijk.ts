// Entry for the browser test of DM-012: compares the specification the test entered through
// the UI, as the app keeps it in IndexedDB, with the example Diertransport. The renaming of
// the IRIs the app chooses itself comes from building the example through the services
// (DM-023), in memory, so the comparison is the same as in tests/integratie/diensten-wijzigen.
import { geheugenOpslag, indexedDbOpslag, maakDiensten, type Bestanden } from '../../src/lib/diensten';
import { Specificatie } from '../../src/lib/diensten/specificatie';
import { bouwVoorbeeld, ex } from '../../tests/integratie/diertransport';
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
  // The app names the nodes of test data itself (DM-053): "d" for Diertransport and "di" for
  // Dier, numbered in the order the test enters them. These are IRIs the app chooses, so they
  // are renamed to those of the example like the other IRIs above.
  const knopen: Record<string, string> = {
    d1: 't1', d2: 't2', d3: 't3', d4: 't5', d5: 't4',
    di1: 'd1', di2: 'd2', di3: 'd3', di4: 'd7', di5: 'd4', di6: 'd5', di7: 'd6',
  };
  for (const [app, voorbeeld] of Object.entries(knopen)) hernoem.set(ex(app), ex(voorbeeld));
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
