// Test for DM-059 (ADR 0010): the verdict of a message says what it does to the export.
// For every message on several specifications, `blokkeertExport === (oordeel === 'Blokkade')`,
// and the header counts blockers exactly when the export status has blockers. A formula that
// is incomplete because an attribute has no datatype yet (Vocabulaire 4.3) is a Blokkade.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, geheugenOpslag, maakDiensten, type Melding } from '../../src/lib/diensten';
import { leesMap } from '../bestanden';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const werkbestand = alles['app/werkbestand.ttl'] ?? '';
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const EX = 'https://example.org/diertransport#';

function gemuteerd(pad: string, van: string, naar: string): Bestanden {
  const origineel = pakket[pad] ?? '';
  const nieuw = origineel.replace(van, naar);
  expect(nieuw, `${van} staat niet in ${pad}`).not.toBe(origineel);
  return { ...pakket, [pad]: nieuw };
}

/** The example with no datatype on aantal_dieren, used in the rule of gemiddeld_gewicht_per_dier. */
const zonderDatatype = (): Bestanden =>
  gemuteerd('model.ttl', 'sh:path ex:aantal_dieren ;\n    sh:datatype xsd:integer ;\n', 'sh:path ex:aantal_dieren ;\n');

async function open(bestanden: Bestanden = pakket, werk: string = werkbestand): Promise<Dienstenlaag> {
  const d = maakDiensten({ opslag: geheugenOpslag() });
  await d.openPakket(bestanden, werk);
  return d;
}

/** Every message the services give on the whole specification. */
async function alleMeldingen(d: Dienstenlaag): Promise<Melding[]> {
  const controle = await d.controleer();
  const status = await d.exportStatus();
  const r = await d.exporteer('9.0.0');
  return [...controle.meldingen, ...status.blokkades, ...(r.ok ? [] : r.blokkades)];
}

const gevallen: [string, () => Promise<Dienstenlaag>][] = [
  ['het voorbeeld', () => open()],
  ['een attribuut zonder datatype in een formule', () => open(zonderDatatype())],
  ['een formule met een syntaxfout', () => open(pakket, werkbestand.replace('"totaalgewicht / aantal_dieren"', '"totaalgewicht / "'))],
  [
    'een eis zonder testgeval dat moet falen',
    async () => {
      const d = await open();
      await d.verwijderTestgeval('file:///pakket/tests/manifest.ttl#aantal-faalt');
      return d;
    },
  ],
  [
    'een kringloop tussen regels',
    async () => {
      const d = await open();
      await d.maakAfleidingsregel({ berekendAttribuut: EX + 'aantal_dieren', formule: 'totaalgewicht / gemiddeld_gewicht_per_dier', naam: 'Aantal terug' });
      return d;
    },
  ],
  ['een eis die een attribuut zonder input toetst', () => open(gemuteerd('shapes.ttl', 'sh:path ex:aantal_dieren ;\n    sh:minInclusive 1', 'sh:path ex:gemiddeld_gewicht_per_dier ;\n    sh:minInclusive 1'))],
];

describe('ADR 0010: oordeel en blokkeertExport vallen samen', () => {
  it.each(gevallen)('%s', async (_naam, maak) => {
    const d = await maak();
    const meldingen = await alleMeldingen(d);
    const afwijkend = meldingen.filter((m) => m.blokkeertExport !== (m.oordeel === 'Blokkade')).map((m) => `${m.sleutel} ${m.oordeel}`);
    expect(afwijkend).toEqual([]);
    // The header says "n blokkades" exactly when the export status has blockers (PSA 8.7).
    const kop = await d.kop();
    expect(kop.meldingen.Blokkade > 0).toBe((await d.exportStatus()).blokkades.length > 0);
  });

  it('elk geval behalve het voorbeeld zelf heeft een blokkade', async () => {
    for (const [naam, maak] of gevallen.slice(1)) {
      expect((await (await maak()).exportStatus()).blokkades.length, naam).toBeGreaterThan(0);
    }
  });
});

describe('Vocabulaire 4.3: een formule met een nog onbekend datatype', () => {
  it('geeft een Blokkade bij het invoeren, in de meldingen en bij de export', async () => {
    const d = await open(zonderDatatype());
    const analyse = await d.analyseerFormule('totaalgewicht / aantal_dieren', 'formule', { attribuut: null });
    expect(analyse.geldig).toBe(false);
    expect(analyse.fouten).toHaveLength(1);
    expect(analyse.fouten[0]).toMatchObject({ oordeel: 'Blokkade' });
    expect(analyse.fouten[0]?.tekst).toMatch(/datatype van aantal_dieren is nog niet bekend/);

    const formule = (await d.controleer()).meldingen.filter((m) => m.sleutel.startsWith('formule-afl-gemiddeld-gewicht'));
    expect(formule).toHaveLength(1);
    expect(formule[0]).toMatchObject({ oordeel: 'Blokkade', blokkeertExport: true });
    expect(formule[0]?.plek).toMatchObject({ id: EX + 'afl-gemiddeld-gewicht', veld: 'formule' });

    const r = await d.exporteer('3.0.0');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.blokkades.some((b) => b.sleutel.startsWith('formule-afl-gemiddeld-gewicht'))).toBe(true);
  });
});
