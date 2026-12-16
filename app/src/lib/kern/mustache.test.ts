import { describe, expect, it } from 'vitest';
import { metPlaats, vulSjabloon } from './mustache';

describe('vulSjabloon (Mustache-deelverzameling, ADR 0004)', () => {
  it('vult waarden in zonder escaping', () => {
    expect(vulSjabloon('{{a}} & {{ b }}', { a: '<x>', b: 1 })).toBe('<x> & 1');
  });

  it('herhaalt een sectie per element en zoekt namen ook in de omgeving', () => {
    expect(vulSjabloon('{{#l}}{{n}}{{z}};{{/l}}', { z: '!', l: [{ n: 'a' }, { n: 'b' }] })).toBe('a!;b!;');
  });

  it('toont een sectie bij ja of niet-lege tekst één keer, de omgekeerde bij nee, leeg of een lege lijst', () => {
    const s = '{{#x}}[{{x}}]{{/x}}{{^x}}geen{{/x}}';
    expect(vulSjabloon(s, { x: 'tekst' })).toBe('[tekst]');
    expect(vulSjabloon(s, { x: '' })).toBe('geen');
    expect(vulSjabloon(s, { x: [] })).toBe('geen');
    expect(vulSjabloon('{{#j}}ja{{/j}}{{^j}}nee{{/j}}', { j: false })).toBe('nee');
    expect(vulSjabloon('{{#j}}ja{{/j}}{{^j}}nee{{/j}}', { j: true })).toBe('ja');
  });

  it('laat een sectietag alleen op een regel met die regel verdwijnen', () => {
    expect(vulSjabloon('a\n  {{#l}}\nx\n  {{/l}}\nb', { l: [{}, {}] })).toBe('a\nx\nx\nb');
  });

  it('geeft een fout bij een onbekende naam of een niet gesloten sectie', () => {
    expect(() => vulSjabloon('{{onbekend}}', {})).toThrow(/onbekende sjabloonwaarde/);
    expect(() => vulSjabloon('{{#a}}x', { a: true })).toThrow(/niet gesloten/);
    expect(() => vulSjabloon('x{{/a}}', { a: true })).toThrow(/losse sluittag/);
  });

  it('geneste secties met dezelfde naam', () => {
    expect(vulSjabloon('{{#a}}<{{#a}}i{{/a}}>{{/a}}', { a: true })).toBe('<i>');
  });
});

describe('metPlaats', () => {
  it('geeft eerste, laatste, voorlaatste en tussen', () => {
    const l = metPlaats([{ n: 'a' }, { n: 'b' }, { n: 'c' }]);
    expect(l.map((x) => [x.eerste, x.tussen, x.voorlaatste, x.laatste])).toEqual([
      [true, true, false, false],
      [false, false, true, false],
      [false, false, false, true],
    ]);
  });
});
