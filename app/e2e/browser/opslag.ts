// Entry for the browser test of DM-009: the services with IndexedDB, as in the app.
import { maakDiensten, type Bestanden, type Kop, type RecenteSpecificatie } from '../../src/lib/diensten';
import { Specificatie } from '../../src/lib/diensten/specificatie';
import { genereer, testbestandenVan } from '../../src/lib/kern';

export interface Export {
  versie: string;
  pakket: Bestanden;
  werkbestand: string;
}

declare global {
  interface Window {
    dm009: {
      open(pakket: Bestanden, werkbestand: string | undefined): Promise<{ kop: Kop; recent: RecenteSpecificatie[] }>;
      heropen(): Promise<{ kop: Kop; recent: RecenteSpecificatie[]; samenvatting: string; blijvend: boolean }>;
      exporteer(pakket: Bestanden, werkbestand: string | undefined): Export;
      bewaar(e: Export, pakket: Bestanden, werkbestand: string | undefined): Promise<void>;
      leesMap(invoer: HTMLInputElement): Promise<Export>;
    };
  }
}

/** The package as the generator makes it; the services' `exporteer` comes with DM-023. */
function exporteer(pakket: Bestanden, werkbestand: string | undefined): Export {
  const s = new Specificatie(pakket, werkbestand);
  const g = genereer(
    {
      spec: s.spec,
      manifest: s.manifest,
      testbestanden: new Map(testbestandenVan(s.manifest).map((p) => [p, s.testdata(p)])),
      werkbestand: s.werkbestand,
    },
    { versie: '2.1.0', datum: '2026-12-16' },
  );
  if (!g.ok) throw new Error(g.blokkades.map((b) => b.tekst).join('\n'));
  return { versie: '2.1.0', pakket: g.pakket, werkbestand: g.werkbestand };
}

window.dm009 = {
  async open(pakket, werkbestand) {
    const d = maakDiensten();
    const { kop } = await d.openPakket(pakket, werkbestand);
    return { kop, recent: await d.recenteSpecificaties() };
  },
  async heropen() {
    const d = maakDiensten();
    const recent = await d.recenteSpecificaties();
    const kop = await d.openRecent(recent[0]?.id ?? '');
    const run = await d.draaiTestgevallen();
    return { kop, recent, samenvatting: run.samenvatting, blijvend: (await navigator.storage.persisted()) };
  },
  exporteer,
  async bewaar(e, pakket, werkbestand) {
    const d = maakDiensten();
    await d.openPakket(pakket, werkbestand);
    await d.bewaarExport(e);
  },
  async leesMap(invoer) {
    const d = maakDiensten();
    const gelezen = await d.leesBestanden(invoer.files ?? []);
    await d.openPakket(gelezen.pakket, gelezen.werkbestand);
    return exporteer(gelezen.pakket, gelezen.werkbestand);
  },
};
