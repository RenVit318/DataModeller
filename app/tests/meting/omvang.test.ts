// DM-017: the files written by `schrijfOmvang` are the files the app itself keeps after
// entering the same design through the service functions (checked on a small size), so the
// N4 measurement opens a specification the app could have made.
import { Parser } from 'n3';
import { isomorphic } from 'rdf-isomorphic';
import { describe, expect, it } from 'vitest';
import { geheugenOpslag, maakDiensten, type Opslag } from '../../src/lib/diensten';
import { aantallen, bouwOmvang, N4, ontwerp, schrijfOmvang, zeker } from './omvang';

const quads = (pad: string, tekst: string) => new Parser({ baseIRI: `file:///pakket/${pad}` }).parse(tekst);

describe('synthetische specificatie voor N4', () => {
  it('heeft de omvang uit PSA N4', () => {
    expect(aantallen(ontwerp(N4))).toEqual({ attributen: 200, eisen: 500, regels: 20, testgegevens: 504, testgevallen: 1020 });
  });

  it('de geschreven bestanden zijn gelijk aan wat de app bewaart na invoer via de diensten', async () => {
    const o = ontwerp({ gegevensverzamelingen: 2, getallen: 3, teksten: 1, berekend: 1, consistentie: 2 });
    let laatste: Parameters<Opslag['bewaar']>[0] | undefined;
    const g = geheugenOpslag();
    await bouwOmvang(o, maakDiensten({ opslag: { ...g, bewaar: async (r) => ((laatste = r), g.bewaar(r)) } }));
    const app = zeker(laatste);
    const zelf = schrijfOmvang(o);
    expect(Object.keys(zelf.pakket).sort()).toEqual(Object.keys(app.pakket).sort());
    for (const [pad, tekst] of Object.entries(zelf.pakket)) {
      expect(isomorphic(quads(pad, tekst), quads(pad, zeker(app.pakket[pad]))), pad).toBe(true);
    }
    expect(isomorphic(quads('app/werkbestand.ttl', zelf.werkbestand), quads('app/werkbestand.ttl', zeker(app.werkbestand)))).toBe(true);
  }, 180_000);
});
