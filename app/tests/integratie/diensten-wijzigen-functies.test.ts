// Tests per change function of DM-023 (docs/API.md 1 and 3), on the example Diertransport.
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, type EisInvoer, geheugenOpslag, isDienstFout, maakDiensten, specificatieVan, type Wijziging } from '../../src/lib/diensten';
import { hernoem } from '../../src/lib/diensten/schrijven';
import { leesMap } from '../bestanden';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const EX = 'https://example.org/diertransport#';
const ex = (l: string) => EX + l;
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';

let d: Dienstenlaag;
beforeEach(async () => {
  d = maakDiensten();
  await d.openPakket(pakket, werkbestand);
});

async function foutcode(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return isDienstFout(e) ? e.code : `geen DienstFout: ${String(e)}`;
  }
  return 'geen fout';
}

const consistentie = (voorwaarde: string): EisInvoer => ({
  getoetstAttribuut: ex('totaalgewicht'),
  soort: SOORT + 'Consistentiecontrole',
  parameters: { voorwaarde },
  oordeel: 'Waarschuwing',
  dimensie: 'https://example.org/nora-placeholder#Plausibiliteit',
  naam: 'Proef',
  doel: 'Doel.',
  melding: 'Melding.',
});

describe('wijzigen en opWijziging (API 1 punt 4, 5, 8)', () => {
  it('roept de luisteraars aan voordat de wijziging afloopt, met de gewijzigde id', async () => {
    const gezien: Wijziging[] = [];
    d.opWijziging((w) => gezien.push(w));
    const p = d.wijzigGegevensverzameling(ex('Dier'), { naam: 'Dier', definitie: 'Een levend dier.' });
    const uit = await p;
    expect(gezien).toHaveLength(1);
    expect(gezien[0]?.ids).toContain(ex('Dier'));
    expect(gezien[0]?.onderdelen).toContain('gegevensverzameling');
    expect(uit.samenvatting).toMatch(/^Opgeslagen/);
    expect((await d.leesGegevensverzameling(ex('Dier'))).invoer.definitie).toBe('Een levend dier.');
  });

  it('geeft onbekend-id en laat de specificatie dan ongewijzigd', async () => {
    const gezien: Wijziging[] = [];
    d.opWijziging((w) => gezien.push(w));
    expect(await foutcode(d.wijzigEis(ex('bestaat-niet'), consistentie('a < 1')))).toBe('onbekend-id');
    expect(await foutcode(d.verwijderAttribuut(ex('bestaat-niet')))).toBe('onbekend-id');
    expect(gezien).toHaveLength(0);
    expect((await d.lijstEisen()).flatMap((g) => g.eisen)).toHaveLength(3);
  });

  it('na een wijziging draaien de testgevallen op de gewijzigde specificatie', async () => {
    await d.wijzigGegevensverzameling(ex('Dier'), { naam: 'Dier', definitie: 'Een levend dier.' });
    expect((await d.draaiTestgevallen()).geslaagd).toBe(9);
    await d.wijzigEis(ex('eis-aantal-dieren'), { ...(await d.leesEis(ex('eis-aantal-dieren'))).invoer, parameters: { minInclusive: '1', maxInclusive: '20' } });
    const run = await d.draaiTestgevallen();
    expect(run.uitkomsten.filter((u) => u.uitkomst === 'Mislukt').map((u) => u.testgeval.id)).toContain('file:///pakket/tests/manifest.ttl#aantal-slaagt');
  });

  it('bewaart elke wijziging lokaal voordat ze afloopt (API 1 punt 9, DM-009)', async () => {
    const opslag = geheugenOpslag();
    const a = maakDiensten({ opslag });
    await a.openPakket(pakket, werkbestand);
    await a.wijzigGegevensverzameling(ex('Dier'), { naam: 'Dier', definitie: 'Een levend dier.' });
    const [recent] = await a.recenteSpecificaties();
    const b = maakDiensten({ opslag });
    await b.openRecent(recent?.id ?? '');
    expect((await b.leesGegevensverzameling(ex('Dier'))).invoer.definitie).toBe('Een levend dier.');
    expect((await b.draaiTestgevallen()).geslaagd).toBe(9);
    expect((await b.controleer()).meldingen).toEqual([]);
  });

  it('bewaart een nieuwe specificatie lokaal', async () => {
    const opslag = geheugenOpslag();
    const a = maakDiensten({ opslag });
    await a.nieuweSpecificatie({ naam: 'Proef' });
    expect((await a.recenteSpecificaties()).map((r) => r.naam)).toEqual(['Proef']);
  });

  it('weigert zonder geopende specificatie', async () => {
    expect(await foutcode(maakDiensten().maakPartij({ naam: 'X' }))).toBe('geen-specificatie');
  });
});

describe('formules en voorwaarden bij opslaan (Vocabulaire 4.1, 4.3)', () => {
  it('slaat een voorwaarde met een getal in plaats van waar of onwaar op, met een blokkerende melding', async () => {
    const uit = await d.maakEis(consistentie('aantal_dieren + 1'));
    const m = uit.meldingen.find((x) => x.plek.id === uit.id && x.plek.veld === 'parameters.voorwaarde');
    expect(m?.oordeel).toBe('Blokkade');
    expect(m?.blokkeertExport).toBe(true);
    expect(m?.tekstBijVeld).toMatch(/waar of onwaar/);
    expect((await d.leesEis(uit.id)).invoer.parameters.voorwaarde).toBe('aantal_dieren + 1');
    expect((await d.kop()).exportGeblokkeerd).toBe(true);
  });

  it('slaat een voorwaarde met een syntaxfout op en meldt waar de fout zit', async () => {
    const uit = await d.maakEis(consistentie('gemiddeld_gewicht_per_dier <= 1000,'));
    const eis = await d.leesEis(uit.id);
    expect(eis.voorwaarde?.geldig).toBe(false);
    expect(eis.meldingen.some((m) => m.plek.veld === 'parameters.voorwaarde')).toBe(true);
  });

  it('meldt een onbekende variabelenaam', async () => {
    const uit = await d.maakAfleidingsregel({ berekendAttribuut: ex('gemiddeld_gewicht_per_dier'), formule: 'gewicht / aantal_dieren', naam: 'Proef' });
    expect(uit.meldingen.some((m) => m.plek.id === uit.id && /geen attribuut met de variabelenaam gewicht/.test(m.tekst))).toBe(true);
  });

  it('analyseerFormule controleert het type met de datatypen van de attributen', async () => {
    expect((await d.analyseerFormule('totaalgewicht / aantal_dieren', 'formule', { attribuut: null })).geldig).toBe(true);
    const fout = await d.analyseerFormule('diernummer + 1', 'formule', { attribuut: null });
    expect(fout.geldig).toBe(false);
    expect(fout.fouten[0]).toMatchObject({ begin: 0, eind: 10 });
  });

  it('vulAan geeft variabelenamen en functies die met het getypte deel beginnen', async () => {
    const a = await d.vulAan('totaalgewicht / aan', 19, { attribuut: null });
    expect(a.map((x) => x.invoegen)).toEqual(['aantal_dieren']);
    expect(a[0]).toMatchObject({ vanaf: 16, tot: 19 });
    expect((await d.vulAan('sq', 2, { attribuut: null })).map((x) => x.invoegen)).toEqual(['sqrt(']);
  });
});

describe('bekijk* (API 1 punt 10)', () => {
  it('bekijkEis leidt gebruikte attributen en voorliggende eisen af zonder iets op te slaan', async () => {
    const gezien: Wijziging[] = [];
    d.opWijziging((w) => gezien.push(w));
    const v = await d.bekijkEis(consistentie('gemiddeld_gewicht_per_dier <= 900'));
    expect(v.afgeleid.gebruikteAttributen.waarde.map((x) => x.id)).toEqual([ex('gemiddeld_gewicht_per_dier')]);
    expect(v.afgeleid.voorliggendeEisen.waarde.map((x) => x.id).sort()).toEqual([ex('aantal_dieren'), ex('eis-aantal-dieren'), ex('totaalgewicht')].sort());
    expect(v.voorwaarde?.geldig).toBe(true);
    expect(gezien).toHaveLength(0);
    expect((await d.lijstEisen()).flatMap((g) => g.eisen)).toHaveLength(3);
  });

  it('bekijkAfleidingsregel geeft de volgorde en voorwaarden', async () => {
    const v = await d.bekijkAfleidingsregel({ berekendAttribuut: ex('gemiddeld_gewicht_per_dier'), formule: 'totaalgewicht / aantal_dieren', naam: 'X' }, ex('afl-gemiddeld-gewicht'));
    expect(v.afgeleid.volgorde.waarde).toBe(1);
    expect(v.afgeleid.voorwaarden.waarde).toHaveLength(3);
    expect(v.meldingen).toEqual([]);
  });

  it('een nieuwere vraag voor hetzelfde formulier vervangt de vorige', async () => {
    const eerste = d.bekijkEis(consistentie('gemiddeld_gewicht_per_dier <= 1'));
    const tweede = d.bekijkEis(consistentie('gemiddeld_gewicht_per_dier <= 2'));
    expect(await foutcode(eerste)).toBe('vervangen');
    expect(await foutcode(tweede)).toBe('geen fout');
  });

  it('bekijkAttribuut geeft de variabelenaam die de app zou geven', async () => {
    const v = await d.bekijkAttribuut({
      naam: 'Aantal dieren',
      definitie: '',
      gegevensverzameling: ex('Diertransport'),
      datatype: 'geheelGetal',
      verplicht: false,
      meerdereWaarden: false,
      oordeelBijFout: 'Blokkade',
    });
    expect(v.variabelenaam).toBe('aantal_dieren_2');
  });
});

describe('variabelenaam wijzigen (PSA 4.1)', () => {
  it('past naam, formules en SPARQL aan', async () => {
    const uit = await d.wijzigVariabelenaam(ex('totaalgewicht'), 'totaal_gewicht');
    expect(uit.id).toBe(ex('totaal_gewicht'));
    expect(uit.aangepast.map((x) => x.id)).toEqual([ex('afl-gemiddeld-gewicht')]);
    const regel = await d.leesAfleidingsregel(ex('afl-gemiddeld-gewicht'));
    expect(regel.invoer.formule).toBe('totaal_gewicht / aantal_dieren');
    expect(regel.afgeleid.gelezenAttributen.waarde.map((x) => x.id)).toContain(ex('totaal_gewicht'));
    expect((await d.leesEis(ex('eis-gewicht-per-dier'))).invoer.getoetstAttribuut).toBe(ex('totaal_gewicht'));
    const data = await d.leesTestgegevens('file:///pakket/tests/data/transport-25-dieren.ttl');
    expect(data.invoer.knopen[0]?.waarden.map((w) => w.attribuut)).toContain(ex('totaal_gewicht'));
    expect((await d.controleer()).meldingen).toEqual([]);
  });

  it('weigert een gereserveerde of bestaande naam zonder iets te wijzigen', async () => {
    expect((await d.bekijkVariabelenaam(ex('totaalgewicht'), 'pi')).geldig).toBe(false);
    const uit = await d.wijzigVariabelenaam(ex('totaalgewicht'), 'aantal_dieren');
    expect(uit.meldingen[0]?.tekst).toMatch(/al in gebruik/);
    expect(uit.aangepast).toEqual([]);
    expect((await d.leesAttribuut(ex('totaalgewicht'))).variabelenaam).toBe('totaalgewicht');
  });

  it('weigert value en this: de sjablonen gebruiken $this en ?value al (DM-042)', async () => {
    for (const naam of ['value', 'this']) {
      const bekeken = await d.bekijkVariabelenaam(ex('totaalgewicht'), naam);
      expect(bekeken.geldig).toBe(false);
      expect(bekeken.meldingen[0]?.tekst).toMatch(/gereserveerd/);
      expect((await d.wijzigVariabelenaam(ex('totaalgewicht'), naam)).aangepast).toEqual([]);
    }
    expect((await d.leesAttribuut(ex('totaalgewicht'))).variabelenaam).toBe('totaalgewicht');
    const nieuw = await d.maakAttribuut({ ...(await d.leesAttribuut(ex('totaalgewicht'))).invoer, naam: 'Value' });
    expect((await d.leesAttribuut(nieuw.id)).variabelenaam).toBe('value_waarde');
  });

  it('werkt met een ander prefix dan ex: voor de namespace (DM-042)', async () => {
    const dt: Bestanden = Object.fromEntries(
      Object.entries(pakket).map(([p, x]) => [p, typeof x === 'string' ? x.replace(/(?<![\w-])ex:/g, 'dt:').replace(/sh:prefix "ex"/g, 'sh:prefix "dt"') : x]),
    );
    const e = maakDiensten();
    await e.openPakket(dt, (werkbestand ?? '').replace(/(?<![\w-])ex:/g, 'dt:'));
    expect((await e.draaiTestgevallen()).geslaagd).toBe(9);
    const uit = await e.wijzigVariabelenaam(ex('totaalgewicht'), 'totaal_gewicht');
    expect(uit.meldingen).toEqual([]);
    const s = specificatieVan(e);
    const sparql = [...(s?.spec.getQuads(null, null, null, null) ?? [])]
      .filter((q) => q.predicate.value.endsWith('#select') || q.predicate.value.endsWith('#construct'))
      .map((q) => q.object.value)
      .join('\n');
    expect(sparql).toMatch(/dt:totaal_gewicht/);
    expect(sparql).not.toMatch(/dt:totaalgewicht(?![\w-])/);
    expect((await e.controleer()).meldingen).toEqual([]);
    expect((await e.draaiTestgevallen()).geslaagd).toBe(9);
  });

  it('weigert te hernoemen als het attribuut buiten de namespace van de specificatie valt (DM-042)', async () => {
    const s = specificatieVan(d);
    if (!s) throw new Error('geen specificatie');
    const vreemd = 'https://example.org/anders#totaalgewicht';
    for (const store of [s.spec, s.manifest, s.werkbestand, ...s.data.values()]) hernoem(store, ex('totaalgewicht'), vreemd);
    s.indexeer();
    const bekeken = await d.bekijkVariabelenaam(vreemd, 'totaal_gewicht');
    expect(bekeken.geldig).toBe(false);
    expect(bekeken.meldingen[0]?.tekst).toMatch(/buiten de namespace/);
    const uit = await d.wijzigVariabelenaam(vreemd, 'totaal_gewicht');
    expect(uit.meldingen[0]?.tekst).toMatch(/buiten de namespace/);
    expect(s.attributen.has(vreemd)).toBe(true);
    expect(s.attributen.has(ex('totaal_gewicht'))).toBe(false);
    expect(s.attributen.has('https://example.org/anders#totaal_gewicht')).toBe(false);
  });
});

describe('afhankelijkheden en kringlopen (PSA 4.7)', () => {
  it('een kringloop is op te slaan, maar blokkeert de export', async () => {
    const uit = await d.maakAfleidingsregel({ berekendAttribuut: ex('aantal_dieren'), formule: 'totaalgewicht / gemiddeld_gewicht_per_dier', naam: 'Aantal terug' });
    const kringloop = uit.meldingen.filter((m) => m.sleutel.startsWith('kringloop'));
    expect(kringloop.map((m) => m.plek.id).sort()).toEqual([ex('afl-gemiddeld-gewicht'), uit.id].sort());
    expect(kringloop.every((m) => m.blokkeertExport)).toBe(true);
    const afh = await d.afhankelijkheden();
    expect(afh.find((a) => a.regel.id === uit.id)?.meldingen).toHaveLength(1);
    expect(await d.samenvattingAfhankelijkheden()).toContain('Gemiddeld gewicht per dier en Aantal terug zitten in een kringloop; dat blokkeert de export.');
  });

  it('afhankelijkheden geeft per eis en regel waar ze op steunen, en andersom', async () => {
    const afh = await d.afhankelijkheden();
    const aantal = afh.find((a) => a.regel.id === ex('eis-aantal-dieren'));
    expect(aantal?.steunenErop.map((x) => x.id).sort()).toEqual([ex('afl-gemiddeld-gewicht'), ex('eis-gewicht-per-dier')].sort());
  });

  it('een eis of regel steunt ook op de regel die berekent wat hij toetst of leest (PSA 4.7, DM-044)', async () => {
    const afh = await d.afhankelijkheden();
    const regel = afh.find((a) => a.regel.id === ex('afl-gemiddeld-gewicht'));
    expect(regel?.steunenErop.map((x) => x.id)).toEqual([ex('eis-gewicht-per-dier')]);
    const eis = afh.find((a) => a.regel.id === ex('eis-gewicht-per-dier'));
    expect(eis?.steuntOp.waarde.map((x) => x.id)).toContain(ex('afl-gemiddeld-gewicht'));
    expect(eis?.steuntOp.waarom).toContain('eerst berekend met de afleidingsregel Gemiddeld gewicht per dier');
    // steunenErop is exactly the inverse of steuntOp.
    for (const a of afh)
      expect(a.steunenErop.map((x) => x.id).sort()).toEqual(afh.filter((b) => b.steuntOp.waarde.some((v) => v.id === a.regel.id)).map((b) => b.regel.id).sort());
  });

  it('samenvattingAfhankelijkheden klopt met de lijst van het voorbeeld Diertransport (DM-044)', async () => {
    const afh = await d.afhankelijkheden();
    const tekst = await d.samenvattingAfhankelijkheden();
    expect(tekst).toBe(
      '3 eisen en 1 afleidingsregel. 3 steunen op een andere eis, definitie of afleidingsregel; 1 steunt nergens op. ' +
        'Op Aantal dieren binnen bereik steunen de meeste eisen en regels: 2. Er is geen kringloop.',
    );
    // The numbers in the text, computed from the list itself.
    const regels = afh.filter((a) => a.regel.soort === 'afleidingsregel').length;
    const steunt = afh.filter((a) => a.steuntOp.waarde.length > 0).length;
    const meest = Math.max(...afh.map((a) => a.steunenErop.length));
    const naam = afh.find((a) => a.steunenErop.length === meest)?.regel.naam;
    expect([afh.length - regels, regels, steunt, afh.length - steunt, meest]).toEqual([3, 1, 3, 1, 2]);
    expect(tekst).toContain(`Op ${naam} steunen`);
  });
});

describe('verwijderen (API 1 punt 5, 3.8)', () => {
  it('testgegevens in gebruik zijn te verwijderen; de testgevallen krijgen een blokkerende melding', async () => {
    const uit = await d.verwijderTestgegevens('file:///pakket/tests/data/transport-25-dieren.ttl');
    const geraakt = uit.meldingen.filter((m) => m.sleutel.startsWith('testgeval-testgegevens'));
    expect(geraakt.map((m) => m.plek.id).sort()).toEqual(['file:///pakket/tests/manifest.ttl#aantal-slaagt', 'file:///pakket/tests/manifest.ttl#gewicht-slaagt']);
    expect(geraakt.every((m) => m.blokkeertExport)).toBe(true);
  });

  it('een verwijderde eis verdwijnt uit de lijst; zijn testgevallen wijzen nergens meer naar', async () => {
    await d.verwijderEis(ex('eis-diernummer-bestaat'));
    expect((await d.lijstEisen()).flatMap((g) => g.eisen.map((e) => e.eis.id))).not.toContain(ex('eis-diernummer-bestaat'));
    const c = await d.controleer();
    expect(c.meldingen.filter((m) => m.sleutel.startsWith('testgeval-onderwerp'))).toHaveLength(2);
  });

  it('een verwijderd attribuut neemt zijn definitie mee', async () => {
    await d.verwijderAttribuut(ex('diernummer'));
    const s = specificatieVan(d);
    expect(s?.spec.getQuads(null, null, ex('def-diernummer'), null)).toHaveLength(0);
    expect((await d.attributen({})).map((a) => a.id)).not.toContain(ex('diernummer'));
  });
});

describe('testgevallen (API 3.8)', () => {
  it('een verwachte melding die de testgegevens niet geven, blokkeert de export', async () => {
    const uit = await d.maakTestgeval({
      naam: 'Faalt niet echt',
      onderwerp: ex('eis-aantal-dieren'),
      testgegevens: 'file:///pakket/tests/data/transport-25-dieren.ttl',
      verwachting: { soort: 'faalt', meldingen: [{ eis: ex('eis-aantal-dieren'), knoop: 't1' }] },
      toelichting: '',
    });
    const m = uit.meldingen.find((x) => x.sleutel.startsWith('verwachting-leeg'));
    expect(m?.plek.id).toBe(uit.id);
    expect(m?.blokkeertExport).toBe(true);
  });

  it('een gewijzigd testgeval houdt zijn plek in het manifest', async () => {
    const id = 'file:///pakket/tests/manifest.ttl#aantal-faalt';
    const oud = await d.leesTestgeval(id);
    await d.wijzigTestgeval(id, { ...oud.invoer, naam: 'Nul dieren' });
    const groep = (await d.lijstTestgevallen()).find((g) => g.onderwerp.id === ex('eis-aantal-dieren'));
    expect(groep?.testgevallen.map((x) => x.testgeval.naam)).toEqual(['Een transport met 25 dieren', 'Nul dieren']);
    expect((await d.leesTestgeval(id)).invoer.verwachting).toEqual(oud.invoer.verwachting);
  });

  it('testgegevensFormulier geeft velden per gegevensverzameling', async () => {
    const f = await d.testgegevensFormulier(ex('eis-gewicht-per-dier'));
    expect(f.startGegevensverzameling).toBe(ex('Diertransport'));
    const transport = f.perGegevensverzameling.find((g) => g.gegevensverzameling.id === ex('Diertransport'));
    expect(transport?.velden.find((v) => v.attribuut.id === ex('gemiddeld_gewicht_per_dier'))?.wordtBerekend).toBe(true);
    expect(transport?.velden.find((v) => v.attribuut.id === ex('dier'))).toMatchObject({ soort: 'knoop', kindGegevensverzameling: ex('Dier') });
    const dier = f.perGegevensverzameling.find((g) => g.gegevensverzameling.id === ex('Dier'));
    expect(dier?.velden.find((v) => v.attribuut.id === ex('dier_bestaat_in_register'))?.alsofOpgevraagdBij?.id).toBe(ex('stroom-ienr'));
  });
});
