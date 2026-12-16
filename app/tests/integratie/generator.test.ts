// Integration test for DM-006 (Klaar als): the example Diertransport, entered as a
// specification, gives files isomorphic with voorbeelden/diertransport/, and no dm: in
// the package. "Entered as a specification" here means read into one graph through the
// services (DM-022), so the generator has no record of which file a triple came from;
// in the stripped variant everything the generator derives is removed first.
import { fileURLToPath } from 'node:url';
import { DataFactory, Parser, Store } from 'n3';
import { isomorphic } from 'rdf-isomorphic';
import { describe, expect, it } from 'vitest';
import { Specificatie } from '../../src/lib/diensten/specificatie';
import { draaiManifest, genereer, type Generatie, type GeneratorInvoer, testbestandenVan } from '../../src/lib/kern';
import type { Bestanden } from '../../src/lib/kern';
import { leesMap } from '../bestanden';

const { namedNode, literal, quad } = DataFactory;
const WORTEL = 'file:///pakket/';
const EX = 'https://example.org/diertransport#';
const SH = 'http://www.w3.org/ns/shacl#';
const DCT = 'http://purl.org/dc/terms/';
const DM = 'https://w3id.org/datamodeller#';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const werkbestandTekst = alles['app/werkbestand.ttl'] ?? '';
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const OPTIES = { versie: '2.1.0', datum: '2026-12-16' };

/** The prefixes the example uses, so the generated files read the same (not needed for isomorphism). */
const voorvoegsels: Record<string, string> = {};
for (const tekst of Object.values(alles)) new Parser().parse(tekst, null, (p, ns) => (voorvoegsels[p] = ns.value));

const lees = (tekst: string, pad: string) => new Store(new Parser({ baseIRI: WORTEL + pad }).parse(tekst));

function invoer(spec = new Specificatie(pakket, werkbestandTekst)): GeneratorInvoer {
  return {
    spec: spec.spec,
    manifest: spec.manifest,
    testbestanden: new Map(testbestandenVan(spec.manifest).map((p) => [p, spec.testdata(p)])),
    werkbestand: spec.werkbestand,
  };
}

function gelukt(g: Generatie) {
  if (!g.ok) throw new Error(g.blokkades.map((b) => b.tekst).join('\n'));
  return g;
}

/** Files that are not isomorphic with the example, and files missing or extra. */
function verschillen(uit: Bestanden): string[] {
  const fout: string[] = [];
  for (const pad of new Set([...Object.keys(pakket), ...Object.keys(uit)])) {
    const a = pakket[pad];
    const b = uit[pad];
    if (a === undefined || b === undefined) fout.push(`${pad}: ${a === undefined ? 'extra' : 'ontbreekt'}`);
    else if (!isomorphic(lees(a, pad).getQuads(null, null, null, null), lees(b, pad).getQuads(null, null, null, null)))
      fout.push(`${pad}: niet isomorf`);
  }
  return fout.sort();
}

describe('Klaar als: het voorbeeld, ingevoerd als specificatie, geeft bestanden isomorf met voorbeelden/diertransport/', () => {
  it('geeft per bestand een isomorfe graaf, met hetzelfde aantal triples', () => {
    const g = gelukt(genereer(invoer(), { ...OPTIES, voorvoegsels }));
    expect(Object.keys(g.pakket).sort()).toEqual(Object.keys(pakket).sort());
    expect(verschillen(g.pakket)).toEqual([]);
    expect(g.overig).toEqual([]);
    expect(g.weggelaten).toBe(0);
  });

  it('geeft een werkbestand isomorf met app/werkbestand.ttl', () => {
    const g = gelukt(genereer(invoer(), OPTIES));
    const a = lees(werkbestandTekst, 'app/werkbestand.ttl').getQuads(null, null, null, null);
    const b = lees(g.werkbestand, 'app/werkbestand.ttl').getQuads(null, null, null, null);
    expect(isomorphic(a, b)).toBe(true);
  });

  it('maakt alles wat hij afleidt zelf: SPARQL uit de formules, formule in rdfs:comment, afhankelijkheden, versie, datum, delen', () => {
    const spec = new Specificatie(pakket, werkbestandTekst);
    const s = spec.spec;
    const weg = (p: string, subject: string | null = null) =>
      s.removeQuads(s.getQuads(subject === null ? null : namedNode(subject), namedNode(p), null, null));
    // Consistency check: no sh:sparql node at all, only the condition in the working file.
    const eis = namedNode(EX + 'eis-gewicht-per-dier');
    for (const knoop of s.getObjects(eis, namedNode(SH + 'sparql'), null)) s.removeQuads(s.getQuads(knoop, null, null, null));
    weg(SH + 'sparql', eis.value);
    // Rule: a stale CONSTRUCT from an older formula, and no comment.
    const regel = namedNode(EX + 'afl-gemiddeld-gewicht');
    weg(SH + 'construct', regel.value);
    s.addQuad(regel, namedNode(SH + 'construct'), literal('CONSTRUCT { $this ex:gemiddeld_gewicht_per_dier ?x } WHERE { $this ex:totaalgewicht ?x }'));
    weg('http://www.w3.org/2000/01/rdf-schema#comment', regel.value);
    for (const p of [SH + 'condition', SH + 'order', DCT + 'requires', DCT + 'hasPart', DCT + 'issued', 'http://www.w3.org/ns/dcat#version']) weg(p);
    expect(s.getQuads(eis, namedNode(SH + 'sparql'), null, null)).toHaveLength(0);

    const g = gelukt(genereer(invoer(spec), OPTIES));
    expect(verschillen(g.pakket)).toEqual([]);
  });

  it('maakt de SPARQL teken voor teken gelijk aan het voorbeeld', () => {
    const spec = new Specificatie(pakket, werkbestandTekst);
    spec.spec.removeQuads(spec.spec.getQuads(null, namedNode(SH + 'construct'), null, null));
    spec.spec.addQuad(namedNode(EX + 'afl-gemiddeld-gewicht'), namedNode(SH + 'construct'), literal('CONSTRUCT { $this ex:gemiddeld_gewicht_per_dier ?x } WHERE {}'));
    const g = gelukt(genereer(invoer(spec), OPTIES));
    const literals = (tekst: string, pad: string, p: string) => lees(tekst, pad).getObjects(null, namedNode(SH + p), null).map((o) => o.value);
    expect(literals(g.pakket['shapes.ttl'] ?? '', 'shapes.ttl', 'construct')).toEqual(literals(pakket['shapes.ttl'] ?? '', 'shapes.ttl', 'construct'));
    expect(literals(g.pakket['shapes.ttl'] ?? '', 'shapes.ttl', 'select')).toEqual(literals(pakket['shapes.ttl'] ?? '', 'shapes.ttl', 'select'));
  });

  it('geeft bij opnieuw inlezen en genereren precies dezelfde tekst', () => {
    const eerste = gelukt(genereer(invoer(), { ...OPTIES, voorvoegsels }));
    const tweede = gelukt(genereer(invoer(new Specificatie(eerste.pakket, eerste.werkbestand)), { ...OPTIES, voorvoegsels }));
    expect(tweede.pakket).toEqual(eerste.pakket);
    expect(tweede.werkbestand).toEqual(eerste.werkbestand);
  });

  it('het gemaakte pakket slaagt voor alle testgevallen in de kern', async () => {
    const g = gelukt(genereer(invoer(), OPTIES));
    const uitkomst = await draaiManifest(g.pakket, 'tests/manifest.ttl');
    expect(uitkomst).toHaveLength(9);
    expect(uitkomst.filter((t) => !t.geslaagd).map((t) => t.naam)).toEqual([]);
  });
});

describe('geen dm: in het pakket (PSA B26)', () => {
  it('het pakket noemt de namespace dm: nergens, het werkbestand wel', () => {
    const g = gelukt(genereer(invoer(), { ...OPTIES, voorvoegsels }));
    for (const [pad, tekst] of Object.entries(g.pakket)) {
      expect(tekst, pad).not.toContain(DM);
      expect(tekst, pad).not.toMatch(/(^|\s)dm:/);
    }
    expect(g.werkbestand).toContain(DM);
  });

  it('laat een dm:-triple in de specificatie weg en telt hem', () => {
    const spec = new Specificatie(pakket, werkbestandTekst);
    spec.spec.addQuad(quad(namedNode(EX + 'eis-gewicht-per-dier'), namedNode(DM + 'voorwaarde'), literal('x')));
    spec.spec.addQuad(quad(namedNode(EX + 'eis-gewicht-per-dier'), namedNode(DM + 'leest'), namedNode(EX + 'totaalgewicht')));
    const g = gelukt(genereer(invoer(spec), OPTIES));
    expect(g.weggelaten).toBe(2);
    for (const tekst of Object.values(g.pakket)) expect(tekst).not.toContain(DM);
    expect(verschillen(g.pakket)).toEqual([]);
  });
});

describe('blokkades: geen export', () => {
  const metFormule = (formule: string) => {
    const wb = werkbestandTekst.replace('"totaalgewicht / aantal_dieren"', JSON.stringify(formule));
    expect(wb).not.toBe(werkbestandTekst);
    return invoer(new Specificatie(pakket, wb));
  };

  it('weigert bij een kringloop (PSA 4.7, blokkeertExport)', () => {
    const g = genereer(metFormule('gemiddeld_gewicht_per_dier * 2'), OPTIES);
    expect(g.ok).toBe(false);
    if (g.ok) return;
    expect(g.blokkades.map((b) => [b.soort, b.onderdelen])).toEqual([['kringloop', [EX + 'afl-gemiddeld-gewicht']]]);
    expect(g.blokkades[0]?.tekst).toContain('de export is geblokkeerd');
  });

  it('weigert bij een formule met een fout, met de melding van de parser', () => {
    const g = genereer(metFormule('totaalgewicht / '), OPTIES);
    expect(g.ok).toBe(false);
    if (g.ok) return;
    expect(g.blokkades.map((b) => b.soort)).toEqual(['formule']);
    expect(g.blokkades[0]?.tekst).toMatch(/^De formule van "Gemiddeld gewicht per dier" klopt niet: /);
  });

  it('weigert bij een onbekende variabele', () => {
    const g = genereer(metFormule('totaalgewicht / aantal_koeien'), OPTIES);
    expect(g.ok).toBe(false);
    if (g.ok) return;
    expect(g.blokkades.map((b) => b.soort)).toEqual(['onbekend-attribuut']);
    expect(g.blokkades[0]?.tekst).toContain('"aantal_koeien"');
  });
});
