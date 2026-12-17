// Types of the API between the services layer and the presentation layer.
// This file follows docs/API.md literally (section 5): change both together.
// Section numbers in the comments refer to docs/API.md.

/** Opaque identifier handed out by the services; never shown or parsed by the UI. */
export type Id = string;

export type Oordeel = 'Blokkade' | 'Waarschuwing' | 'Informatie';
export type Kanaal = 'Bericht' | 'Opvraging' | 'Deskundigenbeoordeling';
export type Rol = 'Doorgeleverd' | 'Alleen input' | 'Intern berekend' | 'Berekend';

/** The parts of a specification, in the order of the navigation (PSA 8.3). */
export type Onderdeel =
  | 'afspraak'
  | 'stroom'
  | 'gegevensverzameling'
  | 'attribuut'
  | 'eis'
  | 'afleidingsregel'
  | 'testgeval'
  | 'testgegevens'
  | 'export';

/** A reference to a part, with its name as the user knows it. */
export interface Verwijzing {
  soort: Onderdeel;
  id: Id;
  naam: string;
}

/** Something the app derived, with the reason in plain Dutch (PSA 8.1). */
export interface Afgeleid<T> {
  waarde: T;
  waarom: string;
}

/**
 * Where a message is about, with the part's name for the list of messages (PSA 8.7).
 * `veld` names the form field, for "Ga naar" and aria-describedby (PSA 8.9):
 * - a key of the part's `...Invoer` type, such as "naam" or "getoetstAttribuut";
 * - "parameters.<Parameter.sleutel>" for a field of a kind of check;
 * - "knopen.<Knoop.sleutel>.<attribute Id>" for a value in test data.
 * Without `veld` the message is about the part as a whole.
 */
export interface Plek extends Verwijzing {
  veld?: string;
}

/** A message about the specification itself (F3, F14, PSA 4.2, 4.6, 4.7). */
export interface Melding {
  /** Stable for the same finding; letters, digits and "-" only, so it can be a DOM id. */
  sleutel: string;
  oordeel: Oordeel;
  /** For the list of messages: what is wrong, where, and what to do (PSA 8.7). */
  tekst: string;
  /** Shorter, without the place, for next to the field. */
  tekstBijVeld: string;
  /** Label of a suggested action, such as "Testgeval toevoegen". */
  actie?: string;
  plek: Plek;
  /** True if this finding stops the export: exactly when `oordeel` is 'Blokkade' (ADR 0010). */
  blokkeertExport: boolean;
}

export type Telling = Record<Oordeel, number>;

/** Result of every change: saving never fails on content (PSA 8.1). */
export interface Opgeslagen {
  id: Id;
  /** Messages about the changed part and the parts it affects, after the change. */
  meldingen: Melding[];
  /** Keys of messages that disappeared with this change. */
  opgelost: string[];
  /** For the message bar, e.g. "Opgeslagen; 1 nieuwe waarschuwing" (PSA 8.2). */
  samenvatting: string;
}

/** Sentence and messages of a form that is not saved yet (section 1, point 10). */
export interface Voorbeeld {
  zin: string;
  meldingen: Melding[];
}

export interface Keuze {
  id: Id;
  naam: string;
  uitleg?: string;
}

/** File path inside the package folder (as in PSA 5.1) mapped to its Turtle text. */
export type Bestanden = Record<string, string>;

export type DienstFoutCode =
  | 'onbekend-id'
  | 'geen-specificatie'
  | 'ongeldig-bestand'
  | 'opslag'
  | 'vervangen'
  | 'intern';

/** Thrown only for the cases in section 1, point 5. `message` is plain Dutch. */
export interface DienstFout extends Error {
  code: DienstFoutCode;
}

export interface Wijziging {
  /** Increases by one with every change. */
  versie: number;
  /** Parts that may show something different now. */
  onderdelen: Onderdeel[];
  /** Ids of the parts that were created, changed or removed. */
  ids: Id[];
}

export interface Kop {
  /** The package title (`AfspraakInvoer.pakketTitel`). */
  naam: string;
  /** Version of the last export, or null before the first export. */
  versie: string | null;
  meldingen: Telling;
  /** Per part; the navigation shows 'testgegevens' together with 'testgeval'. */
  perOnderdeel: Record<Onderdeel, Telling>;
  exportGeblokkeerd: boolean;
}

export interface Ingelezen {
  kop: Kop;
  /** True if the package came without a working file: formulas are then only SPARQL (PSA 5.1). */
  zonderWerkbestand: boolean;
  meldingen: Melding[];
  samenvatting: string;
}

export interface RecenteSpecificatie {
  id: Id;
  naam: string;
  /** ISO 8601 date-time. */
  laatstGeopend: string;
}

export interface Overzicht {
  afspraak: string;
  dataproduct: string;
  /** One line per stream, as a sentence. */
  stromen: { stroom: Verwijzing; zin: string }[];
  meldingen: Telling;
  samenvatting: string;
}

export interface AfspraakInvoer {
  /** Title of the package (`dct:title` of the `dct:Standard`), shown in the header. */
  pakketTitel: string;
  /** Maker of the package (`dct:creator`); the issue date is set at export. */
  maker: Id | null;
  leverancier: Id | null;
  afnemer: Id | null;
  titel: string;
  beschrijving: string;
  uitgever: Id | null;
}

export interface Afspraak {
  invoer: AfspraakInvoer;
  /** Attributes the consumer receives (output shapes of the data product). */
  output: Verwijzing[];
  zin: string;
  meldingen: Melding[];
}

export interface StroomInvoer {
  naam: string;
  type: Kanaal;
  uitgever: Id | null;
  beschrijving: string;
  /** Attributes in this stream's shapes. */
  attributen: Id[];
}

export interface StroomRegel {
  stroom: Verwijzing;
  type: Kanaal;
  extern: boolean;
  zin: string;
  meldingen: Telling;
}

export interface Stroom {
  id: Id;
  invoer: StroomInvoer;
  extern: boolean;
  eisen: Verwijzing[];
  zin: string;
  meldingen: Melding[];
}

export interface RolRij {
  attribuut: Verwijzing;
  gegevensverzameling: Verwijzing;
  komtBinnenVia: Afgeleid<Verwijzing | null>;
  kanaal: Kanaal | null;
  gaatNaarAfnemer: boolean;
  /** `waarom` is the sentence of the column "Waarom" in PSA 8.4. */
  rol: Afgeleid<Rol>;
  consistentie: Melding[];
}

export interface RolTabel {
  rijen: RolRij[];
  /** Text summary, required for every visualisation (PSA 7). */
  samenvatting: string;
}

export interface GegevensverzamelingInvoer {
  naam: string;
  definitie: string;
}

export interface GegevensBoom {
  gegevensverzameling: Verwijzing;
  attributen: { attribuut: Verwijzing; rol: Rol }[];
  meldingen: Telling;
}

export interface Gegevensverzameling {
  id: Id;
  invoer: GegevensverzamelingInvoer;
  attributen: Verwijzing[];
  zin: string;
  meldingen: Melding[];
}

export type DatatypeCode =
  | 'janee'
  | 'geheelGetal'
  | 'decimaal'
  | 'hoeveelheid'
  | 'bedrag'
  | 'tekst'
  | 'datum'
  | 'datumTijd'
  | 'duur'
  | 'webadres'
  | 'waardelijst'
  | 'verwijzing';

/** `naam` is the name in the first column of the datatype table in PSA 4.1. */
export interface DatatypeKeuze {
  code: DatatypeCode;
  naam: string;
  uitleg: string;
}

/** Aquo characteristics; all optional (PSA 4.1, B31). Values are Aquo concept ids. */
export interface AquoKenmerken {
  grootheid?: Id;
  parameter?: Id;
  hoedanigheid?: Id;
  compartiment?: Id;
  waardebepalingsmethode?: Id;
  waardebewerkingsmethode?: Id;
}

export interface AttribuutInvoer {
  naam: string;
  definitie: string;
  gegevensverzameling: Id;
  datatype: DatatypeCode;
  verplicht: boolean;
  meerdereWaarden: boolean;
  /** Only for 'tekst': one character is text with maximum length 1. */
  eenTeken?: boolean;
  /** For 'hoeveelheid': QUDT quantity kind and unit; for 'bedrag': the currency unit. */
  grootheid?: Id;
  eenheid?: Id;
  /** For 'waardelijst'. */
  waardelijst?: Id;
  /** For 'verwijzing': the data collection referred to. */
  verwijstNaar?: Id;
  aquo?: AquoKenmerken;
  /** Default 'Blokkade' (PSA 4.1). */
  oordeelBijFout: Oordeel;
}

export interface AttribuutVoorbeeld extends Voorbeeld {
  /** The variable name the app would give (PSA 4.1, IRIs). */
  variabelenaam: string;
}

export interface Attribuut {
  id: Id;
  variabelenaam: string;
  invoer: AttribuutInvoer;
  rol: Afgeleid<Rol>;
  komtBinnenVia: Afgeleid<Verwijzing | null>;
  kanaal: Kanaal | null;
  gaatNaarAfnemer: boolean;
  eisenDieToetsen: Verwijzing[];
  eisenDieGebruiken: Verwijzing[];
  afleidingsregel: Verwijzing | null;
  /** Rules that read this attribute. */
  gelezenDoor: Verwijzing[];
  testgevallen: TestgevalRegel[];
  zin: string;
  meldingen: Melding[];
}

export type VeldSoort = 'getal' | 'tekst' | 'datum' | 'patroon' | 'voorwaarde' | 'attribuut' | 'keuze' | 'janee';

/** A form field of a kind of check, from `sh:parameter` in the catalogue (ADR 0003 app-configuratie, PR 12). */
export interface Parameter {
  /** Key in `EisInvoer.parameters`. */
  sleutel: string;
  naam: string;
  uitleg: string;
  soort: VeldSoort;
  verplicht: boolean;
  keuzes?: Keuze[];
  /** Unit of the tested attribute, for Minimum and Maximum, e.g. "kg". */
  eenheid?: string;
  /** Prefilled value, as text. */
  standaard?: string;
}

export interface SoortControle {
  id: Id;
  naam: string;
  uitleg: string;
  parameters: Parameter[];
  /** Advice for the dimension, with its reason (PSA 8.5, step 3). */
  adviesDimensie: Afgeleid<Id> | null;
  adviesOordeel: Afgeleid<Oordeel> | null;
  /** Streams this kind belongs to (Bericht, or an external stream). */
  stroomtypen: Kanaal[];
  /** Parameter keys of which at least one must be filled, e.g. Minimum and Maximum. */
  minstensEenVan?: string[];
}

/** Level of a requirement (eisencatalogus, DM-065): what it is about and who tests it. */
export type Niveau = 'attribuut' | 'levering' | 'stroom' | 'afspraak';

/**
 * A prepared requirement for a NORA quality attribute (DM-065, ADR 0015): a help to fill in the
 * requirement form, from app/configuratie/voorbereide-eisen.ttl. Not part of the package.
 */
export interface VoorbereideEis {
  id: Id;
  /** Short and stable per dimension, like CO-4. */
  code: string;
  /** The NORA quality attribute (dqv:Dimension) it belongs to. */
  kwaliteitsattribuut: Id;
  /** The requirement in plain language; the parts between ‹ › are for the user to fill in. */
  zin: string;
  /** Suggested name, goal and message of the requirement. */
  naam: string;
  doel: string;
  melding: string;
  /** Advice for the judgement; null for an agreement. */
  oordeel: Oordeel | null;
  niveau: Niveau;
  /** The kind of check it can be made with now, or null. */
  soort: Id | null;
  /**
   * 'eis': opens a filled-in requirement form; 'attribuut': part of the attribute definition
   * (kind Definitie), set on the attribute; 'nog-niet': the app cannot do it yet, see `ontbreekt`.
   */
  uitvoering: 'eis' | 'attribuut' | 'nog-niet';
  /** Prefilled form fields, keyed like `EisInvoer.parameters`. */
  parameters: Record<string, string>;
  /** How it looks in one of the examples; may be empty. */
  voorbeeld: string;
  /** What is missing, when the app cannot do it yet; may be empty. */
  ontbreekt: string;
}

export interface DimensieGroep {
  hoofddimensie: Keuze;
  kwaliteitsattributen: Keuze[];
}

export interface EisInvoer {
  /** Only attributes with input (PSA 8.5, step 1). */
  getoetstAttribuut: Id | null;
  soort: Id | null;
  /** Values as the user typed them, keyed by `Parameter.sleutel`; numbers may use a decimal comma. */
  parameters: Record<string, string | boolean>;
  oordeel: Oordeel;
  dimensie: Id | null;
  naam: string;
  doel: string;
  melding: string;
}

export interface EisAfgeleid {
  gebruikteAttributen: Afgeleid<Verwijzing[]>;
  voorliggendeEisen: Afgeleid<Verwijzing[]>;
  /** Executed with the message or externally (PSA 4.3, 5.3). */
  uitvoering: Afgeleid<'bericht' | 'extern'>;
  stroom: Afgeleid<Verwijzing | null>;
}

export interface EisVoorbeeld extends Voorbeeld {
  afgeleid: EisAfgeleid;
  /** Present when the kind has a condition field. */
  voorwaarde?: FormuleAnalyse;
}

export interface Eis extends EisVoorbeeld {
  id: Id;
  invoer: EisInvoer;
  zinBevestigd: boolean;
  testgevallen: TestgevalRegel[];
}

export interface EisGroep {
  stroom: Verwijzing;
  eisen: { eis: Verwijzing; getoetstAttribuut: Verwijzing | null; oordeel: Oordeel; meldingen: Telling; dimensie: Id | null }[];
}

/** 'formule' is a number (level `som`), 'voorwaarde' is true or false (level `expressie`), Vocabulaire 4.1. */
export type FormuleSoort = 'formule' | 'voorwaarde';

export interface FormuleContext {
  /** The tested attribute of a requirement, or the computed attribute of a rule. */
  attribuut: Id | null;
}

/** Positions are UTF-16 offsets in `tekst`, end exclusive, for highlighting. */
export interface FormuleFout {
  begin: number;
  eind: number;
  tekst: string;
  oordeel: Oordeel;
}

export interface FormuleAnalyse {
  geldig: boolean;
  /** Syntax errors, unknown names, unit errors and warnings (F15). */
  fouten: FormuleFout[];
  /** Attributes in order of first appearance. */
  variabelen: Verwijzing[];
  zin: string;
  /**
   * Only for a package read without working file: the SPARQL of the requirement
   * or rule, read-only (PSA 5.1, section 1 point 11). Otherwise null.
   */
  alleenSparql: string | null;
}

export interface Aanvulling {
  invoegen: string;
  naam: string;
  uitleg: string;
  /** Range of `tekst` to replace. */
  vanaf: number;
  tot: number;
}

export interface AfleidingsregelInvoer {
  berekendAttribuut: Id | null;
  formule: string;
  naam: string;
}

export interface AfleidingsregelAfgeleid {
  gelezenAttributen: Afgeleid<Verwijzing[]>;
  /** Blokkade requirements and definitions the rule waits for (`sh:condition`). */
  voorwaarden: Afgeleid<Verwijzing[]>;
  /** Position in execution order, 1-based (`sh:order`). */
  volgorde: Afgeleid<number>;
}

export interface AfleidingsregelVoorbeeld extends Voorbeeld {
  formule: FormuleAnalyse;
  afgeleid: AfleidingsregelAfgeleid;
}

export interface Afleidingsregel extends AfleidingsregelVoorbeeld {
  id: Id;
  invoer: AfleidingsregelInvoer;
  testgevallen: TestgevalRegel[];
}

export interface AfleidingsregelRegel {
  regel: Verwijzing;
  berekendAttribuut: Verwijzing | null;
  volgorde: number;
  meldingen: Telling;
}

/** A value in test data. Literals are as typed (decimal comma allowed); the services convert them to the datatype. */
export type Waarde =
  | { soort: 'tekst'; waarde: string }
  | { soort: 'janee'; waarde: boolean }
  | { soort: 'begrip'; waarde: Id }
  /** Reference to another node of the same test data, by its `sleutel`. */
  | { soort: 'knoop'; waarde: string };

export interface Knoop {
  /** Local name of the node IRI, such as "t1" or "d1"; unique within the test data. */
  sleutel: string;
  gegevensverzameling: Id;
  waarden: { attribuut: Id; waarden: Waarde[] }[];
}

export interface TestgegevensInvoer {
  /** E.g. "Transport met 25 dieren"; also the base of the file name. */
  naam: string;
  knopen: Knoop[];
}

export interface Testgegevens {
  id: Id;
  invoer: TestgegevensInvoer;
  /** File name in tests/data/, read-only. */
  bestand: string;
  /** Test cases using this test data. */
  gebruiktDoor: Verwijzing[];
}

/** A requirement or attribute definition that should give a result at a node. */
export interface VerwachteMelding {
  /** A requirement, or an attribute definition (`TestFormulier.eisen`). */
  eis: Id;
  knoop: string;
}

export type Verwachting =
  | { soort: 'slaagt' }
  | { soort: 'faalt'; meldingen: VerwachteMelding[] }
  /** The failing requirements; the dependent requirement then gives no result (PSA 4.6). */
  | { soort: 'nietVastgesteld'; gefaald: VerwachteMelding[] }
  /** For a derivation rule: expected result with a tolerance (PSA 4.6, 8.6). */
  | { soort: 'uitkomst'; knoop: string; waarde: string; tolerantie: string };

export interface TestgevalInvoer {
  naam: string;
  /** The requirement or derivation rule tested (`dct:subject`). */
  onderwerp: Id;
  testgegevens: Id;
  verwachting: Verwachting;
  toelichting: string;
}

export interface TestVeld {
  attribuut: Verwijzing;
  soort: DatatypeCode | 'knoop';
  verplicht: boolean;
  meerdereWaarden: boolean;
  keuzes?: Keuze[];
  /** Unit of a quantity or amount, e.g. "kg". */
  eenheid?: string;
  /** Computed attributes are shown greyed out, "wordt berekend". */
  wordtBerekend: boolean;
  /** Set for a value from an external stream: "alsof opgevraagd bij" (PSA 8.6). */
  alsofOpgevraagdBij: Verwijzing | null;
  /** For 'knoop' fields: the data collection of the child node. */
  kindGegevensverzameling?: Id;
}

export interface TestFormulier {
  /** The data collection a new test case starts with. */
  startGegevensverzameling: Id;
  perGegevensverzameling: { gegevensverzameling: Verwijzing; velden: TestVeld[] }[];
  /** Requirements and attribute definitions the user can choose under "Faalt" and "Niet vastgesteld". */
  eisen: Verwijzing[];
}

export type TestUitkomst = 'Geslaagd' | 'Mislukt' | 'Niet gedraaid';

export interface TestgevalRegel {
  testgeval: Verwijzing;
  verwachting: Verwachting['soort'];
  uitkomst: TestUitkomst;
  /** True if the specification changed after the last run (shown as "uitkomst van vóór de laatste wijziging"). */
  verouderd: boolean;
}

export interface Testgeval {
  id: Id;
  invoer: TestgevalInvoer;
  uitkomst: TestgevalUitkomst | null;
  verouderd: boolean;
  zin: string;
  meldingen: Melding[];
}

export interface TestgevalUitkomst {
  testgeval: Verwijzing;
  onderwerp: Verwijzing;
  uitkomst: TestUitkomst;
  /** Difference between expectation and result in plain Dutch, one sentence per result (PSA 8.6). */
  verschil: string[];
  /** Set if the test could not run, e.g. a formula with a syntax error. */
  fout?: string;
}

export interface TestRun {
  /** ISO 8601 date-time. */
  moment: string;
  /** `Wijziging.versie` of the specification the run used. */
  versie: number;
  /** True once the specification has changed after this run. */
  verouderd: boolean;
  aantal: number;
  geslaagd: number;
  uitkomsten: TestgevalUitkomst[];
  /** For the message bar, e.g. "9 van 9 testgevallen geslaagd" (PSA 8.2). */
  samenvatting: string;
}

export interface TestgevalGroep {
  onderwerp: Verwijzing;
  testgevallen: TestgevalRegel[];
  /** Warning while a passing or failing test case is missing (PSA 4.6). */
  meldingen: Melding[];
}

export interface Controle {
  /** E.g. "2 blokkades en 1 waarschuwing; de export is geblokkeerd" (PSA 8.7). */
  samenvatting: string;
  meldingen: Melding[];
  telling: Telling;
  exportGeblokkeerd: boolean;
}

export interface Afhankelijkheid {
  /** A requirement or a derivation rule. */
  regel: Verwijzing;
  steuntOp: Afgeleid<Verwijzing[]>;
  steunenErop: Verwijzing[];
  /** A missing preceding rule, a cycle (PSA 4.7). */
  meldingen: Melding[];
}

export interface ExportStatus {
  /** What stops the export, each with a place for "Ga naar" (PSA 8.8). */
  blokkades: Melding[];
  vorigeVersie: string | null;
  /** Explanation of the three parts (PSA 5.4). */
  uitlegVersie: string;
  /** Files of PSA 5.1 with one line each on their content. */
  bestanden: { pad: string; inhoud: string }[];
}

export interface Export {
  versie: string;
  pakket: Bestanden;
  /** Turtle of the working file, kept apart from the package (PSA 5.1). */
  werkbestand: string;
}

/** Export runs all test cases first (PSA 8.8). */
export type ExportUitkomst =
  | { ok: true; export: Export; testRun: TestRun; samenvatting: string }
  | { ok: false; blokkades: Melding[]; testRun: TestRun | null; samenvatting: string };

export interface Diensten {
  // 3.1 Specificatie openen, kopbalk en navigatie
  nieuweSpecificatie(invoer: { naam: string; namespace?: string }): Promise<Kop>;
  openPakket(pakket: Bestanden, werkbestand?: string): Promise<Ingelezen>;
  recenteSpecificaties(): Promise<RecenteSpecificatie[]>;
  /** Id of the open specification, as in `RecenteSpecificatie.id`; null if none is open (DM-076). */
  huidigeId(): Promise<Id | null>;
  openRecent(id: Id): Promise<Kop>;
  leesBestanden(bestanden: FileList | File[]): Promise<{ pakket: Bestanden; werkbestand?: string }>;
  kop(): Promise<Kop>;
  overzicht(): Promise<Overzicht>;
  opWijziging(luisteraar: (w: Wijziging) => void): () => void;

  // 3.2 Afspraak
  leesAfspraak(): Promise<Afspraak>;
  bekijkAfspraak(invoer: AfspraakInvoer): Promise<Voorbeeld>;
  wijzigAfspraak(invoer: AfspraakInvoer): Promise<Opgeslagen>;
  partijen(): Promise<Keuze[]>;
  maakPartij(invoer: { naam: string }): Promise<Opgeslagen>;
  zetOutput(attributen: Id[]): Promise<Opgeslagen>;

  // 3.3 Stromen
  lijstStromen(): Promise<StroomRegel[]>;
  leesStroom(id: Id): Promise<Stroom>;
  bekijkStroom(invoer: StroomInvoer, id?: Id): Promise<Voorbeeld>;
  maakStroom(invoer: StroomInvoer): Promise<Opgeslagen>;
  wijzigStroom(id: Id, invoer: StroomInvoer): Promise<Opgeslagen>;
  verwijderStroom(id: Id): Promise<Opgeslagen>;
  tabelStromenEnAttributen(): Promise<RolTabel>;

  // 3.4 Gegevens
  boomGegevens(): Promise<GegevensBoom[]>;
  leesGegevensverzameling(id: Id): Promise<Gegevensverzameling>;
  bekijkGegevensverzameling(invoer: GegevensverzamelingInvoer, id?: Id): Promise<Voorbeeld>;
  maakGegevensverzameling(invoer: GegevensverzamelingInvoer): Promise<Opgeslagen>;
  wijzigGegevensverzameling(id: Id, invoer: GegevensverzamelingInvoer): Promise<Opgeslagen>;
  verwijderGegevensverzameling(id: Id): Promise<Opgeslagen>;
  datatypen(): Promise<DatatypeKeuze[]>;
  grootheden(): Promise<Keuze[]>;
  eenheden(filter: { grootheid?: Id }): Promise<Keuze[]>;
  waardelijsten(): Promise<Keuze[]>;
  attributen(filter: { metInput?: boolean }): Promise<Verwijzing[]>;
  leesAttribuut(id: Id): Promise<Attribuut>;
  bekijkAttribuut(invoer: AttribuutInvoer, id?: Id): Promise<AttribuutVoorbeeld>;
  maakAttribuut(invoer: AttribuutInvoer): Promise<Opgeslagen>;
  wijzigAttribuut(id: Id, invoer: AttribuutInvoer): Promise<Opgeslagen>;
  bekijkVariabelenaam(id: Id, variabelenaam: string): Promise<{ geldig: boolean; meldingen: Melding[] }>;
  wijzigVariabelenaam(id: Id, variabelenaam: string): Promise<Opgeslagen & { aangepast: Verwijzing[] }>;
  verwijderAttribuut(id: Id): Promise<Opgeslagen>;
  verwijzingenNaar(id: Id): Promise<Verwijzing[]>;

  // 3.5 Eisen
  soortenControle(getoetstAttribuut?: Id): Promise<SoortControle[]>;
  dimensies(): Promise<DimensieGroep[]>;
  /** Prepared requirements per NORA quality attribute (DM-065). */
  voorbereideEisen(): Promise<VoorbereideEis[]>;
  lijstEisen(): Promise<EisGroep[]>;
  leesEis(id: Id): Promise<Eis>;
  bekijkEis(invoer: EisInvoer, id?: Id): Promise<EisVoorbeeld>;
  maakEis(invoer: EisInvoer): Promise<Opgeslagen>;
  wijzigEis(id: Id, invoer: EisInvoer): Promise<Opgeslagen>;
  bevestigZin(id: Id, bevestigd: boolean): Promise<Opgeslagen>;
  verwijderEis(id: Id): Promise<Opgeslagen>;

  // 3.6 Formules en voorwaarden
  analyseerFormule(tekst: string, soort: FormuleSoort, context: FormuleContext): Promise<FormuleAnalyse>;
  vulAan(tekst: string, cursor: number, context: FormuleContext): Promise<Aanvulling[]>;

  // 3.7 Afleidingsregels
  lijstAfleidingsregels(): Promise<AfleidingsregelRegel[]>;
  leesAfleidingsregel(id: Id): Promise<Afleidingsregel>;
  bekijkAfleidingsregel(invoer: AfleidingsregelInvoer, id?: Id): Promise<AfleidingsregelVoorbeeld>;
  maakAfleidingsregel(invoer: AfleidingsregelInvoer): Promise<Opgeslagen>;
  wijzigAfleidingsregel(id: Id, invoer: AfleidingsregelInvoer): Promise<Opgeslagen>;
  verwijderAfleidingsregel(id: Id): Promise<Opgeslagen>;

  // 3.8 Testgevallen
  lijstTestgevallen(): Promise<TestgevalGroep[]>;
  testgegevensFormulier(onderwerp: Id): Promise<TestFormulier>;
  lijstTestgegevens(): Promise<Verwijzing[]>;
  leesTestgegevens(id: Id): Promise<Testgegevens>;
  maakTestgegevens(invoer: TestgegevensInvoer): Promise<Opgeslagen>;
  wijzigTestgegevens(id: Id, invoer: TestgegevensInvoer): Promise<Opgeslagen>;
  verwijderTestgegevens(id: Id): Promise<Opgeslagen>;
  leesTestgeval(id: Id): Promise<Testgeval>;
  bekijkTestgeval(invoer: TestgevalInvoer, id?: Id): Promise<Voorbeeld>;
  maakTestgeval(invoer: TestgevalInvoer): Promise<Opgeslagen>;
  wijzigTestgeval(id: Id, invoer: TestgevalInvoer): Promise<Opgeslagen>;
  verwijderTestgeval(id: Id): Promise<Opgeslagen>;
  draaiTestgevallen(keuze?: { testgevallen?: Id[]; onderwerpen?: Id[] }): Promise<TestRun>;
  laatsteTestRun(): Promise<TestRun | null>;

  // 3.9 Controle
  controleer(): Promise<Controle>;
  afhankelijkheden(): Promise<Afhankelijkheid[]>;
  samenvattingAfhankelijkheden(): Promise<string>;

  // 3.10 Exporteren
  exportStatus(): Promise<ExportStatus>;
  exporteer(versie: string): Promise<ExportUitkomst>;
  bewaarExport(uitkomst: Export): Promise<void>;
}
