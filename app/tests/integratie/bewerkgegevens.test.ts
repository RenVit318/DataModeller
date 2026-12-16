// Editing data that must survive reopening (ADR 0006, DM-037): party names as foaf:Agent with
// foaf:name in the package; the chosen kind of check (dct:type), the data collection of an
// attribute in no node shape (dm:gegevensverzameling) and the confirmed sentence
// (dm:bevestigdeZin) in the working file. Checks the "Toetsing" of ADR 0006.
import { fileURLToPath } from 'node:url';
import { Parser, Store } from 'n3';
import { beforeEach, describe, expect, it } from 'vitest';
import { genereer, testbestandenVan } from '../../src/lib/kern/generator';
import { type Bestanden, type Dienstenlaag, type EisInvoer, geheugenOpslag, maakDiensten, specificatieVan } from '../../src/lib/diensten';
import { leesMap } from '../bestanden';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const EX = 'https://example.org/diertransport#';
const ex = (l: string) => EX + l;
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';
const DM = 'https://w3id.org/datamodeller#';
const FOAF = 'http://xmlns.com/foaf/0.1/';
const DCT = 'http://purl.org/dc/terms/';
const ODRL = 'http://www.w3.org/ns/odrl/2/';

/** Export as the generator makes it: the package files and, apart, the working file. */
function exporteer(d: Dienstenlaag): { pakket: Bestanden; werkbestand: string } {
  const s = specificatieVan(d);
  if (!s) throw new Error('geen specificatie');
  const g = genereer(
    {
      spec: s.spec,
      manifest: s.manifest,
      testbestanden: new Map(testbestandenVan(s.manifest).map((p) => [p, s.testdata(p)])),
      werkbestand: s.werkbestand,
    },
    { versie: '2.2.0', datum: '2026-12-16' },
  );
  if (!g.ok) throw new Error(g.blokkades.map((b) => b.tekst).join('\n'));
  return { pakket: g.pakket, werkbestand: g.werkbestand };
}

/** An empty range check: no constraint yet, so the package does not show its kind. */
const legeEis: EisInvoer = {
  getoetstAttribuut: ex('totaalgewicht'),
  soort: SOORT + 'Bereikcontrole',
  parameters: {},
  oordeel: 'Waarschuwing',
  dimensie: null,
  naam: 'Totaalgewicht in bereik',
  doel: 'Het totaalgewicht ligt in een redelijk bereik.',
  melding: 'Het totaalgewicht ligt buiten het bereik.',
};

let d: Dienstenlaag;
let partij: string;
let attribuut: string;
let eis: string;
const bevestigd = ex('eis-aantal-dieren');

beforeEach(async () => {
  d = maakDiensten();
  await d.openPakket(pakket, werkbestand);
  partij = (await d.maakPartij({ naam: 'Gemeente Één & Zo' })).id;
  attribuut = (
    await d.maakAttribuut({
      naam: 'Kenteken',
      definitie: 'Het kenteken van het voertuig.',
      gegevensverzameling: ex('Diertransport'),
      datatype: 'tekst',
      verplicht: false,
      meerdereWaarden: false,
      oordeelBijFout: 'Blokkade',
    })
  ).id;
  eis = (await d.maakEis(legeEis)).id;
  await d.bevestigZin(bevestigd, true);
});

async function controleerVier(x: Dienstenlaag): Promise<void> {
  expect((await x.partijen()).find((p) => p.id === partij)?.naam).toBe('Gemeente Één & Zo');
  expect((await x.leesAttribuut(attribuut)).invoer.gegevensverzameling).toBe(ex('Diertransport'));
  expect((await x.leesEis(eis)).invoer.soort).toBe(SOORT + 'Bereikcontrole');
  expect((await x.leesEis(bevestigd)).zinBevestigd).toBe(true);
}

describe('ADR 0006: bewerkgegevens overleven opnieuw openen', () => {
  it('in de sessie zelf', async () => {
    await controleerVier(d);
  });

  it('export en daarna import geeft de vier gegevens terug', async () => {
    const uit = exporteer(d);
    const nieuw = maakDiensten();
    await nieuw.openPakket(uit.pakket, uit.werkbestand);
    await controleerVier(nieuw);
  });

  it('lokaal bewaard en opnieuw geopend geeft de vier gegevens terug', async () => {
    const opslag = geheugenOpslag();
    const a = maakDiensten({ opslag });
    await a.openPakket(pakket, werkbestand);
    partij = (await a.maakPartij({ naam: 'Gemeente Één & Zo' })).id;
    attribuut = (await a.maakAttribuut({ ...(await d.leesAttribuut(attribuut)).invoer, naam: 'Kenteken' })).id;
    eis = (await a.maakEis(legeEis)).id;
    await a.bevestigZin(bevestigd, true);
    const [recent] = await a.recenteSpecificaties();
    const b = maakDiensten({ opslag });
    await b.openRecent(recent?.id ?? '');
    await controleerVier(b);
  });

  it('de partijnaam staat als foaf:Agent met foaf:name in pakket.ttl, bij elke partij', () => {
    const uit = exporteer(d);
    const store = new Store(new Parser({ baseIRI: 'file:///pakket/pakket.ttl' }).parse(uit.pakket['pakket.ttl'] ?? ''));
    const partijen = new Set<string>();
    for (const p of [DCT + 'creator', DCT + 'publisher', ODRL + 'assigner', ODRL + 'assignee'])
      for (const q of store.getQuads(null, p, null, null)) partijen.add(q.object.value);
    partijen.add(partij);
    expect(partijen.size).toBe(5);
    for (const x of partijen) {
      expect(store.getQuads(x, 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type', FOAF + 'Agent', null), x).toHaveLength(1);
      expect(store.getQuads(x, FOAF + 'name', null, null), x).toHaveLength(1);
    }
  });

  it('het pakket bevat geen dm:, het werkbestand de drie bewerkgegevens', () => {
    const uit = exporteer(d);
    for (const [pad, tekst] of Object.entries(uit.pakket)) expect(tekst, pad).not.toContain(DM);
    expect(uit.werkbestand).toContain('gegevensverzameling');
    expect(uit.werkbestand).toContain('bevestigdeZin');
    expect(uit.werkbestand).toMatch(/soort-controle#Bereikcontrole>|soort:Bereikcontrole/);
  });

  it('dm:gegevensverzameling verdwijnt zodra het attribuut in een shape van een stroom staat', async () => {
    const s = specificatieVan(d);
    expect(s?.werkbestand.getQuads(attribuut, DM + 'gegevensverzameling', null, null)).toHaveLength(1);
    // The example's attributes are all in a shape: none has the term.
    for (const a of ['aantal_dieren', 'totaalgewicht', 'diernummer']) expect(s?.werkbestand.getQuads(ex(a), DM + 'gegevensverzameling', null, null)).toHaveLength(0);
    const stroom = (await d.leesStroom(ex('stroom-melding'))).invoer;
    await d.wijzigStroom(ex('stroom-melding'), { ...stroom, attributen: [...stroom.attributen, attribuut] });
    expect(specificatieVan(d)?.werkbestand.getQuads(attribuut, DM + 'gegevensverzameling', null, null)).toHaveLength(0);
    expect((await d.leesAttribuut(attribuut)).invoer.gegevensverzameling).toBe(ex('Diertransport'));
    // Out of the stream again: the attribute keeps its data collection.
    await d.wijzigStroom(ex('stroom-melding'), stroom);
    expect((await d.leesAttribuut(attribuut)).invoer.gegevensverzameling).toBe(ex('Diertransport'));
    expect(specificatieVan(d)?.werkbestand.getQuads(attribuut, DM + 'gegevensverzameling', null, null)).toHaveLength(1);
  });
});

describe('ADR 0006: het vinkje bij de zin', () => {
  it('een eis die na bevestigen verandert, toont het vinkje uit', async () => {
    const voor = await d.leesEis(bevestigd);
    expect(voor.zinBevestigd).toBe(true);
    const parameters = { ...voor.invoer.parameters };
    const sleutel = Object.keys(parameters).find((k) => /max/i.test(k));
    expect(sleutel).toBeDefined();
    parameters[sleutel ?? ''] = '40';
    await d.wijzigEis(bevestigd, { ...voor.invoer, parameters });
    const na = await d.leesEis(bevestigd);
    expect(na.zin).not.toBe(voor.zin);
    expect(na.zinBevestigd).toBe(false);
  });

  it('zonder wijziging blijft het vinkje na opnieuw openen aan; uitzetten haalt de zin weg', async () => {
    const uit = exporteer(d);
    const nieuw = maakDiensten();
    await nieuw.openPakket(uit.pakket, uit.werkbestand);
    expect((await nieuw.leesEis(bevestigd)).zinBevestigd).toBe(true);
    await nieuw.bevestigZin(bevestigd, false);
    expect((await nieuw.leesEis(bevestigd)).zinBevestigd).toBe(false);
    expect(specificatieVan(nieuw)?.werkbestand.getQuads(bevestigd, DM + 'bevestigdeZin', null, null)).toHaveLength(0);
  });
});

describe('ADR 0006: zonder werkbestand', () => {
  it('soort uit de constraint, vinkje uit, attributen alleen via shapes', async () => {
    const uit = exporteer(d);
    const nieuw = maakDiensten();
    await nieuw.openPakket(uit.pakket);
    // Partijnamen staan in het pakket zelf.
    expect((await nieuw.partijen()).find((p) => p.id === partij)?.naam).toBe('Gemeente Één & Zo');
    // A requirement with a constraint: recognised; the empty one: no kind.
    expect((await nieuw.leesEis(ex('eis-aantal-dieren'))).invoer.soort).toBe(SOORT + 'Bereikcontrole');
    expect((await nieuw.leesEis(eis)).invoer.soort).toBeNull();
    expect((await nieuw.leesEis(bevestigd)).zinBevestigd).toBe(false);
    expect((await nieuw.leesAttribuut(attribuut)).invoer.gegevensverzameling).toBe('');
    expect((await nieuw.leesAttribuut(ex('totaalgewicht'))).invoer.gegevensverzameling).toBe(ex('Diertransport'));
  });
});
