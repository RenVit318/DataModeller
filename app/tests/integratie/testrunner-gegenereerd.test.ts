// Integration test for DM-040 (Klaar als): the test runner runs on the files of the
// generator, and the app and tools/conformiteit.py give the same outcome per test case on
// exactly those files. The reference engine needs Python with requirements.txt; set
// DM_PYTHON to that interpreter, or have pyshacl on python3. Without it the comparison
// with the reference engine is skipped, and says so; the rest still runs.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { type Bestanden, maakDiensten, specificatieVan } from '../../src/lib/diensten';
import { genereerPakket } from '../../src/lib/diensten/genereren';
import { leesMap } from '../bestanden';

const VOORBEELD = fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url));
const CONFORMITEIT = fileURLToPath(new URL('../../../tools/conformiteit.py', import.meta.url));
const alles = leesMap(VOORBEELD);
const werkbestand = alles['app/werkbestand.ttl'] ?? '';
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));

/** A Python with pyshacl, or null. */
function zoekPython(): string | null {
  for (const p of [process.env.DM_PYTHON, 'python3', 'python']) {
    if (!p) continue;
    const r = spawnSync(p, ['-c', 'import pyshacl'], { encoding: 'utf8' });
    if (r.status === 0) return p;
  }
  return null;
}
const python = zoekPython();
if (!python) console.warn('DM-040: geen Python met pyshacl gevonden; de vergelijking met tools/conformiteit.py is overgeslagen.');

const mappen: string[] = [];
afterAll(() => {
  for (const m of mappen) rmSync(m, { recursive: true, force: true });
});

/** Open the package, generate it as the test runner does, and run the test cases. */
async function draai(bestanden: Bestanden, werk: string) {
  const d = maakDiensten();
  await d.openPakket(bestanden, werk);
  const spec = specificatieVan(d);
  if (!spec) throw new Error('geen specificatie');
  const g = genereerPakket(spec);
  if (!g.ok) throw new Error(g.blokkades.map((b) => b.tekst).join(' '));
  const run = await d.draaiTestgevallen();
  const app = Object.fromEntries(run.uitkomsten.map((u) => [u.testgeval.id.split('#').pop() ?? '', u.uitkomst === 'Geslaagd']));
  return { gegenereerd: g.pakket, app, run };
}

/** Write the files to a fresh folder and run the reference engine on its manifest. */
function referentie(bestanden: Bestanden): Record<string, boolean> {
  const map = mkdtempSync(join(tmpdir(), 'dm-040-'));
  mappen.push(map);
  for (const [pad, tekst] of Object.entries(bestanden)) {
    mkdirSync(dirname(join(map, pad)), { recursive: true });
    writeFileSync(join(map, pad), tekst);
  }
  const r = spawnSync(python ?? '', [CONFORMITEIT, join(map, 'tests/manifest.ttl')], { encoding: 'utf8' });
  const uit: Record<string, boolean> = {};
  for (const regel of r.stdout.split('\n')) {
    const m = /^(OK|FOUT)\s+(\S+)$/.exec(regel);
    if (m?.[1] && m[2]) uit[m[2]] = m[1] === 'OK';
  }
  expect(Object.keys(uit).length, r.stderr).toBeGreaterThan(0);
  return uit;
}

/** The example with one change in a file. */
function gemuteerd(bestanden: Record<string, string>, pad: string, van: string, naar: string): Record<string, string> {
  const origineel = bestanden[pad] ?? '';
  const nieuw = origineel.replace(van, naar);
  expect(nieuw).not.toBe(origineel);
  return { ...bestanden, [pad]: nieuw };
}

// A formula and a condition changed only in the working file: the opened shapes.ttl still has
// the old SPARQL, so only a run on the generated files sees the change.
const formule = gemuteerd({ w: werkbestand }, 'w', '"totaalgewicht / aantal_dieren"', '"totaalgewicht / aantal_dieren * 2"').w ?? '';
const voorwaarde = gemuteerd({ w: werkbestand }, 'w', '<= 1000', '<= 10').w ?? '';
const grens = gemuteerd(pakket, 'shapes.ttl', 'sh:maxInclusive 500', 'sh:maxInclusive 20');

const gevallen: [string, Bestanden, string, number][] = [
  ['het voorbeeld', pakket, werkbestand, 9],
  ['een andere formule in het werkbestand', pakket, formule, 8],
  ['een andere voorwaarde in het werkbestand', pakket, voorwaarde, 6],
  ['een strengere grens in shapes.ttl', grens, werkbestand, 7],
];

describe('draaiTestgevallen draait op de bestanden van genereer() (DM-040)', () => {
  it('alle testgevallen van het voorbeeld slagen', async () => {
    const { run } = await draai(pakket, werkbestand);
    expect(run.samenvatting).toBe('9 van 9 testgevallen geslaagd');
  });

  it('het gegenereerde pakket is elke keer hetzelfde, dus de referentie-engine krijgt wat de app gebruikte', async () => {
    const a = await draai(pakket, werkbestand);
    const b = await draai(pakket, werkbestand);
    expect(b.gegenereerd).toEqual(a.gegenereerd);
  });

  it.each(gevallen)('%s: het aantal geslaagde testgevallen volgt het werkbestand en de shapes', async (_naam, bestanden, werk, geslaagd) => {
    const { run } = await draai(bestanden, werk);
    expect(run.geslaagd).toBe(geslaagd);
  });

  it('een pakket dat niet gemaakt kan worden, geeft Niet gedraaid met de reden', async () => {
    const kapot = gemuteerd({ w: werkbestand }, 'w', '"totaalgewicht / aantal_dieren"', '"totaalgewicht / "').w ?? '';
    const d = maakDiensten();
    await d.openPakket(pakket, kapot);
    const run = await d.draaiTestgevallen();
    expect(run.aantal).toBe(9);
    expect(run.uitkomsten.every((u) => u.uitkomst === 'Niet gedraaid')).toBe(true);
    expect(run.uitkomsten[0]?.fout).toMatch(/^Het testgeval kon niet draaien, want het pakket kan niet gemaakt worden: /);
    expect(run.samenvatting).toBe('0 van 9 testgevallen geslaagd; 9 niet gedraaid');
  });

  it.skipIf(!python).each(gevallen)(
    '%s: de app en tools/conformiteit.py geven op dezelfde gegenereerde bestanden dezelfde uitkomst per testgeval',
    async (_naam, bestanden, werk) => {
      const { gegenereerd, app } = await draai(bestanden, werk);
      expect(referentie(gegenereerd)).toEqual(app);
    },
  );
});
