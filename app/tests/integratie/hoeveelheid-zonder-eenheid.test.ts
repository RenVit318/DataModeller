// DM-067: a Hoeveelheid without a unit is not silently turned into a Decimaal getal. It stays a
// Hoeveelheid and gets a warning at the field Eenheid (PSA 4.1), in the form and after saving.
import { beforeEach, describe, expect, it } from 'vitest';
import { type AttribuutInvoer, type Dienstenlaag, maakDiensten } from '../../src/lib/diensten';

const KG = 'http://qudt.org/vocab/unit/KiloGM';
const MASSA = 'http://qudt.org/vocab/quantitykind/Mass';
const EUR = 'http://qudt.org/vocab/unit/Euro';

let d: Dienstenlaag;
let gv: string;
const invoer = (x: Partial<AttribuutInvoer>): AttribuutInvoer => ({
  naam: 'Melkproductie',
  definitie: '',
  gegevensverzameling: gv,
  datatype: 'hoeveelheid',
  verplicht: true,
  meerdereWaarden: false,
  oordeelBijFout: 'Blokkade',
  ...x,
});
const bijEenheid = (ms: { plek: { veld?: string }; oordeel: string; blokkeertExport: boolean }[]) =>
  ms.filter((m) => m.plek.veld === 'eenheid').map((m) => [m.oordeel, m.blokkeertExport]);

beforeEach(async () => {
  d = maakDiensten();
  await d.nieuweSpecificatie({ naam: 'Proef', namespace: 'https://example.org/proef#' });
  gv = (await d.maakGegevensverzameling({ naam: 'Bedrijf', definitie: '' })).id;
});

describe('Hoeveelheid zonder eenheid (DM-067)', () => {
  it('blijft Hoeveelheid na opslaan en meldt het bij Eenheid, zonder de export tegen te houden', async () => {
    const r = await d.maakAttribuut(invoer({}));
    const a = await d.leesAttribuut(r.id);
    expect(a.invoer.datatype).toBe('hoeveelheid');
    expect(bijEenheid(a.meldingen)).toEqual([['Waarschuwing', false]]);
    expect(bijEenheid(r.meldingen)).toEqual([['Waarschuwing', false]]);
  });

  it('meldt het al tijdens het invullen (bekijkAttribuut)', async () => {
    const v = await d.bekijkAttribuut(invoer({}));
    expect(bijEenheid(v.meldingen)).toEqual([['Waarschuwing', false]]);
    expect(bijEenheid((await d.bekijkAttribuut(invoer({ grootheid: MASSA, eenheid: KG }))).meldingen)).toEqual([]);
  });

  it('meldt het ook met een grootheid maar zonder eenheid', async () => {
    const r = await d.maakAttribuut(invoer({ grootheid: MASSA }));
    const a = await d.leesAttribuut(r.id);
    expect(a.invoer.datatype).toBe('hoeveelheid');
    expect(bijEenheid(a.meldingen)).toEqual([['Waarschuwing', false]]);
  });

  it('de melding verdwijnt als de eenheid gekozen is', async () => {
    const r = await d.maakAttribuut(invoer({}));
    const w = await d.wijzigAttribuut(r.id, invoer({ grootheid: MASSA, eenheid: KG }));
    expect(w.opgelost.some((k) => k.includes('hoeveelheid-zonder-eenheid'))).toBe(true);
    const a = await d.leesAttribuut(r.id);
    expect(a.invoer).toMatchObject({ datatype: 'hoeveelheid', eenheid: KG });
    expect(bijEenheid(a.meldingen)).toEqual([]);
  });

  it('een Decimaal getal blijft een Decimaal getal, zonder melding', async () => {
    const r = await d.maakAttribuut(invoer({ datatype: 'decimaal' }));
    const a = await d.leesAttribuut(r.id);
    expect(a.invoer.datatype).toBe('decimaal');
    expect(bijEenheid(a.meldingen)).toEqual([]);
    // From Hoeveelheid back to Decimaal getal: the datatype follows the form.
    const h = await d.maakAttribuut(invoer({ naam: 'Andere' }));
    await d.wijzigAttribuut(h.id, invoer({ naam: 'Andere', datatype: 'decimaal' }));
    expect((await d.leesAttribuut(h.id)).invoer.datatype).toBe('decimaal');
  });

  it('blijft Hoeveelheid na het wijzigen van de variabelenaam', async () => {
    const r = await d.maakAttribuut(invoer({}));
    const n = await d.wijzigVariabelenaam(r.id, 'melk');
    expect((await d.leesAttribuut(n.id)).invoer.datatype).toBe('hoeveelheid');
  });

  it('een bedrag zonder valuta krijgt een melding bij Valuta (veld eenheid)', async () => {
    const r = await d.maakAttribuut(invoer({ naam: 'Prijs', datatype: 'bedrag' }));
    const a = await d.leesAttribuut(r.id);
    expect(a.invoer.datatype).toBe('bedrag');
    expect(bijEenheid(a.meldingen)).toEqual([['Waarschuwing', false]]);
    await d.wijzigAttribuut(r.id, invoer({ naam: 'Prijs', datatype: 'bedrag', eenheid: EUR }));
    expect(bijEenheid((await d.leesAttribuut(r.id)).meldingen)).toEqual([]);
  });
});
