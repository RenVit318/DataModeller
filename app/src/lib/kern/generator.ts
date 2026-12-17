// The generator (PSA 5.1, DM-006): from the specification in the app to the files of
// the package, plus the working file.
//
// The specification is one RDF graph without a record of which file a triple came
// from (a specification built in the app never had files). The generator:
// 1. drops every triple with an own term (dm:) from the package (PSA B26);
// 2. makes the SPARQL of each requirement with a condition and each rule with a
//    formula in the working file, from the templates of the app configuration
//    (Vocabulaire 3.1, 3.2; ADR 0004), and puts the formula in rdfs:comment of the rule;
// 3. derives sh:condition, sh:order and dct:requires (PSA 4.7, afhankelijkheden.ts)
//    and refuses the export on a cycle between rules;
// 4. sets version and issue date on the package;
// 5. assigns each subject to a file of PSA 5.1 by what it is, lists the files in
//    dct:hasPart and writes them (`verdeel`, also used for local storage, DM-009).
import type * as RDF from '@rdfjs/types';
import { DataFactory, Store } from 'n3';
import { analyseer } from './analyse';
import {
  blokkeertExport,
  kringloopTekst,
  leesAfhankelijkheidsinvoer,
  leidAfhankelijkhedenAf,
  pasAfhankelijkhedenToe,
} from './afhankelijkheden';
import { castVoor, geeftGeheelGetal, isGeheelDatatype, ontleedFormule, ontleedVoorwaarde, type Ontleding } from './formule';
import type { Bestanden } from './laden';
import { metFunctienamen, namespaceVanIri, namespaceVanPakket, schrijverVoor } from './prefixen';
import { consistentieSelect, leesSjablonen, regelConstruct, type SjabloonAttribuut } from './sjablonen';
import { schrijfTurtle } from './turtle';

const { namedNode, literal, blankNode, quad } = DataFactory;

const N = {
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
  owl: 'http://www.w3.org/2002/07/owl#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  skos: 'http://www.w3.org/2004/02/skos/core#',
  sh: 'http://www.w3.org/ns/shacl#',
  dct: 'http://purl.org/dc/terms/',
  dcat: 'http://www.w3.org/ns/dcat#',
  odrl: 'http://www.w3.org/ns/odrl/2/',
  prov: 'http://www.w3.org/ns/prov#',
  dqv: 'http://www.w3.org/ns/dqv#',
  qudt: 'http://qudt.org/schema/qudt/',
  unit: 'http://qudt.org/vocab/unit/',
  quantitykind: 'http://qudt.org/vocab/quantitykind/',
  foaf: 'http://xmlns.com/foaf/0.1/',
  mf: 'http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#',
  sht: 'http://www.w3.org/ns/shacl-test#',
  stroom: 'https://w3id.org/datamodeller/stroomtype#',
  dm: 'https://w3id.org/datamodeller#',
} as const;

type Ns = keyof typeof N;
const iri = (ns: Ns, l: string) => namedNode(N[ns] + l);

/** The files of the package (PSA 5.1) apart from the tests, in this order in dct:hasPart. */
export const PAKKETBESTANDEN = ['pakket.ttl', 'model.ttl', 'shapes.ttl', 'shapes-extern.ttl', 'shapes-output.ttl'] as const;
export type Pakketbestand = (typeof PAKKETBESTANDEN)[number];
export const MANIFEST = 'tests/manifest.ttl';
export const WERKBESTAND = 'app/werkbestand.ttl';

/** One line per file for the header comment (PSA 5.1). */
const KOP: Record<Pakketbestand | typeof MANIFEST, string> = {
  'pakket.ttl': 'Pakketgegevens, de gegevensdeelovereenkomst, het dataproduct en de stromen.',
  'model.ttl': 'Gegevensverzamelingen en attributen, met hun definities als property shapes.',
  'shapes.ttl': 'Shapes van de berichtstroom met de kwaliteitseisen, en de afleidingsregels.',
  'shapes-extern.ttl': 'Shapes en eisen van de externe stromen; uitgevoerd door het systeem dat de referentiedata controleert.',
  'shapes-output.ttl': 'Shapes van wat de afnemer ontvangt.',
  'tests/manifest.ttl': 'Testgevallen in het manifestformaat van de W3C SHACL-testsuite.',
};

/** Default label of a file without its own owl:Ontology header; the package title follows. */
const LABEL: Partial<Record<Pakketbestand, string>> = {
  'model.ttl': 'Gegevensmodel',
  'shapes.ttl': 'Controleshapes',
  'shapes-extern.ttl': 'Shapes van de externe stromen',
  'shapes-output.ttl': 'Outputshapes',
};

export interface GeneratorInvoer {
  /** The specification: all triples of pakket.ttl, model.ttl and the shapes files. */
  spec: Store;
  /** tests/manifest.ttl, if there are test cases. */
  manifest?: Store;
  /** Test data and expected-report shapes: path in the package (tests/...) -> graph. */
  testbestanden?: Map<string, Store>;
  /** The working file: formulas, conditions and editing data (Vocabulaire 6.1, ADR 0006). */
  werkbestand: Store;
}

export interface GeneratorOpties {
  /** dcat:version, three parts (PSA 5.4). */
  versie: string;
  /** dct:issued, yyyy-mm-dd. */
  datum: string;
  /** IRI of the package folder; files are <wortel><pad>. Default file:///pakket/. */
  wortel?: string;
  /** Extra prefixes for the Turtle (prefix -> namespace); sh:declare and standard ones come by themselves. */
  voorvoegsels?: Record<string, string>;
  /** Templates; default those of app/configuratie/sjablonen.ttl. */
  sjablonen?: Map<string, string>;
  /** Turtle already written for an unchanged manifest and test files (see `TurtleGeheugen`). */
  geheugen?: TurtleGeheugen;
}

/**
 * Turtle of test files written before, per store, for stores the caller never changes after
 * handing them over (the services replace a test data store instead of changing it). The
 * key holds everything else the text depends on: path, root and prefixes (DM-083).
 */
export type TurtleGeheugen = WeakMap<Store, Map<string, string>>;

export type BlokkadeSoort = 'kringloop' | 'formule' | 'onbekend-attribuut' | 'onbekend-onderdeel' | 'geen-pakket';

/** Why the generator cannot make the package; `onderdelen` are IRIs for "Ga naar". */
export interface GeneratorBlokkade {
  soort: BlokkadeSoort;
  onderdelen: string[];
  tekst: string;
}

export type Generatie =
  | {
      ok: true;
      /** Path in the package -> Turtle. */
      pakket: Bestanden;
      /** Turtle of the working file, kept apart from the package. */
      werkbestand: string;
      /** Subjects that fit no file of PSA 5.1; they are written to pakket.ttl. */
      overig: string[];
      /** Own terms (dm:) that were found in the specification and left out of the package. */
      weggelaten: number;
    }
  | { ok: false; blokkades: GeneratorBlokkade[] };

const lokaleNaam = (x: string): string => x.slice(Math.max(x.lastIndexOf('#'), x.lastIndexOf('/')) + 1);

const usesDm = (q: RDF.Quad): boolean =>
  [q.subject, q.predicate, q.object].some((t) => t.termType === 'NamedNode' && t.value.startsWith(N.dm)) ||
  (q.object.termType === 'Literal' && q.object.datatype.value.startsWith(N.dm));

/** Paths of the test files the manifest refers to (data graphs and expected shapes), relative to the package. */
export function testbestandenVan(manifest: Store, wortel = 'file:///pakket/'): string[] {
  const uit = new Set<string>();
  for (const p of [iri('sht', 'dataGraph'), iri('sht', 'shapesGraph')]) {
    for (const o of manifest.getObjects(null, p, null)) {
      if (o.termType === 'NamedNode' && o.value.startsWith(wortel + 'tests/')) uit.add(o.value.slice(wortel.length));
    }
  }
  return [...uit].sort();
}

export function genereer(invoer: GeneratorInvoer, opties: GeneratorOpties): Generatie {
  const wortel = opties.wortel ?? 'file:///pakket/';
  const sjablonen = opties.sjablonen ?? leesSjablonen();
  const blokkades: GeneratorBlokkade[] = [];

  // 1. The working copy, without own terms.
  const werk = new Store();
  let weggelaten = 0;
  for (const q of invoer.spec.getQuads(null, null, null, null)) {
    if (usesDm(q)) weggelaten++;
    else werk.addQuad(q.subject, q.predicate, q.object);
  }

  const naam = (x: string): string => {
    for (const p of [iri('skos', 'prefLabel'), iri('sh', 'name'), iri('rdfs', 'label'), iri('dct', 'title')]) {
      const l = werk.getObjects(x, p, null)[0];
      if (l) return l.value;
    }
    return lokaleNaam(x);
  };
  const heeftType = (s: RDF.Term | string, type: RDF.NamedNode) =>
    werk.has(quad(typeof s === 'string' ? namedNode(s) : (s as RDF.Quad_Subject), iri('rdf', 'type'), type));

  const bestandVan = indeling(werk, wortel);

  // Attribute by variable name (Vocabulaire 4.1: the local name of the attribute IRI).
  const attribuutVan = new Map<string, string>();
  for (const a of werk.getSubjects(iri('rdf', 'type'), iri('rdf', 'Property'), null)) attribuutVan.set(lokaleNaam(a.value), a.value);

  // The attribute a rule computes follows from its current sh:construct (ADR 0004 analysis facts).
  const analyse = analyseer(werk);

  // The sh:datatype of an attribute: from a property shape with that sh:path (its definition).
  const datatypeVan = (attribuut: string): string | undefined =>
    werk.getSubjects(iri('sh', 'path'), namedNode(attribuut), null).flatMap((x) => werk.getObjects(x, iri('sh', 'datatype'), null))[0]?.value;

  const attributenVan = (eigenaar: string, o: Ontleding & { ok: true }): SjabloonAttribuut[] | null => {
    const onbekend = o.variabelen.filter((v) => !attribuutVan.has(v));
    if (onbekend.length) {
      blokkades.push({
        soort: 'onbekend-attribuut',
        onderdelen: [eigenaar],
        tekst: `"${naam(eigenaar)}" gebruikt ${onbekend.map((v) => `"${v}"`).join(', ')}, maar zo'n attribuut is er niet.`,
      });
      return null;
    }
    return o.variabelen.map((v) => ({ iri: attribuutVan.get(v) ?? v, variabele: v }));
  };

  // The namespace of the specification (ADR 0011); without package data that of the part itself.
  const namespace = namespaceVanPakket(werk);

  // 2a. Requirements with a condition: consistency check (Vocabulaire 3.1).
  for (const q of invoer.werkbestand.getQuads(null, iri('dm', 'voorwaarde'), null, null)) {
    const eis = q.subject.value;
    const pad = werk.getObjects(eis, iri('sh', 'path'), null)[0];
    if (!heeftType(eis, iri('dqv', 'Metric')) || !pad) {
      blokkades.push(onbekendOnderdeel(eis, 'eis'));
      continue;
    }
    const o = ontleedVoorwaarde(q.object.value);
    if (!o.ok) {
      blokkades.push(formulefout(eis, naam(eis), o.fout.melding));
      continue;
    }
    const attrs = attributenVan(eis, o);
    if (!attrs) continue;
    const getoetst = lokaleNaam(pad.value);
    const knoop = werk.getObjects(eis, iri('sh', 'sparql'), null)[0] ?? nieuweKnoop(werk, eis, iri('sh', 'sparql'));
    const prefixen = zorgVoorPrefixen(werk, knoop, bestandVan(eis), bestandVan, namespace ?? namespaceVanIri(eis));
    const schrijver = schrijverVoor(werk, prefixen, namespace ?? namespaceVanIri(eis));
    const select = consistentieSelect(sjablonen, {
      gebruikt: attrs.filter((a) => a.iri !== pad.value).map((a) => ({ iri: schrijver.naam(a.iri), variabele: a.variabele })),
      voorwaarde: metFunctienamen(o.sparql, schrijver.naam),
      getoetst: attrs.some((a) => a.iri === pad.value) ? getoetst : false,
    });
    schrijver.bevestig();
    vervang(werk, knoop, iri('sh', 'select'), literal(select));
  }

  // 2b. Rules with a formula (Vocabulaire 3.2), with the formula in rdfs:comment (PSA 4.4).
  for (const q of invoer.werkbestand.getQuads(null, iri('dm', 'formule'), null, null)) {
    const regel = q.subject.value;
    if (!heeftType(regel, iri('sh', 'SPARQLRule'))) {
      blokkades.push(onbekendOnderdeel(regel, 'afleidingsregel'));
      continue;
    }
    const o = ontleedFormule(q.object.value);
    if (!o.ok) {
      blokkades.push(formulefout(regel, naam(regel), o.fout.melding));
      continue;
    }
    const berekend = analyse.berekent.get(regel)?.[0];
    if (!berekend) {
      blokkades.push({
        soort: 'onbekend-attribuut',
        onderdelen: [regel],
        tekst: `Van de afleidingsregel "${naam(regel)}" is niet bekend welk attribuut hij berekent.`,
      });
      continue;
    }
    const attrs = attributenVan(regel, o);
    if (!attrs) continue;
    // The result gets the datatype of the computed attribute (ADR 0012, Vocabulaire 4.3).
    const doeltype = datatypeVan(berekend);
    const cast = doeltype === undefined ? undefined : castVoor(doeltype);
    if (doeltype === undefined || cast === undefined) {
      blokkades.push(
        formulefout(
          regel,
          naam(regel),
          doeltype === undefined
            ? `Het datatype van ${lokaleNaam(berekend)} is nog niet bekend; geef het attribuut eerst een datatype.`
            : `${lokaleNaam(berekend)} heeft geen getal als datatype; een formule kan alleen een attribuut met een getal berekenen.`,
        ),
      );
      continue;
    }
    if (isGeheelDatatype(doeltype) && !geeftGeheelGetal(o.boom, new Map(attrs.map((a) => [a.variabele, datatypeVan(a.iri)])))) {
      blokkades.push(
        formulefout(regel, naam(regel), `${lokaleNaam(berekend)} is een geheel getal, maar deze formule kan een uitkomst met decimalen geven. Rond de uitkomst af met round, floor of ceil.`),
      );
      continue;
    }
    const r = namedNode(regel);
    const prefixen = zorgVoorPrefixen(werk, r, bestandVan(regel), bestandVan, namespace ?? namespaceVanIri(regel));
    const schrijver = schrijverVoor(werk, prefixen, namespace ?? namespaceVanIri(regel));
    const construct = regelConstruct(sjablonen, {
      berekend: { iri: schrijver.naam(berekend), variabele: lokaleNaam(berekend) },
      gelezen: attrs.map((a) => ({ iri: schrijver.naam(a.iri), variabele: a.variabele })),
      formule: metFunctienamen(o.sparql, schrijver.naam),
      cast: schrijver.naam(N.xsd + cast.slice('xsd:'.length)),
    });
    schrijver.bevestig();
    vervang(werk, r, iri('sh', 'construct'), literal(construct));
    for (const c of werk.getObjects(r, iri('rdfs', 'comment'), null)) {
      if (c.value.startsWith('Formule:')) werk.removeQuad(quad(r, iri('rdfs', 'comment'), c));
    }
    werk.addQuad(r, iri('rdfs', 'comment'), literal(`Formule: ${q.object.value}`, 'nl'));
  }

  // 3. Dependencies (PSA 4.7); a cycle stops the export.
  const afh = leidAfhankelijkhedenAf(leesAfhankelijkheidsinvoer(werk));
  if (blokkeertExport(afh)) {
    for (const k of afh.kringlopen) blokkades.push({ soort: 'kringloop', onderdelen: k.regels, tekst: kringloopTekst(k, naam) });
  }

  const pakket = werk.getSubjects(iri('rdf', 'type'), iri('dct', 'Standard'), null)[0];
  if (!pakket) blokkades.push({ soort: 'geen-pakket', onderdelen: [], tekst: 'De specificatie heeft geen pakketgegevens (titel en maker).' });

  if (blokkades.length || !pakket) return { ok: false, blokkades };
  pasAfhankelijkhedenToe(werk, afh);

  // 4. Package data: version and date (the list of files follows in verdeel).
  vervang(werk, pakket, iri('dcat', 'version'), literal(opties.versie));
  vervang(werk, pakket, iri('dct', 'issued'), literal(opties.datum, iri('xsd', 'date')));

  // 5. Assign subjects to files and write them.
  const { pakket: uit, werkbestand, overig } = verdeel(werk, invoer, { wortel, voorvoegsels: opties.voorvoegsels, geheugen: opties.geheugen });
  return { ok: true, pakket: uit, werkbestand, overig, weggelaten };
}

/**
 * Step 5 of the generator on its own: assign each subject of `werk` to a file of PSA 5.1,
 * set the package's dct:hasPart to the files that have content, and write the files and
 * the working file. It changes nothing else and refuses nothing, so local storage (DM-009)
 * can use it for any state of a specification. Without package data (dct:Standard) there
 * is no list of files to read back; then everything goes to pakket.ttl.
 */
export function verdeel(
  werk: Store,
  invoer: Omit<GeneratorInvoer, 'spec'>,
  opties: { wortel?: string; voorvoegsels?: Record<string, string>; geheugen?: TurtleGeheugen } = {},
): { pakket: Bestanden; werkbestand: string; overig: string[] } {
  const wortel = opties.wortel ?? 'file:///pakket/';
  const pakket = werk.getSubjects(iri('rdf', 'type'), iri('dct', 'Standard'), null)[0];
  const bestandVan = indeling(werk, wortel);

  // Assign subjects to files.
  const perBestand = Object.fromEntries(PAKKETBESTANDEN.map((b) => [b, new Store()])) as Record<Pakketbestand, Store>;
  const overig: string[] = [];
  for (const s of onderwerpen(werk)) {
    let b = pakket ? bestandVan(s.value) : 'pakket.ttl';
    if (b === null) {
      overig.push(s.value);
      b = 'pakket.ttl';
    }
    kopieer(werk, perBestand[b], s);
  }

  // Every file except pakket.ttl gets an owl:Ontology header; shapes files import model.ttl.
  const titel = werk.getObjects(pakket, iri('dct', 'title'), null)[0]?.value ?? '';
  for (const b of PAKKETBESTANDEN) {
    const store = perBestand[b];
    const kop = namedNode(wortel + b);
    if (b === 'pakket.ttl' || store.size === 0) continue;
    if (!store.has(quad(kop, iri('rdf', 'type'), iri('owl', 'Ontology')))) {
      store.addQuad(kop, iri('rdf', 'type'), iri('owl', 'Ontology'));
      if (store.getObjects(kop, iri('rdfs', 'label'), null).length === 0)
        store.addQuad(kop, iri('rdfs', 'label'), literal(`${LABEL[b]} ${titel}`.trim(), 'nl'));
    }
    if (b.startsWith('shapes') && store.getObjects(kop, iri('owl', 'imports'), null).length === 0)
      store.addQuad(kop, iri('owl', 'imports'), namedNode(wortel + 'model.ttl'));
  }

  // The parts of the package.
  const p = perBestand['pakket.ttl'];
  if (pakket) {
    p.removeQuads(p.getQuads(pakket, iri('dct', 'hasPart'), null, null));
    const delen = PAKKETBESTANDEN.filter((b) => b !== 'pakket.ttl' && perBestand[b].size > 0) as string[];
    if (invoer.manifest && invoer.manifest.size > 0) delen.push(MANIFEST);
    for (const d of delen) p.addQuad(pakket, iri('dct', 'hasPart'), namedNode(wortel + d));
  }

  // Write.
  const voorvoegsels = { ...declaraties(werk), ...opties.voorvoegsels, ...standaard() };
  const schrijf = (store: Store, pad: string, kop: string[]) =>
    schrijfTurtle(store, { basis: wortel + pad, wortel, voorvoegsels, kop, volgorde: volgordeIn(store) });

  const uit: Bestanden = {};
  for (const b of PAKKETBESTANDEN) {
    const store = perBestand[b];
    if (store.size > 0 || b === 'pakket.ttl') uit[b] = schrijf(store, b, [KOP[b], 'Gemaakt met de DataModeller.']);
  }
  // Stores the caller does not change after passing them (the manifest and test files):
  // their Turtle is kept per store, so only what changed is written again (DM-083, DM-087).
  const sleutel = JSON.stringify([wortel, voorvoegsels]);
  const onthouden = (store: Store, pad: string, kop: string[]): string => {
    const eerder = opties.geheugen?.get(store);
    const tekst = eerder?.get(`${pad}\n${sleutel}`) ?? schrijf(store, pad, kop);
    if (opties.geheugen) {
      const m = eerder ?? new Map<string, string>();
      m.set(`${pad}\n${sleutel}`, tekst);
      opties.geheugen.set(store, m);
    }
    return tekst;
  };
  if (invoer.manifest && invoer.manifest.size > 0) uit[MANIFEST] = onthouden(invoer.manifest, MANIFEST, [KOP[MANIFEST]]);
  for (const [pad, store] of invoer.testbestanden ?? []) uit[pad] = onthouden(store, pad, []);

  const wb = new Store(invoer.werkbestand.getQuads(null, null, null, null));
  // dm:gegevensverzameling only while the attribute is in no node shape (ADR 0006).
  for (const q of wb.getQuads(null, iri('dm', 'gegevensverzameling'), null, null))
    if (inNodeShape(werk, q.subject.value)) wb.removeQuad(q);
  const werkbestand = schrijfTurtle(wb, {
    basis: wortel + WERKBESTAND,
    wortel,
    voorvoegsels: { dm: N.dm, ...voorvoegsels },
    kop: ['Werkbestand van de DataModeller: gaat niet mee in het specificatiepakket (PSA 5.1).'],
  });

  return { pakket: uit, werkbestand, overig };
}

/** Whether a definition of attribute `a` (a property shape with sh:path a, not a requirement) is in a node shape with a target class. */
function inNodeShape(werk: Store, a: string): boolean {
  return werk
    .getSubjects(iri('sh', 'path'), namedNode(a), null)
    .filter((d) => !werk.has(quad(d, iri('rdf', 'type'), iri('dqv', 'Metric'))))
    .some((d) => werk.getSubjects(iri('sh', 'property'), d, null).some((shape) => werk.getObjects(shape, iri('sh', 'targetClass'), null).length > 0));
}

// --- assigning subjects to files --------------------------------------------------------

/**
 * Which file a subject belongs in (PSA 5.1), by what it is. Blank nodes are not assigned
 * here; they go with the subject that refers to them. Returns null for a subject that
 * fits nowhere.
 */
function indeling(werk: Store, wortel: string): (s: string) => Pakketbestand | null {
  const type = (s: string, ns: Ns, l: string) => werk.has(quad(namedNode(s), iri('rdf', 'type'), iri(ns, l)));
  const dataproducten = new Set(werk.getSubjects(iri('prov', 'wasDerivedFrom'), null, null).map((x) => x.value));
  const outputShapes = new Set<string>();
  for (const d of dataproducten) for (const s of werk.getObjects(d, iri('dct', 'conformsTo'), null)) outputShapes.add(s.value);
  const externeShapes = new Set<string>();
  for (const stroom of werk.getSubjects(iri('rdf', 'type'), iri('dcat', 'Dataset'), null)) {
    const soort = werk.getObjects(stroom, iri('dct', 'type'), null)[0]?.value;
    if (soort === N.stroom + 'Opvraging' || soort === N.stroom + 'Deskundigenbeoordeling')
      for (const s of werk.getObjects(stroom, iri('dct', 'conformsTo'), null)) externeShapes.add(s.value);
  }
  const partijen = new Set<string>();
  for (const p of [iri('dct', 'creator'), iri('dct', 'publisher'), iri('odrl', 'assigner'), iri('odrl', 'assignee')])
    for (const o of werk.getObjects(null, p, null)) partijen.add(o.value);

  const vanShape = (s: string): Pakketbestand =>
    outputShapes.has(s) ? 'shapes-output.ttl' : externeShapes.has(s) ? 'shapes-extern.ttl' : 'shapes.ttl';
  /** The file of the node shapes that refer to `s` with `p`; the message shapes win over output. */
  const viaShape = (s: string, p: RDF.NamedNode): Pakketbestand => {
    const bestanden = werk.getSubjects(p, s, null).map((x) => vanShape(x.value));
    return bestanden.find((b) => b !== 'shapes-output.ttl') ?? bestanden[0] ?? 'shapes.ttl';
  };

  const cache = new Map<string, Pakketbestand | null>();
  const bestandVan = (s: string): Pakketbestand | null => {
    if (cache.has(s)) return cache.get(s) ?? null;
    cache.set(s, null); // guards against loops through sh:prefixes
    let b: Pakketbestand | null = null;
    if (s.startsWith(wortel) && (PAKKETBESTANDEN as readonly string[]).includes(s.slice(wortel.length))) b = s.slice(wortel.length) as Pakketbestand;
    else if (type(s, 'dct', 'Standard') || type(s, 'odrl', 'Agreement') || type(s, 'dcat', 'Dataset') || type(s, 'foaf', 'Agent') || partijen.has(s)) b = 'pakket.ttl';
    else if (type(s, 'rdfs', 'Class') || type(s, 'rdf', 'Property')) b = 'model.ttl';
    else if (type(s, 'sh', 'NodeShape')) b = vanShape(s);
    else if (type(s, 'dqv', 'Metric')) b = viaShape(s, iri('sh', 'property'));
    else if (type(s, 'sh', 'SPARQLRule')) b = viaShape(s, iri('sh', 'rule'));
    else if (type(s, 'sh', 'PropertyShape')) b = 'model.ttl'; // an attribute definition
    else if (werk.getObjects(s, iri('sh', 'declare'), null).length > 0) {
      // Prefix declarations go with the first shape or rule that uses them.
      const gebruikers = werk
        .getSubjects(iri('sh', 'prefixes'), s, null)
        .map((g) => eigenaar(werk, g))
        .filter((g): g is string => g !== null && g !== s)
        .sort();
      b = gebruikers.map(bestandVan).find((x) => x !== null) ?? 'shapes.ttl';
    }
    cache.set(s, b);
    return b;
  };
  return bestandVan;
}

/** The named subject a node hangs under (itself if named), following blank nodes up. */
function eigenaar(werk: Store, n: RDF.Term): string | null {
  let k: RDF.Term = n;
  const gezien = new Set<string>();
  while (k.termType === 'BlankNode') {
    if (gezien.has(k.value)) return null;
    gezien.add(k.value);
    const boven = werk.getSubjects(null, k, null)[0];
    if (!boven) return null;
    k = boven;
  }
  return k.termType === 'NamedNode' ? k.value : null;
}

/** Named subjects, and blank subjects nobody refers to. */
function onderwerpen(werk: Store): RDF.Term[] {
  const uit = new Map<string, RDF.Term>();
  for (const s of werk.getSubjects(null, null, null)) {
    if (s.termType === 'NamedNode' || werk.getSubjects(null, s, null).length === 0) uit.set(s.termType + s.value, s);
  }
  return [...uit.values()];
}

/** Copy a subject's triples and, recursively, those of the blank nodes it refers to. */
function kopieer(van: Store, naar: Store, s: RDF.Term, gezien = new Set<string>()): void {
  for (const q of van.getQuads(s, null, null, null)) {
    naar.addQuad(q.subject, q.predicate, q.object);
    if (q.object.termType === 'BlankNode' && !gezien.has(q.object.value)) {
      gezien.add(q.object.value);
      kopieer(van, naar, q.object, gezien);
    }
  }
}

// --- SPARQL helpers --------------------------------------------------------------------

function vervang(store: Store, s: RDF.Term, p: RDF.NamedNode, o: RDF.Term): void {
  store.removeQuads(store.getQuads(s, p, null, null));
  store.addQuad(s as RDF.Quad_Subject, p, o as RDF.Quad_Object);
}

function nieuweKnoop(store: Store, s: string, p: RDF.NamedNode): RDF.BlankNode {
  const b = blankNode();
  store.addQuad(namedNode(s), p, b);
  return b;
}

/**
 * The sh:prefixes node of a SPARQL constraint or rule. Without one, take the declaration
 * that is already used in the same file, or else any declaration in the specification, or
 * else a new node `prefixen` (the missing prefixes are then declared by `schrijverVoor`).
 */
function zorgVoorPrefixen(
  werk: Store,
  knoop: RDF.Term,
  bestand: Pakketbestand | null,
  bestandVan: (s: string) => Pakketbestand | null,
  namespace: string,
): RDF.Term {
  const bestaand = werk.getObjects(knoop, iri('sh', 'prefixes'), null)[0];
  if (bestaand) return bestaand;
  const declaraties = werk.getSubjects(iri('sh', 'declare'), null, null).sort((a, b) => a.value.localeCompare(b.value));
  // ADR 0011 point 3: else the node `prefixen` in the namespace of the specification, made here.
  const keuze = declaraties.find((d) => bestandVan(d.value) === bestand) ?? declaraties[0] ?? namedNode(namespace + (bestand === 'shapes-extern.ttl' ? 'prefixen-extern' : 'prefixen'));
  werk.addQuad(knoop as RDF.Quad_Subject, iri('sh', 'prefixes'), keuze);
  return keuze;
}

// --- Turtle layout ----------------------------------------------------------------------

/** Prefixes declared with sh:declare in the specification. */
function declaraties(werk: Store): Record<string, string> {
  const uit: Record<string, string> = {};
  for (const d of werk.getObjects(null, iri('sh', 'declare'), null)) {
    const p = werk.getObjects(d, iri('sh', 'prefix'), null)[0]?.value;
    const ns = werk.getObjects(d, iri('sh', 'namespace'), null)[0]?.value;
    if (p && ns && !(p in uit)) uit[p] = ns;
  }
  return uit;
}

function standaard(): Record<string, string> {
  const { dm, ...rest } = N;
  void dm;
  return rest;
}

/** Order of subjects in a file: header, package, agreement, data sets, classes, attributes with their definitions, shapes, requirements, rules. */
function volgordeIn(store: Store): (s: RDF.Term) => string {
  const type = (s: RDF.Term, ns: Ns, l: string) => store.has(quad(s as RDF.Quad_Subject, iri('rdf', 'type'), iri(ns, l)));
  return (s) => {
    if (type(s, 'owl', 'Ontology') || type(s, 'mf', 'Manifest')) return '0';
    if (type(s, 'dct', 'Standard')) return '1';
    if (type(s, 'odrl', 'Agreement')) return '2';
    if (type(s, 'dcat', 'Dataset')) return store.getQuads(s, iri('prov', 'wasDerivedFrom'), null, null).length ? '3' : '4';
    if (store.getQuads(s, iri('sh', 'declare'), null, null).length) return '5';
    if (type(s, 'rdfs', 'Class')) return '6';
    if (type(s, 'rdf', 'Property')) return `7 ${lokaleNaam(s.value)} 0`;
    if (type(s, 'sh', 'PropertyShape') && !type(s, 'dqv', 'Metric')) {
      const pad = store.getObjects(s, iri('sh', 'path'), null)[0];
      return `7 ${pad ? lokaleNaam(pad.value) : ''} 1`;
    }
    if (type(s, 'sh', 'NodeShape')) return store.getQuads(s, iri('sh', 'rule'), null, null).length ? '9' : '8';
    if (type(s, 'dqv', 'Metric')) return '8~';
    if (type(s, 'sh', 'SPARQLRule')) return '9~';
    return '~';
  };
}

// --- messages ---------------------------------------------------------------------------

function formulefout(onderdeel: string, naam: string, melding: string): GeneratorBlokkade {
  return { soort: 'formule', onderdelen: [onderdeel], tekst: `De formule van "${naam}" klopt niet: ${melding}` };
}

function onbekendOnderdeel(onderdeel: string, wat: string): GeneratorBlokkade {
  return {
    soort: 'onbekend-onderdeel',
    onderdelen: [onderdeel],
    tekst: `Het werkbestand heeft een formule voor ${lokaleNaam(onderdeel)}, maar die ${wat} staat niet in de specificatie.`,
  };
}
