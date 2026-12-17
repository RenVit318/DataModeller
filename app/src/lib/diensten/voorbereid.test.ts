import { describe, expect, it } from 'vitest';
import { leesCatalogus } from './catalogus';
import { keuzelijsten } from './keuzelijsten';
import { leesVoorbereideEisen, voorbereideEisen } from './voorbereid';

const eisen = voorbereideEisen();
const catalogus = leesCatalogus();
const groepen = keuzelijsten().dimensies;
const kwaliteitsattributen = new Set(groepen.flatMap((g) => g.kwaliteitsattributen.map((k) => k.id)));

describe('voorbereide eisen (DM-065)', () => {
  it('heeft unieke codes en elke eis een zin, naam en doel', () => {
    expect(new Set(eisen.map((e) => e.code)).size).toBe(eisen.length);
    for (const e of eisen) {
      expect(e.zin, e.code).not.toBe('');
      expect(e.naam, e.code).not.toBe('');
      expect(e.doel, e.code).not.toBe('');
    }
  });

  it('hoort elke eis bij een NORA-kwaliteitsattribuut uit de keuzelijsten', () => {
    for (const e of eisen) expect(kwaliteitsattributen.has(e.kwaliteitsattribuut), `${e.code} ${e.kwaliteitsattribuut}`).toBe(true);
  });

  it('heeft voor elk van de negen dimensies ten minste één eis die nu kan', () => {
    expect(groepen).toHaveLength(9);
    for (const g of groepen) {
      const ids = new Set(g.kwaliteitsattributen.map((k) => k.id));
      expect(
        eisen.some((e) => ids.has(e.kwaliteitsattribuut) && e.uitvoering !== 'nog-niet'),
        g.hoofddimensie.naam,
      ).toBe(true);
    }
  });

  it('gebruikt alleen soorten uit de catalogus, met hun eigen velden', () => {
    for (const e of eisen.filter((x) => x.soort)) {
      const soort = catalogus.find((s) => s.id === e.soort);
      expect(soort, e.code).toBeDefined();
      const sleutels = soort?.parameters.map((p) => p.sleutel) ?? [];
      for (const k of Object.keys(e.parameters)) expect(sleutels, `${e.code} ${k}`).toContain(k);
    }
  });

  it('legt uit wat ontbreekt bij een eis die nog niet kan, en geeft dan geen oordeel op een afspraak', () => {
    for (const e of eisen.filter((x) => x.uitvoering === 'nog-niet')) expect(e.ontbreekt, e.code).not.toBe('');
    for (const e of eisen.filter((x) => x.niveau === 'afspraak')) expect(e.uitvoering, e.code).toBe('nog-niet');
    for (const e of eisen.filter((x) => x.uitvoering === 'eis')) expect(e.oordeel, e.code).not.toBeNull();
  });

  it('leest een vooraf ingevuld patroon en het niveau', () => {
    const pr3 = eisen.find((e) => e.code === 'PR-3');
    expect(pr3).toMatchObject({ niveau: 'attribuut', uitvoering: 'eis', oordeel: 'Waarschuwing', parameters: { pattern: '^-?[0-9]+(\\.[0-9]{1,2})?$' } });
  });

  it('weigert een eis zonder bekend niveau', () => {
    const tekst = `@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
      <urn:x> skos:inScheme <https://w3id.org/datamodeller/voorbereide-eis#> ; skos:prefLabel "x"@nl .`;
    expect(() => leesVoorbereideEisen(tekst)).toThrow(/niveau/);
  });
});
