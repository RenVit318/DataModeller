// Integration test for DM-023 ("Klaar als"):
// 1. the example Diertransport, built from empty through the service functions, gives a
//    graph isomorphic with the example read from disk (DM-022), with the renaming below;
// 2. the metashapes in the app give the same results on the deliberately broken example
//    as tools/configuratie.py expects (app/configuratie/tests/manifest.ttl).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Parser, Store } from 'n3';
import { beforeAll, describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, type Id, type Melding, maakDiensten, specificatieVan } from '../../src/lib/diensten';
import { draaiMetashapes, metagraaf } from '../../src/lib/diensten/meldingen';
import { Specificatie } from '../../src/lib/diensten/specificatie';
import { resultaatSleutels } from '../../src/lib/kern/manifest';
import { leesMap } from '../bestanden';
import { graaf } from './graaf';

const wortel = new URL('../../../voorbeelden/diertransport/', import.meta.url);
const alles = leesMap(fileURLToPath(wortel));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));

const EX = 'https://example.org/diertransport#';
const ex = (l: string) => EX + l;
const NORA = 'https://example.org/nora-placeholder#';
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';
const QK = 'http://qudt.org/vocab/quantitykind/';
const UNIT = 'http://qudt.org/vocab/unit/';
const MANIFEST = 'file:///pakket/tests/manifest.ttl';

const tekst = (waarde: string) => ({ soort: 'tekst' as const, waarde });
const knoop = (waarde: string) => ({ soort: 'knoop' as const, waarde });

type Sleutel =
  | 'Vervoerder' | 'Toezichthouder' | 'I&R-register' | 'Datamodelleur' | 'Diertransport' | 'Dier'
  | 'aantal' | 'totaal' | 'gemiddeld' | 'dier' | 'diernummer' | 'bestaat' | 'eisAantal' | 'eisGewicht' | 'eisBestaat' | 'regel';

/** Build the example from empty. Returns the services and the IRIs the example uses for what the app named itself. */
async function bouwVoorbeeld(): Promise<{ d: Dienstenlaag; hernoem: Map<string, string>; ids: Record<Sleutel, Id> }> {
  const d = maakDiensten();
  const hernoem = new Map<string, string>();
  const ids = {} as Record<Sleutel, Id>;
  await d.nieuweSpecificatie({ naam: 'Specificatie Diertransport', namespace: EX });

  for (const naam of ['Vervoerder', 'Toezichthouder', 'I&R-register', 'Datamodelleur'] as const) ids[naam] = (await d.maakPartij({ naam })).id;

  ids.Diertransport = (await d.maakGegevensverzameling({ naam: 'Diertransport', definitie: 'Eén transport van levende dieren.' })).id;
  ids.Dier = (await d.maakGegevensverzameling({ naam: 'Dier', definitie: 'Een dier dat in een transport wordt vervoerd.' })).id;

  const attribuut = async (naam: string, definitie: string, gv: string, datatype: 'geheelGetal' | 'hoeveelheid' | 'verwijzing' | 'tekst' | 'janee', extra: object = {}) =>
    (
      await d.maakAttribuut({
        naam,
        definitie,
        gegevensverzameling: gv,
        datatype,
        verplicht: true,
        meerdereWaarden: false,
        oordeelBijFout: 'Blokkade',
        ...extra,
      })
    ).id;
  const kg = { grootheid: QK + 'Mass', eenheid: UNIT + 'KiloGM' };
  ids.aantal = await attribuut('Aantal dieren', 'Het aantal levende dieren dat in het transport wordt vervoerd.', ids.Diertransport, 'geheelGetal');
  ids.totaal = await attribuut('Totaalgewicht', 'Het gezamenlijke gewicht van de vervoerde dieren.', ids.Diertransport, 'hoeveelheid', kg);
  ids.gemiddeld = await attribuut('Gemiddeld gewicht per dier', 'Het totaalgewicht gedeeld door het aantal dieren.', ids.Diertransport, 'hoeveelheid', { ...kg, verplicht: false });
  ids.dier = await attribuut('Dier', 'Een dier in het transport.', ids.Diertransport, 'verwijzing', { verwijstNaar: ids.Dier, meerdereWaarden: true });
  ids.diernummer = await attribuut('Diernummer', 'Uniek nummer waarmee een dier in het I&R-register is geregistreerd.', ids.Dier, 'tekst');
  ids.bestaat = await attribuut('Dier bestaat in register', 'Of het diernummer in het I&R-register voorkomt.', ids.Dier, 'janee');

  await d.wijzigAfspraak({
    pakketTitel: 'Specificatie Diertransport',
    maker: ids.Datamodelleur,
    leverancier: ids.Vervoerder,
    afnemer: ids.Toezichthouder,
    titel: 'Diertransport',
    beschrijving: 'Gecontroleerde gegevens over transporten van levende dieren, met het gemiddeld gewicht per dier.',
    uitgever: ids.Vervoerder,
  });
  const melding = await d.maakStroom({
    naam: 'Diertransportmelding',
    type: 'Bericht',
    uitgever: ids.Vervoerder,
    beschrijving: 'Melding die de vervoerder vóór vertrek uit zijn planningssysteem verstuurt.',
    attributen: [ids.aantal, ids.totaal, ids.dier, ids.diernummer],
  });
  hernoem.set(melding.id, ex('stroom-melding'));
  const ienr = await d.maakStroom({
    naam: 'Opvraging I&R-register',
    type: 'Opvraging',
    uitgever: ids['I&R-register'],
    beschrijving: 'Per diernummer wordt opgevraagd of het dier in het I&R-register staat.',
    attributen: [ids.bestaat],
  });
  hernoem.set(ienr.id, ex('stroom-ienr'));
  await d.zetOutput([ids.aantal, ids.gemiddeld, ids.dier, ids.diernummer]);

  const eis = async (naam: string, getoetst: string, soort: string, parameters: Record<string, string>, oordeel: 'Blokkade' | 'Waarschuwing', dimensie: string, doel: string, tekst: string, voorbeeld: string) => {
    const id = (await d.maakEis({ getoetstAttribuut: getoetst, soort: SOORT + soort, parameters, oordeel, dimensie: NORA + dimensie, naam, doel, melding: tekst })).id;
    hernoem.set(id, ex(voorbeeld));
    return id;
  };
  ids.eisAantal = await eis(
    'Aantal dieren binnen bereik', ids.aantal, 'Bereikcontrole', { minInclusive: '1', maxInclusive: '500' }, 'Blokkade', 'Juistheid',
    'Een transport heeft 1 tot en met 500 dieren. Berichten met een onmogelijk aantal worden niet verwerkt.',
    'Het aantal dieren ligt niet tussen 1 en 500.', 'eis-aantal-dieren',
  );
  ids.eisGewicht = await eis(
    'Gewicht per dier plausibel', ids.totaal, 'Consistentiecontrole', { voorwaarde: 'gemiddeld_gewicht_per_dier <= 1000' }, 'Waarschuwing', 'Plausibiliteit',
    'Een gemiddeld gewicht boven 1000 kg per dier wijst op een invoerfout.',
    'Het gemiddeld gewicht per dier is hoger dan 1000 kg.', 'eis-gewicht-per-dier',
  );
  ids.eisBestaat = await eis(
    'Diernummer bestaat in het register', ids.diernummer, 'Referentiecontrole', { opgevraagd: ids.bestaat }, 'Blokkade', 'ClassificatieJuistheid',
    'Een bericht over een onbekend dier mag niet worden verwerkt.',
    'Het diernummer komt niet voor in het I&R-register.', 'eis-diernummer-bestaat',
  );
  ids.regel = (await d.maakAfleidingsregel({ berekendAttribuut: ids.gemiddeld, formule: 'totaalgewicht / aantal_dieren', naam: 'Gemiddeld gewicht per dier' })).id;
  hernoem.set(ids.regel, ex('afl-gemiddeld-gewicht'));

  const transport = async (naam: string, t: string, dieren: string, gewicht: string, dier: string) =>
    (
      await d.maakTestgegevens({
        naam,
        knopen: [
          { sleutel: t, gegevensverzameling: ids.Diertransport, waarden: [
            { attribuut: ids.aantal, waarden: [tekst(dieren)] },
            { attribuut: ids.totaal, waarden: [tekst(gewicht)] },
            { attribuut: ids.dier, waarden: [knoop(dier)] },
          ] },
          { sleutel: dier, gegevensverzameling: ids.Dier, waarden: [{ attribuut: ids.diernummer, waarden: [tekst('NL123456789012')] }] },
        ],
      })
    ).id;
  const t25 = await transport('Transport 25 dieren', 't1', '25', '12500,0', 'd1');
  const t0 = await transport('Transport 0 dieren', 't2', '0', '12500,0', 'd2');
  const t2000 = await transport('Transport 2000 kg per dier', 't3', '10', '20000,0', 'd3');
  const t4 = await transport('Transport 4 dieren 1200 kg', 't4', '4', '1200,0', 'd6');
  const t600 = await transport('Transport 600 dieren', 't5', '600', '12000000,0', 'd7');
  const dierData = async (naam: string, k: string, nummer: string, bekend: boolean) =>
    (
      await d.maakTestgegevens({
        naam,
        knopen: [{ sleutel: k, gegevensverzameling: ids.Dier, waarden: [
          { attribuut: ids.diernummer, waarden: [tekst(nummer)] },
          { attribuut: ids.bestaat, waarden: [{ soort: 'janee', waarde: bekend }] },
        ] }],
      })
    ).id;
  const bekend = await dierData('Dier bekend', 'd4', 'NL123456789012', true);
  const onbekend = await dierData('Dier onbekend', 'd5', 'NL999999999999', false);

  const testgeval = async (voorbeeld: string, naam: string, onderwerp: string, testgegevens: string, verwachting: Parameters<Dienstenlaag['maakTestgeval']>[0]['verwachting'], toelichting = '') => {
    const id = (await d.maakTestgeval({ naam, onderwerp, testgegevens, verwachting, toelichting })).id;
    hernoem.set(id, `${MANIFEST}#${voorbeeld}`);
  };
  await testgeval('aantal-slaagt', 'Een transport met 25 dieren', ids.eisAantal, t25, { soort: 'slaagt' });
  await testgeval('aantal-faalt', 'Een transport zonder dieren', ids.eisAantal, t0, { soort: 'faalt', meldingen: [{ eis: ids.eisAantal, knoop: 't2' }] });
  await testgeval('gewicht-slaagt', '500 kg per dier is plausibel', ids.eisGewicht, t25, { soort: 'slaagt' });
  await testgeval('gewicht-faalt', '2000 kg per dier wijst op een invoerfout', ids.eisGewicht, t2000, { soort: 'faalt', meldingen: [{ eis: ids.eisGewicht, knoop: 't3' }] });
  await testgeval(
    'gewicht-niet-vastgesteld', 'Zonder dieren wordt het gemiddeld gewicht niet berekend', ids.eisGewicht, t0,
    { soort: 'nietVastgesteld', gefaald: [{ eis: ids.eisAantal, knoop: 't2' }] },
    'De Blokkade-eis op het aantal faalt, dus de afleiding draait niet (sh:condition) en de eis op het gewicht geeft geen resultaat. Omdat die eis via dct:requires steunt op de gefaalde eis, is zijn meting Niet vastgesteld.',
  );
  await testgeval(
    'gewicht-niet-vastgesteld-boven-maximum', 'Boven het maximum aantal dieren draait de afleiding niet', ids.eisGewicht, t600,
    { soort: 'nietVastgesteld', gefaald: [{ eis: ids.eisAantal, knoop: 't5' }] },
    'De deling zou hier wel lukken (20000 kg per dier), maar sh:condition houdt de afleiding tegen omdat de Blokkade-eis op het aantal faalt. Daardoor geeft de eis op het gewicht geen tweede, misleidende melding.',
  );
  await testgeval('bestaat-slaagt', 'Een diernummer dat in het register staat', ids.eisBestaat, bekend, { soort: 'slaagt' });
  await testgeval('bestaat-faalt', 'Een diernummer dat niet in het register staat', ids.eisBestaat, onbekend, { soort: 'faalt', meldingen: [{ eis: ids.eisBestaat, knoop: 'd5' }] });
  await testgeval('afleiding-gemiddeld-gewicht', '1200 kg verdeeld over 4 dieren geeft 300 kg per dier', ids.regel, t4, { soort: 'uitkomst', knoop: 't4', waarde: '300', tolerantie: '0' });

  // The expectation shape: its file and IRI come from the name of the test case (API 3.8).
  const slug = '1200-kg-verdeeld-over-4-dieren-geeft-300-kg-per-dier';
  hernoem.set(`file:///pakket/tests/verwacht/${slug}.ttl`, 'file:///pakket/tests/verwacht/gemiddeld-gewicht-300.ttl');
  hernoem.set(ex(`verwacht-${slug}`), ex('verwacht-gemiddeld-gewicht-300'));
  // Package, agreement and data product get their IRI from the package title.
  hernoem.set(ex('pakket-specificatie-diertransport'), ex('pakket-diertransport'));
  hernoem.set(ex('gdo-specificatie-diertransport'), ex('gdo-diertransport'));
  hernoem.set(ex('dp-specificatie-diertransport'), ex('dp-diertransport'));
  return { d, hernoem, ids };
}

describe('het voorbeeld vanaf leeg opbouwen (Klaar als 1)', () => {
  let gebouwd: Awaited<ReturnType<typeof bouwVoorbeeld>>;
  beforeAll(async () => {
    gebouwd = await bouwVoorbeeld();
  }, 60_000);

  it('geeft een graaf isomorf met het ingelezen voorbeeld', () => {
    const s = specificatieVan(gebouwd.d);
    expect(s).not.toBeNull();
    const verwacht = graaf(new Specificatie(pakket, werkbestand));
    const gekregen = graaf(s as Specificatie, gebouwd.hernoem);
    expect(Object.keys(gekregen).sort()).toEqual(Object.keys(verwacht).sort());
    for (const bestand of Object.keys(verwacht)) expect(gekregen[bestand], bestand).toEqual(verwacht[bestand]);
  });

  it('maakt attributen, definities, gegevensverzamelingen, partijen en shapes met de IRI van het voorbeeld (PSA 4.1)', () => {
    const { ids } = gebouwd;
    expect([ids.aantal, ids.totaal, ids.gemiddeld, ids.dier, ids.diernummer, ids.bestaat]).toEqual(
      ['aantal_dieren', 'totaalgewicht', 'gemiddeld_gewicht_per_dier', 'dier', 'diernummer', 'dier_bestaat_in_register'].map(ex),
    );
    expect([ids.Diertransport, ids.Dier, ids.Vervoerder, ids['I&R-register']]).toEqual(['Diertransport', 'Dier', 'Vervoerder', 'IenR-register'].map(ex));
  });

  it('slaagt voor alle negen testgevallen in de testrunner (DM-008)', async () => {
    const run = await gebouwd.d.draaiTestgevallen();
    expect(run.uitkomsten.filter((u) => u.uitkomst !== 'Geslaagd').map((u) => `${u.testgeval.naam}: ${u.verschil.join(' ')} ${u.fout ?? ''}`)).toEqual([]);
    expect(run.geslaagd).toBe(9);
  });

  it('geeft op het opgebouwde voorbeeld geen meldingen, net als op het ingelezen voorbeeld', async () => {
    const c = await gebouwd.d.controleer();
    expect(c.meldingen.map((m) => m.tekst)).toEqual([]);
    expect(c.exportGeblokkeerd).toBe(false);
    const ingelezen = maakDiensten();
    await ingelezen.openPakket(pakket, werkbestand);
    expect((await ingelezen.controleer()).meldingen.map((m) => m.tekst)).toEqual([]);
  });
});

// --- 2. metashapes on the deliberately broken example -------------------------------------------

const configuratie = new URL('../../configuratie/tests/', import.meta.url);
const foutVoorbeeld = readFileSync(fileURLToPath(new URL('fout-voorbeeld.ttl', configuratie)), 'utf8');
const metaManifest = new Store(
  new Parser({ baseIRI: new URL('manifest.ttl', configuratie).href }).parse(readFileSync(fileURLToPath(new URL('manifest.ttl', configuratie)), 'utf8')),
);
const verwachtRapport = () => {
  const test = new URL('manifest.ttl#fout-voorbeeld', configuratie).href;
  const r = metaManifest.getObjects(test, 'http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#result', null)[0];
  if (!r) throw new Error('geen verwacht rapport');
  return { store: metaManifest, wortel: r };
};

describe('metashapes in de app (Klaar als 2)', () => {
  it('geven op het bewust foute voorbeeld dezelfde resultaten als tools/configuratie.py verwacht', async () => {
    const s = new Specificatie({ 'pakket.ttl': foutVoorbeeld }, undefined);
    const rapport = await draaiMetashapes(metagraaf(s));
    const wortel = rapport.getSubjects('http://www.w3.org/1999/02/22-rdf-syntax-ns#type', 'http://www.w3.org/ns/shacl#ValidationReport', null)[0];
    expect(wortel).toBeDefined();
    const v = verwachtRapport();
    const verwacht = resultaatSleutels(v.store, v.wortel);
    expect(verwacht).toHaveLength(39);
    expect(resultaatSleutels(rapport, wortel as never)).toEqual(verwacht);
  });

  it('komen als meldingen bij het juiste onderdeel en veld uit controleer()', async () => {
    const d = maakDiensten();
    await d.openPakket({ 'pakket.ttl': foutVoorbeeld });
    const meta = (await d.controleer()).meldingen.filter((m) => m.sleutel.startsWith('meta-'));
    const v = verwachtRapport();
    const SH = 'http://www.w3.org/ns/shacl#';
    const lokaal = (x: string) => x.slice(Math.max(x.lastIndexOf('#'), x.lastIndexOf('/')) + 1);
    const verwacht = v.store.getObjects(v.wortel, SH + 'result', null).map((r) => {
      const o = (p: string) => v.store.getObjects(r, SH + p, null)[0]?.value ?? '';
      return `${lokaal(o('sourceShape'))} ${o('focusNode')} ${o('resultSeverity') === SH + 'Violation' ? 'Blokkade' : 'Waarschuwing'}`;
    });
    const gekregen = meta.map((m: Melding) => `${m.sleutel.split('-').slice(1).join('-').replace(/-.*$/, '')}`);
    expect(gekregen).toHaveLength(verwacht.length);
    // Every expected result has a message at its focus node with the same judgement.
    for (const regel of verwacht) {
      const [shape, focus, oordeel] = regel.split(' ');
      const m = meta.find((x) => x.plek.id === focus && x.oordeel === oordeel && x.sleutel.startsWith(`meta-${shape}`));
      expect(m, regel).toBeDefined();
    }
    const eisMelding = meta.find((m) => m.sleutel.startsWith('meta-eis-melding-eis-gewicht-per-dier'));
    expect(eisMelding?.plek).toMatchObject({ soort: 'eis', id: ex('eis-gewicht-per-dier'), veld: 'melding' });
    expect(eisMelding?.tekst).toBe('Eis Gewicht per dier plausibel: De eis heeft geen melding bij falen.');
    expect(eisMelding?.blokkeertExport).toBe(false);
  });
});
