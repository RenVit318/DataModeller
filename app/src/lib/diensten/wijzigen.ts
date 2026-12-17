// The change side of the services layer (DM-023, docs/API.md 3.1-3.8): making, changing
// and removing parts of a specification. Every function works on the stores of a
// `Specificatie` with standard terms only (PSA B26; formulas and conditions go to the
// working file, Vocabulaire 6.1), and returns which parts it touched. The caller then
// calls `rond af`, which derives the dependencies (PSA 4.7) and rebuilds the index.
//
// Generation follows Vocabulaire 3: SHACL constraints per kind of check, the SPARQL
// templates of app/configuratie/sjablonen.ttl, and the formula translation of 4.2.
import type * as RDF from '@rdfjs/types';
import { Store } from 'n3';
import { leesAfhankelijkheidsinvoer, leidAfhankelijkhedenAf, pasAfhankelijkhedenToe } from '../kern/afhankelijkheden';
import { castVoor, GERESERVEERD, ontleedFormule, ontleedVoorwaarde, SJABLOONNAMEN } from '../kern/formule';
import { voerRegelsUit } from '../kern/regels';
import { metFunctienamen, schrijverVoor, XSD, type Schrijver } from '../kern/prefixen';
import { prefixen as prefixRegels } from '../kern/sparql';
import { valideer } from '../kern/valideren';
import type { CatalogusParameter } from './catalogus';
import { dienstFout } from './fout';
import { decimaalTekst, leesDecimaal, plus, verschil } from './decimaal';
import { datatypeVan } from './formules';
import {
  getalLiteral,
  getypt,
  hernoem,
  iri,
  isVariabelenaam,
  klassenaam,
  leesLijst,
  nieuweKnoop,
  nl,
  partijnaam,
  slug,
  uniek,
  variabelenaamUit,
  verwijderBron,
  verwijderVerwijzingen,
  voegToe,
  zet,
  zetIri,
  zetLijst,
  zetTekst,
} from './schrijven';
import { waardelijst } from './keuzelijsten';
import { lijst, sjabloon, sjabloonNaam, vulIn } from './sjablonen';
import { iriNaarPad, lokaleNaam, padNaarIri, type Specificatie } from './specificatie';
import { NS, t } from './termen';
import { zinEis } from './teruglezen';
import type {
  AfleidingsregelInvoer,
  AfspraakInvoer,
  AttribuutInvoer,
  DatatypeCode,
  EisInvoer,
  GegevensverzamelingInvoer,
  Id,
  Kanaal,
  Onderdeel,
  Oordeel,
  StroomInvoer,
  TestgegevensInvoer,
  TestgevalInvoer,
  Verwachting,
  VerwachteMelding,
} from './typen';

/** What a change touched, for `Opgeslagen` and `Wijziging` (API 1 point 8). */
export interface Gewijzigd {
  id: Id;
  ids: Id[];
  onderdelen: Onderdeel[];
}

const SEVERITY: Record<Oordeel, string> = { Blokkade: 'Violation', Waarschuwing: 'Warning', Informatie: 'Info' };
const STROOMTYPE: Record<Kanaal, string> = { Bericht: 'Bericht', Opvraging: 'Opvraging', Deskundigenbeoordeling: 'Deskundigenbeoordeling' };
const XSD_VAN: Partial<Record<DatatypeCode, string>> = {
  janee: 'boolean',
  geheelGetal: 'integer',
  decimaal: 'decimal',
  hoeveelheid: 'decimal',
  bedrag: 'decimal',
  tekst: 'string',
  datum: 'date',
  datumTijd: 'dateTime',
  duur: 'duration',
  webadres: 'anyURI',
};
const VALUTA = 'http://qudt.org/vocab/quantitykind/Currency';
const AQUO: Record<string, RDF.NamedNode> = {
  grootheid: t('iop', 'hasProperty'),
  parameter: t('iop', 'hasObjectOfInterest'),
  hoedanigheid: t('iop', 'hasConstraint'),
  compartiment: t('iop', 'hasMatrix'),
  waardebepalingsmethode: t('dct', 'conformsTo'),
  waardebewerkingsmethode: t('iop', 'hasStatisticalModifier'),
};
const MANIFEST = 'tests/manifest.ttl';

const bestaat = (s: Specificatie, x: string): boolean =>
  s.spec.getQuads(x, null, null, null).length > 0 || s.spec.getQuads(null, null, x, null).length > 0;

/** A new IRI in the namespace of the specification. */
const nieuweIri = (s: Specificatie, lokaal: string, teken = '-'): string => s.namespace + uniek(lokaal, (k) => !bestaat(s, s.namespace + k), teken);

const isExtern = (k: Kanaal | null): boolean => k !== null && k !== 'Bericht';

/**
 * How to write IRIs in SPARQL whose sh:prefixes points to `knoop` (ADR 0011): with the prefixes
 * declared there, adding ex, math or xsd when missing; there is no fixed prefix in code.
 */
const schrijver = (s: Specificatie, knoop: RDF.Term): Schrijver => schrijverVoor(s.spec, knoop, s.namespace);

/** The sh:declare node for SPARQL in shapes.ttl or shapes-extern.ttl (Vocabulaire 2). */
function prefixen(s: Specificatie, extern: boolean): string {
  const x = s.namespace + (extern ? 'prefixen-extern' : 'prefixen');
  if (s.spec.getQuads(x, t('sh', 'declare'), null, null).length === 0) {
    const d = nieuweKnoop();
    voegToe(s.spec, x, t('sh', 'declare'), d);
    voegToe(s.spec, d, t('sh', 'prefix'), getypt('ex', 'string'));
    voegToe(s.spec, d, t('sh', 'namespace'), getypt(s.namespace, 'anyURI'));
  }
  return x;
}

/** Derive sh:condition, sh:order and dct:requires (PSA 4.7) and rebuild the index. */
export function rondAf(s: Specificatie): void {
  // The index still describes the state before the change.
  const voorheen = new Map([...s.attributen.values()].map((a) => [a.iri, a.gegevensverzameling]));
  s.indexeer();
  pasAfhankelijkhedenToe(s.spec, leidAfhankelijkhedenAf(leesAfhankelijkheidsinvoer(s.spec, s.analyse)));
  bewaarGegevensverzamelingen(s, voorheen);
  s.indexeer();
}

/**
 * dm:gegevensverzameling in the working file only while an attribute is in no node shape
 * (ADR 0006): drop it once a shape gives the data collection; write it when a change takes
 * the attribute out of its last shape, so the attribute keeps its data collection.
 */
function bewaarGegevensverzamelingen(s: Specificatie, voorheen: Map<string, string | null>): void {
  for (const a of s.attributen.values()) {
    if (a.uitShape) zet(s.werkbestand, a.iri, t('dm', 'gegevensverzameling'), null);
    else if (!a.gegevensverzameling && voorheen.get(a.iri)) zetIri(s.werkbestand, a.iri, t('dm', 'gegevensverzameling'), voorheen.get(a.iri) ?? null);
  }
}

// --- node shapes ------------------------------------------------------------------------------

/**
 * The node shape of a stream or the data product for one data collection: the shape among
 * `houder`'s dct:conformsTo with that sh:targetClass, or a new one.
 */
function nodeShape(s: Specificatie, houder: string, klasse: string, voorvoegsel: string, label: string): string {
  const bestaand = s.spec
    .getObjects(houder, t('dct', 'conformsTo'), null)
    .map((x) => x.value)
    .find((x) => s.spec.getObjects(x, t('sh', 'targetClass'), null).some((k) => k.value === klasse));
  if (bestaand) return bestaand;
  const shape = nieuweIri(s, `${voorvoegsel}-${lokaleNaam(klasse)}`);
  voegToe(s.spec, shape, t('rdf', 'type'), t('sh', 'NodeShape'));
  voegToe(s.spec, shape, t('rdfs', 'label'), nl(label));
  voegToe(s.spec, shape, t('sh', 'targetClass'), iri(klasse));
  voegToe(s.spec, houder, t('dct', 'conformsTo'), iri(shape));
  return shape;
}

/** Remove node shapes of `houder` that hold nothing any more. */
function ruimShapesOp(s: Specificatie, houder: string): void {
  for (const shape of s.spec.getObjects(houder, t('dct', 'conformsTo'), null)) {
    if (!s.spec.has(quad(shape.value, NS.rdf + 'type', NS.sh + 'NodeShape'))) continue;
    if (s.spec.getObjects(shape, t('sh', 'property'), null).length > 0 || s.spec.getObjects(shape, t('sh', 'rule'), null).length > 0) continue;
    verwijderBron(s.spec, shape.value);
    verwijderVerwijzingen(s.spec, shape.value);
  }
}

const quad = (a: string, b: string, c: string) => ({ subject: iri(a), predicate: iri(b), object: iri(c), graph: { termType: 'DefaultGraph', value: '' } }) as never;

const klasseNaam = (s: Specificatie, klasse: string): string => s.tekst(klasse, t('skos', 'prefLabel')) || lokaleNaam(klasse);

// --- 3.1 new specification ----------------------------------------------------------------------

/** `nieuweSpecificatie`: package, agreement and data product, empty but for the title (PSA 4.1). */
export function vulNieuw(s: Specificatie, naam: string): void {
  const basis = slug(naam);
  const pakket = nieuweIri(s, `pakket-${basis}`);
  const gdo = nieuweIri(s, `gdo-${basis}`);
  const dp = nieuweIri(s, `dp-${basis}`);
  voegToe(s.spec, pakket, t('rdf', 'type'), t('dct', 'Standard'));
  zetTekst(s.spec, pakket, t('dct', 'title'), naam);
  voegToe(s.spec, gdo, t('rdf', 'type'), t('odrl', 'Agreement'));
  voegToe(s.spec, gdo, t('odrl', 'uid'), iri(gdo));
  const toestemming = nieuweKnoop();
  voegToe(s.spec, gdo, t('odrl', 'permission'), toestemming);
  voegToe(s.spec, toestemming, t('odrl', 'target'), iri(dp));
  voegToe(s.spec, toestemming, t('odrl', 'action'), t('odrl', 'use'));
  voegToe(s.spec, dp, t('rdf', 'type'), t('dcat', 'Dataset'));
  voegToe(s.spec, dp, t('dct', 'conformsTo'), iri(pakket));
  rondAf(s);
}

// --- 3.2 agreement ------------------------------------------------------------------------------

export function wijzigAfspraak(s: Specificatie, invoer: AfspraakInvoer): Gewijzigd {
  const { pakket, gdo, dataproduct } = s;
  if (!pakket || !gdo || !dataproduct) throw dienstFout('intern', 'De specificatie heeft geen pakket, overeenkomst of dataproduct.');
  zetTekst(s.spec, pakket.value, t('dct', 'title'), invoer.pakketTitel);
  zetIri(s.spec, pakket.value, t('dct', 'creator'), invoer.maker);
  zetIri(s.spec, gdo.value, t('odrl', 'assigner'), invoer.leverancier);
  zetIri(s.spec, gdo.value, t('odrl', 'assignee'), invoer.afnemer);
  zetTekst(s.spec, dataproduct.value, t('dct', 'title'), invoer.titel);
  zetTekst(s.spec, dataproduct.value, t('dct', 'description'), invoer.beschrijving);
  zetIri(s.spec, dataproduct.value, t('dct', 'publisher'), invoer.uitgever);
  return { id: dataproduct.value, ids: [pakket.value, gdo.value, dataproduct.value], onderdelen: ['afspraak', 'export'] };
}

/** A party is a foaf:Agent with foaf:name in the package (ADR 0006); its IRI comes from the name. */
export function maakPartij(s: Specificatie, naam: string): Gewijzigd {
  const id = nieuweIri(s, partijnaam(naam));
  voegToe(s.spec, id, t('rdf', 'type'), t('foaf', 'Agent'));
  voegToe(s.spec, id, t('foaf', 'name'), getypt(naam.trim(), 'string'));
  return { id, ids: [id], onderdelen: ['afspraak'] };
}

export function zetOutput(s: Specificatie, attributen: Id[]): Gewijzigd {
  const dp = s.dataproduct?.value;
  if (!dp) throw dienstFout('intern', 'De specificatie heeft geen dataproduct.');
  for (const a of attributen) if (!s.attributen.has(a)) throw dienstFout('onbekend-id', 'Onbekend attribuut.');
  const voorheen = [...s.attributen.values()].filter((a) => a.output).map((a) => a.iri);
  for (const shape of s.outputShapes) s.spec.removeQuads(s.spec.getQuads(shape, t('sh', 'property'), null, null));
  for (const a of attributen) {
    const info = s.attributen.get(a);
    if (!info?.definitie || !info.gegevensverzameling) continue;
    const shape = nodeShape(s, dp, info.gegevensverzameling, 'Output', `${klasseNaam(s, info.gegevensverzameling)} in de output`);
    voegToe(s.spec, shape, t('sh', 'property'), iri(info.definitie));
  }
  ruimShapesOp(s, dp);
  return { id: dp, ids: [...new Set([dp, ...voorheen, ...attributen])], onderdelen: ['afspraak', 'stroom', 'attribuut', 'export'] };
}

// --- 3.3 streams --------------------------------------------------------------------------------

/** Put the definitions of `attributen` in the stream's node shapes, and take out the others. */
function zetStroomAttributen(s: Specificatie, stroom: string, kanaal: Kanaal, naam: string, attributen: Id[]): void {
  const shapes = s.spec.getObjects(stroom, t('dct', 'conformsTo'), null).map((x) => x.value);
  const definities = new Set([...s.attributen.values()].map((a) => a.definitie).filter((d): d is string => d !== null));
  const gewenst = new Set(attributen.map((a) => s.attributen.get(a)?.definitie).filter((d): d is string => !!d));
  for (const shape of shapes) {
    for (const p of s.spec.getObjects(shape, t('sh', 'property'), null)) {
      if (definities.has(p.value) && !gewenst.has(p.value)) s.spec.removeQuads(s.spec.getQuads(shape, t('sh', 'property'), p, null));
    }
  }
  const voorvoegsel = isExtern(kanaal) ? 'Extern' : 'Herkomst';
  for (const a of attributen) {
    const info = s.attributen.get(a);
    if (!info) throw dienstFout('onbekend-id', 'Onbekend attribuut.');
    if (!info.definitie || !info.gegevensverzameling) continue;
    const shape = nodeShape(s, stroom, info.gegevensverzameling, voorvoegsel, `${klasseNaam(s, info.gegevensverzameling)} in de stroom ${naam}`);
    voegToe(s.spec, shape, t('sh', 'property'), iri(info.definitie));
  }
  ruimShapesOp(s, stroom);
}

function schrijfStroom(s: Specificatie, id: string, invoer: StroomInvoer): void {
  voegToe(s.spec, id, t('rdf', 'type'), t('dcat', 'Dataset'));
  zetTekst(s.spec, id, t('dct', 'title'), invoer.naam);
  zetTekst(s.spec, id, t('dct', 'description'), invoer.beschrijving);
  zetIri(s.spec, id, t('dct', 'type'), NS.stroom + STROOMTYPE[invoer.type]);
  zetIri(s.spec, id, t('dct', 'publisher'), invoer.uitgever);
  zetStroomAttributen(s, id, invoer.type, invoer.naam, invoer.attributen);
}

export function maakStroom(s: Specificatie, invoer: StroomInvoer): Gewijzigd {
  const dp = s.dataproduct?.value;
  if (!dp) throw dienstFout('intern', 'De specificatie heeft geen dataproduct.');
  const id = nieuweIri(s, `stroom-${slug(invoer.naam)}`);
  voegToe(s.spec, dp, t('prov', 'wasDerivedFrom'), iri(id));
  schrijfStroom(s, id, invoer);
  return { id, ids: [id, ...invoer.attributen], onderdelen: ['stroom', 'attribuut', 'eis', 'afspraak'] };
}

export function wijzigStroom(s: Specificatie, id: Id, invoer: StroomInvoer): Gewijzigd {
  const voorheen = s.leesStroom(id).invoer.attributen;
  schrijfStroom(s, id, invoer);
  return { id, ids: [...new Set([id, ...voorheen, ...invoer.attributen])], onderdelen: ['stroom', 'attribuut', 'eis', 'afspraak'] };
}

export function verwijderStroom(s: Specificatie, id: Id): Gewijzigd {
  const stroom = s.leesStroom(id);
  for (const shape of s.spec.getObjects(id, t('dct', 'conformsTo'), null)) {
    if (!s.spec.has(quad(shape.value, NS.rdf + 'type', NS.sh + 'NodeShape'))) continue;
    verwijderBron(s.spec, shape.value);
    verwijderVerwijzingen(s.spec, shape.value);
  }
  verwijderBron(s.spec, id);
  verwijderVerwijzingen(s.spec, id);
  return { id, ids: [id, ...stroom.invoer.attributen, ...stroom.eisen.map((e) => e.id)], onderdelen: ['stroom', 'attribuut', 'eis', 'afspraak'] };
}

// --- 3.4 data collections and attributes -----------------------------------------------------------

export function maakGegevensverzameling(s: Specificatie, invoer: GegevensverzamelingInvoer): Gewijzigd {
  const id = nieuweIri(s, klassenaam(invoer.naam));
  voegToe(s.spec, id, t('rdf', 'type'), t('rdfs', 'Class'));
  return wijzigGegevensverzameling(s, id, invoer);
}

export function wijzigGegevensverzameling(s: Specificatie, id: Id, invoer: GegevensverzamelingInvoer): Gewijzigd {
  zetTekst(s.spec, id, t('skos', 'prefLabel'), invoer.naam);
  zetTekst(s.spec, id, t('skos', 'definition'), invoer.definitie);
  return { id, ids: [id], onderdelen: ['gegevensverzameling'] };
}

/** The class goes; attributes and shapes that refer to it stay and get a message (API 1 point 5). */
export function verwijderGegevensverzameling(s: Specificatie, id: Id): Gewijzigd {
  const attributen = [...s.attributen.values()].filter((a) => a.gegevensverzameling === id).map((a) => a.iri);
  verwijderBron(s.spec, id);
  return { id, ids: [id, ...attributen], onderdelen: ['gegevensverzameling', 'attribuut'] };
}

/** The definition (attribute definition, PSA 4.1) and the attribute itself, from the form. */
function schrijfAttribuut(s: Specificatie, id: string, def: string, invoer: AttribuutInvoer): void {
  voegToe(s.spec, id, t('rdf', 'type'), t('rdf', 'Property'));
  zetTekst(s.spec, id, t('skos', 'prefLabel'), invoer.naam);
  zetTekst(s.spec, id, t('skos', 'definition'), invoer.definitie);
  const metEenheid = invoer.datatype === 'hoeveelheid' || invoer.datatype === 'bedrag';
  const grootheid = invoer.datatype === 'bedrag' ? (invoer.grootheid ?? VALUTA) : invoer.grootheid;
  zetIri(s.spec, id, t('qudt', 'hasQuantityKind'), metEenheid ? (grootheid ?? null) : null);
  zetIri(s.spec, id, t('qudt', 'unit'), metEenheid ? (invoer.eenheid ?? null) : null);
  // DM-067: a Hoeveelheid without quantity kind and unit stays a Hoeveelheid (with a message).
  if (invoer.datatype === 'hoeveelheid' && !invoer.grootheid && !invoer.eenheid) s.geheugen.hoeveelheden.add(id);
  else s.geheugen.hoeveelheden.delete(id);
  // Aquo (B31): the attribute is also an iop:Variable when it has an Aquo characteristic.
  const aquo = Object.entries(invoer.aquo ?? {}).filter(([, v]) => v);
  for (const [k, p] of Object.entries(AQUO)) zetIri(s.spec, id, p, (invoer.aquo as Record<string, string | undefined> | undefined)?.[k] ?? null);
  s.spec.removeQuads(s.spec.getQuads(id, t('rdf', 'type'), t('iop', 'Variable'), null));
  if (aquo.length > 0) voegToe(s.spec, id, t('rdf', 'type'), t('iop', 'Variable'));

  // The definition as a property shape: datatype or class, cardinality, judgement.
  const houders = s.spec.getSubjects(t('sh', 'property'), def, null);
  // Concepts of a list the app does not know (from an imported package) stay as they were.
  const oudeBron = s.spec.getObjects(def, t('dct', 'source'), null)[0]?.value;
  const oudeBegrippen = leesLijst(s.spec, s.spec.getObjects(def, t('sh', 'in'), null)[0]);
  verwijderBron(s.spec, def);
  for (const h of houders) voegToe(s.spec, h, t('sh', 'property'), iri(def));
  voegToe(s.spec, def, t('rdf', 'type'), t('sh', 'PropertyShape'));
  voegToe(s.spec, def, t('sh', 'path'), iri(id));
  const xsd = XSD_VAN[invoer.datatype];
  if (xsd) voegToe(s.spec, def, t('sh', 'datatype'), iri(NS.xsd + xsd));
  if (invoer.datatype === 'verwijzing' && invoer.verwijstNaar) {
    voegToe(s.spec, def, t('sh', 'class'), iri(invoer.verwijstNaar));
    voegToe(s.spec, def, t('sh', 'nodeKind'), t('sh', 'IRI'));
  }
  if (invoer.datatype === 'waardelijst' && invoer.waardelijst) {
    // PSA 4.1: sh:in with the concepts of the skos:ConceptScheme, and dct:source to the list.
    const lijst = waardelijst(invoer.waardelijst);
    const begrippen = lijst ? lijst.begrippen.map((b) => iri(b.id)) : oudeBron === invoer.waardelijst ? (oudeBegrippen as RDF.Quad_Object[]) : [];
    if (begrippen.length > 0) zetLijst(s.spec, def, t('sh', 'in'), begrippen);
    voegToe(s.spec, def, t('dct', 'source'), iri(invoer.waardelijst));
  }
  if (invoer.verplicht) voegToe(s.spec, def, t('sh', 'minCount'), getypt('1', 'integer'));
  if (!invoer.meerdereWaarden) voegToe(s.spec, def, t('sh', 'maxCount'), getypt('1', 'integer'));
  if (invoer.datatype === 'tekst' && invoer.eenTeken) voegToe(s.spec, def, t('sh', 'maxLength'), getypt('1', 'integer'));
  voegToe(s.spec, def, t('sh', 'severity'), t('sh', SEVERITY[invoer.oordeelBijFout]));
}

/** IRI of the definition: `def-` plus the variable name, next to the attribute (as in the example). */
const definitieIri = (attribuut: string): string => attribuut.slice(0, attribuut.length - lokaleNaam(attribuut).length) + 'def-' + lokaleNaam(attribuut);

export function variabelenaamVoor(s: Specificatie, naam: string): string {
  const namen = new Set([...s.attributen.keys()].map(lokaleNaam));
  return uniek(variabelenaamUit(naam), (k) => !namen.has(k) && !bestaat(s, s.namespace + k), '_');
}

export function maakAttribuut(s: Specificatie, invoer: AttribuutInvoer): Gewijzigd {
  const id = s.namespace + variabelenaamVoor(s, invoer.naam);
  zetIri(s.werkbestand, id, t('dm', 'gegevensverzameling'), invoer.gegevensverzameling || null);
  schrijfAttribuut(s, id, definitieIri(id), invoer);
  return { id, ids: [id], onderdelen: ['attribuut', 'gegevensverzameling'] };
}

export function wijzigAttribuut(s: Specificatie, id: Id, invoer: AttribuutInvoer): Gewijzigd {
  const info = s.attributen.get(id);
  if (!info) throw dienstFout('onbekend-id', 'Onbekend attribuut.');
  const def = info.definitie ?? definitieIri(id);
  const oud = info.gegevensverzameling;
  schrijfAttribuut(s, id, def, invoer);
  zetIri(s.werkbestand, id, t('dm', 'gegevensverzameling'), invoer.gegevensverzameling || null);
  if (oud && invoer.gegevensverzameling && oud !== invoer.gegevensverzameling) {
    // Move the definition to the node shapes of the new data collection, in the same streams.
    for (const shape of s.spec.getSubjects(t('sh', 'property'), def, null)) {
      const houder = s.spec.getSubjects(t('dct', 'conformsTo'), shape, null)[0];
      s.spec.removeQuads(s.spec.getQuads(shape, t('sh', 'property'), iri(def), null));
      if (!houder) continue;
      const voorvoegsel = lokaleNaam(shape.value).split('-')[0] ?? 'Herkomst';
      const naam = s.tekst(houder, t('dct', 'title'));
      const label = voorvoegsel === 'Output' ? `${klasseNaam(s, invoer.gegevensverzameling)} in de output` : `${klasseNaam(s, invoer.gegevensverzameling)} in de stroom ${naam}`;
      voegToe(s.spec, nodeShape(s, houder.value, invoer.gegevensverzameling, voorvoegsel, label), t('sh', 'property'), iri(def));
      ruimShapesOp(s, houder.value);
    }
  }
  return { id, ids: [id], onderdelen: ['attribuut', 'gegevensverzameling', 'stroom', 'eis', 'afleidingsregel'] };
}

/** Why a variable name cannot be used, or null (Vocabulaire 4.1, API 1 point 5). */
export function variabelenaamFout(s: Specificatie, id: Id, naam: string): string | null {
  if (!isVariabelenaam(naam)) {
    if ((SJABLOONNAMEN as readonly string[]).includes(naam)) return `${naam} is gereserveerd: de controles gebruiken die naam zelf, dus kan het geen variabelenaam zijn.`;
    return GERESERVEERD.includes(naam)
      ? `${naam} is een gereserveerd woord in formules en kan geen variabelenaam zijn.`
      : 'Een variabelenaam begint met een kleine letter en bevat alleen kleine letters, cijfers en _.';
  }
  if (!inNamespace(s, id)) {
    return `De variabelenaam van ${s.naam(id)} is niet te wijzigen: het attribuut heeft een IRI buiten de namespace van de specificatie (${s.namespace}), en een nieuwe naam zou een IRI in die andere namespace maken.`;
  }
  const ander = [...s.attributen.keys()].find((a) => a !== id && lokaleNaam(a) === naam);
  if (ander) return `De variabelenaam ${naam} is al in gebruik bij ${s.naam(ander)}.`;
  return null;
}

/** The attribute IRI is the namespace of the specification plus its variable name (PSA 4.1). */
const inNamespace = (s: Specificatie, id: Id): boolean => id.startsWith(s.namespace) && id.length - lokaleNaam(id).length === s.namespace.length;

/** Replace a variable name in formula text, only as a whole name. */
const regexTekst = (x: string): string => x.replace(/[.*+?^$|()[\]{}\\]/g, '\\$&');
const vervangNaam = (tekst: string, oud: string, nieuw: string): string =>
  tekst.replace(new RegExp('(?<![A-Za-z0-9_])' + regexTekst(oud) + '(?![A-Za-z0-9_])', 'g'), () => nieuw);

/**
 * Replace a prefixed name `p:oud` in SPARQL by `p:nieuw`, only as a whole name. A local name
 * may contain `-` and `.` (not at the end), so those count as part of the name, and a name
 * must not follow another name character or `:`.
 */
const vervangPrefixNaam = (tekst: string, oud: string, nieuw: string): string =>
  tekst.replace(new RegExp('(?<![A-Za-z0-9_\\-.:])' + regexTekst(oud) + '(?![A-Za-z0-9_\\-:]|\\.[A-Za-z0-9_\\-:])', 'g'), () => nieuw);

/** Prefix -> namespace for a SPARQL text: the sh:declare of its sh:prefixes (with owl:imports) and its own PREFIX lines. */
function prefixenVan(s: Specificatie, knoop: RDF.Term, tekst: string): Map<string, string> {
  const uit = new Map<string, string>();
  const regels = s.spec.getObjects(knoop, t('sh', 'prefixes'), null).map((n) => prefixRegels(s.spec, n));
  for (const m of [...regels, tekst].join('\n').matchAll(/PREFIX\s+([A-Za-z][\w.-]*)?:\s*<([^>]*)>/gi)) uit.set(m[1] ?? '', m[2] ?? '');
  return uit;
}

/** Rename attribute `id` to `nieuw` in one SPARQL text: prefixed names for every prefix, `<iri>`, `?oud` and `$oud`. */
function hernoemInSparql(tekst: string, prefixen: Map<string, string>, id: string, nieuw: string, oud: string, naam: string): string {
  let uit = tekst;
  for (const [p, ns] of prefixen) {
    if (!id.startsWith(ns) || !nieuw.startsWith(ns)) continue;
    uit = vervangPrefixNaam(uit, `${p}:${id.slice(ns.length)}`, `${p}:${nieuw.slice(ns.length)}`);
  }
  uit = vervangNaam(vervangNaam(uit, `?${oud}`, `?${naam}`), `$${oud}`, `$${naam}`);
  return uit.split(`<${id}>`).join(`<${nieuw}>`);
}

/**
 * PSA 4.1: change the local name of the attribute IRI and adapt all formulas, the SPARQL
 * of requirements and rules, test data and the working file. The new IRI replaces the old one.
 */
export function wijzigVariabelenaam(s: Specificatie, id: Id, naam: string): Gewijzigd & { aangepast: string[] } {
  const info = s.attributen.get(id);
  if (!info) throw dienstFout('onbekend-id', 'Onbekend attribuut.');
  const fout = variabelenaamFout(s, id, naam);
  if (fout) throw dienstFout('intern', fout);
  const oud = lokaleNaam(id);
  const nieuw = s.namespace + naam;
  if (nieuw === id) return { id, ids: [id], onderdelen: ['attribuut'], aangepast: [] };
  const aangepast = new Set<string>();
  // SPARQL and the formulas, before the IRIs change.
  const sparqlLiteral = (x: RDF.Term) => x.termType === 'Literal';
  for (const p of [t('sh', 'select'), t('sh', 'construct')]) {
    for (const q of s.spec.getQuads(null, p, null, null).filter((q) => sparqlLiteral(q.object))) {
      const tekst = q.object.value;
      const nieuweTekst = hernoemInSparql(tekst, prefixenVan(s, q.subject, tekst), id, nieuw, oud, naam);
      if (nieuweTekst === tekst) continue;
      s.spec.removeQuad(q);
      s.spec.addQuad(q.subject, q.predicate, getypt(nieuweTekst, 'string'));
      const eigenaar = p.value === NS.sh + 'select' ? s.spec.getSubjects(t('sh', 'sparql'), q.subject, null)[0]?.value : q.subject.value;
      if (eigenaar) aangepast.add(eigenaar);
    }
  }
  for (const p of [t('dm', 'formule'), t('dm', 'voorwaarde')]) {
    for (const q of s.werkbestand.getQuads(null, p, null, null)) {
      const tekst = vervangNaam(q.object.value, oud, naam);
      if (tekst === q.object.value) continue;
      s.werkbestand.removeQuad(q);
      s.werkbestand.addQuad(q.subject, q.predicate, getypt(tekst, 'string'));
      aangepast.add(q.subject.value);
      if (p.value === NS.dm + 'formule') zetTekst(s.spec, q.subject.value, t('rdfs', 'comment'), `Formule: ${tekst}`);
    }
  }
  const def = info.definitie;
  if (s.geheugen.hoeveelheden.delete(id)) s.geheugen.hoeveelheden.add(nieuw);
  // Test data stores are shared between copies (DM-083): rename in a copy of each.
  for (const [pad, store] of s.data) s.data.set(pad, new Store(store.getQuads(null, null, null, null)));
  for (const store of [s.spec, s.bewerkManifest(), s.werkbestand, ...s.data.values()]) {
    hernoem(store, id, nieuw);
    if (def && def === definitieIri(id)) hernoem(store, def, definitieIri(nieuw));
  }
  return { id: nieuw, ids: [id, nieuw, ...aangepast], onderdelen: ['attribuut', 'stroom', 'eis', 'afleidingsregel', 'testgegevens'], aangepast: [...aangepast] };
}

export function verwijderAttribuut(s: Specificatie, id: Id): Gewijzigd {
  const info = s.attributen.get(id);
  if (!info) throw dienstFout('onbekend-id', 'Onbekend attribuut.');
  const betrokken = s.verwijzingenNaar(id).map((v) => v.id);
  if (info.definitie) {
    verwijderBron(s.spec, info.definitie);
    verwijderVerwijzingen(s.spec, info.definitie);
  }
  verwijderBron(s.spec, id);
  verwijderBron(s.werkbestand, id);
  s.geheugen.hoeveelheden.delete(id);
  for (const shape of [...s.stromen.map((x) => x.iri), s.dataproduct?.value ?? '']) if (shape) ruimShapesOp(s, shape);
  return { id, ids: [id, ...betrokken], onderdelen: ['attribuut', 'gegevensverzameling', 'stroom', 'eis', 'afleidingsregel', 'afspraak'] };
}

// --- 3.5 requirements ---------------------------------------------------------------------------

const GRENZEN = new Set(['minInclusive', 'maxInclusive', 'minExclusive', 'maxExclusive'].map((x) => NS.sh + x));

/**
 * A bound of a date attribute as typed: "16-12-2026" or "2026-12-16" (with a time for a
 * date with time) to xsd:date or xsd:dateTime; null if it is not a date (DM-047).
 */
export function datumLiteral(tekst: string, datatype: string): RDF.Literal | null {
  const s = tekst.trim();
  const nl = /^(\d{1,2})-(\d{1,2})-(\d{4})(.*)$/.exec(s);
  const iso = nl ? `${nl[3]}-${(nl[2] ?? '').padStart(2, '0')}-${(nl[1] ?? '').padStart(2, '0')}${(nl[4] ?? '').replace(/^ +/, 'T')}` : s;
  if (datatype === NS.xsd + 'date' && /^\d{4}-\d{2}-\d{2}$/.test(iso)) return getypt(iso, 'date');
  if (datatype === NS.xsd + 'dateTime' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/.test(iso)) {
    return getypt(/T\d{2}:\d{2}(Z|[+-]|$)/.test(iso) ? iso.replace(/(T\d{2}:\d{2})/, '$1:00') : iso, 'dateTime');
  }
  return null;
}

/**
 * A parameter value as typed in the form, to the RDF term on the requirement. Whatever is
 * typed is saved (PSA 8.1); a value that is no number or date stays text and gets a message
 * from the metashapes at its field (DM-047). `datatype`: of the tested attribute.
 */
function parameterWaarde(p: CatalogusParameter, waarde: string | boolean, datatype?: string): RDF.Quad_Object[] {
  if (typeof waarde === 'boolean') return [getypt(String(waarde), 'boolean')];
  const tekst = waarde.trim();
  if (!tekst) return [];
  if (datatype && GRENZEN.has(p.pad)) {
    const datum = datumLiteral(tekst, datatype);
    if (datum) return [datum];
  }
  switch (p.soort) {
    case 'getal':
      return [getalLiteral(tekst) ?? getypt(tekst, 'string')];
    case 'datum':
      return [getypt(tekst, 'date')];
    case 'attribuut':
      return [iri(tekst)];
    default:
      return [getypt(tekst, 'string')];
  }
}

const NUMERIEK = new Set(['integer', 'decimal', 'double', 'float', 'int', 'long', 'short', 'byte', 'nonNegativeInteger', 'positiveInteger', 'nonPositiveInteger', 'negativeInteger'].map((x) => NS.xsd + x));
const JA = new Set(['ja', 'true', 'waar', '1']);
const NEE = new Set(['nee', 'false', 'onwaar', '0']);

/**
 * A required or allowed value (sh:hasValue, sh:in) as typed, in the datatype of the tested
 * attribute: SHACL compares term by term, so 3 for a decimal attribute must be 3 as decimal
 * (DM-077). What does not fit stays as it was typed and gets a message from the metashape
 * eis-waarde-datatype. Null: the attribute has no datatype; the caller decides.
 */
function waardeVoorAttribuut(tekst: string, datatype: string | undefined): RDF.Quad_Object | null {
  if (!datatype) return null;
  const lokaal = datatype.slice(NS.xsd.length);
  if (datatype === NS.xsd + 'boolean') {
    const w = tekst.trim().toLowerCase();
    if (JA.has(w)) return getypt('true', 'boolean');
    if (NEE.has(w)) return getypt('false', 'boolean');
    return getypt(tekst, 'string');
  }
  if (datatype === NS.xsd + 'date' || datatype === NS.xsd + 'dateTime') return datumLiteral(tekst, datatype) ?? getypt(tekst, 'string');
  if (NUMERIEK.has(datatype)) {
    const getal = getalLiteral(tekst);
    if (!getal) return getypt(tekst, 'string');
    // A decimal number for a whole-number attribute stays decimal, so the message shows.
    if (getal.datatype.value === NS.xsd + 'decimal' && datatype !== NS.xsd + 'decimal' && datatype !== NS.xsd + 'double' && datatype !== NS.xsd + 'float') return getal;
    return getypt(getal.value, lokaal);
  }
  return datatype.startsWith(NS.xsd) ? getypt(tekst, lokaal) : null;
}

/** The stream a requirement belongs to (PSA 4.3, 5.3): by the stream type of its kind. */
function stroomVoorEis(s: Specificatie, invoer: EisInvoer, typen: Kanaal[]): { iri: string; kanaal: Kanaal; naam: string } | null {
  const opgevraagd = Object.values(invoer.parameters).find((v): v is string => typeof v === 'string' && s.attributen.has(v));
  const kandidaten = [opgevraagd, invoer.getoetstAttribuut].filter((a): a is string => !!a);
  for (const a of typen.includes('Bericht') ? [invoer.getoetstAttribuut] : kandidaten) {
    const stroom = a ? s.attributen.get(a)?.input.find((x) => x.kanaal !== null && typen.includes(x.kanaal)) : undefined;
    if (stroom?.kanaal) return { iri: stroom.iri, kanaal: stroom.kanaal, naam: s.tekst(stroom.iri, t('dct', 'title')) };
  }
  return null;
}

/** The SPARQL of a requirement from its template (Vocabulaire 3.1), or null if the input is not complete. */
function eisSparql(s: Specificatie, soortSjabloon: string, invoer: EisInvoer, varNamen: CatalogusParameter[], verkort: (x: string) => string): string | null {
  const opNaam = new Map([...s.attributen.keys()].map((a) => [lokaleNaam(a), a]));
  if (soortSjabloon === 'consistentiecontrole') {
    const p = varNamen.find((x) => x.varName === 'voorwaarde');
    const tekst = p ? invoer.parameters[p.sleutel] : undefined;
    if (typeof tekst !== 'string' || !tekst.trim()) return null;
    const o = ontleedVoorwaarde(tekst);
    if (!o.ok || o.variabelen.some((v) => !opNaam.has(v))) return null;
    const getoetst = invoer.getoetstAttribuut ? lokaleNaam(invoer.getoetstAttribuut) : null;
    const gebruikt = o.variabelen
      .filter((v) => v !== getoetst)
      .map((v) => ({ iri: verkort(opNaam.get(v) ?? ''), variabele: v }));
    // DM-030: bind the tested attribute when the condition uses it.
    const bindGetoetst = getoetst !== null && o.variabelen.includes(getoetst) ? getoetst : false;
    return vulIn(sjabloon(soortSjabloon), { getoetst: bindGetoetst, gebruikt: lijst(gebruikt), voorwaarde: metFunctienamen(o.sparql, verkort) });
  }
  const context: Record<string, string> = {};
  for (const p of varNamen) {
    const w = invoer.parameters[p.sleutel];
    if (typeof w !== 'string' || !w) return null;
    context[p.varName ?? p.sleutel] = p.soort === 'attribuut' ? verkort(w) : w;
  }
  return vulIn(sjabloon(soortSjabloon), context);
}

function schrijfEis(s: Specificatie, id: string, invoer: EisInvoer): void {
  const soort = s.catalogus.find((k) => k.id === invoer.soort) ?? null;
  // Everything a form can set; the rest of the requirement (dct:requires) is derived.
  const parameterPaden = new Set(s.catalogus.flatMap((k) => k.parameters.map((p) => p.pad)).filter((p) => p.startsWith(NS.sh)));
  for (const q of s.spec.getQuads(id, null, null, null)) {
    if (parameterPaden.has(q.predicate.value)) {
      s.spec.removeQuad(q);
      if (q.object.termType === 'BlankNode') verwijderBron(s.spec, q.object);
    }
  }
  // An existing requirement keeps its sh:prefixes (ADR 0011 point 4).
  const eerderePrefixen = s.spec.getObjects(id, t('sh', 'sparql'), null).flatMap((c) => s.spec.getObjects(c, t('sh', 'prefixes'), null))[0];
  for (const c of s.spec.getObjects(id, t('sh', 'sparql'), null)) if (c.termType === 'BlankNode') verwijderBron(s.spec, c);
  zet(s.spec, id, t('sh', 'sparql'), null);
  voegToe(s.spec, id, t('rdf', 'type'), t('sh', 'PropertyShape'));
  voegToe(s.spec, id, t('rdf', 'type'), t('dqv', 'Metric'));
  zetTekst(s.spec, id, t('sh', 'name'), invoer.naam);
  zetIri(s.spec, id, t('sh', 'path'), invoer.getoetstAttribuut);
  zetIri(s.spec, id, t('sh', 'severity'), NS.sh + SEVERITY[invoer.oordeel]);
  zetTekst(s.spec, id, t('sh', 'message'), invoer.melding);
  zetTekst(s.spec, id, t('dct', 'description'), invoer.doel);
  zetIri(s.spec, id, t('dqv', 'inDimension'), invoer.dimensie);
  zet(s.werkbestand, id, t('dm', 'voorwaarde'), null);
  zetIri(s.werkbestand, id, t('dct', 'type'), soort?.id ?? null);

  // Place it in the node shape of its stream (shapes.ttl or shapes-extern.ttl, PSA 5.1).
  s.spec.removeQuads(s.spec.getQuads(null, t('sh', 'property'), iri(id), null));
  const stroom = soort ? stroomVoorEis(s, invoer, soort.stroomtypen) : null;
  const klasse = invoer.getoetstAttribuut ? s.attributen.get(invoer.getoetstAttribuut)?.gegevensverzameling : null;
  if (stroom && klasse) {
    const voorvoegsel = isExtern(stroom.kanaal) ? 'Extern' : 'Herkomst';
    voegToe(s.spec, nodeShape(s, stroom.iri, klasse, voorvoegsel, `${klasseNaam(s, klasse)} in de stroom ${stroom.naam}`), t('sh', 'property'), iri(id));
  }
  if (!soort) return;

  // The constraint: SHACL parameters, or SPARQL from the template.
  const sjabloonIri = soort.sjabloon ? sjabloonNaam(soort.sjabloon) : null;
  const definitie = invoer.getoetstAttribuut ? s.attributen.get(invoer.getoetstAttribuut)?.definitie : null;
  const datatype = definitie ? s.spec.getObjects(definitie, t('sh', 'datatype'), null)[0]?.value : undefined;
  for (const p of soort.parameters) {
    const w = invoer.parameters[p.sleutel];
    if (w === undefined) continue;
    if (p.pad === NS.dm + 'voorwaarde') {
      if (typeof w === 'string' && w.trim()) zet(s.werkbestand, id, t('dm', 'voorwaarde'), getypt(w.trim(), 'string'));
      continue;
    }
    if (p.pad.startsWith(NS.dm)) continue;
    if (p.pad === NS.sh + 'in' && typeof w === 'string') {
      const leden = w.split(';').map((x) => x.trim()).filter(Boolean);
      if (leden.length) zetLijst(s.spec, id, t('sh', 'in'), leden.map((x) => (s.attributen.has(x) || /^https?:/.test(x) ? iri(x) : waardeVoorAttribuut(x, datatype) ?? getalLiteral(x) ?? getypt(x, 'string'))));
      continue;
    }
    if (p.pad === NS.sh + 'hasValue' && typeof w === 'string' && w.trim()) {
      const x = w.trim();
      voegToe(s.spec, id, t('sh', 'hasValue'), s.attributen.has(x) || /^https?:/.test(x) ? iri(x) : (waardeVoorAttribuut(x, datatype) ?? getalLiteral(x) ?? getypt(x, 'string')));
      continue;
    }
    for (const o of parameterWaarde(p, w, datatype)) voegToe(s.spec, id, iri(p.pad), o);
  }
  if (sjabloonIri) {
    const knoop = eerderePrefixen ?? iri(prefixen(s, isExtern(stroom?.kanaal ?? null)));
    const w = schrijver(s, knoop);
    const sparql = eisSparql(s, sjabloonIri, invoer, soort.parameters.filter((p) => p.varName), w.naam);
    if (sparql !== null) {
      w.bevestig();
      const c = nieuweKnoop();
      voegToe(s.spec, id, t('sh', 'sparql'), c);
      voegToe(s.spec, c, t('sh', 'prefixes'), knoop);
      voegToe(s.spec, c, t('sh', 'select'), getypt(sparql, 'string'));
    }
  }
}

export function maakEis(s: Specificatie, invoer: EisInvoer): Gewijzigd {
  const id = nieuweIri(s, `eis-${slug(invoer.naam || 'eis')}`);
  schrijfEis(s, id, invoer);
  return { id, ids: [id, ...(invoer.getoetstAttribuut ? [invoer.getoetstAttribuut] : [])], onderdelen: ['eis', 'stroom', 'attribuut', 'afleidingsregel'] };
}

export function wijzigEis(s: Specificatie, id: Id, invoer: EisInvoer): Gewijzigd {
  if (!s.eisen.has(id)) throw dienstFout('onbekend-id', 'Onbekende eis.');
  const voorheen = s.eisen.get(id)?.pad;
  schrijfEis(s, id, invoer);
  const ids = [id, voorheen, invoer.getoetstAttribuut].filter((x): x is string => !!x);
  return { id, ids: [...new Set(ids)], onderdelen: ['eis', 'stroom', 'attribuut', 'afleidingsregel'] };
}

export function bevestigZin(s: Specificatie, id: Id, bevestigd: boolean): Gewijzigd {
  if (!s.eisen.has(id)) throw dienstFout('onbekend-id', 'Onbekende eis.');
  // The sentence itself, so the tick goes off by itself when the requirement changes (ADR 0006).
  zet(s.werkbestand, id, t('dm', 'bevestigdeZin'), bevestigd ? getypt(zinEis(s, id), 'string') : null);
  return { id, ids: [id], onderdelen: ['eis'] };
}

export function verwijderEis(s: Specificatie, id: Id): Gewijzigd {
  if (!s.eisen.has(id)) throw dienstFout('onbekend-id', 'Onbekende eis.');
  const betrokken = s.verwijzingenNaar(id).map((v) => v.id);
  const pad = s.eisen.get(id)?.pad;
  verwijderBron(s.spec, id);
  verwijderVerwijzingen(s.spec, id);
  verwijderBron(s.werkbestand, id);
  for (const x of s.stromen) ruimShapesOp(s, x.iri);
  return { id, ids: [id, ...betrokken, ...(pad ? [pad] : [])], onderdelen: ['eis', 'stroom', 'attribuut', 'afleidingsregel', 'testgeval'] };
}

// --- 3.7 derivation rules --------------------------------------------------------------------------

function schrijfRegel(s: Specificatie, id: string, invoer: AfleidingsregelInvoer): void {
  voegToe(s.spec, id, t('rdf', 'type'), t('sh', 'SPARQLRule'));
  zetTekst(s.spec, id, t('rdfs', 'label'), invoer.naam);
  const formule = invoer.formule.trim();
  zetTekst(s.spec, id, t('rdfs', 'comment'), formule ? `Formule: ${formule}` : '');
  zet(s.werkbestand, id, t('dm', 'formule'), formule ? getypt(formule, 'string') : null);
  // An existing rule keeps its sh:prefixes (ADR 0011 point 4).
  const knoop = s.spec.getObjects(id, t('sh', 'prefixes'), null)[0] ?? iri(prefixen(s, false));
  zet(s.spec, id, t('sh', 'prefixes'), knoop);
  zet(s.spec, id, t('sh', 'construct'), null);

  // Attached to the processing shape of the data collection of the computed attribute.
  s.spec.removeQuads(s.spec.getQuads(null, t('sh', 'rule'), iri(id), null));
  const klasse = invoer.berekendAttribuut ? s.attributen.get(invoer.berekendAttribuut)?.gegevensverzameling : null;
  if (klasse) {
    const shape =
      s.spec
        .getSubjects(t('sh', 'targetClass'), klasse, null)
        .map((x) => x.value)
        .find((x) => lokaleNaam(x).startsWith('Verwerking-')) ?? nieuweIri(s, `Verwerking-${lokaleNaam(klasse)}`);
    if (s.spec.getQuads(shape, null, null, null).length === 0) {
      voegToe(s.spec, shape, t('rdf', 'type'), t('sh', 'NodeShape'));
      const naam = klasseNaam(s, klasse);
      voegToe(s.spec, shape, t('rdfs', 'label'), nl(`Verwerking van een ${naam.charAt(0).toLowerCase()}${naam.slice(1)}`));
      voegToe(s.spec, shape, t('sh', 'targetClass'), iri(klasse));
    }
    voegToe(s.spec, shape, t('sh', 'rule'), iri(id));
  }
  ruimVerwerkingOp(s);

  // sh:construct from the template (Vocabulaire 3.2), when the formula is complete: the
  // computed attribute has a numeric datatype, which gives the cast (ADR 0012). A formula
  // without an integer result on an integer attribute still gets its rule, with the message
  // of Vocabulaire 4.3 (Blokkade), so the choice of attribute is kept.
  if (!invoer.berekendAttribuut || !formule) return;
  const o = ontleedFormule(formule);
  const opNaam = new Map([...s.attributen.keys()].map((a) => [lokaleNaam(a), a]));
  if (!o.ok || o.variabelen.some((v) => !opNaam.has(v))) return;
  const doeltype = datatypeVan(s, invoer.berekendAttribuut);
  const cast = doeltype === undefined ? undefined : castVoor(doeltype);
  if (cast === undefined) return;
  const w = schrijver(s, knoop);
  const gelezen = o.variabelen.map((v) => ({ iri: w.naam(opNaam.get(v) ?? ''), variabele: v }));
  const tekst = vulIn(sjabloon('afleidingsregel'), {
    berekend_iri: w.naam(invoer.berekendAttribuut),
    berekend_variabele: lokaleNaam(invoer.berekendAttribuut),
    gelezen: lijst(gelezen),
    formule: metFunctienamen(o.sparql, w.naam),
    cast: w.naam(XSD + cast.slice('xsd:'.length)),
  });
  w.bevestig();
  voegToe(s.spec, id, t('sh', 'construct'), getypt(tekst, 'string'));
}

function ruimVerwerkingOp(s: Specificatie): void {
  for (const shape of s.spec.getSubjects(t('rdf', 'type'), t('sh', 'NodeShape'), null)) {
    if (!lokaleNaam(shape.value).startsWith('Verwerking-')) continue;
    if (s.spec.getObjects(shape, t('sh', 'rule'), null).length === 0 && s.spec.getObjects(shape, t('sh', 'property'), null).length === 0) {
      verwijderBron(s.spec, shape);
    }
  }
}

export function maakAfleidingsregel(s: Specificatie, invoer: AfleidingsregelInvoer): Gewijzigd {
  const id = nieuweIri(s, `afl-${slug(invoer.naam || 'afleidingsregel')}`);
  schrijfRegel(s, id, invoer);
  return { id, ids: [id, ...(invoer.berekendAttribuut ? [invoer.berekendAttribuut] : [])], onderdelen: ['afleidingsregel', 'attribuut', 'eis'] };
}

export function wijzigAfleidingsregel(s: Specificatie, id: Id, invoer: AfleidingsregelInvoer): Gewijzigd {
  if (!s.regels.includes(id)) throw dienstFout('onbekend-id', 'Onbekende afleidingsregel.');
  const voorheen = s.analyse.berekent.get(id) ?? [];
  schrijfRegel(s, id, invoer);
  const ids = [id, ...voorheen, ...(invoer.berekendAttribuut ? [invoer.berekendAttribuut] : [])];
  return { id, ids: [...new Set(ids)], onderdelen: ['afleidingsregel', 'attribuut', 'eis'] };
}

export function verwijderAfleidingsregel(s: Specificatie, id: Id): Gewijzigd {
  if (!s.regels.includes(id)) throw dienstFout('onbekend-id', 'Onbekende afleidingsregel.');
  const betrokken = [...s.verwijzingenNaar(id).map((v) => v.id), ...(s.analyse.berekent.get(id) ?? [])];
  verwijderBron(s.spec, id);
  verwijderVerwijzingen(s.spec, id);
  verwijderBron(s.werkbestand, id);
  ruimVerwerkingOp(s);
  return { id, ids: [id, ...betrokken], onderdelen: ['afleidingsregel', 'attribuut', 'eis', 'testgeval'] };
}

// --- 3.8 test data and test cases ----------------------------------------------------------------

/** A value as typed to a literal of the attribute's datatype (decimal comma allowed, API 3.8). */
function alsLiteral(s: Specificatie, attribuut: string, tekst: string): RDF.Literal {
  const dt = datatypeVan(s, attribuut);
  const xsd = dt?.startsWith(NS.xsd) ? dt.slice(NS.xsd.length) : undefined;
  if (xsd === 'decimal' || xsd === 'double' || xsd === 'float') return getypt(tekst.trim().replace(',', '.'), xsd);
  if (xsd && xsd !== 'string') return getypt(tekst.trim(), xsd);
  return getypt(tekst, 'string');
}

function schrijfTestgegevens(s: Specificatie, store: Store, invoer: TestgegevensInvoer): void {
  store.removeQuads(store.getQuads(null, null, null, null));
  const knoop = (sleutel: string) => iri(s.namespace + sleutel);
  for (const k of invoer.knopen) {
    store.addQuad(knoop(k.sleutel), t('rdf', 'type'), iri(k.gegevensverzameling));
    for (const rij of k.waarden) {
      for (const w of rij.waarden) {
        const o =
          w.soort === 'janee'
            ? getypt(String(w.waarde), 'boolean')
            : w.soort === 'begrip'
              ? iri(w.waarde)
              : w.soort === 'knoop'
                ? knoop(w.waarde)
                : alsLiteral(s, rij.attribuut, w.waarde);
        store.addQuad(knoop(k.sleutel), iri(rij.attribuut), o);
      }
    }
  }
}

const vrijPad = (s: Specificatie, map: string, naam: string): string => `${map}/${uniek(slug(naam), (k) => !s.data.has(`${map}/${k}.ttl`))}.ttl`;

export function maakTestgegevens(s: Specificatie, invoer: TestgegevensInvoer): Gewijzigd {
  const pad = vrijPad(s, 'tests/data', invoer.naam);
  const store = new Store();
  schrijfTestgegevens(s, store, invoer);
  s.data.set(pad, store);
  return { id: padNaarIri(pad), ids: [padNaarIri(pad)], onderdelen: ['testgegevens'] };
}

function testgegevensPad(s: Specificatie, id: Id): string {
  const pad = iriNaarPad(id);
  if (!pad?.startsWith('tests/data/') || !s.data.has(pad)) throw dienstFout('onbekend-id', 'Onbekende testgegevens.');
  return pad;
}

export function wijzigTestgegevens(s: Specificatie, id: Id, invoer: TestgegevensInvoer): Gewijzigd {
  const pad = testgegevensPad(s, id);
  // A new store, never the shared one: copies of the specification share test data (DM-083).
  const store = new Store();
  s.data.set(pad, store);
  schrijfTestgegevens(s, store, invoer);
  const gebruik = s.testgevallen.filter((x) => x.data === pad).map((x) => x.iri);
  return { id, ids: [id, ...gebruik], onderdelen: ['testgegevens', 'testgeval'] };
}

/** Allowed while in use (API 3.8); the test cases using it get a message that blocks the export. */
export function verwijderTestgegevens(s: Specificatie, id: Id): Gewijzigd {
  const pad = testgegevensPad(s, id);
  s.data.delete(pad);
  const gebruik = s.testgevallen.filter((x) => x.data === pad).map((x) => x.iri);
  return { id, ids: [id, ...gebruik], onderdelen: ['testgegevens', 'testgeval'] };
}

const manifestIri = (): string => padNaarIri(MANIFEST);

function manifestWortel(s: Specificatie): string {
  const m = manifestIri();
  if (s.manifest.getQuads(m, t('rdf', 'type'), t('mf', 'Manifest'), null).length === 0) {
    const manifest = s.bewerkManifest();
    voegToe(manifest, m, t('rdf', 'type'), t('mf', 'Manifest'));
    zetLijst(manifest, m, t('mf', 'entries'), []);
  }
  return m;
}

/** Results of the chosen requirements at the chosen nodes: run rules, then validate (API 3.8, "Verwacht rapport"). */
async function verwachtRapport(s: Specificatie, data: Store, gekozen: VerwachteMelding[]): Promise<{ resultaten: RDF.Quad[][]; ontbreekt: VerwachteMelding[] }> {
  const shapes = new Store(s.spec.getQuads(null, null, null, null));
  const werk = new Store(data.getQuads(null, null, null, null));
  await voerRegelsUit(werk, shapes);
  const rapport = await valideer(werk, shapes);
  const resultaten: RDF.Quad[][] = [];
  const ontbreekt: VerwachteMelding[] = [];
  for (const g of gekozen) {
    const shape = s.attributen.get(g.eis)?.definitie ?? g.eis;
    const focus = s.namespace + g.knoop;
    const gevonden = rapport
      .getSubjects(t('sh', 'sourceShape'), shape, null)
      .filter((r) => rapport.getObjects(r, t('sh', 'focusNode'), null).some((f) => f.value === focus));
    if (gevonden.length === 0) ontbreekt.push(g);
    for (const r of gevonden) {
      resultaten.push(
        ['focusNode', 'resultPath', 'resultSeverity', 'sourceShape', 'sourceConstraintComponent', 'value'].flatMap((k) =>
          rapport.getQuads(r, t('sh', k), null, null),
        ),
      );
    }
  }
  return { resultaten, ontbreekt };
}

/** The expectation shape of a derivation rule test (Vocabulaire 5), in tests/verwacht/. */
function schrijfVerwachtingsshape(s: Specificatie, testnaam: string, regel: string, v: Extract<Verwachting, { soort: 'uitkomst' }>): string {
  const pad = vrijPad(s, 'tests/verwacht', testnaam);
  const store = new Store();
  const bestand = padNaarIri(pad);
  const regelnaam = s.naam(regel);
  voegToe(store, bestand, t('rdf', 'type'), t('owl', 'Ontology'));
  voegToe(store, bestand, t('rdfs', 'label'), nl(`Verwachte uitkomst ${regelnaam.charAt(0).toLowerCase()}${regelnaam.slice(1)}`));
  voegToe(store, bestand, t('owl', 'imports'), iri(padNaarIri('shapes.ttl')));
  const shape = s.namespace + uniek(`verwacht-${slug(testnaam)}`, (k) => !bestaat(s, s.namespace + k));
  voegToe(store, shape, t('rdf', 'type'), t('sh', 'NodeShape'));
  voegToe(store, shape, t('sh', 'targetNode'), iri(s.namespace + v.knoop));
  const p = nieuweKnoop();
  voegToe(store, shape, t('sh', 'property'), p);
  const berekend = s.analyse.berekent.get(regel)?.[0];
  if (berekend) voegToe(store, p, t('sh', 'path'), iri(berekend));
  voegToe(store, p, t('sh', 'minCount'), getypt('1', 'integer'));
  // Exact decimals (DM-073): the bounds are what the user typed, not a floating-point neighbour.
  const waarde = leesDecimaal(v.waarde);
  const tolerantie = v.tolerantie.trim() ? leesDecimaal(v.tolerantie) : null;
  const [laag, hoog] =
    !waarde || !tolerantie || tolerantie.n === 0n
      ? [getalLiteral(v.waarde), getalLiteral(v.waarde)]
      : [getalLiteral(decimaalTekst(verschil(waarde, tolerantie))), getalLiteral(decimaalTekst(plus(waarde, tolerantie)))];
  if (laag) voegToe(store, p, t('sh', 'minInclusive'), laag);
  if (hoog) voegToe(store, p, t('sh', 'maxInclusive'), hoog);
  s.data.set(pad, store);
  return bestand;
}

async function schrijfTestgeval(s: Specificatie, id: string, invoer: TestgevalInvoer): Promise<void> {
  const m = s.bewerkManifest();
  // Remove the old entry and its expectation shape, if no other test case uses it.
  const oudeActie = m.getObjects(id, t('mf', 'action'), null)[0];
  const oudeShapes = oudeActie ? m.getObjects(oudeActie, t('sht', 'shapesGraph'), null)[0]?.value : undefined;
  verwijderBron(m, id);
  const oudPad = oudeShapes ? iriNaarPad(oudeShapes) : null;
  if (oudPad?.startsWith('tests/verwacht/') && m.getQuads(null, t('sht', 'shapesGraph'), iri(oudeShapes ?? ''), null).length === 0) s.data.delete(oudPad);

  voegToe(m, id, t('rdf', 'type'), t('sht', 'Validate'));
  zetTekst(m, id, t('rdfs', 'label'), invoer.naam);
  zetTekst(m, id, t('rdfs', 'comment'), invoer.toelichting);
  zetIri(m, id, t('dct', 'subject'), invoer.onderwerp || null);
  const actie = nieuweKnoop();
  voegToe(m, id, t('mf', 'action'), actie);
  if (invoer.testgegevens) voegToe(m, actie, t('sht', 'dataGraph'), iri(invoer.testgegevens));

  const v = invoer.verwachting;
  let shapesGraph: string;
  if (v.soort === 'uitkomst') {
    shapesGraph = schrijfVerwachtingsshape(s, invoer.naam, invoer.onderwerp, v);
  } else {
    const kanaal = s.eisen.get(invoer.onderwerp)?.stroom?.kanaal ?? null;
    shapesGraph = padNaarIri(isExtern(kanaal) ? 'shapes-extern.ttl' : 'shapes.ttl');
  }
  voegToe(m, actie, t('sht', 'shapesGraph'), iri(shapesGraph));

  const rapport = nieuweKnoop();
  voegToe(m, id, t('mf', 'result'), rapport);
  voegToe(m, rapport, t('rdf', 'type'), t('sh', 'ValidationReport'));
  s.geheugen.ontbrekend.delete(id);
  if (v.soort === 'faalt' || v.soort === 'nietVastgesteld') {
    voegToe(m, rapport, t('sh', 'conforms'), getypt('false', 'boolean'));
    const gekozen = v.soort === 'faalt' ? v.meldingen : v.gefaald;
    const pad = iriNaarPad(invoer.testgegevens);
    const data = pad ? s.data.get(pad) : undefined;
    const { resultaten, ontbreekt } = data ? await verwachtRapport(s, data, gekozen) : { resultaten: [], ontbreekt: gekozen };
    for (const r of resultaten) {
      const knoop = nieuweKnoop();
      voegToe(m, rapport, t('sh', 'result'), knoop);
      voegToe(m, knoop, t('rdf', 'type'), t('sh', 'ValidationResult'));
      for (const q of r) voegToe(m, knoop, q.predicate as RDF.NamedNode, q.object);
    }
    if (ontbreekt.length) s.geheugen.ontbrekend.set(id, ontbreekt);
  } else {
    voegToe(m, rapport, t('sh', 'conforms'), getypt('true', 'boolean'));
  }
  voegToe(m, id, t('mf', 'status'), t('sht', 'approved'));
}

export async function maakTestgeval(s: Specificatie, invoer: TestgevalInvoer): Promise<Gewijzigd> {
  const wortel = manifestWortel(s);
  const basis = manifestIri() + '#';
  const id = basis + uniek(slug(invoer.naam), (k) => s.manifest.getQuads(basis + k, null, null, null).length === 0);
  const m = s.bewerkManifest();
  const leden = leesLijst(m, m.getObjects(wortel, t('mf', 'entries'), null)[0]);
  zetLijst(m, wortel, t('mf', 'entries'), [...(leden as RDF.Quad_Object[]), iri(id)]);
  await schrijfTestgeval(s, id, invoer);
  return { id, ids: [id, invoer.onderwerp, invoer.testgegevens].filter(Boolean), onderdelen: ['testgeval', 'testgegevens', 'eis', 'afleidingsregel'] };
}

export async function wijzigTestgeval(s: Specificatie, id: Id, invoer: TestgevalInvoer): Promise<Gewijzigd> {
  const oud = s.testgevallen.find((x) => x.iri === id);
  if (!oud) throw dienstFout('onbekend-id', 'Onbekend testgeval.');
  await schrijfTestgeval(s, id, invoer);
  const ids = [id, oud.onderwerp, invoer.onderwerp, invoer.testgegevens].filter((x): x is string => !!x);
  return { id, ids: [...new Set(ids)], onderdelen: ['testgeval', 'testgegevens', 'eis', 'afleidingsregel'] };
}

export function verwijderTestgeval(s: Specificatie, id: Id): Gewijzigd {
  const oud = s.testgevallen.find((x) => x.iri === id);
  if (!oud) throw dienstFout('onbekend-id', 'Onbekend testgeval.');
  const wortel = manifestWortel(s);
  const m = s.bewerkManifest();
  const leden = leesLijst(m, m.getObjects(wortel, t('mf', 'entries'), null)[0]);
  zetLijst(m, wortel, t('mf', 'entries'), leden.filter((x) => x.value !== id) as RDF.Quad_Object[]);
  if (oud.shapes?.startsWith('tests/verwacht/') && s.testgevallen.filter((x) => x.shapes === oud.shapes).length === 1) s.data.delete(oud.shapes);
  verwijderBron(m, id);
  s.geheugen.ontbrekend.delete(id);
  return { id, ids: [id, ...(oud.onderwerp ? [oud.onderwerp] : [])], onderdelen: ['testgeval', 'eis', 'afleidingsregel'] };
}

