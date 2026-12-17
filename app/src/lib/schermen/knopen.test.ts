import { describe, expect, it } from 'vitest';
import type { TestFormulier } from '../diensten';
import { beginWaarden, knoopNaam, vrijeSleutel } from './knopen';

describe('knoopnamen (DM-053)', () => {
  it('geeft elke gegevensverzameling een eigen begin en telt per verzameling door', () => {
    expect(vrijeSleutel([], 'gv:transport', 'Diertransport')).toBe('d1');
    const bezet = [
      { sleutel: 'd1', gegevensverzameling: 'gv:transport' },
      { sleutel: 'd2', gegevensverzameling: 'gv:transport' },
    ];
    expect(vrijeSleutel(bezet, 'gv:dier', 'Dier')).toBe('di1');
    expect(vrijeSleutel([...bezet, { sleutel: 'di1', gegevensverzameling: 'gv:dier' }], 'gv:dier', 'Dier')).toBe('di2');
    expect(vrijeSleutel(bezet, 'gv:transport', 'Diertransport')).toBe('d3');
  });
  it('houdt het begin aan dat een verzameling al heeft, zoals t in het voorbeeld', () => {
    const bezet = [
      { sleutel: 't1', gegevensverzameling: 'gv:transport' },
      { sleutel: 'd1', gegevensverzameling: 'gv:dier' },
    ];
    expect(vrijeSleutel(bezet, 'gv:transport', 'Diertransport')).toBe('t2');
    expect(vrijeSleutel(bezet, 'gv:dier', 'Dier')).toBe('d2');
  });
  it('maakt een naam zonder letters toch uniek', () => {
    expect(vrijeSleutel([{ sleutel: 'k1', gegevensverzameling: 'a' }], 'b', '123')).toBe('kx1');
  });
  it('toont de naam in gewone taal', () => {
    expect(knoopNaam('Diertransport', 't3')).toBe('Diertransport 3');
    expect(knoopNaam('Dier', 'di12')).toBe('Dier 12');
    expect(knoopNaam('Dier', 'bijzonder')).toBe('Dier bijzonder');
  });
  it('zet verplichte ja/nee-velden van de leverancier op Ja, niet op leeg', () => {
    const veld = (id: string, soort: string, verplicht: boolean, wordtBerekend = false, alsofOpgevraagdBij: unknown = null) => ({ attribuut: { id, naam: id }, soort, verplicht, wordtBerekend, alsofOpgevraagdBij });
    const formulier = {
      perGegevensverzameling: [
        { gegevensverzameling: { id: 'gv:dier', naam: 'Dier' }, velden: [veld('bestaat', 'janee', true), veld('los', 'janee', false), veld('nummer', 'tekst', true), veld('afgeleid', 'janee', true, true), veld('register', 'janee', true, false, { id: 'stroom', naam: 'I&R-register' })] },
      ],
    } as unknown as TestFormulier;
    expect(beginWaarden(formulier, 'gv:dier')).toEqual([{ attribuut: 'bestaat', waarden: [{ soort: 'janee', waarde: true }] }]);
  });
});
