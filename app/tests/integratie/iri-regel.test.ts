// IRI rule of ADR 0005 (DM-038): an IRI is made once from the name and stays the same after a
// rename; a second part with the same name gets `-2`; a package that is read in keeps its IRIs.
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, type EisInvoer, geheugenOpslag, maakDiensten, specificatieVan } from '../../src/lib/diensten';
import { genereerPakket } from '../../src/lib/diensten/genereren';
import { leesMap } from '../bestanden';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const EX = 'https://example.org/diertransport#';
const ex = (l: string) => EX + l;
const MANIFEST = 'file:///pakket/tests/manifest.ttl#';
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';

let d: Dienstenlaag;
beforeEach(async () => {
  d = maakDiensten();
  await d.openPakket(pakket, werkbestand);
});

/** All IRIs (subjects and objects) in the package files, as the services layer would write them. */
function irisInPakket(bestanden: Bestanden): Set<string> {
  const uit = new Set<string>();
  for (const tekst of Object.values(bestanden)) for (const m of tekst.matchAll(/<([^>\s]+)>/g)) if (m[1]) uit.add(m[1]);
  for (const tekst of Object.values(bestanden)) for (const m of tekst.matchAll(/(?:^|[\s;,([])ex:([A-Za-z0-9_-]+)/gm)) if (m[1]) uit.add(ex(m[1]));
  return uit;
}

function pakketVan(x: Dienstenlaag): Bestanden {
  const s = specificatieVan(x);
  if (!s) throw new Error('geen specificatie');
  const g = genereerPakket(s);
  if (!g.ok) throw new Error(g.blokkades.map((b) => b.tekst).join(' '));
  return g.pakket;
}

/** IRIs of requirements, streams, rules and test cases as the services layer lists them. */
async function onderdelen(x: Dienstenlaag): Promise<string[]> {
  const eisen = (await x.lijstEisen()).flatMap((g) => g.eisen.map((e) => e.eis.id));
  const stromen = (await x.lijstStromen()).map((s) => s.stroom.id);
  const regels = (await x.lijstAfleidingsregels()).map((r) => r.regel.id);
  const testgevallen = (await x.lijstTestgevallen()).flatMap((g) => g.testgevallen.map((t) => t.testgeval.id));
  return [...eisen, ...stromen, ...regels, ...testgevallen].sort();
}

const eis = (naam: string): EisInvoer => ({
  getoetstAttribuut: ex('totaalgewicht'),
  soort: SOORT + 'Consistentiecontrole',
  parameters: { voorwaarde: 'totaalgewicht >= 0' },
  oordeel: 'Waarschuwing',
  dimensie: 'https://example.org/nora-placeholder#Plausibiliteit',
  naam,
  doel: 'Doel.',
  melding: 'Melding.',
});

describe('hernoemen laat de IRI gelijk (ADR 0005 punt 3)', () => {
  it('eis', async () => {
    const id = ex('eis-aantal-dieren');
    const uit = await d.wijzigEis(id, { ...(await d.leesEis(id)).invoer, naam: 'Aantal dieren tussen 1 en 30' });
    expect(uit.id).toBe(id);
    expect((await d.leesEis(id)).invoer.naam).toBe('Aantal dieren tussen 1 en 30');
    const iris = irisInPakket(pakketVan(d));
    expect(iris).toContain(id);
    expect(iris).not.toContain(ex('eis-aantal-dieren-tussen-1-en-30'));
  });

  it('nieuw gemaakte eis', async () => {
    const { id } = await d.maakEis(eis('Totaal niet negatief'));
    expect(id).toBe(ex('eis-totaal-niet-negatief'));
    await d.wijzigEis(id, eis('Totaalgewicht nooit negatief'));
    expect((await d.leesEis(id)).invoer.naam).toBe('Totaalgewicht nooit negatief');
    expect((await onderdelen(d)).filter((x) => x.startsWith(ex('eis-totaal')))).toEqual([id]);
  });

  it('stroom', async () => {
    const id = ex('stroom-ienr');
    const oud = (await d.leesStroom(id)).invoer;
    const uit = await d.wijzigStroom(id, { ...oud, naam: 'Opvraging bij het register' });
    expect(uit.id).toBe(id);
    expect((await d.leesStroom(id)).invoer.naam).toBe('Opvraging bij het register');
    expect((await d.lijstStromen()).map((s) => s.stroom.id)).toContain(id);
    expect(irisInPakket(pakketVan(d))).not.toContain(ex('stroom-opvraging-bij-het-register'));
  });

  it('afleidingsregel', async () => {
    const [regel] = await d.lijstAfleidingsregels();
    const id = regel?.regel.id ?? '';
    const oud = (await d.leesAfleidingsregel(id)).invoer;
    const uit = await d.wijzigAfleidingsregel(id, { ...oud, naam: 'Gewicht per dier, gemiddeld' });
    expect(uit.id).toBe(id);
    expect((await d.leesAfleidingsregel(id)).invoer.naam).toBe('Gewicht per dier, gemiddeld');
    expect(irisInPakket(pakketVan(d))).not.toContain(ex('afl-gewicht-per-dier-gemiddeld'));
  });

  it('testgeval', async () => {
    const id = MANIFEST + 'aantal-faalt';
    const oud = (await d.leesTestgeval(id)).invoer;
    const uit = await d.wijzigTestgeval(id, { ...oud, naam: 'Nul dieren' });
    expect(uit.id).toBe(id);
    expect((await d.leesTestgeval(id)).invoer.naam).toBe('Nul dieren');
    const ids = await onderdelen(d);
    expect(ids).toContain(id);
    expect(ids).not.toContain(MANIFEST + 'nul-dieren');
  });

  it('alle onderdelen houden hun IRI na hernoemen van elk', async () => {
    const voor = await onderdelen(d);
    for (const g of await d.lijstEisen()) for (const e of g.eisen) await d.wijzigEis(e.eis.id, { ...(await d.leesEis(e.eis.id)).invoer, naam: `Hernoemd ${e.eis.id}` });
    for (const s of await d.lijstStromen()) await d.wijzigStroom(s.stroom.id, { ...(await d.leesStroom(s.stroom.id)).invoer, naam: `Hernoemd ${s.stroom.id}` });
    for (const r of await d.lijstAfleidingsregels()) await d.wijzigAfleidingsregel(r.regel.id, { ...(await d.leesAfleidingsregel(r.regel.id)).invoer, naam: `Hernoemd ${r.regel.id}` });
    for (const g of await d.lijstTestgevallen()) for (const t of g.testgevallen) await d.wijzigTestgeval(t.testgeval.id, { ...(await d.leesTestgeval(t.testgeval.id)).invoer, naam: `Hernoemd ${t.testgeval.id}` });
    expect(await onderdelen(d)).toEqual(voor);
  });
});

describe('dezelfde naam twee keer krijgt -2 (ADR 0005 punt 1)', () => {
  it('eis', async () => {
    const a = await d.maakEis(eis('Totaal niet negatief'));
    const b = await d.maakEis(eis('Totaal niet negatief'));
    const c = await d.maakEis(eis('Totaal niet negatief'));
    expect([a.id, b.id, c.id]).toEqual([ex('eis-totaal-niet-negatief'), ex('eis-totaal-niet-negatief-2'), ex('eis-totaal-niet-negatief-3')]);
  });

  it('een naam die een bestaande IRI geeft, krijgt -2', async () => {
    const { id } = await d.maakEis(eis('Aantal dieren'));
    expect(id).toBe(ex('eis-aantal-dieren-2'));
    expect((await d.leesEis(ex('eis-aantal-dieren'))).invoer.naam).not.toBe('Aantal dieren');
  });

  it('stroom', async () => {
    const invoer = { ...(await d.leesStroom(ex('stroom-ienr'))).invoer, naam: 'Tweede opvraging', attributen: [] };
    const a = await d.maakStroom(invoer);
    const b = await d.maakStroom(invoer);
    expect([a.id, b.id]).toEqual([ex('stroom-tweede-opvraging'), ex('stroom-tweede-opvraging-2')]);
  });

  it('afleidingsregel', async () => {
    const invoer = { berekendAttribuut: null, formule: '', naam: 'Proefregel' };
    const a = await d.maakAfleidingsregel(invoer);
    const b = await d.maakAfleidingsregel(invoer);
    expect([a.id, b.id]).toEqual([ex('afl-proefregel'), ex('afl-proefregel-2')]);
  });

  it('testgeval', async () => {
    const invoer = { ...(await d.leesTestgeval(MANIFEST + 'aantal-slaagt')).invoer, naam: 'Nog een transport' };
    const a = await d.maakTestgeval(invoer);
    const b = await d.maakTestgeval(invoer);
    expect([a.id, b.id]).toEqual([MANIFEST + 'nog-een-transport', MANIFEST + 'nog-een-transport-2']);
  });

  it('hernoemen naar de naam van een ander onderdeel maakt geen dubbele IRI', async () => {
    const a = await d.maakEis(eis('Eerste'));
    await d.wijzigEis(a.id, eis('Tweede'));
    const b = await d.maakEis(eis('Tweede'));
    expect(b.id).toBe(ex('eis-tweede'));
    expect(a.id).toBe(ex('eis-eerste'));
    expect((await d.leesEis(a.id)).invoer.naam).toBe('Tweede');
  });
});

describe('een ingelezen pakket houdt zijn IRI\'s (ADR 0005 punt 4)', () => {
  it('de korte IRI\'s van het voorbeeld blijven', async () => {
    const ids = await onderdelen(d);
    for (const kort of ['eis-aantal-dieren', 'eis-gewicht-per-dier', 'stroom-ienr']) expect(ids).toContain(ex(kort));
    expect(ids).toContain(MANIFEST + 'aantal-slaagt');
    const bron = irisInPakket(pakket);
    for (const id of ids.filter((x) => x.startsWith(EX))) expect(bron).toContain(id);
  });

  it('na hernoemen, lokaal bewaren en opnieuw openen zijn de IRI\'s dezelfde', async () => {
    const opslag = geheugenOpslag();
    d = maakDiensten({ opslag });
    await d.openPakket(pakket, werkbestand);
    const voor = await onderdelen(d);
    const id = ex('eis-aantal-dieren');
    await d.wijzigEis(id, { ...(await d.leesEis(id)).invoer, naam: 'Hernoemde eis' });
    const [recent] = await d.recenteSpecificaties();
    const opnieuw = maakDiensten({ opslag });
    await opnieuw.openRecent(recent?.id ?? '');
    expect(await onderdelen(opnieuw)).toEqual(voor);
    expect((await opnieuw.leesEis(id)).invoer.naam).toBe('Hernoemde eis');
  });

  it('een wijziging elders laat de IRI\'s in het pakket staan', async () => {
    await d.wijzigAfspraak((await d.leesAfspraak()).invoer);
    const na = irisInPakket(pakketVan(d));
    for (const id of await onderdelen(d)) if (id.startsWith(EX)) expect(na).toContain(id);
  });
});
