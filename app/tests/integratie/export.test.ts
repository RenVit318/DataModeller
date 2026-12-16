// Integration test for DM-041 (Klaar als): the example exports with a version; every export
// block of PSA 4.2, 4.6 and 4.7 stops the export with a message; no dm: in the package; and
// tools/conformiteit.py passes on the exported package. The reference engine needs Python
// with requirements.txt: set DM_PYTHON to that interpreter, or have pyshacl on python3.
// Without it that comparison is skipped, and says so; the rest still runs.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Parser, Store } from 'n3';
import { isomorphic } from 'rdf-isomorphic';
import { afterAll, describe, expect, it } from 'vitest';
import { type Bestanden, type Export, geheugenOpslag, maakDiensten } from '../../src/lib/diensten';
import { leesMap } from '../bestanden';

const VOORBEELD = fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url));
const CONFORMITEIT = fileURLToPath(new URL('../../../tools/conformiteit.py', import.meta.url));
const EX = 'https://example.org/diertransport#';
const DM = 'https://w3id.org/datamodeller#';
const alles = leesMap(VOORBEELD);
const werkbestand = alles['app/werkbestand.ttl'] ?? '';
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const NU = () => new Date('2026-12-16T12:00:00Z');

function zoekPython(): string | null {
  for (const p of [process.env.DM_PYTHON, 'python3', 'python']) {
    if (!p) continue;
    if (spawnSync(p, ['-c', 'import pyshacl'], { encoding: 'utf8' }).status === 0) return p;
  }
  return null;
}
const python = zoekPython();
if (!python) console.warn('DM-041: geen Python met pyshacl gevonden; tools/conformiteit.py op de export is overgeslagen.');

const mappen: string[] = [];
afterAll(() => {
  for (const m of mappen) rmSync(m, { recursive: true, force: true });
});

async function open(bestanden: Bestanden = pakket, werk: string = werkbestand) {
  const d = maakDiensten({ opslag: geheugenOpslag(), nu: NU });
  await d.openPakket(bestanden, werk);
  return d;
}

function gemuteerd(bestanden: Bestanden, pad: string, van: string, naar: string): Bestanden {
  const origineel = bestanden[pad] ?? '';
  const nieuw = origineel.replace(van, naar);
  expect(nieuw, `${van} staat niet in ${pad}`).not.toBe(origineel);
  return { ...bestanden, [pad]: nieuw };
}

const lees = (tekst: string, pad: string) => new Store(new Parser({ baseIRI: `file:///pakket/${pad}` }).parse(tekst));

/** Files of the export that are not isomorphic with the example, or missing or extra. */
function verschillen(uit: Bestanden): string[] {
  const fout: string[] = [];
  for (const pad of new Set([...Object.keys(pakket), ...Object.keys(uit)])) {
    const a = pakket[pad];
    const b = uit[pad];
    if (a === undefined || b === undefined) fout.push(`${pad}: ${a === undefined ? 'extra' : 'ontbreekt'}`);
    else if (!isomorphic(lees(a, pad).getQuads(null, null, null, null), lees(b, pad).getQuads(null, null, null, null))) fout.push(`${pad}: niet isomorf`);
  }
  return fout.sort();
}

describe('exportStatus (API 3.10)', () => {
  it('het voorbeeld heeft geen blokkades, de vorige versie, de uitleg en de bestanden van PSA 5.1', async () => {
    const status = await (await open()).exportStatus();
    expect(status.blokkades).toEqual([]);
    expect(status.vorigeVersie).toBe('2.1.0');
    expect(status.uitlegVersie).toMatch(/drie delen/);
    const paden = status.bestanden.map((b) => b.pad);
    expect(paden.slice(0, 6)).toEqual(['pakket.ttl', 'model.ttl', 'shapes.ttl', 'shapes-extern.ttl', 'shapes-output.ttl', 'tests/manifest.ttl']);
    expect(paden.at(-1)).toBe('app/werkbestand.ttl');
    expect(new Set(paden)).toEqual(new Set([...Object.keys(pakket), 'app/werkbestand.ttl']));
    expect(status.bestanden.every((b) => b.inhoud.length > 0)).toBe(true);
  });
});

describe('exporteer: het voorbeeld (Klaar als)', () => {
  let uitkomst: Export;

  it('exporteert met de gekozen versie, na alle testgevallen', async () => {
    const d = await open();
    const r = await d.exporteer(' 2.2.0 ');
    if (!r.ok) throw new Error(r.blokkades.map((b) => b.tekst).join('\n'));
    uitkomst = r.export;
    expect(r.export.versie).toBe('2.2.0');
    expect(r.testRun.aantal).toBe(9);
    expect(r.testRun.geslaagd).toBe(9);
    expect(r.samenvatting).toBe('Versie 2.2.0 geëxporteerd; 9 van 9 testgevallen geslaagd.');
    expect(lees(r.export.pakket['pakket.ttl'] ?? '', 'pakket.ttl').getObjects(EX + 'pakket-diertransport', 'http://www.w3.org/ns/dcat#version', null).map((o) => o.value)).toEqual(['2.2.0']);
    // The version becomes that of the specification, and the previous version of the next export.
    expect((await d.kop()).versie).toBe('2.2.0');
    expect((await d.exportStatus()).vorigeVersie).toBe('2.2.0');
    expect((await d.laatsteTestRun())?.verouderd).toBe(false);
  });

  it('het pakket bevat geen dm:, het werkbestand wel en staat apart (PSA 5.1, B26)', () => {
    for (const [pad, tekst] of Object.entries(uitkomst.pakket)) {
      expect(tekst.includes(DM), pad).toBe(false);
      expect(/\bdm:/.test(tekst), pad).toBe(false);
    }
    expect(Object.keys(uitkomst.pakket)).not.toContain('app/werkbestand.ttl');
    expect(uitkomst.werkbestand).toContain(DM.slice(0, -1));
  });

  it('met de versie en datum van het voorbeeld is de export per bestand isomorf met het voorbeeld', async () => {
    const r = await (await open()).exporteer('2.1.0');
    if (!r.ok) throw new Error(r.blokkades.map((b) => b.tekst).join('\n'));
    expect(verschillen(r.export.pakket)).toEqual([]);
  });

  it.skipIf(!python)('tools/conformiteit.py slaagt op het geëxporteerde pakket', () => {
    const map = mkdtempSync(join(tmpdir(), 'dm-041-'));
    mappen.push(map);
    for (const [pad, tekst] of Object.entries(uitkomst.pakket)) {
      mkdirSync(dirname(join(map, pad)), { recursive: true });
      writeFileSync(join(map, pad), tekst);
    }
    const r = spawnSync(python ?? '', [CONFORMITEIT, join(map, 'tests/manifest.ttl')], { encoding: 'utf8' });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout.match(/^OK\s/gm)).toHaveLength(9);
    expect(r.stdout).not.toMatch(/^FOUT\s/m);
  });
});

describe('exporteer: elke blokkade houdt de export tegen met een melding', () => {
  it.each(['', '2.1', 'v2.1.0', '2.1.0.1', '02.1.0', 'twee'])('een versie "%s" zonder drie delen', async (versie) => {
    const d = await open();
    const r = await d.exporteer(versie);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.blokkades.map((b) => [b.sleutel, b.plek.soort, b.plek.veld])).toEqual([['export-versie', 'export', 'versie']]);
    expect(r.testRun).toBeNull();
    expect((await d.kop()).versie).toBe('2.1.0');
  });

  it('PSA 4.2: een eis die een attribuut zonder input toetst', async () => {
    const d = await open(gemuteerd(pakket, 'shapes.ttl', 'sh:path ex:aantal_dieren ;\n    sh:minInclusive 1', 'sh:path ex:gemiddeld_gewicht_per_dier ;\n    sh:minInclusive 1'));
    const status = await d.exportStatus();
    expect(status.blokkades.some((b) => b.sleutel.startsWith('meta-eis-toetst-zonder-input-eis-aantal-dieren'))).toBe(true);
    const r = await d.exporteer('3.0.0');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const b = r.blokkades.find((x) => x.sleutel.startsWith('meta-eis-toetst-zonder-input'));
    expect(b?.plek.id).toBe(EX + 'eis-aantal-dieren');
    expect(b?.blokkeertExport).toBe(true);
    expect(r.samenvatting).toMatch(/de export tegen\.$/);
  });

  it('PSA 4.6: een eis zonder testgeval dat moet falen', async () => {
    const d = await open();
    await d.verwijderTestgeval('file:///pakket/tests/manifest.ttl#aantal-faalt');
    const r = await d.exporteer('3.0.0');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const b = r.blokkades.find((x) => x.sleutel.startsWith('meta-eis-testgeval-faalt'));
    expect(b?.plek.id).toBe(EX + 'eis-aantal-dieren');
    expect(b?.actie).toBe('Testgeval toevoegen');
    // The other test cases still ran and passed.
    expect(r.testRun?.samenvatting).toBe('8 van 8 testgevallen geslaagd');
  });

  it('PSA 4.6, 8.8: een testgeval dat niet slaagt', async () => {
    const d = await open(gemuteerd(pakket, 'shapes.ttl', 'sh:maxInclusive 500', 'sh:maxInclusive 20'));
    expect((await d.exportStatus()).blokkades).toEqual([]);
    const r = await d.exporteer('3.0.0');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.testRun?.geslaagd).toBe(7);
    expect(r.blokkades).toHaveLength(2);
    expect(r.blokkades.every((b) => b.sleutel.startsWith('export-testgeval-') && b.plek.soort === 'testgeval' && b.blokkeertExport)).toBe(true);
    expect(r.blokkades[0]?.tekstBijVeld).toMatch(/^Het testgeval is mislukt\. (Verwacht|Niet verwacht) was/);
    expect((await d.laatsteTestRun())?.geslaagd).toBe(7);
    expect((await d.kop()).versie).toBe('2.1.0');
  });

  it('PSA 4.7: een kringloop tussen regels', async () => {
    const d = await open();
    const regel = await d.maakAfleidingsregel({ berekendAttribuut: EX + 'aantal_dieren', formule: 'totaalgewicht / gemiddeld_gewicht_per_dier', naam: 'Aantal terug' });
    const r = await d.exporteer('3.0.0');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const kring = r.blokkades.filter((b) => b.sleutel.startsWith('kringloop'));
    expect(kring.map((b) => b.plek.id).sort()).toEqual([EX + 'afl-gemiddeld-gewicht', regel.id].sort());
    // The generator refuses the cycle too, but a message already says so at each rule: no double.
    expect(r.blokkades.some((b) => b.sleutel.startsWith('export-kringloop'))).toBe(false);
    expect(r.testRun).toBeNull();
    expect((await d.exportStatus()).blokkades.filter((b) => b.sleutel.startsWith('kringloop'))).toHaveLength(2);
  });

  it('een formulefout die het pakket onmogelijk maakt', async () => {
    const kapot = werkbestand.replace('"totaalgewicht / aantal_dieren"', '"totaalgewicht / "');
    expect(kapot).not.toBe(werkbestand);
    const r = await (await open(pakket, kapot)).exporteer('3.0.0');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.blokkades.length).toBeGreaterThan(0);
    expect(r.blokkades.every((b) => b.blokkeertExport && b.oordeel === 'Blokkade')).toBe(true);
    expect(r.blokkades.some((b) => b.plek.id === EX + 'afl-gemiddeld-gewicht')).toBe(true);
    expect(r.testRun).toBeNull();
  });
});
