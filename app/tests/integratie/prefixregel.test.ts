// Prefix rule of ADR 0011 (DM-058): the SPARQL the app writes uses only the prefixes of its own
// sh:prefixes and declares ex, math and xsd when they are missing; new parts get an IRI in the
// namespace of the package IRI. Tested on two variants of the example Diertransport:
// - `dt`: every `ex:` is `dt:` (so the namespace of the specification has another prefix);
// - `math-eerst`: as `dt`, with a `math` declaration before that of the specification, so the
//   first sh:namespace in the store is that of the math functions.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type * as RDF from '@rdfjs/types';
import { Parser as SparqlParser } from '@traqula/parser-sparql-1-1';
import { Parser, Store } from 'n3';
import { isomorphic } from 'rdf-isomorphic';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, geheugenOpslag, maakDiensten, specificatieVan } from '../../src/lib/diensten';
import { prefixen } from '../../src/lib/kern/sparql';
import { leesMap } from '../bestanden';

const VOORBEELD = fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url));
const CONFORMITEIT = fileURLToPath(new URL('../../../tools/conformiteit.py', import.meta.url));
const NS = 'https://example.org/diertransport#';
const MATH = 'http://www.w3.org/2005/xpath-functions/math#';
const SH = 'http://www.w3.org/ns/shacl#';
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';
const NORA = 'https://example.org/nora-placeholder#';
const NU = () => new Date('2026-12-16T12:00:00Z');
const alles = leesMap(VOORBEELD);

/** The example with `dt:` in place of `ex:`, in Turtle and in the SPARQL texts. */
function dtVariant(): Bestanden {
  const uit: Bestanden = {};
  for (const [pad, tekst] of Object.entries(alles)) uit[pad] = tekst.replace(/\bex:/g, 'dt:').replace(/sh:prefix "ex"/g, 'sh:prefix "dt"');
  return uit;
}

/** As `dt`, with the declaration of `math` before that of the specification. */
function mathEerstVariant(): Bestanden {
  const v = dtVariant();
  const shapes = v['shapes.ttl'] ?? '';
  const nieuw = shapes.replace('dt:prefixen sh:declare [', `dt:prefixen sh:declare [\n    sh:prefix "math" ;\n    sh:namespace "${MATH}"^^xsd:anyURI ], [`);
  expect(nieuw).not.toBe(shapes);
  return { ...v, 'shapes.ttl': nieuw };
}

const VARIANTEN: [string, () => Bestanden][] = [
  ['dt', dtVariant],
  ['math-eerst', mathEerstVariant],
];

const pakketVan = (b: Bestanden): Bestanden => Object.fromEntries(Object.entries(b).filter(([p]) => !p.startsWith('app/')));
const lees = (tekst: string, pad: string) => new Store(new Parser({ baseIRI: `file:///pakket/${pad}` }).parse(tekst));

async function open(b: Bestanden): Promise<Dienstenlaag> {
  const d = maakDiensten({ opslag: geheugenOpslag(), nu: NU });
  await d.openPakket(pakketVan(b), b['app/werkbestand.ttl']);
  return d;
}

const tekst = (waarde: string) => ({ soort: 'tekst' as const, waarde });
const knoop = (waarde: string) => ({ soort: 'knoop' as const, waarde });

/** New attribute, rule with ^, consistency check with sqrt, reference check, a rename, and test cases. */
async function wijzig(d: Dienstenlaag) {
  const nieuw: string[] = [];
  const kwadraat = (
    await d.maakAttribuut({
      naam: 'Kwadraat gewicht',
      definitie: 'Het totaalgewicht in het kwadraat.',
      gegevensverzameling: NS + 'Diertransport',
      datatype: 'decimaal',
      verplicht: false,
      meerdereWaarden: false,
      oordeelBijFout: 'Blokkade',
    })
  ).id;
  nieuw.push(kwadraat);
  const regel = (await d.maakAfleidingsregel({ berekendAttribuut: kwadraat, formule: 'totaalgewicht ^ 2', naam: 'Kwadraat van het gewicht' })).id;
  nieuw.push(regel);
  const eis = (
    await d.maakEis({
      getoetstAttribuut: NS + 'totaalgewicht',
      soort: SOORT + 'Consistentiecontrole',
      parameters: { voorwaarde: 'sqrt(totaalgewicht) < 4000' },
      oordeel: 'Waarschuwing',
      dimensie: NORA + 'Plausibiliteit',
      naam: 'Wortel van het gewicht onder 4000',
      doel: 'Doel.',
      melding: 'De wortel van het totaalgewicht is 4000 of meer.',
    })
  ).id;
  nieuw.push(eis);
  // An existing requirement written again keeps its sh:prefixes (point 4).
  await d.wijzigEis(NS + 'eis-diernummer-bestaat', {
    getoetstAttribuut: NS + 'diernummer',
    soort: SOORT + 'Referentiecontrole',
    parameters: { opgevraagd: NS + 'dier_bestaat_in_register' },
    oordeel: 'Blokkade',
    dimensie: NORA + 'ClassificatieJuistheid',
    naam: 'Diernummer staat in het register',
    doel: 'Een bericht over een onbekend dier mag niet worden verwerkt.',
    melding: 'Het diernummer komt niet voor in het I&R-register.',
  });
  await d.wijzigVariabelenaam(NS + 'totaalgewicht', 'totaal_gewicht');

  const transport = async (naam: string, k: string, gewicht: string, dier: string) =>
    (
      await d.maakTestgegevens({
        naam,
        knopen: [
          {
            sleutel: k,
            gegevensverzameling: NS + 'Diertransport',
            waarden: [
              { attribuut: NS + 'aantal_dieren', waarden: [tekst('4')] },
              { attribuut: NS + 'totaal_gewicht', waarden: [tekst(gewicht)] },
              { attribuut: NS + 'dier', waarden: [knoop(dier)] },
            ],
          },
          { sleutel: dier, gegevensverzameling: NS + 'Dier', waarden: [{ attribuut: NS + 'diernummer', waarden: [tekst('NL123456789012')] }] },
        ],
      })
    ).id;
  const licht = await transport('Transport van 1200 kg', 'p1', '1200,0', 'q1');
  const zwaar = await transport('Transport van 20000000 kg', 'p2', '20000000,0', 'q2');
  for (const g of [licht, zwaar]) nieuw.push(g);
  const testgevallen = [
    await d.maakTestgeval({ naam: 'Wortel onder 4000', onderwerp: eis, testgegevens: licht, verwachting: { soort: 'slaagt' }, toelichting: '' }),
    await d.maakTestgeval({ naam: 'Wortel boven 4000', onderwerp: eis, testgegevens: zwaar, verwachting: { soort: 'faalt', meldingen: [{ eis, knoop: 'p2' }, { eis: NS + 'eis-gewicht-per-dier', knoop: 'p2' }] }, toelichting: '' }),
    await d.maakTestgeval({ naam: '1200 kg in het kwadraat', onderwerp: regel, testgegevens: licht, verwachting: { soort: 'uitkomst', knoop: 'p1', waarde: '1440000', tolerantie: '0' }, toelichting: '' }),
  ];
  // Rename the attribute after the test data, so the rename must also reach the new SPARQL.
  return { nieuw: [...nieuw, ...testgevallen.map((t) => t.id)], regel };
}

/** Every sh:select and sh:construct with the PREFIX lines of its own sh:prefixes only. */
function sparqlTeksten(store: Store): { onderwerp: string; query: string }[] {
  const uit: { onderwerp: string; query: string }[] = [];
  for (const p of ['select', 'construct']) {
    for (const q of store.getQuads(null, SH + p, null, null)) {
      const prefixesNode = store.getObjects(q.subject, SH + 'prefixes', null)[0] as RDF.Term | undefined;
      uit.push({ onderwerp: q.subject.value, query: [prefixen(store, prefixesNode), q.object.value].filter(Boolean).join('\n') });
    }
  }
  return uit;
}

const mappen: string[] = [];
afterAll(() => {
  for (const m of mappen) rmSync(m, { recursive: true, force: true });
});

function zoekPython(): string | null {
  for (const p of [process.env.DM_PYTHON, 'python3', 'python']) {
    if (!p) continue;
    if (spawnSync(p, ['-c', 'import pyshacl'], { encoding: 'utf8' }).status === 0) return p;
  }
  return null;
}
const python = zoekPython();
if (!python) console.warn('DM-058: geen Python met pyshacl gevonden; tools/conformiteit.py op de varianten is overgeslagen.');

describe.each(VARIANTEN)('variant %s (ADR 0011)', (_naam, maak) => {
  const variant = maak();

  it('de namespace van de specificatie is die van de pakket-IRI', async () => {
    const d = await open(variant);
    expect(specificatieVan(d)?.namespace).toBe(NS);
  });

  it('export zonder wijzigingen is per bestand isomorf met de variant (punt 4)', async () => {
    const d = await open(variant);
    const r = await d.exporteer('2.1.0');
    if (!r.ok) throw new Error(r.blokkades.map((b) => b.tekst).join('\n'));
    const pakket = pakketVan(variant);
    expect(Object.keys(r.export.pakket).sort()).toEqual(Object.keys(pakket).sort());
    for (const [pad, t] of Object.entries(pakket)) {
      expect(isomorphic(lees(t, pad).getQuads(null, null, null, null), lees(r.export.pakket[pad] ?? '', pad).getQuads(null, null, null, null)), pad).toBe(true);
    }
  });

  describe('na nieuwe onderdelen en een hernoeming', () => {
    let nieuw: string[] = [];
    let regel = '';
    let pakket: Bestanden = {};
    let testRun: { geslaagd: number; aantal: number } = { geslaagd: 0, aantal: 0 };
    const store = new Store();
    beforeAll(async () => {
      const d = await open(variant);
      ({ nieuw, regel } = await wijzig(d));
      const r = await d.exporteer('2.2.0');
      if (!r.ok) throw new Error(r.blokkades.map((b) => b.tekst).join('\n'));
      pakket = r.export.pakket;
      testRun = r.testRun;
      for (const [pad, t] of Object.entries(pakket)) store.addQuads(lees(t, pad).getQuads(null, null, null, null));
    });

    it('elke sh:select en sh:construct is te parsen met alleen zijn eigen sh:prefixes', () => {
      const teksten = sparqlTeksten(store);
      // Two rules (gemiddeld gewicht, kwadraat) and three selects (gewicht, register, wortel).
      expect(teksten).toHaveLength(5);
      expect(teksten.map((x) => x.onderwerp)).toContain(regel);
      const parser = new SparqlParser();
      for (const { onderwerp, query } of teksten) expect(() => parser.parse(query), `${onderwerp}\n${query}`).not.toThrow();
    });

    it('de nieuwe SPARQL schrijft het prefix van het pakket, en math alleen als gedeclareerd', () => {
      const construct = store.getObjects(regel, SH + 'construct', null)[0]?.value ?? '';
      expect(construct).toContain('dt:kwadraat_gewicht');
      expect(construct).toContain('dt:totaal_gewicht');
      expect(construct).toContain('math:pow(');
      // The cast of ADR 0012 uses xsd, declared like math (DM-061).
      expect(construct).toMatch(/BIND \(xsd:(decimal|double|float|integer)\(/);
      expect(construct).not.toMatch(/\bex:/);
      const select = sparqlTeksten(store).filter((x) => x.onderwerp !== regel).map((x) => x.query).join('\n');
      expect(select).toContain('math:sqrt(');
      expect(select).not.toMatch(/\bex:/);
      // math and xsd (the cast of ADR 0012) are declared once on the node of the specification, never twice.
      const declaraties = store.getObjects(NS + 'prefixen', SH + 'declare', null).map((x) => store.getObjects(x, SH + 'prefix', null)[0]?.value);
      expect(declaraties.sort()).toEqual(['dt', 'math', 'xsd']);
    });

    it('een herschreven eis houdt zijn sh:prefixes (punt 4)', () => {
      const sparql = store.getObjects(NS + 'eis-diernummer-bestaat', SH + 'sparql', null)[0];
      expect(sparql && store.getObjects(sparql, SH + 'prefixes', null).map((x) => x.value)).toEqual([NS + 'prefixen-extern']);
      expect(sparql && store.getObjects(sparql, SH + 'select', null)[0]?.value).toContain('dt:dier_bestaat_in_register true');
    });

    it('elk nieuw onderdeel heeft een IRI in de namespace van dct:Standard', () => {
      for (const x of nieuw) expect(x.startsWith(NS) || x.startsWith('file:///pakket/tests/'), x).toBe(true);
      expect(nieuw.filter((x) => x.startsWith(MATH))).toEqual([]);
    });

    it('de testgevallen van de export geven de verwachte uitkomst in de app', () => {
      expect([testRun.geslaagd, testRun.aantal]).toEqual([12, 12]);
    });

    it.skipIf(!python)('tools/conformiteit.py slaagt op de export', () => {
      const map = mkdtempSync(join(tmpdir(), 'dm-058-'));
      mappen.push(map);
      for (const [pad, t] of Object.entries(pakket)) {
        mkdirSync(dirname(join(map, pad)), { recursive: true });
        writeFileSync(join(map, pad), t);
      }
      const p = spawnSync(python ?? '', [CONFORMITEIT, join(map, 'tests/manifest.ttl')], { encoding: 'utf8' });
      expect(p.status, p.stdout + p.stderr).toBe(0);
      expect(p.stdout.match(/^OK\s/gm)).toHaveLength(12);
    });
  });
});
