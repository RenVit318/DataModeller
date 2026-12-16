import { describe, expect, it } from 'vitest';
import { iriNaarPad, laad, padNaarIri } from './laden';

describe('iriNaarPad', () => {
  it('is het omgekeerde van padNaarIri', () => {
    expect(iriNaarPad(padNaarIri('a/b/c.ttl'))).toBe('a/b/c.ttl');
  });
  it('normaliseert .. en .', () => {
    expect(iriNaarPad('file:///a/tests/../b/./c.ttl')).toBe('a/b/c.ttl');
  });
  it('weigert een andere bron', () => {
    expect(() => iriNaarPad('https://example.org/x.ttl')).toThrow(/Onbekende bron/);
  });
});

describe('laad', () => {
  const bestanden = {
    'p/a.ttl': '@prefix owl: <http://www.w3.org/2002/07/owl#> . <a> owl:imports <b.ttl> ; <p> 1 .',
    'p/b.ttl': '@prefix owl: <http://www.w3.org/2002/07/owl#> . <b> owl:imports <a.ttl> ; <p> 2 .',
  };

  it('volgt owl:imports, ook in een kring', () => {
    const store = laad(bestanden, 'p/a.ttl');
    expect(store.size).toBe(4);
    expect(store.getSubjects(null, null, null).map((s) => s.value).sort()).toEqual(['file:///p/a', 'file:///p/b']);
  });

  it('meldt een ontbrekend bestand', () => {
    expect(() => laad({ 'x.ttl': '<a> <http://www.w3.org/2002/07/owl#imports> <y.ttl> .' }, 'x.ttl')).toThrow(
      /Bestand ontbreekt: y.ttl/,
    );
  });
});
