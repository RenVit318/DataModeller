// ADR 0012 (DM-061): the services layer writes the cast to the datatype of the computed
// attribute around the formula, declares the prefix xsd (ADR 0011), and asks for rounding
// when an integer attribute gets a formula that can give decimals (Vocabulaire 4.3).
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, maakDiensten, specificatieVan } from '../../src/lib/diensten';
import { leesMap } from '../bestanden';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const EX = 'https://example.org/diertransport#';
const ex = (l: string) => EX + l;
const SH = 'http://www.w3.org/ns/shacl#';
const XSD = 'http://www.w3.org/2001/XMLSchema#';
const AFRONDEN = 'Rond de uitkomst af met round, floor of ceil';

let d: Dienstenlaag;
const open = async (bestanden: Bestanden = pakket) => {
  d = maakDiensten();
  await d.openPakket(bestanden, werkbestand);
};
beforeEach(() => open());

const construct = (id: string): string => specificatieVan(d)?.spec.getObjects(id, SH + 'construct', null)[0]?.value ?? '';
const xsdPrefixen = (): string[] => {
  const s = specificatieVan(d);
  if (!s) return [];
  return s.spec
    .getObjects(ex('prefixen'), SH + 'declare', null)
    .filter((x) => s.spec.getObjects(x, SH + 'namespace', null)[0]?.value === XSD)
    .map((x) => s.spec.getObjects(x, SH + 'prefix', null)[0]?.value ?? '');
};

describe('cast in een afleidingsregel (ADR 0012)', () => {
  it('analyseerFormule meldt bij een geheel attribuut dat de uitkomst afgerond moet worden, over de hele formule', async () => {
    const fout = await d.analyseerFormule('totaalgewicht / 100', 'formule', { attribuut: ex('aantal_dieren') });
    expect(fout.geldig).toBe(false);
    expect(fout.fouten).toHaveLength(1);
    expect(fout.fouten[0]).toMatchObject({ begin: 0, eind: 'totaalgewicht / 100'.length, oordeel: 'Blokkade' });
    expect(fout.fouten[0]?.tekst).toContain(AFRONDEN);
    expect((await d.analyseerFormule('round(totaalgewicht / 100)', 'formule', { attribuut: ex('aantal_dieren') })).geldig).toBe(true);
    // A decimal attribute takes the division.
    expect((await d.analyseerFormule('totaalgewicht / 100', 'formule', { attribuut: ex('gemiddeld_gewicht_per_dier') })).geldig).toBe(true);
  });

  it('een nieuwe regel op een geheel attribuut krijgt xsd:integer om de afgeronde formule', async () => {
    const uit = await d.maakAfleidingsregel({ berekendAttribuut: ex('aantal_dieren'), formule: 'round(totaalgewicht / 100)', naam: 'Aantal geschat' });
    expect(construct(uit.id)).toContain('BIND (xsd:integer(ROUND(?totaalgewicht / 100)) AS ?aantal_dieren)');
    expect(uit.meldingen.filter((m) => m.plek.id === uit.id && m.plek.veld === 'formule')).toEqual([]);
  });

  it('zonder afronden houdt de regel zijn attribuut, met de melding als Blokkade', async () => {
    const uit = await d.maakAfleidingsregel({ berekendAttribuut: ex('aantal_dieren'), formule: 'totaalgewicht / 100', naam: 'Aantal geschat' });
    const melding = uit.meldingen.find((m) => m.plek.id === uit.id && m.tekst.includes(AFRONDEN));
    expect(melding).toMatchObject({ oordeel: 'Blokkade', blokkeertExport: true });
    expect((await d.leesAfleidingsregel(uit.id)).invoer.berekendAttribuut).toBe(ex('aantal_dieren'));
  });

  it('declareert xsd in de sh:prefixes van de regel als dat ontbreekt, en maar één keer', async () => {
    const zonderXsd = (pakket['shapes.ttl'] ?? '').replace(/ , \[\n {4}sh:prefix "xsd" ;\n {4}sh:namespace "http:\/\/www\.w3\.org\/2001\/XMLSchema#"\^\^xsd:anyURI \]/, '');
    expect(zonderXsd).not.toContain('sh:prefix "xsd"');
    await open({ ...pakket, 'shapes.ttl': zonderXsd });
    expect(xsdPrefixen()).toEqual([]);
    await d.wijzigAfleidingsregel(ex('afl-gemiddeld-gewicht'), {
      berekendAttribuut: ex('gemiddeld_gewicht_per_dier'),
      formule: 'totaalgewicht / aantal_dieren',
      naam: 'Gemiddeld gewicht per dier',
    });
    expect(xsdPrefixen()).toEqual(['xsd']);
    expect(construct(ex('afl-gemiddeld-gewicht'))).toContain('BIND (xsd:decimal(?totaalgewicht / ?aantal_dieren) AS ?gemiddeld_gewicht_per_dier)');
    await d.maakAfleidingsregel({ berekendAttribuut: ex('aantal_dieren'), formule: 'round(totaalgewicht / 100)', naam: 'Aantal geschat' });
    expect(xsdPrefixen()).toEqual(['xsd']);
  });
});
