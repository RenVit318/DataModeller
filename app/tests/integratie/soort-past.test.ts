// DM-074: a kind of check that does not fit the tested attribute. `soortenControle` filters
// on the datatype too (a length or pattern needs text, a bound something that can be
// ordered), and a saved requirement whose kind does not fit gets a warning at Soort controle.
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, type EisInvoer, type Melding, maakDiensten } from '../../src/lib/diensten';
import { leesMap } from '../bestanden';
import { ex } from './diertransport';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';

let d: Dienstenlaag;
beforeEach(async () => {
  d = maakDiensten();
  await d.openPakket(pakket, alles['app/werkbestand.ttl']);
});

const eis = (attribuut: string, soort: string, parameters: EisInvoer['parameters'] = {}): EisInvoer => ({
  getoetstAttribuut: ex(attribuut),
  soort: SOORT + soort,
  parameters,
  oordeel: 'Waarschuwing',
  dimensie: null,
  naam: `${soort} op ${attribuut}`,
  doel: '',
  melding: '',
});
const bijSoort = (ms: Melding[]) => ms.filter((m) => m.plek.veld === 'soort');

describe('soort controle per datatype (DM-074)', () => {
  it('geeft per attribuut van het voorbeeld alleen de soorten die bij zijn datatype passen', async () => {
    const namen = async (a: string) => (await d.soortenControle(ex(a))).map((s) => s.naam);
    // Whole number, quantity (kg): bounds yes, length and pattern no.
    expect(await namen('aantal_dieren')).toEqual(['Bereikcontrole', 'Consistentiecontrole', 'Referentiecontrole']);
    expect(await namen('totaalgewicht')).toEqual(['Bereikcontrole', 'Consistentiecontrole', 'Referentiecontrole']);
    // Text: length and pattern yes, bounds no.
    expect(await namen('diernummer')).toEqual(['Formaatcontrole', 'Lengtecontrole', 'Consistentiecontrole', 'Referentiecontrole']);
    // Yes/no from the register: only the external judgement (stream, DM-055).
    expect(await namen('dier_bestaat_in_register')).toEqual(['Externe beoordeling']);
  });

  it('zonder getoetst attribuut: alle soorten behalve Definitie', async () => {
    expect((await d.soortenControle()).map((s) => s.naam)).toEqual([
      'Formaatcontrole',
      'Lengtecontrole',
      'Bereikcontrole',
      'Consistentiecontrole',
      'Referentiecontrole',
      'Externe beoordeling',
    ]);
  });

  it('een opgeslagen soort die niet bij het datatype past, geeft een waarschuwing bij Soort controle', async () => {
    const r = await d.maakEis(eis('aantal_dieren', 'Lengtecontrole', { maxLength: '3' }));
    const ms = bijSoort((await d.leesEis(r.id)).meldingen);
    expect(ms.map((m) => [m.oordeel, m.blokkeertExport])).toEqual([['Waarschuwing', false]]);
    expect(ms[0]?.tekstBijVeld).toBe(
      'Lengtecontrole past niet bij Aantal dieren: dat is een geheel getal, en Lengtecontrole past alleen bij een tekst of webadres. Kies een andere soort controle.',
    );
    // Also without parameters: the kind is in the working file.
    const leeg = await d.maakEis(eis('diernummer', 'Bereikcontrole'));
    expect(bijSoort((await d.leesEis(leeg.id)).meldingen).map((m) => m.tekstBijVeld)).toEqual([
      'Bereikcontrole past niet bij Diernummer: dat is een tekst, en Bereikcontrole past alleen bij een getal, hoeveelheid, bedrag of datum. Kies een andere soort controle.',
    ]);
  });

  it('een soort van een andere stroom geeft een waarschuwing, al tijdens het invullen', async () => {
    const v = await d.bekijkEis(eis('aantal_dieren', 'ExterneBeoordeling', { hasValue: '3' }));
    expect(bijSoort(v.meldingen).map((m) => m.tekstBijVeld)).toEqual([
      'Externe beoordeling past niet bij Aantal dieren: Aantal dieren komt binnen via de stroom ‘Diertransportmelding’ (een bericht van de leverancier), en Externe beoordeling gaat over een opvraging bij een andere partij of het oordeel van een deskundige. Kies een andere soort controle.',
    ]);
  });

  it('de melding noemt de stroom van een opgevraagd attribuut en wat de soort nodig heeft (DM-085)', async () => {
    const bericht = await d.bekijkEis(eis('dier_bestaat_in_register', 'Consistentiecontrole'));
    expect(bijSoort(bericht.meldingen).map((m) => m.tekstBijVeld)).toEqual([
      'Consistentiecontrole past niet bij Dier bestaat in register: Dier bestaat in register komt binnen via de stroom ‘Opvraging I&R-register’ (een opvraging bij een andere partij), en Consistentiecontrole gaat over een bericht van de leverancier. Kies een andere soort controle.',
    ]);
    const referentie = await d.bekijkEis(eis('dier_bestaat_in_register', 'Referentiecontrole'));
    expect(bijSoort(referentie.meldingen).map((m) => m.tekstBijVeld)).toEqual([
      'Referentiecontrole past niet bij Dier bestaat in register: Dier bestaat in register komt binnen via de stroom ‘Opvraging I&R-register’ (een opvraging bij een andere partij), en Referentiecontrole toetst een waarde uit een bericht van de leverancier. Kies een attribuut uit het bericht, of een andere soort controle.',
    ]);
  });

  it('de melding verdwijnt met een passende soort', async () => {
    const r = await d.maakEis(eis('aantal_dieren', 'Lengtecontrole', { maxLength: '3' }));
    const w = await d.wijzigEis(r.id, eis('aantal_dieren', 'Bereikcontrole', { maxInclusive: '500' }));
    expect(w.opgelost.some((k) => k.startsWith('soort-past-niet'))).toBe(true);
    expect(bijSoort((await d.leesEis(r.id)).meldingen)).toEqual([]);
  });

  it('het voorbeeld zelf krijgt geen melding over een soort die niet past', async () => {
    expect((await d.controleer()).meldingen.filter((m) => m.sleutel.startsWith('soort-past-niet'))).toEqual([]);
  });
});
