// Integration test for DM-055: the findings of DM-012 on the services layer. Every part
// read or previewed through the services has its read-back sentence from zinnen.ttl; the
// kinds of check fit the tested attribute; party names come from foaf:name; the fields of
// the test data form have a fixed order, whatever the order in the store.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, maakDiensten, specificatieVan } from '../../src/lib/diensten';
import { leesMap } from '../bestanden';
import { bouwVoorbeeld, ex } from './diertransport';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';

async function geopend(): Promise<Dienstenlaag> {
  const d = maakDiensten();
  await d.openPakket(pakket, alles['app/werkbestand.ttl']);
  return d;
}

const MELDING = 'Diertransportmelding is een bericht van Vervoerder, met de attributen aantal dieren, totaalgewicht, dier en diernummer.';
const IENR =
  'Opvraging I&R-register is een opvraging van I&R-register, met het attribuut dier bestaat in register. Eisen op deze stroom worden niet op het bericht uitgevoerd, maar bij de stroom zelf.';

describe('zinnen bij lezen (bevinding 1)', () => {
  it('overzicht, lijstStromen en leesStroom', async () => {
    const d = await geopend();
    expect((await d.overzicht()).stromen.map((s) => s.zin)).toEqual([MELDING, IENR]);
    const stromen = await d.lijstStromen();
    expect(stromen.map((s) => s.zin)).toEqual([MELDING, IENR]);
    for (const s of stromen) expect((await d.leesStroom(s.stroom.id)).zin).toBe(s.zin);
  });

  it('afspraak en gegevensverzamelingen', async () => {
    const d = await geopend();
    expect((await d.leesAfspraak()).zin).toBe(
      'Vervoerder levert het dataproduct ‘Diertransport’ aan Toezichthouder. De afnemer ontvangt aantal dieren, gemiddeld gewicht per dier, dier en diernummer.',
    );
    expect((await d.leesGegevensverzameling(ex('Diertransport'))).zin).toBe('Een diertransport heeft de attributen aantal dieren, totaalgewicht, gemiddeld gewicht per dier en dier.');
    expect((await d.leesGegevensverzameling(ex('Dier'))).zin).toBe('Een dier heeft de attributen diernummer en dier bestaat in register.');
  });

  it('elk testgeval heeft een zin, per soort verwachting', async () => {
    const d = await geopend();
    const zinnen: string[] = [];
    for (const g of await d.lijstTestgevallen()) for (const x of g.testgevallen) zinnen.push((await d.leesTestgeval(x.testgeval.id)).zin);
    expect(zinnen).toHaveLength(9);
    expect(zinnen.every((z) => z.startsWith('Met de testgegevens '))).toBe(true);
    expect(zinnen).toContain('Met de testgegevens ‘Transport 25 dieren’ geeft de eis ‘Aantal dieren binnen bereik’ geen melding.');
    expect(zinnen).toContain('Met de testgegevens ‘Transport 0 dieren’ geeft de eis ‘Aantal dieren binnen bereik’ een melding bij Diertransport 2.');
    expect(zinnen).toContain(
      'Met de testgegevens ‘Transport 600 dieren’ wordt de eis ‘Gewicht per dier plausibel’ niet vastgesteld, omdat de eis ‘Aantal dieren binnen bereik’ een blokkade geeft.',
    );
    expect(zinnen).toContain('Met de testgegevens ‘Transport 4 dieren 1200 kg’ berekent de afleidingsregel ‘Gemiddeld gewicht per dier’ voor Diertransport 4 de uitkomst 300 kg.');
  });
});

describe('zinnen bij bekijk* (bevinding 1, PSA 8.1)', () => {
  it('de zin volgt de invoer die nog niet is opgeslagen, en is na opslaan gelijk aan die van lees*', async () => {
    const d = await geopend();

    const afspraak = (await d.leesAfspraak()).invoer;
    const zonderAfnemer = await d.bekijkAfspraak({ ...afspraak, afnemer: null });
    expect(zonderAfnemer.zin).toContain('aan een nog niet gekozen afnemer.');

    const stroom = await d.leesStroom(ex('stroom-melding'));
    const anders = { ...stroom.invoer, naam: 'Melding van een transport', attributen: [ex('aantal_dieren')] };
    expect((await d.bekijkStroom(anders, stroom.id)).zin).toBe('Melding van een transport is een bericht van Vervoerder, met het attribuut aantal dieren.');
    expect((await d.bekijkStroom({ ...anders, naam: 'Nieuw', attributen: [] })).zin).toBe('Nieuw is een bericht van Vervoerder, nog zonder attributen.');

    expect((await d.bekijkGegevensverzameling({ naam: 'Vrachtwagen', definitie: '' })).zin).toBe('Een vrachtwagen heeft nog geen attributen.');

    const attribuut = await d.leesAttribuut(ex('aantal_dieren'));
    const bekeken = await d.bekijkAttribuut({ ...attribuut.invoer, naam: 'Aantal levende dieren' }, attribuut.id);
    expect(bekeken.zin).toMatch(/^Aantal levende dieren is een geheel getal bij een diertransport, /);
    expect(bekeken.zin).not.toBe(attribuut.zin);

    const eis = await d.leesEis(ex('eis-aantal-dieren'));
    expect((await d.bekijkEis(eis.invoer, eis.id)).zin).toBe(eis.zin);
    const strenger = { ...eis.invoer, parameters: { ...eis.invoer.parameters, maxInclusive: '400' } };
    expect((await d.bekijkEis(strenger, eis.id)).zin).toContain('hoger is dan 400');

    const regel = await d.leesAfleidingsregel(ex('afl-gemiddeld-gewicht'));
    expect((await d.bekijkAfleidingsregel(regel.invoer, regel.id)).zin).toBe(regel.zin);
    expect((await d.bekijkAfleidingsregel({ ...regel.invoer, formule: 'totaalgewicht / (aantal_dieren + 1)' }, regel.id)).zin).toContain('totaalgewicht gedeeld door (aantal dieren plus 1)');

    const groep = (await d.lijstTestgevallen()).find((g) => g.onderwerp.id === ex('eis-aantal-dieren'));
    const testgeval = await d.leesTestgeval(groep?.testgevallen[0]?.testgeval.id ?? '');
    expect((await d.bekijkTestgeval(testgeval.invoer, testgeval.id)).zin).toBe(testgeval.zin);
    const leeg = await d.bekijkTestgeval({ naam: '', onderwerp: '', testgegevens: '', verwachting: { soort: 'slaagt' }, toelichting: '' });
    expect(leeg.zin).toBe('Met nog te kiezen testgegevens geeft het nog te kiezen onderwerp geen melding.');
    // DM-086: an expected outcome without its node gets a message at "Bij gegeven".
    const zonderKnoop = await d.bekijkTestgeval({ naam: '', onderwerp: '', testgegevens: '', verwachting: { soort: 'uitkomst', knoop: '', waarde: '300', tolerantie: '0' }, toelichting: '' });
    expect(zonderKnoop.meldingen.filter((m) => m.plek.veld === 'verwachting-knoop').map((m) => m.tekstBijVeld)).toEqual(['Kies bij welk gegeven de uitkomst hoort.']);

    // After saving, read and preview agree.
    await d.wijzigStroom(stroom.id, anders);
    expect((await d.leesStroom(stroom.id)).zin).toBe('Melding van een transport is een bericht van Vervoerder, met het attribuut aantal dieren.');
  });
});

describe('soorten controle per getoetst attribuut (bevinding 2)', () => {
  it('Referentiecontrole bij een attribuut uit het bericht, als er een opvraging is', async () => {
    const d = await geopend();
    expect((await d.soortenControle(ex('diernummer'))).map((s) => s.id)).toContain(SOORT + 'Referentiecontrole');
    expect((await d.soortenControle(ex('dier_bestaat_in_register'))).map((s) => s.id)).toEqual([SOORT + 'ExterneBeoordeling']);
  });

  it('geen Referentiecontrole zonder externe stroom', async () => {
    const d = maakDiensten();
    await d.nieuweSpecificatie({ naam: 'Proef', namespace: 'https://example.org/proef#' });
    const gv = (await d.maakGegevensverzameling({ naam: 'Melding', definitie: '' })).id;
    const a = (
      await d.maakAttribuut({ naam: 'Code', definitie: '', gegevensverzameling: gv, datatype: 'tekst', verplicht: true, meerdereWaarden: false, oordeelBijFout: 'Blokkade' })
    ).id;
    await d.maakStroom({ naam: 'Bericht', type: 'Bericht', uitgever: null, beschrijving: '', attributen: [a] });
    const soorten = (await d.soortenControle(a)).map((s) => s.id);
    expect(soorten).toContain(SOORT + 'Formaatcontrole');
    expect(soorten).not.toContain(SOORT + 'Referentiecontrole');
  });
});

describe('partijen (bevinding 3)', () => {
  it('geeft foaf:name, ook na inlezen van het voorbeeld', async () => {
    const d = await geopend();
    expect((await d.partijen()).find((p) => p.id === ex('IenR-register'))?.naam).toBe('I&R-register');
    const { d: gebouwd, ids } = await bouwVoorbeeld();
    expect((await gebouwd.partijen()).find((p) => p.id === ids['I&R-register'])?.naam).toBe('I&R-register');
  });
});

describe('volgorde in testgegevensFormulier (bevinding 4)', () => {
  const VERWACHT = [
    ['Diertransport', ['Aantal dieren', 'Totaalgewicht', 'Gemiddeld gewicht per dier', 'Dier']],
    ['Dier', ['Diernummer', 'Dier bestaat in register']],
  ];
  const volgorde = async (d: Dienstenlaag, onderwerp: string) =>
    (await d.testgegevensFormulier(onderwerp)).perGegevensverzameling.map((g) => [g.gegevensverzameling.naam, g.velden.map((v) => v.attribuut.naam)]);

  it('gelijk bij inlezen en bij opbouwen, en na een wijziging', async () => {
    expect(await volgorde(await geopend(), ex('eis-aantal-dieren'))).toEqual(VERWACHT);
    const { d, ids } = await bouwVoorbeeld();
    expect(await volgorde(d, ids.eisAantal)).toEqual(VERWACHT);
    // A change rewrites the attribute's triples, so the store order changes; the form does not.
    const totaal = await d.leesAttribuut(ids.totaal);
    await d.wijzigAttribuut(ids.totaal, { ...totaal.invoer, definitie: `${totaal.invoer.definitie} ` });
    expect(await volgorde(d, ids.eisAantal)).toEqual(VERWACHT);
  });
});

describe('knoopnamen in gewone taal (DM-084)', () => {
  it('noemt een opgeslagen knoop naar zijn gegevensverzameling en een nieuwe naar het begin van zijn naam', async () => {
    const d = await geopend();
    const s = specificatieVan(d);
    if (!s) throw new Error('geen specificatie');
    expect(s.knoopNaam('t4')).toBe('Diertransport 4');
    expect(s.knoopNaam('d5')).toBe('Dier 5');
    expect(s.knoopNaam(`${s.namespace}t2`)).toBe('Diertransport 2');
    expect(s.knoopNaam('t9')).toBe('Diertransport 9');
    expect(s.knoopNaam('x')).toBe('x');
  });
});
