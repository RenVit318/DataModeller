// DM-047: parameters of a kind of check (bounds, numbers of characters) that SHACL cannot use
// get a message at their field, while typing and after saving; saving itself always works.
// 1. the app gives the same metashape results as tools/configuratie.py on grenzen.ttl;
// 2. through the services: "abc" as a bound, a lower bound above the upper bound, a date bound.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Parser, Store } from 'n3';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, type EisInvoer, maakDiensten, specificatieVan } from '../../src/lib/diensten';
import { draaiMetashapes, metagraaf } from '../../src/lib/diensten/meldingen';
import { Specificatie } from '../../src/lib/diensten/specificatie';
import { datumLiteral } from '../../src/lib/diensten/wijzigen';
import { resultaatSleutels } from '../../src/lib/kern/manifest';
import { leesMap } from '../bestanden';

const SH = 'http://www.w3.org/ns/shacl#';
const XSD = 'http://www.w3.org/2001/XMLSchema#';
const MF = 'http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#';
const EX = 'https://example.org/diertransport#';
const ex = (l: string) => EX + l;
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';

// --- 1. same results as tools/configuratie.py ----------------------------------------------------

const configuratie = new URL('../../configuratie/tests/', import.meta.url);
const lees = (naam: string) => readFileSync(fileURLToPath(new URL(naam, configuratie)), 'utf8');
const voorbeeld = new URL('../../../voorbeelden/diertransport/', import.meta.url);
const alles = leesMap(fileURLToPath(voorbeeld));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));

describe('metashapes over parameters in de app (DM-047)', () => {
  it('geven op grenzen.ttl dezelfde resultaten als tools/configuratie.py verwacht', async () => {
    // grenzen.ttl imports diertransport.ttl, which imports the package: the package with
    // grenzen.ttl appended to pakket.ttl is the same data graph.
    const s = new Specificatie({ ...pakket, 'pakket.ttl': `${pakket['pakket.ttl'] ?? ''}\n${lees('grenzen.ttl')}` }, undefined);
    const rapport = await draaiMetashapes(metagraaf(s));
    const wortel = rapport.getSubjects(`${'http://www.w3.org/1999/02/22-rdf-syntax-ns#'}type`, `${SH}ValidationReport`, null)[0];
    expect(wortel).toBeDefined();
    const manifest = new Store(new Parser({ baseIRI: new URL('manifest.ttl', configuratie).href }).parse(lees('manifest.ttl')));
    const r = manifest.getObjects(new URL('manifest.ttl#grenzen', configuratie).href, MF + 'result', null)[0];
    expect(r).toBeDefined();
    const verwacht = resultaatSleutels(manifest, r as never);
    expect(verwacht).toHaveLength(17);
    expect(resultaatSleutels(rapport, wortel as never)).toEqual(verwacht);
  });
});

// --- 2. through the services --------------------------------------------------------------------

/** The example with a date attribute vertrekdatum that comes in with the notification. */
function metDatum(): Bestanden {
  const model = `${pakket['model.ttl']}
ex:vertrekdatum a rdf:Property ;
    skos:prefLabel "Vertrekdatum"@nl ;
    skos:definition "De dag waarop het transport vertrekt."@nl .

ex:def-vertrekdatum a sh:PropertyShape ;
    sh:path ex:vertrekdatum ;
    sh:datatype xsd:date ;
    sh:maxCount 1 ;
    sh:severity sh:Violation .
`;
  const shapes = (pakket['shapes.ttl'] ?? '').replace('sh:property ex:def-aantal_dieren ,', 'sh:property ex:def-aantal_dieren , ex:def-vertrekdatum ,');
  expect(shapes).toContain('ex:def-vertrekdatum');
  return { ...pakket, 'model.ttl': model, 'shapes.ttl': shapes };
}

const bereik = (attribuut: string, parameters: Record<string, string>): EisInvoer => ({
  getoetstAttribuut: ex(attribuut),
  soort: SOORT + 'Bereikcontrole',
  parameters,
  oordeel: 'Blokkade',
  dimensie: 'https://example.org/nora-placeholder#Juistheid',
  naam: 'Proef',
  doel: 'Doel.',
  melding: 'Melding.',
});

let d: Dienstenlaag;
beforeEach(async () => {
  d = maakDiensten();
  await d.openPakket(metDatum(), werkbestand);
});

describe('foute grenzen via de diensten (DM-047)', () => {
  it('meldt "abc" als ondergrens bij het veld tijdens het typen, en slaat het toch op', async () => {
    const invoer = bereik('aantal_dieren', { minInclusive: 'abc', maxInclusive: '500' });
    const v = await d.bekijkEis(invoer);
    const bijVeld = v.meldingen.filter((m) => m.plek.veld === 'parameters.minInclusive');
    expect(bijVeld.map((m) => m.tekstBijVeld)).toEqual([expect.stringMatching(/^Deze grens is geen getal en geen datum/)]);
    expect(bijVeld[0]?.oordeel).toBe('Waarschuwing');
    expect(v.meldingen.filter((m) => m.plek.veld === 'parameters.maxInclusive')).toEqual([]);

    const opgeslagen = await d.maakEis(invoer);
    const eis = await d.leesEis(opgeslagen.id);
    expect(eis.invoer.parameters.minInclusive).toBe('abc');
    // After saving: the same message (same key) at the same field, once.
    const na = opgeslagen.meldingen.filter((m) => m.plek.id === opgeslagen.id && m.plek.veld === 'parameters.minInclusive');
    expect(na).toHaveLength(1);
    const alle = (await d.controleer()).meldingen.filter((m) => m.plek.veld === 'parameters.minInclusive');
    expect(alle).toHaveLength(1);
  });

  it('geeft geen melding bij goede grenzen, ook met een decimale komma', async () => {
    const v = await d.bekijkEis(bereik('totaalgewicht', { minExclusive: '0', maxInclusive: '1000,5' }));
    expect(v.meldingen.filter((m) => m.plek.veld?.startsWith('parameters.'))).toEqual([]);
  });

  it('meldt een ondergrens boven de bovengrens bij de ondergrens', async () => {
    const v = await d.bekijkEis(bereik('aantal_dieren', { minInclusive: '500', maxInclusive: '1' }));
    const velden = v.meldingen.filter((m) => m.plek.veld?.startsWith('parameters.')).map((m) => `${m.plek.veld}: ${m.tekstBijVeld}`);
    expect(velden).toEqual([expect.stringMatching(/^parameters\.minInclusive: De ondergrens ligt niet onder de bovengrens/)]);
  });

  it('slaat een datum als grens op als xsd:date, ook als 16-12-2026 getypt, zonder melding', async () => {
    const invoer = bereik('vertrekdatum', { minInclusive: '1-1-2026', maxInclusive: '2026-12-31' });
    const v = await d.bekijkEis(invoer);
    expect(v.meldingen.filter((m) => m.plek.veld?.startsWith('parameters.'))).toEqual([]);
    const { id } = await d.maakEis(invoer);
    const s = specificatieVan(d) as Specificatie;
    const grens = (p: string) => s.spec.getObjects(id, SH + p, null)[0];
    expect(grens('minInclusive')?.value).toBe('2026-01-01');
    expect((grens('minInclusive') as { datatype?: { value: string } }).datatype?.value).toBe(XSD + 'date');
    expect(grens('maxInclusive')?.value).toBe('2026-12-31');
  });

  it('meldt een getal als grens bij een datum, en een datum als grens bij een getal', async () => {
    const bijDatum = await d.bekijkEis(bereik('vertrekdatum', { maxInclusive: '5' }));
    expect(bijDatum.meldingen.filter((m) => m.plek.veld === 'parameters.maxInclusive').map((m) => m.tekstBijVeld)).toEqual([
      expect.stringMatching(/^Deze grens past niet bij het datatype van het attribuut/),
    ]);
    const bijGetal = await d.bekijkEis(bereik('aantal_dieren', { maxInclusive: '2026-12-16' }));
    // Not a date for an integer attribute: stays text, so "no number and no date".
    expect(bijGetal.meldingen.filter((m) => m.plek.veld === 'parameters.maxInclusive').map((m) => m.tekstBijVeld)).toEqual([
      expect.stringMatching(/^Deze grens is geen getal en geen datum/),
    ]);
  });

  it('meldt een aantal tekens dat geen geheel getal is, en minimaal boven maximaal', async () => {
    const lengte = (parameters: Record<string, string>): EisInvoer => ({ ...bereik('diernummer', parameters), soort: SOORT + 'Lengtecontrole' });
    const tekst = await d.bekijkEis(lengte({ minLength: 'vier' }));
    expect(tekst.meldingen.filter((m) => m.plek.veld === 'parameters.minLength').map((m) => m.tekstBijVeld)).toEqual([
      expect.stringMatching(/^Het aantal tekens is geen geheel getal/),
    ]);
    const omgedraaid = await d.bekijkEis(lengte({ minLength: '8', maxLength: '4' }));
    expect(omgedraaid.meldingen.filter((m) => m.plek.veld?.startsWith('parameters.')).map((m) => m.plek.veld)).toEqual(['parameters.minLength']);
  });
});

describe('datumLiteral (DM-047)', () => {
  it('leest een datum zoals getypt, of niets', () => {
    expect(datumLiteral('16-12-2026', XSD + 'date')?.value).toBe('2026-12-16');
    expect(datumLiteral('2026-12-16', XSD + 'date')?.value).toBe('2026-12-16');
    expect(datumLiteral('16-12-2026 08:30', XSD + 'dateTime')?.value).toBe('2026-12-16T08:30:00');
    expect(datumLiteral('2026-12-16T08:30:15Z', XSD + 'dateTime')?.value).toBe('2026-12-16T08:30:15Z');
    expect(datumLiteral('abc', XSD + 'date')).toBeNull();
    expect(datumLiteral('5', XSD + 'date')).toBeNull();
    expect(datumLiteral('16-12-2026', XSD + 'integer')).toBeNull();
  });
});
