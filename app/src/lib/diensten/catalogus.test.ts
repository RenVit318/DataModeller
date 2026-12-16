import { describe, expect, it } from 'vitest';
import { alsSoortControle, herkenSoort, leesCatalogus } from './catalogus';

const SH = 'http://www.w3.org/ns/shacl#';
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';
const catalogus = leesCatalogus();
const soort = (l: string) => catalogus.find((s) => s.id === SOORT + l);

describe('leesCatalogus', () => {
  it('leest de zeven PoC-soorten in de volgorde van de catalogus', () => {
    expect(catalogus.map((s) => s.naam)).toEqual([
      'Definitie',
      'Formaatcontrole',
      'Lengtecontrole',
      'Bereikcontrole',
      'Consistentiecontrole',
      'Referentiecontrole',
      'Externe beoordeling',
    ]);
  });

  it('leest parameters in sh:order, met soort veld en verplicht', () => {
    expect(soort('Bereikcontrole')?.parameters.map((p) => [p.sleutel, p.soort, p.verplicht])).toEqual([
      ['minInclusive', 'getal', false],
      ['maxInclusive', 'getal', false],
      ['minExclusive', 'getal', false],
      ['maxExclusive', 'getal', false],
    ]);
    expect(soort('Formaatcontrole')?.parameters.map((p) => [p.sleutel, p.soort, p.verplicht])).toEqual([
      ['pattern', 'patroon', true],
      ['flags', 'tekst', false],
    ]);
    expect(soort('Consistentiecontrole')?.parameters[0]).toMatchObject({ sleutel: 'voorwaarde', soort: 'voorwaarde', verplicht: true });
    expect(soort('Referentiecontrole')?.parameters[0]).toMatchObject({ sleutel: 'opgevraagd', soort: 'attribuut' });
  });

  it('geeft minstensEenVan als alle parameters optioneel zijn', () => {
    expect(soort('Lengtecontrole')?.minstensEenVan).toEqual(['minLength', 'maxLength']);
    expect(soort('Formaatcontrole')?.minstensEenVan).toBeUndefined();
  });

  it('geeft advies voor de dimensie met reden, en geen advies voor het oordeel (API 6 punt 2)', () => {
    expect(soort('Consistentiecontrole')?.adviesDimensie?.waarde).toBe('http://www.noraonline.nl/wiki/LogischeConsistentie');
    expect(soort('Consistentiecontrole')?.adviesDimensie?.waarom).toMatch(/catalogus/);
    expect(soort('Consistentiecontrole')?.adviesOordeel).toBeNull();
  });

  it('leest stroomtypen', () => {
    expect(soort('Referentiecontrole')?.stroomtypen).toEqual(['Opvraging', 'Deskundigenbeoordeling']);
    expect(soort('Definitie')?.stroomtypen).toEqual([]);
  });

  it('alsSoortControle laat de interne velden weg en blijft kloonbaar', () => {
    const consistentie = soort('Consistentiecontrole');
    if (!consistentie) throw new Error('Consistentiecontrole ontbreekt');
    const s = alsSoortControle(consistentie);
    expect(Object.keys(s.parameters[0] ?? {})).not.toContain('pad');
    expect(Object.keys(s)).not.toContain('constraintComponenten');
    expect(structuredClone(s)).toEqual(s);
  });
});

describe('herkenSoort (ADR 0004)', () => {
  const herken = (kanaal: 'Bericht' | 'Opvraging' | null, sparql: boolean, ...p: string[]) =>
    herkenSoort(catalogus, kanaal, sparql, new Set(p.map((x) => SH + x)))?.naam ?? null;

  it('herkent op stroomtype en sh:sparql', () => {
    expect(herken('Bericht', true)).toBe('Consistentiecontrole');
    expect(herken('Opvraging', true)).toBe('Referentiecontrole');
  });
  it('herkent op een parameter op de eis', () => {
    expect(herken('Bericht', false, 'path', 'minInclusive')).toBe('Bereikcontrole');
    expect(herken('Opvraging', false, 'path', 'minInclusive')).toBe('Externe beoordeling');
    expect(herken('Bericht', false, 'pattern')).toBe('Formaatcontrole');
    expect(herken('Bericht', false, 'maxLength')).toBe('Lengtecontrole');
  });
  it('geeft null als geen soort past, en nooit Definitie', () => {
    expect(herken('Bericht', false, 'datatype', 'minCount')).toBeNull();
    expect(herken('Bericht', false, 'hasValue')).toBeNull();
  });
});
