// DM-077 (rest of DM-047): required and allowed values (sh:hasValue, sh:in) of an Externe
// beoordeling that can never equal a value of the tested attribute, and bounds on an
// attribute without sh:datatype (a reference, a value list), get a message at their field.
// 1. the app gives the same metashape results as tools/configuratie.py on waarden.ttl;
// 2. through the services: values are written in the datatype of the attribute.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Parser, Store } from 'n3';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, type EisInvoer, maakDiensten, specificatieVan } from '../../src/lib/diensten';
import { draaiMetashapes, metagraaf } from '../../src/lib/diensten/meldingen';
import { Specificatie } from '../../src/lib/diensten/specificatie';
import { resultaatSleutels } from '../../src/lib/kern/manifest';
import { leesMap } from '../bestanden';

const SH = 'http://www.w3.org/ns/shacl#';
const XSD = 'http://www.w3.org/2001/XMLSchema#';
const MF = 'http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#';
const ex = (l: string) => `https://example.org/diertransport#${l}`;
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';

const configuratie = new URL('../../configuratie/tests/', import.meta.url);
const lees = (naam: string) => readFileSync(fileURLToPath(new URL(naam, configuratie)), 'utf8');
const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));

describe('metashapes over vereiste en toegestane waarden in de app (DM-077)', () => {
  it('geven op waarden.ttl dezelfde resultaten als tools/configuratie.py verwacht', async () => {
    const s = new Specificatie({ ...pakket, 'pakket.ttl': `${pakket['pakket.ttl'] ?? ''}\n${lees('waarden.ttl')}` }, undefined);
    const rapport = await draaiMetashapes(metagraaf(s));
    const wortel = rapport.getSubjects('http://www.w3.org/1999/02/22-rdf-syntax-ns#type', `${SH}ValidationReport`, null)[0];
    expect(wortel).toBeDefined();
    const manifest = new Store(new Parser({ baseIRI: new URL('manifest.ttl', configuratie).href }).parse(lees('manifest.ttl')));
    const r = manifest.getObjects(new URL('manifest.ttl#waarden', configuratie).href, MF + 'result', null)[0];
    expect(r).toBeDefined();
    const verwacht = resultaatSleutels(manifest, r as never);
    expect(verwacht).toHaveLength(7);
    expect(resultaatSleutels(rapport, wortel as never)).toEqual(verwacht);
  });
});

const extern = (parameters: Record<string, string>): EisInvoer => ({
  getoetstAttribuut: ex('dier_bestaat_in_register'),
  soort: SOORT + 'ExterneBeoordeling',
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
  await d.openPakket(pakket, werkbestand);
});
const bij = (ms: { plek: { veld?: string }; tekstBijVeld: string }[], veld: string) => ms.filter((m) => m.plek.veld === veld).map((m) => m.tekstBijVeld);

describe('vereiste waarden via de diensten (DM-077)', () => {
  it('schrijft ja bij een ja/nee-attribuut als true, zonder melding', async () => {
    const invoer = extern({ hasValue: 'ja' });
    expect(bij((await d.bekijkEis(invoer)).meldingen, 'parameters.hasValue')).toEqual([]);
    const { id } = await d.maakEis(invoer);
    const waarde = (specificatieVan(d) as Specificatie).spec.getObjects(id, SH + 'hasValue', null)[0] as { value: string; datatype: { value: string } };
    expect([waarde.value, waarde.datatype.value]).toEqual(['true', XSD + 'boolean']);
  });

  it('meldt een waarde die nooit gelijk kan zijn bij het veld, tijdens het typen en na opslaan', async () => {
    const invoer = extern({ hasValue: 'misschien' });
    expect(bij((await d.bekijkEis(invoer)).meldingen, 'parameters.hasValue')).toEqual([expect.stringMatching(/^Deze waarde past niet bij het attribuut/)]);
    const { id } = await d.maakEis(invoer);
    expect(bij((await d.leesEis(id)).meldingen, 'parameters.hasValue')).toHaveLength(1);
  });

  it('meldt een lid van de toegestane waarden dat niet past, bij Toegestane waarden', async () => {
    const v = await d.bekijkEis(extern({ in: 'ja; 12' }));
    expect(bij(v.meldingen, 'parameters.in')).toEqual([expect.stringMatching(/^Deze waarde past niet bij het attribuut/)]);
  });

  it('meldt een grens bij een verwijzing (een attribuut zonder datatype)', async () => {
    const v = await d.bekijkEis({ ...extern({}), getoetstAttribuut: ex('dier'), soort: SOORT + 'Bereikcontrole', parameters: { minInclusive: '1' } });
    expect(bij(v.meldingen, 'parameters.minInclusive')).toEqual([expect.stringMatching(/^Deze grens past niet bij het datatype van het attribuut/)]);
  });

  it('het voorbeeld zelf krijgt geen van deze meldingen', async () => {
    expect((await d.controleer()).meldingen.filter((m) => /eis-waarde-datatype|eis-grens-datatype/.test(m.sleutel))).toEqual([]);
  });
});
