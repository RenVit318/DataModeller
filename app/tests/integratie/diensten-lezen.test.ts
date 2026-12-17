// Integration test for DM-022: the example Diertransport read through the services.
// The role and channel per attribute are compared with tools/input-output.rq, run with
// Comunica on the same package; used attributes with the analysis facts of ADR 0004.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { QueryEngine } from '@comunica/query-sparql-rdfjs-lite';
import { beforeAll, describe, expect, it } from 'vitest';
import { type Bestanden, type Leesdiensten, isDienstFout, maakDiensten } from '../../src/lib/diensten';
import { Specificatie } from '../../src/lib/diensten/specificatie';
import { leesAfhankelijkheidsinvoer } from '../../src/lib/kern';
import { leesMap } from '../bestanden';

const wortel = new URL('../../../voorbeelden/diertransport/', import.meta.url);
const alles = leesMap(fileURLToPath(wortel));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const inputOutput = readFileSync(fileURLToPath(new URL('../../../tools/input-output.rq', import.meta.url)), 'utf8');

const EX = 'https://example.org/diertransport#';
const ex = (l: string) => EX + l;
const BASIS = 'file:///pakket/';

async function geopend(metWerkbestand = true): Promise<Leesdiensten> {
  const d = maakDiensten();
  await d.openPakket(pakket, metWerkbestand ? werkbestand : undefined);
  return d;
}

async function fout(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return isDienstFout(e) ? e.code : `geen DienstFout: ${String(e)}`;
  }
  return 'geen fout';
}

let d: Leesdiensten;
beforeAll(async () => {
  d = await geopend();
});

describe('rol en kanaal (Klaar als: gelijk aan tools/input-output.rq)', () => {
  it('geeft per attribuut dezelfde input, output en kanaal als de referentievraag', async () => {
    const spec = new Specificatie(pakket, werkbestand);
    const rijen = await (await new QueryEngine().queryBindings(inputOutput, { sources: [spec.spec] })).toArray();
    // The query yields one row per input stream of the data product; deduplicate.
    const uniek = (x: unknown[][]) => [...new Set(x.map((r) => JSON.stringify(r)))].map((r) => JSON.parse(r) as unknown[]);
    const referentie = uniek(rijen
      .map((r) => {
        const input = r.get('input')?.value === 'true';
        const output = r.get('output')?.value === 'true';
        const rol = input ? (output ? 'Doorgeleverd' : 'Alleen input') : output ? 'Berekend' : 'Intern berekend';
        const kanaal = r.get('kanaal')?.value ?? null;
        return [r.get('attribuut')?.value, rol, kanaal ? kanaal.slice(kanaal.indexOf('#') + 1) : null];
      }))
      .sort();
    expect(referentie).toHaveLength(6);

    const tabel = await d.tabelStromenEnAttributen();
    const app = tabel.rijen.map((r) => [r.attribuut.id, r.rol.waarde, r.kanaal]).sort();
    expect(app).toEqual(referentie);
  });

  it('komt overeen met de tabel in Vocabulaire 3.3', async () => {
    const tabel = await d.tabelStromenEnAttributen();
    const rol = Object.fromEntries(tabel.rijen.map((r) => [r.attribuut.naam, [r.rol.waarde, r.kanaal, r.gaatNaarAfnemer]]));
    expect(rol).toEqual({
      'Aantal dieren': ['Doorgeleverd', 'Bericht', true],
      Totaalgewicht: ['Alleen input', 'Bericht', false],
      'Gemiddeld gewicht per dier': ['Berekend', null, true],
      Dier: ['Doorgeleverd', 'Bericht', true],
      Diernummer: ['Doorgeleverd', 'Bericht', true],
      'Dier bestaat in register': ['Alleen input', 'Opvraging', false],
    });
  });

  it('geeft de reden uit PSA 8.4 voor het berekende attribuut', async () => {
    const tabel = await d.tabelStromenEnAttributen();
    const rij = tabel.rijen.find((r) => r.attribuut.id === ex('gemiddeld_gewicht_per_dier'));
    expect(rij?.rol.waarom).toBe(
      'Komt via geen enkele stroom binnen en staat in het dataproduct. Wordt berekend met de afleidingsregel Gemiddeld gewicht per dier.',
    );
    expect(rij?.komtBinnenVia.waarde).toBeNull();
    expect(rij?.gegevensverzameling).toEqual({ soort: 'gegevensverzameling', id: ex('Diertransport'), naam: 'Diertransport' });
  });

  it('vat de tabel samen in een korte tekst (PSA 7, DM-014)', async () => {
    const tabel = await d.tabelStromenEnAttributen();
    expect(tabel.samenvatting).toBe('6 attributen: 3 doorgeleverd, 2 alleen input en 1 berekend. 1 attribuut komt binnen via een opvraging.');
  });

  it('begint de tabel bij de attributen met output (PSA 4.2)', async () => {
    const tabel = await d.tabelStromenEnAttributen();
    const output = tabel.rijen.map((r) => r.gaatNaarAfnemer);
    expect(output).toEqual([...output].sort((a, b) => Number(b) - Number(a)));
  });

  it('volgt een gewijzigde stroom: zonder de berichtstroom heeft niets meer input via Bericht (mutatie)', async () => {
    const zonder = { ...pakket, 'pakket.ttl': (pakket['pakket.ttl'] ?? '').replace('prov:wasDerivedFrom ex:stroom-melding , ex:stroom-ienr', 'prov:wasDerivedFrom ex:stroom-ienr') };
    const m = maakDiensten();
    await m.openPakket(zonder, werkbestand);
    const rol = Object.fromEntries((await m.tabelStromenEnAttributen()).rijen.map((r) => [r.attribuut.naam, r.rol.waarde]));
    expect(rol['Aantal dieren']).toBe('Berekend');
    expect(rol.Totaalgewicht).toBe('Intern berekend');
    expect(rol['Dier bestaat in register']).toBe('Alleen input');
  });
});

describe('gebruikte attributen en soort controle (Klaar als)', () => {
  it('geeft per eis de juiste soort controle (ADR 0004)', async () => {
    const soorten = await d.soortenControle();
    const soort = async (e: string) => {
      const id = (await d.leesEis(ex(e))).invoer.soort;
      return soorten.find((s) => s.id === id)?.naam;
    };
    expect(await soort('eis-aantal-dieren')).toBe('Bereikcontrole');
    expect(await soort('eis-gewicht-per-dier')).toBe('Consistentiecontrole');
    expect(await soort('eis-diernummer-bestaat')).toBe('Referentiecontrole');
  });

  it('geeft de analysefeiten uit ADR 0004: gebruikte en gelezen attributen', async () => {
    const namen = (v: { id: string }[]) => v.map((x) => x.id.slice(EX.length));
    const gewicht = await d.leesEis(ex('eis-gewicht-per-dier'));
    expect(namen(gewicht.afgeleid.gebruikteAttributen.waarde)).toEqual(['gemiddeld_gewicht_per_dier']);
    const bestaat = await d.leesEis(ex('eis-diernummer-bestaat'));
    expect(namen(bestaat.afgeleid.gebruikteAttributen.waarde)).toEqual(['dier_bestaat_in_register']);
    const aantal = await d.leesEis(ex('eis-aantal-dieren'));
    expect(aantal.afgeleid.gebruikteAttributen.waarde).toEqual([]);
    const regel = await d.leesAfleidingsregel(ex('afl-gemiddeld-gewicht'));
    expect(namen(regel.afgeleid.gelezenAttributen.waarde)).toEqual(['totaalgewicht', 'aantal_dieren']);
    expect(regel.invoer.berekendAttribuut).toBe(ex('gemiddeld_gewicht_per_dier'));
  });

  it('geeft dezelfde feiten als de invoer van de afhankelijkheden (DM-007)', () => {
    const spec = new Specificatie(pakket, werkbestand);
    const dm007 = leesAfhankelijkheidsinvoer(spec.spec);
    for (const e of dm007.eisen) expect([...spec.gebruikteAttributen(e.eis)].sort()).toEqual(e.gebruikt);
    for (const r of dm007.regels) {
      expect([...(spec.analyse.leest.get(r.regel) ?? [])].sort()).toEqual([...r.leest].sort());
      expect([...(spec.analyse.berekent.get(r.regel) ?? [])].sort()).toEqual([...r.berekent].sort());
    }
    expect(dm007.eisen).toHaveLength(3);
  });

  it('geeft dezelfde gebruikte attributen zonder werkbestand', async () => {
    const z = await geopend(false);
    expect((await z.leesEis(ex('eis-gewicht-per-dier'))).afgeleid.gebruikteAttributen.waarde.map((v) => v.id)).toEqual([
      ex('gemiddeld_gewicht_per_dier'),
    ]);
  });
});

describe('3.1 openen, kop en overzicht', () => {
  it('openPakket geeft de kop en meldt het werkbestand', async () => {
    const m = maakDiensten();
    const gezien: unknown[] = [];
    m.opWijziging((w) => gezien.push(w));
    const ingelezen = await m.openPakket(pakket, werkbestand);
    expect(ingelezen.zonderWerkbestand).toBe(false);
    expect(ingelezen.kop).toMatchObject({ naam: 'Specificatie Diertransport', versie: '2.1.0', exportGeblokkeerd: false });
    expect(gezien).toHaveLength(1);
    expect((await m.openPakket(pakket)).zonderWerkbestand).toBe(true);
  });

  it('opWijziging geeft een afmeldfunctie', async () => {
    const m = maakDiensten();
    let n = 0;
    const af = m.opWijziging(() => (n += 1));
    await m.openPakket(pakket);
    af();
    await m.openPakket(pakket);
    expect(n).toBe(1);
  });

  it('kop telt per onderdeel', async () => {
    const kop = await d.kop();
    expect(Object.keys(kop.perOnderdeel)).toHaveLength(9);
    expect(kop.meldingen).toEqual({ Blokkade: 0, Waarschuwing: 0, Informatie: 0 });
  });

  it('overzicht noemt dataproduct en stromen', async () => {
    const o = await d.overzicht();
    expect(o.dataproduct).toBe('Diertransport');
    expect(o.stromen.map((s) => s.stroom.naam)).toEqual(['Diertransportmelding', 'Opvraging I&R-register']);
  });
});

describe('3.2 afspraak', () => {
  it('leesAfspraak', async () => {
    const a = await d.leesAfspraak();
    expect(a.invoer).toEqual({
      pakketTitel: 'Specificatie Diertransport',
      maker: ex('Datamodelleur'),
      leverancier: ex('Vervoerder'),
      afnemer: ex('Toezichthouder'),
      titel: 'Diertransport',
      beschrijving: 'Gecontroleerde gegevens over transporten van levende dieren, met het gemiddeld gewicht per dier.',
      uitgever: ex('Vervoerder'),
    });
    expect(a.output.map((v) => v.naam)).toEqual(['Aantal dieren', 'Gemiddeld gewicht per dier', 'Dier', 'Diernummer']);
  });

  it('partijen', async () => {
    expect((await d.partijen()).map((p) => p.naam)).toEqual(['Datamodelleur', 'I&R-register', 'Toezichthouder', 'Vervoerder']);
  });
});

describe('3.3 stromen', () => {
  it('lijstStromen', async () => {
    const s = await d.lijstStromen();
    expect(s.map((x) => [x.stroom.naam, x.type, x.extern])).toEqual([
      ['Diertransportmelding', 'Bericht', false],
      ['Opvraging I&R-register', 'Opvraging', true],
    ]);
  });

  it('leesStroom', async () => {
    const s = await d.leesStroom(ex('stroom-ienr'));
    expect(s.invoer).toEqual({
      naam: 'Opvraging I&R-register',
      type: 'Opvraging',
      uitgever: ex('IenR-register'),
      beschrijving: 'Per diernummer wordt opgevraagd of het dier in het I&R-register staat.',
      attributen: [ex('dier_bestaat_in_register')],
    });
    expect(s.extern).toBe(true);
    expect(s.eisen.map((e) => e.id)).toEqual([ex('eis-diernummer-bestaat')]);
    const melding = await d.leesStroom(ex('stroom-melding'));
    expect(melding.invoer.attributen).toEqual([ex('aantal_dieren'), ex('totaalgewicht'), ex('dier'), ex('diernummer')]);
  });
});

describe('3.4 gegevens', () => {
  it('boomGegevens', async () => {
    const b = await d.boomGegevens();
    expect(b.map((g) => [g.gegevensverzameling.naam, g.attributen.map((a) => `${a.attribuut.naam}: ${a.rol}`)])).toEqual([
      ['Diertransport', ['Aantal dieren: Doorgeleverd', 'Totaalgewicht: Alleen input', 'Gemiddeld gewicht per dier: Berekend', 'Dier: Doorgeleverd']],
      ['Dier', ['Diernummer: Doorgeleverd', 'Dier bestaat in register: Alleen input']],
    ]);
  });

  it('leesGegevensverzameling', async () => {
    const g = await d.leesGegevensverzameling(ex('Dier'));
    expect(g.invoer).toEqual({ naam: 'Dier', definitie: 'Een dier dat in een transport wordt vervoerd.' });
    expect(g.attributen.map((a) => a.id)).toEqual([ex('diernummer'), ex('dier_bestaat_in_register')]);
  });

  it('datatypen volgen de tabel van PSA 4.1', async () => {
    const t = await d.datatypen();
    expect(t).toHaveLength(12);
    expect(t[0]).toMatchObject({ code: 'janee', naam: 'Ja/nee' });
  });

  it('attributen, met en zonder filter op input', async () => {
    expect(await d.attributen({})).toHaveLength(6);
    expect((await d.attributen({ metInput: true })).map((a) => a.id)).not.toContain(ex('gemiddeld_gewicht_per_dier'));
    expect(await d.attributen({ metInput: true })).toHaveLength(5);
  });

  it('leesAttribuut: invoer uit de definitie', async () => {
    const a = await d.leesAttribuut(ex('totaalgewicht'));
    expect(a.variabelenaam).toBe('totaalgewicht');
    expect(a.invoer).toEqual({
      naam: 'Totaalgewicht',
      definitie: 'Het gezamenlijke gewicht van de vervoerde dieren.',
      gegevensverzameling: ex('Diertransport'),
      datatype: 'hoeveelheid',
      verplicht: true,
      meerdereWaarden: false,
      grootheid: 'http://qudt.org/vocab/quantitykind/Mass',
      eenheid: 'http://qudt.org/vocab/unit/KiloGM',
      oordeelBijFout: 'Blokkade',
    });
    expect(a.eisenDieToetsen.map((e) => e.id)).toEqual([ex('eis-gewicht-per-dier')]);
    expect(a.gelezenDoor.map((e) => e.id)).toEqual([ex('afl-gemiddeld-gewicht')]);
    expect(a.testgevallen.map((x) => x.testgeval.id.slice(x.testgeval.id.indexOf('#') + 1))).toEqual([
      'gewicht-slaagt',
      'gewicht-faalt',
      'gewicht-niet-vastgesteld',
      'gewicht-niet-vastgesteld-boven-maximum',
    ]);
  });

  it('leesAttribuut: datatypen van het voorbeeld', async () => {
    const dt = async (l: string) => (await d.leesAttribuut(ex(l))).invoer;
    expect((await dt('aantal_dieren')).datatype).toBe('geheelGetal');
    expect((await dt('diernummer')).datatype).toBe('tekst');
    expect((await dt('dier_bestaat_in_register')).datatype).toBe('janee');
    expect(await dt('dier')).toMatchObject({ datatype: 'verwijzing', verwijstNaar: ex('Dier'), verplicht: true, meerdereWaarden: true });
    expect(await dt('gemiddeld_gewicht_per_dier')).toMatchObject({ verplicht: false, meerdereWaarden: false });
  });

  it('leesAttribuut: berekend attribuut met regel en eis die het gebruikt', async () => {
    const a = await d.leesAttribuut(ex('gemiddeld_gewicht_per_dier'));
    expect(a.rol.waarde).toBe('Berekend');
    expect(a.afleidingsregel?.id).toBe(ex('afl-gemiddeld-gewicht'));
    expect(a.eisenDieGebruiken.map((e) => e.id)).toEqual([ex('eis-gewicht-per-dier')]);
    expect(a.eisenDieToetsen).toEqual([]);
  });

  it('verwijzingenNaar', async () => {
    const naar = async (id: string) => (await d.verwijzingenNaar(id)).map((v) => v.id).sort();
    expect(await naar(ex('aantal_dieren'))).toEqual([ex('afl-gemiddeld-gewicht'), ex('eis-aantal-dieren'), ex('stroom-melding')]);
    expect(await naar(ex('eis-aantal-dieren'))).toEqual(
      [ex('afl-gemiddeld-gewicht'), ex('eis-gewicht-per-dier'), `${BASIS}tests/manifest.ttl#aantal-faalt`, `${BASIS}tests/manifest.ttl#aantal-slaagt`].sort(),
    );
    expect(await naar(`${BASIS}tests/data/transport-0-dieren.ttl`)).toHaveLength(2);
  });
});

describe('3.5 eisen', () => {
  it('soortenControle: zonder Definitie, en per getoetst attribuut naar zijn stroom', async () => {
    expect((await d.soortenControle()).map((s) => s.naam)).not.toContain('Definitie');
    // DM-074: aantal_dieren is a whole number, so no Formaatcontrole or Lengtecontrole.
    expect((await d.soortenControle(ex('aantal_dieren'))).map((s) => s.naam)).toEqual([
      'Bereikcontrole',
      'Consistentiecontrole',
      'Referentiecontrole',
    ]);
    // DM-055: a Referentiecontrole tests a value from the message against the register,
    // an Externe beoordeling the attribute of the external stream itself.
    expect((await d.soortenControle(ex('diernummer'))).map((s) => s.naam)).toContain('Referentiecontrole');
    expect((await d.soortenControle(ex('dier_bestaat_in_register'))).map((s) => s.naam)).toEqual(['Externe beoordeling']);
    expect(await d.soortenControle(ex('gemiddeld_gewicht_per_dier'))).toEqual([]);
  });

  it('lijstEisen per stroom', async () => {
    const g = await d.lijstEisen();
    expect(g.map((x) => [x.stroom.naam, x.eisen.map((e) => [e.eis.naam, e.getoetstAttribuut?.naam, e.oordeel])])).toEqual([
      [
        'Diertransportmelding',
        [
          ['Aantal dieren binnen bereik', 'Aantal dieren', 'Blokkade'],
          ['Gewicht per dier plausibel', 'Totaalgewicht', 'Waarschuwing'],
        ],
      ],
      ['Opvraging I&R-register', [['Diernummer bestaat in het register', 'Diernummer', 'Blokkade']]],
    ]);
  });

  it('leesEis: bereikcontrole met parameters', async () => {
    const e = await d.leesEis(ex('eis-aantal-dieren'));
    expect(e.invoer).toEqual({
      getoetstAttribuut: ex('aantal_dieren'),
      soort: 'https://w3id.org/datamodeller/soort-controle#Bereikcontrole',
      parameters: { minInclusive: '1', maxInclusive: '500' },
      oordeel: 'Blokkade',
      dimensie: 'http://www.noraonline.nl/wiki/Domeinvaliditeit',
      naam: 'Aantal dieren binnen bereik',
      doel: 'Een transport heeft 1 tot en met 500 dieren. Berichten met een onmogelijk aantal worden niet verwerkt.',
      melding: 'Het aantal dieren ligt niet tussen 1 en 500.',
    });
    expect(e.afgeleid.uitvoering.waarde).toBe('bericht');
    expect(e.afgeleid.stroom.waarde?.id).toBe(ex('stroom-melding'));
    expect(e.voorwaarde).toBeUndefined();
    expect(e.testgevallen.map((x) => x.verwachting)).toEqual(['slaagt', 'faalt']);
  });

  it('leesEis: consistentiecontrole met voorwaarde uit het werkbestand', async () => {
    const e = await d.leesEis(ex('eis-gewicht-per-dier'));
    expect(e.invoer.parameters).toEqual({ voorwaarde: 'gemiddeld_gewicht_per_dier <= 1000' });
    expect(e.voorwaarde).toMatchObject({ geldig: true, fouten: [], alleenSparql: null });
    expect(e.voorwaarde?.variabelen.map((v) => v.id)).toEqual([ex('gemiddeld_gewicht_per_dier')]);
    expect(e.afgeleid.voorliggendeEisen.waarde.map((v) => [v.soort, v.id])).toEqual([
      ['attribuut', ex('aantal_dieren')],
      ['attribuut', ex('totaalgewicht')],
      ['eis', ex('eis-aantal-dieren')],
    ]);
    expect(e.testgevallen.map((x) => x.verwachting)).toEqual(['slaagt', 'faalt', 'nietVastgesteld', 'nietVastgesteld']);
  });

  it('leesEis: zonder werkbestand alleen SPARQL (PSA 5.1)', async () => {
    const z = await geopend(false);
    const e = await z.leesEis(ex('eis-gewicht-per-dier'));
    expect(e.invoer.parameters).toEqual({});
    expect(e.voorwaarde?.alleenSparql).toMatch(/^SELECT \$this \?value WHERE/);
    expect(e.voorwaarde?.alleenSparql).toContain('FILTER (!COALESCE(?gemiddeld_gewicht_per_dier <= 1000, false))');
  });

  it('leesEis: referentiecontrole is extern en leest het opgevraagde attribuut', async () => {
    const e = await d.leesEis(ex('eis-diernummer-bestaat'));
    expect(e.invoer.parameters).toEqual({ opgevraagd: ex('dier_bestaat_in_register') });
    expect(e.afgeleid.uitvoering.waarde).toBe('extern');
    expect(e.afgeleid.stroom.waarde?.id).toBe(ex('stroom-ienr'));
  });

  it('leesEis: een fout in de voorwaarde komt in de analyse, niet als uitzondering', async () => {
    const m = maakDiensten();
    await m.openPakket(pakket, (werkbestand ?? '').replace('gemiddeld_gewicht_per_dier <= 1000', 'onbekend <= 1000'));
    const e = await m.leesEis(ex('eis-gewicht-per-dier'));
    expect(e.voorwaarde?.geldig).toBe(false);
    expect(e.voorwaarde?.fouten[0]).toMatchObject({ begin: 0, eind: 8, oordeel: 'Blokkade' });
  });
});

describe('3.7 afleidingsregels', () => {
  it('lijstAfleidingsregels in volgorde', async () => {
    expect(await d.lijstAfleidingsregels()).toEqual([
      {
        regel: { soort: 'afleidingsregel', id: ex('afl-gemiddeld-gewicht'), naam: 'Gemiddeld gewicht per dier' },
        berekendAttribuut: { soort: 'attribuut', id: ex('gemiddeld_gewicht_per_dier'), naam: 'Gemiddeld gewicht per dier' },
        volgorde: 1,
        meldingen: { Blokkade: 0, Waarschuwing: 0, Informatie: 0 },
      },
    ]);
  });

  it('leesAfleidingsregel met formule uit het werkbestand', async () => {
    const r = await d.leesAfleidingsregel(ex('afl-gemiddeld-gewicht'));
    expect(r.invoer).toEqual({ berekendAttribuut: ex('gemiddeld_gewicht_per_dier'), formule: 'totaalgewicht / aantal_dieren', naam: 'Gemiddeld gewicht per dier' });
    expect(r.formule.geldig).toBe(true);
    expect(r.formule.variabelen.map((v) => v.id)).toEqual([ex('totaalgewicht'), ex('aantal_dieren')]);
    expect(r.afgeleid.voorwaarden.waarde.map((v) => v.id)).toEqual([ex('aantal_dieren'), ex('totaalgewicht'), ex('eis-aantal-dieren')]);
    expect(r.afgeleid.volgorde.waarde).toBe(1);
    expect(r.testgevallen.map((x) => x.verwachting)).toEqual(['uitkomst']);
  });

  it('leesAfleidingsregel zonder werkbestand: formule leeg, SPARQL ter lezing', async () => {
    const z = await geopend(false);
    const r = await z.leesAfleidingsregel(ex('afl-gemiddeld-gewicht'));
    expect(r.invoer.formule).toBe('');
    expect(r.formule.alleenSparql).toMatch(/^CONSTRUCT \{ \$this ex:gemiddeld_gewicht_per_dier/);
  });
});

describe('3.8 testgevallen', () => {
  const tg = (l: string) => `${BASIS}tests/manifest.ttl#${l}`;

  it('lijstTestgevallen per eis en regel', async () => {
    const g = await d.lijstTestgevallen();
    expect(g.map((x) => [x.onderwerp.naam, x.testgevallen.length])).toEqual([
      ['Aantal dieren binnen bereik', 2],
      ['Gewicht per dier plausibel', 4],
      ['Diernummer bestaat in het register', 2],
      ['Gemiddeld gewicht per dier', 1],
    ]);
    expect(g.flatMap((x) => x.testgevallen.map((t) => t.uitkomst))).toEqual(Array(9).fill('Niet gedraaid'));
  });

  it('lijstTestgegevens: zeven bestanden, gedeeld waar het manifest ze deelt', async () => {
    const l = await d.lijstTestgegevens();
    expect(l).toHaveLength(7);
    expect(l[0]).toEqual({ soort: 'testgegevens', id: `${BASIS}tests/data/transport-25-dieren.ttl`, naam: 'Transport 25 dieren' });
  });

  it('leesTestgegevens: knopen met waarden en verwijzingen', async () => {
    const t = await d.leesTestgegevens(`${BASIS}tests/data/transport-25-dieren.ttl`);
    expect(t.bestand).toBe('transport-25-dieren.ttl');
    expect(t.gebruiktDoor.map((x) => x.id)).toEqual([tg('aantal-slaagt'), tg('gewicht-slaagt')]);
    expect(t.invoer.knopen).toEqual([
      {
        sleutel: 't1',
        gegevensverzameling: ex('Diertransport'),
        waarden: [
          { attribuut: ex('aantal_dieren'), waarden: [{ soort: 'tekst', waarde: '25' }] },
          { attribuut: ex('totaalgewicht'), waarden: [{ soort: 'tekst', waarde: '12500,0' }] },
          { attribuut: ex('dier'), waarden: [{ soort: 'knoop', waarde: 'd1' }] },
        ],
      },
      { sleutel: 'd1', gegevensverzameling: ex('Dier'), waarden: [{ attribuut: ex('diernummer'), waarden: [{ soort: 'tekst', waarde: 'NL123456789012' }] }] },
    ]);
  });

  it('leesTestgeval: slaagt, faalt, niet vastgesteld en uitkomst', async () => {
    expect((await d.leesTestgeval(tg('aantal-slaagt'))).invoer).toEqual({
      naam: 'Een transport met 25 dieren',
      onderwerp: ex('eis-aantal-dieren'),
      testgegevens: `${BASIS}tests/data/transport-25-dieren.ttl`,
      verwachting: { soort: 'slaagt' },
      toelichting: '',
    });
    expect((await d.leesTestgeval(tg('aantal-faalt'))).invoer.verwachting).toEqual({
      soort: 'faalt',
      meldingen: [{ eis: ex('eis-aantal-dieren'), knoop: 't2' }],
    });
    const nv = await d.leesTestgeval(tg('gewicht-niet-vastgesteld'));
    expect(nv.invoer.verwachting).toEqual({ soort: 'nietVastgesteld', gefaald: [{ eis: ex('eis-aantal-dieren'), knoop: 't2' }] });
    expect(nv.invoer.toelichting).toMatch(/^De Blokkade-eis op het aantal faalt/);
    expect((await d.leesTestgeval(tg('afleiding-gemiddeld-gewicht'))).invoer.verwachting).toEqual({
      soort: 'uitkomst',
      knoop: 't4',
      waarde: '300',
      tolerantie: '0',
    });
  });
});

describe('fouten en vorm van de uitvoer (API 1)', () => {
  it('geen specificatie geopend', async () => {
    expect(await fout(maakDiensten().kop())).toBe('geen-specificatie');
  });

  it('onbekende id', async () => {
    expect(await fout(d.leesAttribuut(ex('bestaat-niet')))).toBe('onbekend-id');
    expect(await fout(d.leesEis(ex('aantal_dieren')))).toBe('onbekend-id');
    expect(await fout(d.leesStroom(ex('x')))).toBe('onbekend-id');
    expect(await fout(d.leesTestgeval('x'))).toBe('onbekend-id');
    expect(await fout(d.verwijzingenNaar('x'))).toBe('onbekend-id');
  });

  it('onleesbaar pakket', async () => {
    const m = maakDiensten();
    expect(await fout(m.openPakket({}))).toBe('ongeldig-bestand');
    const { 'model.ttl': _weg, ...zonderModel } = pakket;
    void _weg;
    expect(await fout(m.openPakket(zonderModel))).toBe('ongeldig-bestand');
    expect(await fout(m.openPakket({ ...pakket, 'model.ttl': 'dit is geen turtle' }))).toBe('ongeldig-bestand');
    expect(await fout(m.openPakket(pakket, '@prefix'))).toBe('ongeldig-bestand');
  });

  it('elke uitvoer is te kopiëren met structuredClone (API 1 punt 2)', async () => {
    const uitvoer = [
      await d.kop(),
      await d.overzicht(),
      await d.leesAfspraak(),
      await d.tabelStromenEnAttributen(),
      await d.boomGegevens(),
      await d.leesAttribuut(ex('gemiddeld_gewicht_per_dier')),
      await d.leesEis(ex('eis-gewicht-per-dier')),
      await d.leesAfleidingsregel(ex('afl-gemiddeld-gewicht')),
      await d.lijstTestgevallen(),
      await d.leesTestgegevens(`${BASIS}tests/data/transport-25-dieren.ttl`),
      await d.soortenControle(),
    ];
    for (const u of uitvoer) expect(structuredClone(u)).toEqual(u);
  });
});
