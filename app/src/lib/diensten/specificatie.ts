// Reading a specification package (PSA 5.1), with or without working file, into
// the types of docs/API.md. The RDF stays in the store (one source, API 1 point 8);
// this module only builds an index of the parts and answers the read functions.
//
// Not in this package (DM-022 reads only): messages (metashapes, the change package;
// empty here) and the change functions. Sentences come from teruglezen.ts (DM-013);
// those of streams, the agreement and test cases are still empty.
import type * as RDF from '@rdfjs/types';
import { Parser, Store } from 'n3';
import { analyseer, type Analyse } from '../kern/analyse';
import { ontleedVoorwaarde } from '../kern/formule';
import { leidNietVastgesteldAf } from '../kern/nietvastgesteld';
import { namespaceVanIri } from '../kern/prefixen';
import { type CatalogusSoort, herkenSoort, kanaalVan, leesCatalogus } from './catalogus';
import { type Decimaal, decimaalTekst, helft, leesDecimaal, plus, verschil } from './decimaal';
import { dienstFout } from './fout';
import { knoopBegin, knoopNaam as knoopNaamUit } from './knoopnaam';
import { controleerFormule } from './formules';
import { NS, t } from './termen';
import { samenvattingRollen, waaromKanaal, waaromRol } from './teksten';
import { zinAfleidingsregel, zinAfspraak, zinAttribuut, zinEis, zinGegevensverzameling, zinStroom, zinTestgeval } from './teruglezen';
import type {
  Afgeleid,
  Afleidingsregel,
  AfleidingsregelRegel,
  Afspraak,
  Attribuut,
  AfspraakInvoer,
  AttribuutInvoer,
  StroomInvoer,
  TestgevalInvoer,
  Bestanden,
  DatatypeCode,
  Eis,
  EisGroep,
  FormuleAnalyse,
  GegevensBoom,
  Gegevensverzameling,
  Id,
  Kanaal,
  Knoop,
  Kop,
  Melding,
  Oordeel,
  Onderdeel,
  Overzicht,
  Rol,
  RolTabel,
  Stroom,
  StroomRegel,
  Telling,
  Testgegevens,
  Testgeval,
  TestgevalGroep,
  TestgevalRegel,
  Verwachting,
  VerwachteMelding,
  Verwijzing,
  Waarde,
} from './typen';

export const BASIS = 'file:///pakket/';
const ONDERDELEN: Onderdeel[] = [
  'afspraak',
  'stroom',
  'gegevensverzameling',
  'attribuut',
  'eis',
  'afleidingsregel',
  'testgeval',
  'testgegevens',
  'export',
];

export const legeTelling = (): Telling => ({ Blokkade: 0, Waarschuwing: 0, Informatie: 0 });

const OORDELEN: Record<string, Oordeel> = {
  [NS.sh + 'Violation']: 'Blokkade',
  [NS.sh + 'Warning']: 'Waarschuwing',
  [NS.sh + 'Info']: 'Informatie',
};

export const lokaleNaam = (iri: string): string => iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);

/** Relative path inside the package -> IRI, as N3 resolves `<model.ttl>` from `pakket.ttl`. */
export const padNaarIri = (pad: string): string => new URL(pad, BASIS).href;
export const iriNaarPad = (iri: string): string | null => (iri.startsWith(BASIS) ? decodeURI(iri.slice(BASIS.length)) : null);

/** Decimal comma for numbers shown to the user (API 3.5, 3.8). */
function alsTekst(lit: RDF.Literal): string {
  const dt = lit.datatype.value;
  if (dt === NS.xsd + 'decimal' || dt === NS.xsd + 'double' || dt === NS.xsd + 'float') return lit.value.replace('.', ',');
  return lit.value;
}

interface StroomInfo {
  iri: string;
  /** Node shapes the stream conforms to. */
  shapes: string[];
  kanaal: Kanaal | null;
}

interface AttribuutInfo {
  iri: string;
  definitie: string | null;
  gegevensverzameling: string | null;
  /** The data collection follows from a node shape (else from the working file, or none). */
  uitShape: boolean;
  input: StroomInfo[];
  output: boolean;
}

interface EisInfo {
  iri: string;
  pad: string | null;
  stroom: StroomInfo | null;
  soort: CatalogusSoort | null;
}

interface TestgevalInfo {
  iri: string;
  onderwerp: string | null;
  data: string | null;
  shapes: string | null;
  resultaat: RDF.Term | null;
}

/**
 * State the services keep in memory only. What the package and the working file can hold
 * (party names, chosen kind, data collection, confirmed sentence) is in the stores since
 * ADR 0006; this is what is left.
 */
export interface Geheugen {
  /** Test case -> chosen results that gave no result in the test data (API 3.8): blocks the export. */
  ontbrekend: Map<string, VerwachteMelding[]>;
  /**
   * Attributes saved as Hoeveelheid with neither quantity kind nor unit (DM-067): the package
   * cannot tell them from a Decimaal getal, so the datatype is kept here and the attribute
   * gets a message at Eenheid.
   */
  hoeveelheden: Set<string>;
}

const leegGeheugen = (): Geheugen => ({ ontbrekend: new Map(), hoeveelheden: new Set() });

/** The stores of a specification, to start an empty one or copy one (`bekijk*`). */
export interface Bron {
  spec: Store;
  manifest: Store;
  werkbestand: Store;
  data: Map<string, Store>;
  zonderWerkbestand: boolean;
  namespace: string;
  geheugen: Geheugen;
}

const isBron = (x: Bestanden | Bron): x is Bron => x.spec instanceof Store;

const kopieStore = (s: Store): Store => new Store(s.getQuads(null, null, null, null));

/** A package read into memory. All methods are synchronous; the services wrap them. */
export class Specificatie {
  readonly spec: Store;
  /** The test cases (tests/manifest.ttl). Read it here; write it through `bewerkManifest`. */
  get manifest(): Store {
    return this.manifestStore;
  }
  private manifestStore: Store;
  readonly werkbestand: Store;
  /** Test data and expectation shapes per path in the package (tests/data/..., tests/verwacht/...). */
  readonly data: Map<string, Store>;
  readonly zonderWerkbestand: boolean;
  /** The namespace new parts get their IRI in (API A2). */
  readonly namespace: string;
  readonly geheugen: Geheugen;
  /** The files the specification was opened from; null once it is built or changed in the app. */
  readonly bestanden: Bestanden | null;
  /** Messages after the last change, set by the services (API 1 point 8). */
  meldingen: Melding[] = [];
  /** The metashape part of `meldingen`, so the next change can re-run only what it touched (DM-083). */
  metaMeldingen: Melding[] | null = null;
  /**
   * The metagraph the messages were made on, for the next change to compare with (DM-087).
   * Not copied: a copy is about to change.
   */
  metagraaf: Store | null = null;
  /**
   * Whether `manifest` is still the store of the specification this is a copy of (DM-087):
   * copied only when a change writes to it (`bewerkManifest`), so an unchanged manifest
   * keeps its written Turtle between saves and test runs.
   */
  private manifestGedeeld = false;

  // The index, rebuilt by indexeer() after every change.
  analyse!: Analyse;
  pakket!: RDF.Term | null;
  gdo!: RDF.Term | null;
  dataproduct!: RDF.Term | null;
  stromen!: StroomInfo[];
  outputShapes!: string[];
  gegevensverzamelingen!: string[];
  attributen = new Map<string, AttribuutInfo>();
  eisen = new Map<string, EisInfo>();
  regels!: string[];
  testgevallen!: TestgevalInfo[];

  constructor(
    bron: Bestanden | Bron,
    werkbestand: string | undefined = undefined,
    readonly catalogus: CatalogusSoort[] = leesCatalogus(),
  ) {
    if (isBron(bron)) {
      this.spec = bron.spec;
      this.manifestStore = bron.manifest;
      this.werkbestand = bron.werkbestand;
      this.data = bron.data;
      this.zonderWerkbestand = bron.zonderWerkbestand;
      this.namespace = bron.namespace;
      this.geheugen = bron.geheugen;
      this.bestanden = null;
      this.indexeer();
      return;
    }
    const bestanden = bron;
    this.bestanden = bestanden;
    this.spec = new Store();
    this.manifestStore = new Store();
    this.werkbestand = new Store();
    this.data = new Map();
    this.geheugen = leegGeheugen();
    if (bestanden['pakket.ttl'] === undefined) throw dienstFout('ongeldig-bestand', 'Het pakket heeft geen pakket.ttl.');
    this.lees(bestanden, 'pakket.ttl', this.spec);
    const pakket = this.spec.getSubjects(t('rdf', 'type'), t('dct', 'Standard'), null)[0];
    const delen = pakket ? this.spec.getObjects(pakket, t('dct', 'hasPart'), null) : [];
    for (const deel of delen) {
      const pad = iriNaarPad(deel.value);
      if (pad === null) continue;
      this.lees(bestanden, pad, pad.startsWith('tests/') ? this.manifest : this.spec);
    }
    // Test data and expectation shapes: every file the manifest refers to.
    for (const q of this.manifest.getQuads(null, null, null, null)) {
      if (q.predicate.value !== NS.sht + 'dataGraph' && q.predicate.value !== NS.sht + 'shapesGraph') continue;
      const pad = iriNaarPad(q.object.value);
      if (pad?.startsWith('tests/') && !this.data.has(pad) && bestanden[pad] !== undefined) {
        // A missing or broken test file stops only its test cases (DM-008), not opening.
        try {
          const store = new Store();
          this.lees(bestanden, pad, store);
          this.data.set(pad, store);
        } catch {
          continue;
        }
      }
    }
    this.zonderWerkbestand = werkbestand === undefined;
    if (werkbestand !== undefined) this.parse(werkbestand, 'app/werkbestand.ttl', this.werkbestand);
    // ADR 0011 point 1: the namespace of the package IRI, not the first sh:namespace found.
    this.namespace = pakket ? namespaceVanIri(pakket.value) : BASIS;
    this.indexeer();
  }

  /** An empty specification (`nieuweSpecificatie`). */
  static leeg(namespace: string, catalogus?: CatalogusSoort[]): Specificatie {
    return new Specificatie(
      { spec: new Store(), manifest: new Store(), werkbestand: new Store(), data: new Map(), zonderWerkbestand: false, namespace, geheugen: leegGeheugen() },
      undefined,
      catalogus,
    );
  }

  /** An independent copy, for `bekijk*`: changes to it do not touch this one. */
  kopie(): Specificatie {
    const k = new Specificatie(
      {
        spec: kopieStore(this.spec),
        manifest: this.manifest,
        werkbestand: kopieStore(this.werkbestand),
        // Test data stores are shared, not copied: a change replaces a store instead of
        // changing it (wijzigen.ts), so a written store can keep its Turtle (DM-083).
        data: new Map(this.data),
        zonderWerkbestand: this.zonderWerkbestand,
        namespace: this.namespace,
        geheugen: { ontbrekend: new Map(this.geheugen.ontbrekend), hoeveelheden: new Set(this.geheugen.hoeveelheden) },
      },
      undefined,
      this.catalogus,
    );
    k.meldingen = this.meldingen;
    k.metaMeldingen = this.metaMeldingen;
    k.manifestGedeeld = true;
    return k;
  }

  /** The manifest to write to: every change to the manifest goes through here (DM-087). */
  bewerkManifest(): Store {
    if (this.manifestGedeeld) {
      this.manifestStore = kopieStore(this.manifestStore);
      this.manifestGedeeld = false;
    }
    return this.manifest;
  }

  /** Rebuild the index of the parts from the stores. */
  indexeer(): void {
    this.analyse = analyseer(this.spec);
    this.pakket = this.spec.getSubjects(t('rdf', 'type'), t('dct', 'Standard'), null)[0] ?? null;
    this.gdo = this.eerste(null, t('rdf', 'type'), t('odrl', 'Agreement'));
    const doel = this.gdo ? this.spec.getObjects(this.gdo, t('odrl', 'permission'), null)[0] : undefined;
    this.dataproduct =
      (doel ? this.spec.getObjects(doel, t('odrl', 'target'), null)[0] : undefined) ??
      this.spec.getSubjects(t('prov', 'wasDerivedFrom'), null, null)[0] ??
      null;

    const inputStromen = this.dataproduct ? this.spec.getObjects(this.dataproduct, t('prov', 'wasDerivedFrom'), null) : [];
    this.stromen = inputStromen.map((s) => ({
      iri: s.value,
      shapes: this.spec.getObjects(s, t('dct', 'conformsTo'), null).map((x) => x.value),
      kanaal: kanaalVan(this.spec.getObjects(s, t('dct', 'type'), null)[0]?.value),
    }));
    this.outputShapes = this.dataproduct
      ? this.spec
          .getObjects(this.dataproduct, t('dct', 'conformsTo'), null)
          .map((x) => x.value)
          .filter((x) => this.spec.has(this.quad(x, NS.rdf + 'type', NS.sh + 'NodeShape')))
      : [];

    this.gegevensverzamelingen = this.spec
      .getSubjects(t('rdf', 'type'), t('rdfs', 'Class'), null)
      .filter((x) => x.termType === 'NamedNode')
      .map((x) => x.value)
      .filter((x) => !x.startsWith('_:') && this.spec.getQuads(x, null, null, null).length > 0);

    this.attributen = new Map();
    this.eisen = new Map();
    this.indexeerAttributen();
    this.indexeerEisen();
    this.regels = this.spec
      .getSubjects(t('rdf', 'type'), t('sh', 'SPARQLRule'), null)
      .map((x) => x.value)
      .sort((a, b) => this.volgordeVan(a) - this.volgordeVan(b));
    this.testgevallen = this.indexeerTestgevallen();
  }

  // --- reading files ------------------------------------------------------------------

  private parse(tekst: string, pad: string, into: Store): void {
    try {
      into.addQuads(new Parser({ baseIRI: padNaarIri(pad) }).parse(tekst));
    } catch (e) {
      throw dienstFout('ongeldig-bestand', `${pad} is geen geldige Turtle: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private lees(bestanden: Bestanden, pad: string, into: Store): void {
    const tekst = bestanden[pad];
    if (tekst === undefined) throw dienstFout('ongeldig-bestand', `Het pakket noemt ${pad}, maar dat bestand ontbreekt.`);
    this.parse(tekst, pad, into);
  }

  /** Test data or expectation shape (tests/data/..., tests/verwacht/...); empty if absent. */
  testdata(pad: string): Store {
    return this.data.get(pad) ?? new Store();
  }

  // --- small helpers ------------------------------------------------------------------

  private quad(s: string, p: string, o: string) {
    return { subject: { termType: 'NamedNode', value: s }, predicate: { termType: 'NamedNode', value: p }, object: { termType: 'NamedNode', value: o } } as never;
  }

  private eerste(s: RDF.Term | string | null, p: RDF.NamedNode, o: RDF.Term | null): RDF.Term | null {
    return this.spec.getSubjects(p, o, null).find((x) => s === null || x.value === (typeof s === 'string' ? s : s.value)) ?? null;
  }

  object(s: RDF.Term | string | null, p: RDF.NamedNode, store: Store = this.spec): RDF.Term | null {
    if (s === null) return null;
    return store.getObjects(s, p, null)[0] ?? null;
  }

  /** Dutch text of a literal property, or ''. */
  tekst(s: RDF.Term | string | null, p: RDF.NamedNode, store: Store = this.spec): string {
    if (s === null) return '';
    const lits = store.getObjects(s, p, null).filter((o) => o.termType === 'Literal') as RDF.Literal[];
    return (lits.find((l) => l.language === 'nl') ?? lits[0])?.value ?? '';
  }

  private isEis(iri: string): boolean {
    return this.spec.has(this.quad(iri, NS.rdf + 'type', NS.dqv + 'Metric'));
  }

  /** Property shapes (definitions and requirements) of a node shape. */
  private eigenschappen(shape: string): string[] {
    return this.spec.getObjects(shape, t('sh', 'property'), null).map((x) => x.value);
  }

  private volgordeVan(regel: string): number {
    return Number(this.object(regel, t('sh', 'order'))?.value ?? Number.MAX_SAFE_INTEGER);
  }

  // --- index --------------------------------------------------------------------------

  private indexeerAttributen(): void {
    for (const a of this.spec.getSubjects(t('rdf', 'type'), t('rdf', 'Property'), null)) {
      const definitie =
        this.spec
          .getSubjects(t('sh', 'path'), a, null)
          .map((x) => x.value)
          .find((x) => !this.isEis(x)) ?? null;
      this.attributen.set(a.value, { iri: a.value, definitie, gegevensverzameling: null, uitShape: false, input: [], output: false });
    }
    const vanDefinitie = new Map<string, AttribuutInfo>();
    for (const info of this.attributen.values()) if (info.definitie) vanDefinitie.set(info.definitie, info);

    // Data collection: the target class of a node shape that holds the definition.
    for (const shape of this.spec.getSubjects(t('rdf', 'type'), t('sh', 'NodeShape'), null)) {
      const klasse = this.object(shape, t('sh', 'targetClass'))?.value;
      if (!klasse) continue;
      for (const p of this.eigenschappen(shape.value)) {
        const info = vanDefinitie.get(p);
        if (info && !info.gegevensverzameling) {
          info.gegevensverzameling = klasse;
          info.uitShape = true;
        }
      }
    }
    // Not in any node shape yet: the data collection chosen in the form, from the working
    // file (dm:gegevensverzameling, ADR 0006).
    for (const info of this.attributen.values()) {
      if (!info.gegevensverzameling) info.gegevensverzameling = this.object(info.iri, t('dm', 'gegevensverzameling'), this.werkbestand)?.value ?? null;
    }
    // Input and output follow from the streams (PSA 4.2, tools/input-output.rq):
    // only definitions count, not requirements.
    for (const stroom of this.stromen) {
      for (const shape of stroom.shapes) {
        for (const p of this.eigenschappen(shape)) {
          const info = vanDefinitie.get(p);
          if (info && !info.input.includes(stroom)) info.input.push(stroom);
        }
      }
    }
    for (const shape of this.outputShapes) {
      for (const p of this.eigenschappen(shape)) {
        const pad = this.object(p, t('sh', 'path'))?.value;
        const info = pad ? this.attributen.get(pad) : undefined;
        if (info) info.output = true;
      }
    }
  }

  private indexeerEisen(): void {
    const stroomVanShape = new Map<string, StroomInfo>();
    for (const s of this.stromen) for (const shape of s.shapes) stroomVanShape.set(shape, s);
    for (const e of this.spec.getSubjects(t('rdf', 'type'), t('dqv', 'Metric'), null)) {
      const shape = this.spec.getSubjects(t('sh', 'property'), e, null).find((s) => stroomVanShape.has(s.value));
      const stroom = shape ? (stroomVanShape.get(shape.value) ?? null) : null;
      const predicaten = new Set(this.spec.getQuads(e, null, null, null).map((q) => q.predicate.value));
      // The kind chosen in the form (dct:type in the working file, ADR 0006) wins: a
      // consistency and a reference check both have sh:sparql. Without it, recognise it.
      const gekozen = this.object(e, t('dct', 'type'), this.werkbestand)?.value;
      const soort =
        this.catalogus.find((k) => k.id === gekozen) ??
        herkenSoort(this.catalogus, stroom?.kanaal ?? null, predicaten.has(NS.sh + 'sparql'), predicaten) ??
        null;
      this.eisen.set(e.value, { iri: e.value, pad: this.object(e, t('sh', 'path'))?.value ?? null, stroom, soort });
    }
  }

  private indexeerTestgevallen(): TestgevalInfo[] {
    const wortel = this.manifest.getSubjects(t('rdf', 'type'), t('mf', 'Manifest'), null)[0];
    if (!wortel) return [];
    const uit: TestgevalInfo[] = [];
    let n = this.object(wortel, t('mf', 'entries'), this.manifest);
    while (n && n.value !== NS.rdf + 'nil') {
      const e = this.object(n, t('rdf', 'first'), this.manifest);
      if (e) {
        const actie = this.object(e, t('mf', 'action'), this.manifest);
        const data = this.object(actie, t('sht', 'dataGraph'), this.manifest);
        const shapes = this.object(actie, t('sht', 'shapesGraph'), this.manifest);
        uit.push({
          iri: e.value,
          onderwerp: this.object(e, t('dct', 'subject'), this.manifest)?.value ?? null,
          data: data ? iriNaarPad(data.value) : null,
          shapes: shapes ? iriNaarPad(shapes.value) : null,
          resultaat: this.object(e, t('mf', 'result'), this.manifest),
        });
      }
      n = this.object(n, t('rdf', 'rest'), this.manifest);
    }
    return uit;
  }

  // --- names and references -------------------------------------------------------------

  /** The name a user knows a part by. */
  naam(iri: string): string {
    const store = iri.startsWith(BASIS + 'tests/') ? this.manifest : this.spec;
    for (const p of [t('skos', 'prefLabel'), t('sh', 'name'), t('dct', 'title'), t('rdfs', 'label'), t('foaf', 'name')]) {
      const tekst = this.tekst(iri, p, store);
      if (tekst) return tekst;
    }
    const pad = iriNaarPad(iri);
    if (pad?.startsWith('tests/data/')) return testgegevensNaam(pad);
    // DM-050: a requirement or rule saved without a name is not called by its IRI ("Eis
    // eis-eis"); the message "heeft geen naam" says what to do.
    if (this.eisen.has(iri) || this.regels.includes(iri)) return 'zonder naam';
    return lokaleNaam(iri);
  }

  soortVan(iri: string): Onderdeel {
    if (this.attributen.has(iri)) return 'attribuut';
    if (this.eisen.has(iri)) return 'eis';
    if (this.regels.includes(iri)) return 'afleidingsregel';
    if (this.stromen.some((s) => s.iri === iri)) return 'stroom';
    if (this.gegevensverzamelingen.includes(iri)) return 'gegevensverzameling';
    if (this.testgevallen.some((x) => x.iri === iri)) return 'testgeval';
    if (iriNaarPad(iri)?.startsWith('tests/data/')) return 'testgegevens';
    return 'afspraak';
  }

  verwijzing(iri: string): Verwijzing {
    return { soort: this.soortVan(iri), id: iri, naam: this.naam(iri) };
  }

  /** A definition stands for its attribute; a requirement or rule for itself. */
  private verwijzingNaarRegelOfDefinitie(iri: string): Verwijzing {
    const pad = this.isEis(iri) ? null : this.object(iri, t('sh', 'path'))?.value;
    return this.verwijzing(pad && this.attributen.has(pad) ? pad : iri);
  }

  private bekend<T>(kaart: Map<string, T> | string[], id: Id, wat: string): void {
    const ok = Array.isArray(kaart) ? kaart.includes(id) : kaart.has(id);
    if (!ok) throw dienstFout('onbekend-id', `Onbekend: ${wat}.`);
  }

  // --- 3.1 header and overview ------------------------------------------------------------

  /** Messages about one or more parts (`Plek.id`). */
  meldingenVan(...ids: string[]): Melding[] {
    return this.meldingen.filter((m) => ids.includes(m.plek.id));
  }

  /** Count per judgement, of all messages or of those about `ids`. */
  telling(...ids: string[]): Telling {
    const uit = legeTelling();
    for (const m of ids.length ? this.meldingenVan(...ids) : this.meldingen) uit[m.oordeel]++;
    return uit;
  }

  kop(): Kop {
    const perOnderdeel = Object.fromEntries(ONDERDELEN.map((o) => [o, legeTelling()])) as Record<Onderdeel, Telling>;
    for (const m of this.meldingen) perOnderdeel[m.plek.soort][m.oordeel]++;
    return {
      naam: this.tekst(this.pakket, t('dct', 'title')),
      versie: this.object(this.pakket, t('dcat', 'version'))?.value ?? null,
      meldingen: this.telling(),
      perOnderdeel,
      exportGeblokkeerd: this.meldingen.some((m) => m.blokkeertExport),
    };
  }

  overzicht(): Overzicht {
    return {
      afspraak: this.tekst(this.pakket, t('dct', 'title')),
      dataproduct: this.tekst(this.dataproduct, t('dct', 'title')),
      stromen: this.stromen.map((s) => ({ stroom: this.verwijzing(s.iri), zin: zinStroom(this, this.stroomInvoer(s)) })),
      meldingen: this.telling(),
      samenvatting: '',
    };
  }

  // --- 3.2 agreement ----------------------------------------------------------------------

  leesAfspraak(): Afspraak {
    const id = (s: RDF.Term | null, p: RDF.NamedNode) => this.object(s, p)?.value ?? null;
    const invoer: AfspraakInvoer = {
        pakketTitel: this.tekst(this.pakket, t('dct', 'title')),
        maker: id(this.pakket, t('dct', 'creator')),
        leverancier: id(this.gdo, t('odrl', 'assigner')),
        afnemer: id(this.gdo, t('odrl', 'assignee')),
        titel: this.tekst(this.dataproduct, t('dct', 'title')),
        beschrijving: this.tekst(this.dataproduct, t('dct', 'description')),
        uitgever: id(this.dataproduct, t('dct', 'publisher')),
    };
    const output = this.vasteVolgorde([...this.attributen.values()].filter((a) => a.output).map((a) => a.iri));
    return {
      invoer,
      output: output.map((a) => this.verwijzing(a)),
      zin: zinAfspraak(this, invoer, output),
      meldingen: this.meldingenVan(...[this.pakket?.value, this.gdo?.value, this.dataproduct?.value].filter((x): x is string => x !== undefined)),
    };
  }

  partijen(): { id: Id; naam: string }[] {
    const ids = new Set<string>();
    for (const p of [t('dct', 'creator'), t('dct', 'publisher'), t('odrl', 'assigner'), t('odrl', 'assignee')]) {
      for (const q of this.spec.getQuads(null, p, null, null)) if (q.object.termType === 'NamedNode') ids.add(q.object.value);
    }
    // A party made in the form that nothing refers to yet (ADR 0006: foaf:Agent).
    for (const a of this.spec.getSubjects(t('rdf', 'type'), t('foaf', 'Agent'), null)) if (a.termType === 'NamedNode') ids.add(a.value);
    return [...ids].map((id) => ({ id, naam: this.naam(id) })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
  }

  // --- 3.3 streams and roles --------------------------------------------------------------

  private stroomInfo(id: Id): StroomInfo {
    const s = this.stromen.find((x) => x.iri === id);
    if (!s) throw dienstFout('onbekend-id', 'Onbekende stroom.');
    return s;
  }

  private stroomAttributen(s: StroomInfo): string[] {
    const uit: string[] = [];
    for (const shape of s.shapes)
      for (const p of this.eigenschappen(shape)) {
        const pad = this.object(p, t('sh', 'path'))?.value;
        if (pad && !this.isEis(p) && !uit.includes(pad)) uit.push(pad);
      }
    return uit;
  }

  private stroomEisen(s: StroomInfo): string[] {
    return [...this.eisen.values()].filter((e) => e.stroom === s).map((e) => e.iri);
  }

  private stroomInvoer(s: StroomInfo): StroomInvoer {
    return {
      naam: this.tekst(s.iri, t('dct', 'title')),
      type: s.kanaal ?? 'Bericht',
      uitgever: this.object(s.iri, t('dct', 'publisher'))?.value ?? null,
      beschrijving: this.tekst(s.iri, t('dct', 'description')),
      attributen: this.stroomAttributen(s),
    };
  }

  lijstStromen(): StroomRegel[] {
    return this.stromen.map((s) => ({
      stroom: this.verwijzing(s.iri),
      type: s.kanaal ?? 'Bericht',
      extern: s.kanaal !== null && s.kanaal !== 'Bericht',
      zin: zinStroom(this, this.stroomInvoer(s)),
      meldingen: this.telling(s.iri),
    }));
  }

  leesStroom(id: Id): Stroom {
    const s = this.stroomInfo(id);
    const invoer = this.stroomInvoer(s);
    return {
      id,
      invoer,
      extern: s.kanaal !== null && s.kanaal !== 'Bericht',
      eisen: this.stroomEisen(s).map((e) => this.verwijzing(e)),
      zin: zinStroom(this, invoer),
      meldingen: this.meldingenVan(id),
    };
  }

  /** Rules that compute the attribute (dm:berekent). */
  regelsVoor(attribuut: string): string[] {
    return this.regels.filter((r) => this.analyse.berekent.get(r)?.includes(attribuut));
  }

  /** The role of an attribute (PSA 4.2), with the reason (PSA 8.4). */
  rol(attribuut: string): { rol: Afgeleid<Rol>; komtBinnenVia: Afgeleid<Verwijzing | null>; kanaal: Kanaal | null } {
    const info = this.attributen.get(attribuut);
    if (!info) throw dienstFout('onbekend-id', 'Onbekend attribuut.');
    const input = info.input.length > 0;
    const rol: Rol = input ? (info.output ? 'Doorgeleverd' : 'Alleen input') : info.output ? 'Berekend' : 'Intern berekend';
    // A message stream first: that is how the value arrives with the message.
    const via = info.input.find((s) => s.kanaal === 'Bericht') ?? info.input[0] ?? null;
    const viaRef = via ? this.verwijzing(via.iri) : null;
    const regels = this.regelsVoor(attribuut).map((r) => this.naam(r));
    return {
      rol: { waarde: rol, waarom: waaromRol(viaRef?.naam ?? null, info.output, input ? null : regels) },
      komtBinnenVia: { waarde: viaRef, waarom: waaromKanaal(info.input.map((s) => this.naam(s.iri))) },
      kanaal: via?.kanaal ?? null,
    };
  }

  tabelStromenEnAttributen(): RolTabel {
    const rijen = this.attributenInVolgorde().map((a) => {
      const r = this.rol(a);
      const info = this.attributen.get(a);
      return {
        attribuut: this.verwijzing(a),
        gegevensverzameling: this.verwijzing(info?.gegevensverzameling ?? ''),
        komtBinnenVia: r.komtBinnenVia,
        kanaal: r.kanaal,
        gaatNaarAfnemer: info?.output ?? false,
        rol: r.rol,
        consistentie: [],
      };
    });
    return { rijen, samenvatting: samenvattingRollen(rijen.map((r) => ({ rol: r.rol.waarde, kanaal: r.kanaal, consistentie: r.consistentie.length }))) };
  }

  /**
   * A fixed order of attributes for forms and sentences (DM-055), whatever the order of the
   * store: per data collection, first what comes in through a message, then what is requested
   * elsewhere, then what is computed, then references to another data collection; by name
   * within each group.
   */
  vasteVolgorde(ids: string[]): string[] {
    const groep = (id: string): number => {
      const info = this.attributen.get(id);
      if (!info) return 4;
      if (info.definitie && this.object(info.definitie, t('sh', 'class'))) return 3;
      if (info.input.some((s) => s.kanaal === null || s.kanaal === 'Bericht')) return 0;
      if (info.input.length > 0) return 1;
      return 2;
    };
    const gv = this.gegevensverzamelingenInVolgorde();
    return [...new Set(ids)]
      .map((id) => ({ id, gv: gv.indexOf(this.attributen.get(id)?.gegevensverzameling ?? ''), groep: groep(id), naam: this.naam(id) }))
      .sort((a, b) => a.gv - b.gv || a.groep - b.groep || a.naam.localeCompare(b.naam, 'nl'))
      .map((x) => x.id);
  }

  /**
   * Data collections in a fixed order: one that nothing refers to first, then the ones it
   * refers to (the tree of PSA 8.6), by name at the same depth.
   */
  gegevensverzamelingenInVolgorde(): string[] {
    const diepte = new Map<string, number>();
    const verwijzingen: [string, string][] = [];
    for (const a of this.attributen.values()) {
      const naar = a.definitie ? this.object(a.definitie, t('sh', 'class'))?.value : undefined;
      if (naar && a.gegevensverzameling && naar !== a.gegevensverzameling) verwijzingen.push([a.gegevensverzameling, naar]);
    }
    for (const g of this.gegevensverzamelingen) if (!verwijzingen.some(([, naar]) => naar === g)) diepte.set(g, 0);
    // Breadth first, so a cycle of references cannot loop.
    for (let d = 0, nieuw = true; nieuw; d++) {
      nieuw = false;
      for (const [van, naar] of verwijzingen) {
        if (diepte.get(van) === d && !diepte.has(naar)) {
          diepte.set(naar, d + 1);
          nieuw = true;
        }
      }
    }
    return [...this.gegevensverzamelingen]
      .map((g) => ({ g, d: diepte.get(g) ?? Number.MAX_SAFE_INTEGER, naam: this.naam(g) }))
      .sort((a, b) => a.d - b.d || a.naam.localeCompare(b.naam, 'nl'))
      .map((x) => x.g);
  }

  /** Attributes with output first (PSA 4.2: "De app begint bij de attributen met output"), then the rest, each in model order. */
  attributenInVolgorde(): string[] {
    const alle = [...this.attributen.values()];
    return [...alle.filter((a) => a.output), ...alle.filter((a) => !a.output)].map((a) => a.iri);
  }

  // --- 3.4 data collections and attributes -------------------------------------------------

  boomGegevens(): GegevensBoom[] {
    return this.gegevensverzamelingen.map((g) => ({
      gegevensverzameling: this.verwijzing(g),
      attributen: this.attributenVan(g).map((a) => ({ attribuut: this.verwijzing(a), rol: this.rol(a).rol.waarde })),
      meldingen: this.telling(g, ...this.attributenVan(g)),
    }));
  }

  private attributenVan(g: string): string[] {
    return [...this.attributen.values()].filter((a) => a.gegevensverzameling === g).map((a) => a.iri);
  }

  leesGegevensverzameling(id: Id): Gegevensverzameling {
    this.bekend(this.gegevensverzamelingen, id, 'gegevensverzameling');
    const naam = this.tekst(id, t('skos', 'prefLabel'));
    const attributen = this.vasteVolgorde(this.attributenVan(id));
    return {
      id,
      invoer: { naam, definitie: this.tekst(id, t('skos', 'definition')) },
      attributen: attributen.map((a) => this.verwijzing(a)),
      zin: zinGegevensverzameling(this, naam || this.naam(id), attributen),
      meldingen: this.meldingenVan(id),
    };
  }

  lijstAttributen(metInput: boolean | undefined): Verwijzing[] {
    return this.attributenInVolgorde()
      .filter((a) => !metInput || (this.attributen.get(a)?.input.length ?? 0) > 0)
      .map((a) => this.verwijzing(a));
  }

  attribuutInvoer(id: Id): AttribuutInvoer {
    const info = this.attributen.get(id);
    if (!info) throw dienstFout('onbekend-id', 'Onbekend attribuut.');
    const def = info.definitie;
    const o = (p: RDF.NamedNode, s: string | null = def) => this.object(s, p)?.value;
    const datatype = o(t('sh', 'datatype'));
    const klasse = o(t('sh', 'class'));
    const grootheid = o(t('qudt', 'hasQuantityKind'), id);
    const eenheid = o(t('qudt', 'unit'), id);
    const heeftLijst = def !== null && this.spec.getObjects(def, t('sh', 'in'), null).length > 0;
    let code: DatatypeCode;
    if (heeftLijst) code = 'waardelijst';
    else if (klasse) code = 'verwijzing';
    else if (grootheid === 'http://qudt.org/vocab/quantitykind/Currency') code = 'bedrag';
    else if (eenheid || grootheid || this.geheugen.hoeveelheden.has(id)) code = 'hoeveelheid';
    else code = DATATYPEN[datatype ?? ''] ?? 'tekst';

    const invoer: AttribuutInvoer = {
      naam: this.tekst(id, t('skos', 'prefLabel')),
      definitie: this.tekst(id, t('skos', 'definition')),
      gegevensverzameling: info.gegevensverzameling ?? '',
      datatype: code,
      verplicht: Number(o(t('sh', 'minCount')) ?? 0) >= 1,
      meerdereWaarden: o(t('sh', 'maxCount')) !== '1',
      oordeelBijFout: OORDELEN[o(t('sh', 'severity')) ?? ''] ?? 'Blokkade',
    };
    if (code === 'tekst' && o(t('sh', 'maxLength')) === '1') invoer.eenTeken = true;
    if (grootheid) invoer.grootheid = grootheid;
    if (eenheid) invoer.eenheid = eenheid;
    if (code === 'waardelijst') {
      const bron = o(t('dct', 'source'));
      if (bron) invoer.waardelijst = bron;
    }
    if (klasse) invoer.verwijstNaar = klasse;
    const aquo = Object.entries(AQUO)
      .map(([k, p]) => [k, this.object(id, p)?.value] as const)
      .filter((x): x is readonly [string, string] => x[1] !== undefined);
    if (aquo.length > 0) invoer.aquo = Object.fromEntries(aquo);
    return invoer;
  }

  /** Requirements whose sh:path is the attribute. */
  eisenDieToetsen(a: string): string[] {
    return [...this.eisen.values()].filter((e) => e.pad === a).map((e) => e.iri);
  }

  /** Requirements that read the attribute (dm:leest) other than through $PATH. */
  eisenDieGebruiken(a: string): string[] {
    return [...this.eisen.keys()].filter((e) => this.gebruikteAttributen(e).includes(a));
  }

  /** Rules that read the attribute. */
  gelezenDoor(a: string): string[] {
    return this.regels.filter((r) => this.analyse.leest.get(r)?.includes(a));
  }

  leesAttribuut(id: Id): Attribuut {
    const invoer = this.attribuutInvoer(id);
    const r = this.rol(id);
    const regel = this.regelsVoor(id)[0];
    return {
      id,
      variabelenaam: lokaleNaam(id),
      invoer,
      rol: r.rol,
      komtBinnenVia: r.komtBinnenVia,
      kanaal: r.kanaal,
      gaatNaarAfnemer: this.attributen.get(id)?.output ?? false,
      eisenDieToetsen: this.eisenDieToetsen(id).map((e) => this.verwijzing(e)),
      eisenDieGebruiken: this.eisenDieGebruiken(id).map((e) => this.verwijzing(e)),
      afleidingsregel: regel ? this.verwijzing(regel) : null,
      gelezenDoor: this.gelezenDoor(id).map((x) => this.verwijzing(x)),
      testgevallen: this.testgevalRegels([...this.eisenDieToetsen(id), ...this.regelsVoor(id)]),
      zin: zinAttribuut(this, id),
      meldingen: this.meldingenVan(id),
    };
  }

  // --- 3.5 requirements ---------------------------------------------------------------------

  /**
   * Attributes a requirement uses (PSA 4.3): what its SPARQL reads, without the tested
   * attribute. With a working file, in the order of the condition's variables (Vocabulaire 3.1).
   */
  gebruikteAttributen(eis: string): string[] {
    const info = this.eisen.get(eis);
    const leest = (this.analyse.leest.get(eis) ?? []).filter((a) => a !== info?.pad);
    const voorwaarde = this.object(eis, t('dm', 'voorwaarde'), this.werkbestand)?.value;
    if (!voorwaarde) return leest;
    const ontleding = ontleedVoorwaarde(voorwaarde);
    if (!ontleding.ok) return leest;
    const opNaam = new Map(leest.map((a) => [lokaleNaam(a), a]));
    const geordend = ontleding.variabelen.map((v) => opNaam.get(v)).filter((a): a is string => a !== undefined);
    return [...geordend, ...leest.filter((a) => !geordend.includes(a))];
  }

  private parameters(eis: string, soort: CatalogusSoort | null): Record<string, string | boolean> {
    const uit: Record<string, string | boolean> = {};
    for (const p of soort?.parameters ?? []) {
      if (p.pad === NS.dm + 'voorwaarde') {
        const v = this.object(eis, t('dm', 'voorwaarde'), this.werkbestand);
        if (v) uit[p.sleutel] = v.value;
      } else if (p.pad === NS.dm + 'leest') {
        const a = this.gebruikteAttributen(eis)[0];
        if (a) uit[p.sleutel] = a;
      } else {
        const v = this.spec.getObjects(eis, p.pad, null)[0];
        if (v) uit[p.sleutel] = v.termType === 'Literal' ? alsTekst(v) : v.value;
      }
    }
    return uit;
  }

  /** The SPARQL text of a requirement or rule, for `alleenSparql`. */
  private sparqlVan(iri: string): string {
    const construct = this.object(iri, t('sh', 'construct'));
    if (construct) return construct.value.trim();
    const c = this.object(iri, t('sh', 'sparql'));
    return this.object(c, t('sh', 'select'))?.value.trim() ?? '';
  }

  /** FormuleAnalyse of a stored formula or condition (API 3.6). */
  formuleAnalyse(iri: string, gelezen: string[], werkTerm: 'formule' | 'voorwaarde', berekend?: string | null): FormuleAnalyse {
    const tekst = this.object(iri, t('dm', werkTerm), this.werkbestand)?.value;
    if (tekst === undefined) {
      return {
        geldig: true,
        fouten: [],
        variabelen: gelezen.map((a) => this.verwijzing(a)),
        zin: '',
        alleenSparql: this.zonderWerkbestand || !this.werkbestand.size ? this.sparqlVan(iri) : null,
      };
    }
    return controleerFormule(this, tekst, werkTerm, berekend).analyse;
  }

  leesEis(id: Id): Eis {
    const info = this.eisen.get(id);
    if (!info) throw dienstFout('onbekend-id', 'Onbekende eis.');
    const gebruikt = this.gebruikteAttributen(id);
    const vereist = this.spec.getObjects(id, t('dct', 'requires'), null).map((x) => this.verwijzingNaarRegelOfDefinitie(x.value));
    const extern = info.stroom !== null && info.stroom.kanaal !== 'Bericht';
    const stroomNaam = info.stroom ? this.naam(info.stroom.iri) : null;
    const eis: Eis = {
      id,
      invoer: {
        getoetstAttribuut: info.pad,
        soort: info.soort?.id ?? null,
        parameters: this.parameters(id, info.soort),
        oordeel: OORDELEN[this.object(id, t('sh', 'severity'))?.value ?? ''] ?? 'Blokkade',
        dimensie: this.object(id, t('dqv', 'inDimension'))?.value ?? null,
        naam: this.tekst(id, t('sh', 'name')),
        doel: this.tekst(id, t('dct', 'description')),
        melding: this.tekst(id, t('sh', 'message')),
      },
      afgeleid: {
        gebruikteAttributen: {
          waarde: gebruikt.map((a) => this.verwijzing(a)),
          waarom:
            gebruikt.length === 0
              ? 'De controle gebruikt geen andere attributen dan het getoetste attribuut.'
              : 'Deze attributen komen voor in de controle.',
        },
        voorliggendeEisen: {
          waarde: vereist,
          waarom: vereist.length === 0 ? 'De eis steunt op geen andere eis.' : 'De eis heeft deze waarden nodig om te kunnen toetsen.',
        },
        uitvoering: {
          waarde: extern ? 'extern' : 'bericht',
          waarom: extern
            ? `De eis hoort bij de externe stroom ${stroomNaam ?? ''} en wordt daar uitgevoerd.`
            : 'De eis wordt uitgevoerd op het bericht.',
        },
        stroom: {
          waarde: info.stroom ? this.verwijzing(info.stroom.iri) : null,
          waarom: info.stroom ? `De eis staat bij de stroom ${stroomNaam ?? ''}.` : 'De eis staat bij geen enkele stroom.',
        },
      },
      zin: zinEis(this, id),
      meldingen: this.meldingenVan(id),
      zinBevestigd: this.zinBevestigd(id),
      testgevallen: this.testgevalRegels([id]),
    };
    if (info.soort?.parameters.some((p) => p.pad === NS.dm + 'voorwaarde')) {
      eis.voorwaarde = this.formuleAnalyse(id, this.analyse.leest.get(id) ?? [], 'voorwaarde');
    }
    return eis;
  }

  /**
   * "Deze zin en het doel zeggen hetzelfde" (PSA 8.5): on while the current sentence equals
   * the confirmed one in the working file (dm:bevestigdeZin, ADR 0006).
   */
  zinBevestigd(id: string): boolean {
    const bevestigd = this.object(id, t('dm', 'bevestigdeZin'), this.werkbestand)?.value;
    return bevestigd !== undefined && bevestigd === zinEis(this, id);
  }

  lijstEisen(): EisGroep[] {
    return this.stromen.map((s) => ({
      stroom: this.verwijzing(s.iri),
      eisen: this.stroomEisen(s).map((e) => ({
        eis: this.verwijzing(e),
        getoetstAttribuut: this.eisen.get(e)?.pad ? this.verwijzing(this.eisen.get(e)?.pad ?? '') : null,
        oordeel: OORDELEN[this.object(e, t('sh', 'severity'))?.value ?? ''] ?? 'Blokkade',
        meldingen: this.telling(e),
        dimensie: this.object(e, t('dqv', 'inDimension'))?.value ?? null,
      })),
    }));
  }

  // --- 3.7 derivation rules -------------------------------------------------------------------

  lijstAfleidingsregels(): AfleidingsregelRegel[] {
    return this.regels.map((r, i) => {
      const b = this.analyse.berekent.get(r)?.[0];
      return { regel: this.verwijzing(r), berekendAttribuut: b ? this.verwijzing(b) : null, volgorde: i + 1, meldingen: this.telling(r) };
    });
  }

  leesAfleidingsregel(id: Id): Afleidingsregel {
    this.bekend(this.regels, id, 'afleidingsregel');
    const b = this.analyse.berekent.get(id)?.[0] ?? null;
    const gelezen = this.analyse.leest.get(id) ?? [];
    const voorwaarden = this.spec.getObjects(id, t('sh', 'condition'), null).map((x) => this.verwijzingNaarRegelOfDefinitie(x.value));
    const volgorde = this.regels.indexOf(id) + 1;
    const formule = this.formuleAnalyse(id, gelezen, 'formule', b);
    return {
      id,
      invoer: {
        berekendAttribuut: b,
        formule: this.object(id, t('dm', 'formule'), this.werkbestand)?.value ?? '',
        naam: this.tekst(id, t('rdfs', 'label')),
      },
      formule,
      afgeleid: {
        gelezenAttributen: {
          waarde: gelezen.map((a) => this.verwijzing(a)),
          waarom: 'Deze attributen komen voor in de formule.',
        },
        voorwaarden: {
          waarde: voorwaarden,
          waarom:
            voorwaarden.length === 0
              ? 'De regel wacht op geen enkele eis.'
              : 'De regel rekent alleen als deze definities en Blokkade-eisen geslaagd zijn.',
        },
        volgorde: { waarde: volgorde, waarom: `De regel is nummer ${volgorde} in de volgorde van uitvoering.` },
      },
      zin: zinAfleidingsregel(this, id),
      meldingen: this.meldingenVan(id),
      testgevallen: this.testgevalRegels([id]),
    };
  }

  // --- 3.8 test cases ---------------------------------------------------------------------------

  private testgeval(id: Id): TestgevalInfo {
    const x = this.testgevallen.find((g) => g.iri === id);
    if (!x) throw dienstFout('onbekend-id', 'Onbekend testgeval.');
    return x;
  }

  verwachting(x: TestgevalInfo): Verwachting {
    const r = x.resultaat;
    const resultaten = r ? this.manifest.getObjects(r, t('sh', 'result'), null) : [];
    const melding = (res: RDF.Term) => ({
      eis: this.object(res, t('sh', 'sourceShape'), this.manifest)?.value ?? '',
      knoop: lokaleNaam(this.object(res, t('sh', 'focusNode'), this.manifest)?.value ?? ''),
    });
    if (r && resultaten.length > 0) {
      const meldingen = resultaten.map(melding);
      // Niet vastgesteld only when the subject relies through dct:requires on a result
      // of the expected report (PSA 4.6, 4.7); otherwise another shape is expected to fail.
      const nietVastgesteld = leidNietVastgesteldAf(this.spec, this.manifest, r).some((n) => n.eis === x.onderwerp);
      if (nietVastgesteld && !meldingen.some((m) => m.eis === x.onderwerp)) return { soort: 'nietVastgesteld', gefaald: meldingen };
      return { soort: 'faalt', meldingen };
    }
    if (x.onderwerp && this.regels.includes(x.onderwerp) && x.shapes) return this.verwachteUitkomst(x.shapes) ?? { soort: 'slaagt' };
    return { soort: 'slaagt' };
  }

  /** Expectation shape of a rule test: `sh:targetNode` with minInclusive and maxInclusive (PSA 4.6). */
  private verwachteUitkomst(pad: string): Verwachting | null {
    const store = this.testdata(pad);
    const shape = store.getSubjects(t('sh', 'targetNode'), null, null)[0];
    const knoop = this.object(shape ?? null, t('sh', 'targetNode'), store);
    const p = this.object(shape ?? null, t('sh', 'property'), store);
    const min = this.object(p, t('sh', 'minInclusive'), store);
    const max = this.object(p, t('sh', 'maxInclusive'), store);
    if (!knoop || min?.termType !== 'Literal' || max?.termType !== 'Literal') return null;
    // Exact decimals (DM-073): 0.3915 and 0.3925 read back as 0,392 and 0,0005.
    const lo = leesDecimaal(min.value);
    const hi = leesDecimaal(max.value);
    if (lo && hi) {
      const tekst = (d: Decimaal) => decimaalTekst(d, ',');
      return { soort: 'uitkomst', knoop: lokaleNaam(knoop.value), waarde: tekst(helft(plus(lo, hi))), tolerantie: tekst(helft(verschil(hi, lo))) };
    }
    const fmt = (n: number) => String(n).replace('.', ',');
    const [l, h] = [Number(min.value), Number(max.value)];
    return { soort: 'uitkomst', knoop: lokaleNaam(knoop.value), waarde: fmt((l + h) / 2), tolerantie: fmt((h - l) / 2) };
  }

  testgevalRegels(onderwerpen: string[]): TestgevalRegel[] {
    return this.testgevallen
      .filter((x) => x.onderwerp !== null && onderwerpen.includes(x.onderwerp))
      .map((x) => ({ testgeval: this.verwijzing(x.iri), verwachting: this.verwachting(x).soort, uitkomst: 'Niet gedraaid', verouderd: false }));
  }

  lijstTestgevallen(): TestgevalGroep[] {
    return [...this.eisen.keys(), ...this.regels].map((o) => ({
      onderwerp: this.verwijzing(o),
      testgevallen: this.testgevalRegels([o]),
      meldingen: this.meldingenVan(o).filter((m) => m.sleutel.includes('testgeval')),
    }));
  }

  leesTestgeval(id: Id): Testgeval {
    const x = this.testgeval(id);
    const invoer: TestgevalInvoer = {
      naam: this.tekst(id, t('rdfs', 'label'), this.manifest),
      onderwerp: x.onderwerp ?? '',
      testgegevens: x.data ? padNaarIri(x.data) : '',
      verwachting: this.verwachting(x),
      toelichting: this.tekst(id, t('rdfs', 'comment'), this.manifest),
    };
    return {
      id,
      invoer,
      uitkomst: null,
      verouderd: false,
      zin: zinTestgeval(this, invoer),
      meldingen: this.meldingenVan(id),
    };
  }

  /** Test data files used by the manifest, in order of first use. */
  testgegevensPaden(): string[] {
    const uit: string[] = [];
    for (const x of this.testgevallen) if (x.data && !uit.includes(x.data)) uit.push(x.data);
    return uit;
  }

  lijstTestgegevens(): Verwijzing[] {
    return this.testgegevensPaden().map((p) => this.verwijzing(padNaarIri(p)));
  }

  /**
   * A node of test data in plain words, "Diertransport 2", from its type in the test data
   * (DM-084). A node not saved yet gets the name of the collection whose nodes share its
   * prefix; a node that is not found keeps its name.
   */
  knoopNaam(knoop: string): string {
    const iri = knoop.includes(':') ? knoop : this.namespace + knoop;
    const sleutel = lokaleNaam(iri);
    const naamVan = (type: RDF.Term | undefined) => (type ? this.naam(type.value) || lokaleNaam(type.value) : '');
    for (const store of this.data.values()) {
      const type = store.getObjects(iri, t('rdf', 'type'), null)[0];
      if (type) return knoopNaamUit(naamVan(type), sleutel);
    }
    const begin = knoopBegin(sleutel);
    if (begin)
      for (const store of this.data.values())
        for (const q of store.getQuads(null, t('rdf', 'type'), null, null))
          if (knoopBegin(lokaleNaam(q.subject.value)) === begin) return knoopNaamUit(naamVan(q.object), sleutel);
    return sleutel;
  }

  leesTestgegevens(id: Id): Testgegevens {
    const pad = iriNaarPad(id);
    if (!pad || !this.testgegevensPaden().includes(pad)) throw dienstFout('onbekend-id', 'Onbekende testgegevens.');
    const store = this.testdata(pad);
    const knopen = store.getSubjects(t('rdf', 'type'), null, null);
    const sleutels = new Set(knopen.map((k) => k.value));
    const knoop = (k: RDF.Term): Knoop => {
      const waarden: Knoop['waarden'] = [];
      for (const q of store.getQuads(k, null, null, null)) {
        if (q.predicate.value === NS.rdf + 'type') continue;
        let rij = waarden.find((w) => w.attribuut === q.predicate.value);
        if (!rij) waarden.push((rij = { attribuut: q.predicate.value, waarden: [] }));
        rij.waarden.push(waarde(q.object, sleutels));
      }
      return { sleutel: lokaleNaam(k.value), gegevensverzameling: this.object(k, t('rdf', 'type'), store)?.value ?? '', waarden };
    };
    return {
      id,
      invoer: { naam: testgegevensNaam(pad), knopen: knopen.map(knoop) },
      bestand: pad.slice('tests/data/'.length),
      gebruiktDoor: this.testgevallen.filter((x) => x.data === pad).map((x) => this.verwijzing(x.iri)),
    };
  }

  // --- references -------------------------------------------------------------------------------

  /** Parts that refer to `id` (API 3.4, `verwijzingenNaar`). */
  verwijzingenNaar(id: Id): Verwijzing[] {
    const uit = new Set<string>();
    if (this.attributen.has(id)) {
      for (const e of [...this.eisenDieToetsen(id), ...this.eisenDieGebruiken(id)]) uit.add(e);
      for (const r of [...this.gelezenDoor(id), ...this.regelsVoor(id)]) uit.add(r);
      for (const s of this.attributen.get(id)?.input ?? []) uit.add(s.iri);
    } else if (this.eisen.has(id) || this.regels.includes(id)) {
      for (const p of [t('dct', 'requires'), t('sh', 'condition')]) for (const s of this.spec.getSubjects(p, id, null)) uit.add(s.value);
      for (const x of this.testgevallen) if (x.onderwerp === id) uit.add(x.iri);
    } else if (this.gegevensverzamelingen.includes(id)) {
      for (const a of this.attributenVan(id)) uit.add(a);
    } else if (this.stromen.some((s) => s.iri === id)) {
      for (const e of this.stroomEisen(this.stroomInfo(id))) uit.add(e);
    } else if (this.testgegevensPaden().includes(iriNaarPad(id) ?? '')) {
      for (const x of this.testgevallen) if (x.data === iriNaarPad(id)) uit.add(x.iri);
    } else throw dienstFout('onbekend-id', 'Onbekend onderdeel.');
    uit.delete(id);
    return [...uit].map((x) => this.verwijzing(x));
  }
}

const DATATYPEN: Record<string, DatatypeCode> = {
  [NS.xsd + 'boolean']: 'janee',
  [NS.xsd + 'integer']: 'geheelGetal',
  [NS.xsd + 'decimal']: 'decimaal',
  [NS.xsd + 'double']: 'decimaal',
  [NS.xsd + 'string']: 'tekst',
  [NS.xsd + 'date']: 'datum',
  [NS.xsd + 'dateTime']: 'datumTijd',
  [NS.xsd + 'duration']: 'duur',
  [NS.xsd + 'anyURI']: 'webadres',
};

const AQUO = {
  grootheid: t('iop', 'hasProperty'),
  parameter: t('iop', 'hasObjectOfInterest'),
  hoedanigheid: t('iop', 'hasConstraint'),
  compartiment: t('iop', 'hasMatrix'),
  waardebepalingsmethode: t('dct', 'conformsTo'),
  waardebewerkingsmethode: t('iop', 'hasStatisticalModifier'),
};

/** "tests/data/transport-25-dieren.ttl" -> "Transport 25 dieren". */
function testgegevensNaam(pad: string): string {
  const basis = pad.slice(pad.lastIndexOf('/') + 1).replace(/\.ttl$/, '').replace(/-/g, ' ');
  return basis.charAt(0).toUpperCase() + basis.slice(1);
}

function waarde(o: RDF.Term, knopen: Set<string>): Waarde {
  if (o.termType === 'Literal') {
    if (o.datatype.value === NS.xsd + 'boolean') return { soort: 'janee', waarde: o.value === 'true' || o.value === '1' };
    return { soort: 'tekst', waarde: alsTekst(o) };
  }
  if (knopen.has(o.value)) return { soort: 'knoop', waarde: lokaleNaam(o.value) };
  return { soort: 'begrip', waarde: o.value };
}
