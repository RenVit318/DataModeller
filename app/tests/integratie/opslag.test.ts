// Integration test for DM-009 (Klaar als: export and then import give isomorphic graphs,
// PSA B2), and for local storage, reading a chosen folder and the ZIP of an export.
import { fileURLToPath } from 'node:url';
import { crc32 as nodeCrc32 } from 'node:zlib';
import type { Store } from 'n3';
import { isomorphic } from 'rdf-isomorphic';
import { describe, expect, it } from 'vitest';
import { type Bestanden, geheugenOpslag, isDienstFout, maakDiensten, type Opslag } from '../../src/lib/diensten';
import { momentopname } from '../../src/lib/diensten/momentopname';
import { exportBestanden, type GekozenBestand, leesBestanden, mapnaam } from '../../src/lib/diensten/schijf';
import { Specificatie } from '../../src/lib/diensten/specificatie';
import { crc32, maakZip } from '../../src/lib/diensten/zip';
import { genereer, testbestandenVan } from '../../src/lib/kern';
import { leesMap } from '../bestanden';
import { leesZip } from '../zip';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
// The version and date of the example, so export changes nothing in pakket.ttl.
const OPTIES = { versie: '2.1.0', datum: '2026-12-16' };

const quads = (s: Store) => s.getQuads(null, null, null, null);

/** Graphs of a specification that differ from those of another one (empty: all isomorphic). */
function verschillen(a: Specificatie, b: Specificatie): string[] {
  const fout: string[] = [];
  const vergelijk = (naam: string, x: Store, y: Store) => {
    if (x.size !== y.size || !isomorphic(quads(x), quads(y))) fout.push(`${naam}: ${x.size} tegen ${y.size} triples, niet isomorf`);
  };
  vergelijk('specificatie', a.spec, b.spec);
  vergelijk('manifest', a.manifest, b.manifest);
  vergelijk('werkbestand', a.werkbestand, b.werkbestand);
  const testbestanden = testbestandenVan(a.manifest);
  expect(testbestanden).toEqual(testbestandenVan(b.manifest));
  for (const p of testbestanden) vergelijk(p, a.testdata(p), b.testdata(p));
  return fout;
}

function exporteer(spec: Specificatie) {
  const g = genereer(
    {
      spec: spec.spec,
      manifest: spec.manifest,
      testbestanden: new Map(testbestandenVan(spec.manifest).map((p) => [p, spec.testdata(p)])),
      werkbestand: spec.werkbestand,
    },
    OPTIES,
  );
  if (!g.ok) throw new Error(g.blokkades.map((b) => b.tekst).join('\n'));
  return { versie: OPTIES.versie, pakket: g.pakket, werkbestand: g.werkbestand };
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return isDienstFout(e) ? e.code : `geen DienstFout: ${String(e)}`;
  }
  return 'geen fout';
}

/** Every array sorted, recursively: for comparing lists whose order RDF does not fix. */
function zonderVolgorde(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(zonderVolgorde).sort((p, q) => JSON.stringify(p).localeCompare(JSON.stringify(q)));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, zonderVolgorde(v)]));
  return x;
}

/** Files as a browser gives them for a chosen folder. */
const gekozen = (bestanden: Bestanden, map: string): GekozenBestand[] =>
  Object.entries(bestanden).map(([p, t]) => ({
    name: p.split('/').pop() ?? p,
    webkitRelativePath: `${map}/${p}`,
    text: async () => t,
  }));

describe('Klaar als: export en daarna import geeft isomorfe grafen (B2)', () => {
  it('het voorbeeld Diertransport: specificatie, manifest, werkbestand en alle testbestanden', () => {
    const origineel = new Specificatie(pakket, werkbestand);
    const uit = exporteer(origineel);
    const terug = new Specificatie(uit.pakket, uit.werkbestand);
    expect(verschillen(origineel, terug)).toEqual([]);
    expect(terug.zonderWerkbestand).toBe(false);
  });

  it('ook via de schijf: de map van de export, gekozen en ingelezen met leesBestanden', async () => {
    const origineel = new Specificatie(pakket, werkbestand);
    const uit = exporteer(origineel);
    const map = mapnaam('Diertransport', uit.versie);
    const gelezen = await leesBestanden(gekozen(exportBestanden(uit), map));
    expect(gelezen.werkbestand).toBe(uit.werkbestand);
    expect(Object.keys(gelezen.pakket).sort()).toEqual(Object.keys(uit.pakket).sort());
    expect(verschillen(origineel, new Specificatie(gelezen.pakket, gelezen.werkbestand))).toEqual([]);
  });

  it('een tweede export van het ingelezen pakket geeft dezelfde bestanden', () => {
    const eerste = exporteer(new Specificatie(pakket, werkbestand));
    const tweede = exporteer(new Specificatie(eerste.pakket, eerste.werkbestand));
    expect(tweede).toEqual(eerste);
  });
});

describe('lokale kopie (momentopname)', () => {
  it('geeft na teruglezen isomorfe grafen, met en zonder werkbestand', () => {
    for (const w of [werkbestand, undefined]) {
      const origineel = new Specificatie(pakket, w);
      const kopie = momentopname(origineel);
      const terug = new Specificatie(kopie.pakket, kopie.werkbestand);
      expect(verschillen(origineel, terug)).toEqual([]);
      expect(terug.zonderWerkbestand).toBe(w === undefined);
    }
  });

  it('neemt een gewijzigde testgraaf over, niet de oorspronkelijke tekst', () => {
    const s = new Specificatie(pakket, werkbestand);
    const pad = testbestandenVan(s.manifest)[0] ?? '';
    const data = s.testdata(pad);
    data.removeQuads(quads(data).slice(0, 1));
    const terug = new Specificatie(momentopname(s).pakket, undefined);
    expect(terug.testdata(pad).size).toBe(data.size);
  });
});

describe('diensten: lokaal bewaren en recente specificaties', () => {
  it('bewaart bij openen; openRecent in een nieuwe sessie geeft dezelfde specificatie', async () => {
    const opslag = geheugenOpslag();
    let klok = Date.parse('2026-12-16T12:00:00Z');
    const nu = () => new Date((klok += 60_000));
    const a = maakDiensten({ opslag, nu });
    await a.openPakket(pakket, werkbestand);
    const recent = await a.recenteSpecificaties();
    expect(recent).toHaveLength(1);
    expect(recent[0]?.naam).toBe((await a.kop()).naam);
    expect(recent[0]?.laatstGeopend).toBe('2026-12-16T12:01:00.000Z');

    // A new session (page reload) on the same storage.
    const b = maakDiensten({ opslag, nu });
    const gezien: number[] = [];
    b.opWijziging((w) => gezien.push(w.versie));
    const kop = await b.openRecent(recent[0]?.id ?? '');
    expect(gezien).toEqual([1]);
    expect(kop).toEqual(await a.kop());
    // Lists follow the order of the triples in the store, which RDF does not fix and the stored
    // copy changes; compare them as sets.
    expect(zonderVolgorde(await b.leesAfspraak())).toEqual(zonderVolgorde(await a.leesAfspraak()));
    expect(zonderVolgorde(await b.lijstEisen())).toEqual(zonderVolgorde(await a.lijstEisen()));
    expect(zonderVolgorde(await b.lijstAfleidingsregels())).toEqual(zonderVolgorde(await a.lijstAfleidingsregels()));
    expect(zonderVolgorde(await b.tabelStromenEnAttributen())).toEqual(zonderVolgorde(await a.tabelStromenEnAttributen()));
    expect(zonderVolgorde(await b.boomGegevens())).toEqual(zonderVolgorde(await a.boomGegevens()));
    expect(zonderVolgorde(await b.lijstTestgevallen())).toEqual(zonderVolgorde(await a.lijstTestgevallen()));
    expect((await b.draaiTestgevallen()).samenvatting).toBe('9 van 9 testgevallen geslaagd');
    // Reopening updates when it was last opened; it stays one entry.
    expect(await b.recenteSpecificaties()).toEqual([{ ...recent[0], laatstGeopend: '2026-12-16T12:02:00.000Z' }]);
  });

  it('elk geopend pakket is een eigen lokale specificatie, nieuwste eerst', async () => {
    let klok = 0;
    const d = maakDiensten({ opslag: geheugenOpslag(), nu: () => new Date(Date.UTC(2026, 11, 16) + (klok += 1000)) });
    await d.openPakket(pakket, werkbestand);
    await d.openPakket(pakket, undefined);
    const recent = await d.recenteSpecificaties();
    expect(recent).toHaveLength(2);
    expect((recent[0]?.laatstGeopend ?? '') > (recent[1]?.laatstGeopend ?? '')).toBe(true);
    expect(recent[0]?.id).not.toBe(recent[1]?.id);
  });

  it('vraagt eenmaal om blijvende opslag', async () => {
    let gevraagd = 0;
    const opslag: Opslag = { ...geheugenOpslag(), vraagBlijvend: async () => (gevraagd++, true) };
    const d = maakDiensten({ opslag });
    await d.openPakket(pakket, werkbestand);
    await d.openPakket(pakket, werkbestand);
    expect(gevraagd).toBe(1);
  });

  it('een onbekende id geeft onbekend-id; mislukt bewaren geeft opslag en laat de open specificatie staan', async () => {
    const d = maakDiensten({ opslag: geheugenOpslag() });
    expect(await code(d.openRecent('urn:uuid:onbekend'))).toBe('onbekend-id');
    await d.openPakket(pakket, werkbestand);
    const kop = await d.kop();

    const kapot: Opslag = { ...geheugenOpslag(), bewaar: async () => Promise.reject(new Error('schijf vol')) };
    const e = maakDiensten({ opslag: kapot });
    expect(await code(e.openPakket(pakket, werkbestand))).toBe('opslag');
    expect(await code(e.kop())).toBe('geen-specificatie');
    expect(await d.kop()).toEqual(kop);
  });
});

describe('leesBestanden', () => {
  it('neemt de map van pakket.ttl als wortel en het werkbestand apart', async () => {
    const extra = [...gekozen(alles, 'export/diertransport'), { name: 'lees.md', webkitRelativePath: 'export/lees.md', text: async () => '' }];
    const r = await leesBestanden(extra);
    expect(r.pakket).toEqual(pakket);
    expect(r.werkbestand).toBe(werkbestand);
  });

  it('zonder werkbestand: alleen het pakket', async () => {
    const r = await leesBestanden(gekozen(pakket, 'p'));
    expect(r).toEqual({ pakket });
  });

  it('losse bestanden of een map zonder pakket.ttl geven ongeldig-bestand', async () => {
    const los = Object.entries(pakket).map(([p, t]) => ({ name: p, webkitRelativePath: '', text: async () => t }));
    expect(await code(leesBestanden(los))).toBe('ongeldig-bestand');
    expect(await code(leesBestanden([]))).toBe('ongeldig-bestand');
    const zonder = gekozen({ 'model.ttl': pakket['model.ttl'] ?? '' }, 'm');
    expect(await code(leesBestanden(zonder))).toBe('ongeldig-bestand');
  });
});

describe('ZIP van een export', () => {
  it('crc32 gelijk aan die van Node', () => {
    for (const t of ['', 'a', 'DataModeller ë ✓', (pakket['shapes.ttl'] ?? '').repeat(3)]) {
      const b = new TextEncoder().encode(t);
      expect(crc32(b)).toBe(nodeCrc32(b));
    }
  });

  it('bevat alle bestanden van de export ongewijzigd', () => {
    const uit = exporteer(new Specificatie(pakket, werkbestand));
    const bestanden = Object.fromEntries(Object.entries(exportBestanden(uit)).map(([p, t]) => [`diertransport-2.1.0/${p}`, t]));
    expect(leesZip(maakZip(bestanden))).toEqual(bestanden);
  });
});

describe('mapnaam', () => {
  it('kleine letters, koppeltekens en de versie', () => {
    expect(mapnaam('Diertransport – Overeenkomst Één', '2.1.0')).toBe('diertransport-overeenkomst-een-2.1.0');
    expect(mapnaam('???', '1.0.0')).toBe('specificatie-1.0.0');
  });
});
