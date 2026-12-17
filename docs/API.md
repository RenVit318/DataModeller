# API-afspraak tussen kern en presentatielaag

Status: akkoord van kernontwikkelaar en ontwerper · Datum: 16 december 2026 · Werkpakket: DM-011 · Opgesteld door: architect · Hoort bij PSA 0.8

Dit document legt vast welke functies de presentatielaag (Svelte, PSA 8) van de dienstenlaag (PSA 5) gebruikt, met invoer en uitvoer. Het is de afspraak tussen ontwerper en kernontwikkelaar: de ontwerper bouwt de schermen alleen op deze functies, de kernontwikkelaar levert ze. Bij verschil zijn PSA en Vocabulaire leidend.

## 1. Uitgangspunten

1. **Eén ingang.** De presentatielaag importeert alleen uit `app/src/lib/diensten/index.ts`. Nooit uit `app/src/lib/kern/`, `n3`, Comunica of shacl-engine. Zo raakt de ontwerper de RDF niet aan (rol kernontwikkelaar) en zien formulier, zin en tabel altijd dezelfde gegevens (PSA 5).
2. **Gewone gegevens.** Invoer en uitvoer zijn gewone objecten met tekst, getallen, ja/nee en lijsten: geen RDF-termen, geen klassen, geen functies. Alles is te kopiëren met `structuredClone`. Daardoor kan de dienstenlaag later in een Web Worker draaien als N4 dat vraagt, zonder dat deze afspraak verandert.
3. **Id's zijn ondoorzichtig.** Een `Id` is een tekst die de diensten uitdelen (intern de IRI). De presentatielaag bewaart en vergelijkt hem, maar toont of ontleedt hem niet (PSA 8.1: geen IRI's). Het enige technische dat de gebruiker ziet, is de variabelenaam.
4. **Alles is asynchroon,** behalve `opWijziging`. Elke andere functie geeft een `Promise`. De diensten voeren wijzigingen na elkaar uit; een leesvraag na een afgewachte wijziging ziet die wijziging. Een wijziging is pas afgelopen als hij lokaal bewaard is. `draaiTestgevallen` en `exporteer` werken op de stand van de specificatie bij hun start; `TestRun.versie` zegt welke stand dat was.
5. **Opslaan lukt altijd** (PSA 8.1). Een wijziging geeft `Opgeslagen` met de meldingen die erdoor ontstaan, ook als de invoer onvolledig of fout is (bijvoorbeeld een formule met een syntaxfout, of een verwijzing naar een gegevensverzameling die intussen weg is). Alleen de export wordt tegengehouden. Twee uitzonderingen, omdat de specificatie anders niet meer klopt: een variabelenaam die al bestaat of geen geldige naam is (Vocabulaire 4.1), en een kringloop is wel op te slaan maar blokkeert de export (PSA 4.7). Een functie gooit alleen een `DienstFout` als de id waarop hij werkt onbekend is, zonder geopende specificatie, bij een onleesbaar bestand, als lokaal bewaren mislukt, bij een vervangen `bekijk*`-vraag (punt 10) of bij een interne fout.
6. **Zinnen komen uit de diensten.** Teruggelezen zinnen, meldingen, uitleg bij afgeleide gegevens en samenvattingen zijn kant-en-klare Nederlandse tekst uit de zinssjablonen (PSA 7, B4). De sjablonen zijn configuratie van de app (PSA 5): Mustache-sjablonen in `app/configuratie/`, in de notatie van ADR 0003 app-configuratie (PR 12), die de ontwerper in DM-013 schrijft en beheert. De diensten vullen ze in met gewone gegevens zonder RDF (namen, getallen, oordelen); welke gegevens elk sjabloon krijgt, spreken ontwerper en kernontwikkelaar per sjabloon af in DM-013. De presentatielaag stelt zelf geen zinnen samen uit gegevens; knoppen, labels en koppen zijn wel haar eigen tekst. Omdat de sjablonen niet escapen en namen van gebruikers in de zinnen staan, toont de presentatielaag zinnen en meldingen altijd als tekst, nooit als HTML (geen `{@html}`).
7. **Afgeleid is alleen te lezen.** Wat de app afleidt (rol, kanaal, gebruikte attributen, voorliggende eisen, voorwaarden, volgorde) komt als `Afgeleid<T>`: de waarde met de reden (PSA 8.1). Er is geen functie om het te wijzigen; wie het anders wil, past de invoer aan waaruit het volgt.
8. **Eén bron.** De specificatie staat als RDF in de kern (B2). Er is geen tweede model in de presentatielaag. Na elke wijziging, ook een die de presentatielaag zelf deed, roept de dienstenlaag de luisteraars van `opWijziging` aan, met de gewijzigde onderdelen en id's. De luisteraars worden aangeroepen voordat de `Promise` van de wijziging afloopt. Na het openen van een specificatie gebeurt dat met alle onderdelen. Een scherm vraagt dan opnieuw op wat het toont, maar laat een formulier waarin de gebruiker typt met rust.
9. **Bewaren gaat vanzelf.** Na elke wijziging bewaart de dienstenlaag de specificatie lokaal (DM-009). De presentatielaag heeft geen functie Bewaren.
10. **`bekijk*` is snel en slaat niets op.** De functies `bekijk*` geven de teruggelezen zin, de afgeleide gegevens en de meldingen van een formulier dat nog niet is opgeslagen, zodat de zin meeverandert bij elke invoer (PSA 8.1). Ze slaan niets op, roepen geen luisteraars aan en draaien geen SHACL, op één uitzondering na: `bekijkEis` draait de metashapes over de parameters van een soort controle, alleen op die eis, zodat een foute grens meteen bij het veld staat (DM-047). Verder parsen ze de formule, bepalen wat de invoer leest, leiden de afhankelijkheden af uit wat de diensten al weten en vullen de zin in. Hun meldingen gaan alleen over het formulier zelf; de volledige controle draait bij het opslaan. Komt er een nieuwe `bekijk*`-vraag voor hetzelfde formulier (zelfde functie en id) voordat de vorige klaar is, dan eindigt de vorige met `DienstFout` `'vervangen'`; de presentatielaag negeert die.
11. **SPARQL alleen ter lezing, bij een pakket zonder werkbestand.** Zonder werkbestand zijn formules "alleen als SPARQL te zien" (PSA 5.1). Daarvoor heeft `FormuleAnalyse` het veld `alleenSparql`. Het is de enige plek waar SPARQL de presentatielaag bereikt. Wijzigt de gebruiker zo'n eis of regel zonder formule in te vullen, dan blijft de bestaande SPARQL staan.

## 2. Gemeenschappelijke typen

```ts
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
```

## 3. Functies

Per scherm uit PSA 8.3. De kolom "Bouw" noemt het werkpakket dat de functie levert; "Diensten" is het werkpakket dat nog in de backlog moet komen (zie 6).

### 3.1 Specificatie openen, kopbalk en navigatie

| Functie | Invoer | Uitvoer | Scherm | Bouw |
| --- | --- | --- | --- | --- |
| `nieuweSpecificatie` | `{ naam: string; namespace?: string }` | `Kop` | Beginscherm | Diensten |
| `openPakket` | `pakket: Bestanden, werkbestand?: string` | `Ingelezen` | Beginscherm: Specificatie openen | DM-009 |
| `recenteSpecificaties` | — | `RecenteSpecificatie[]` | Beginscherm | DM-009 |
| `huidigeId` | — | `Id \| null` (id van de geopende specificatie, zoals in `RecenteSpecificatie.id`) | Werkruimte: concepten bij deze specificatie | DM-076 |
| `openRecent` | `id: Id` | `Kop` | Beginscherm | DM-009 |
| `leesBestanden` | `bestanden: FileList \| File[]` | `{ pakket: Bestanden; werkbestand?: string }` | Beginscherm: een gekozen map naar tekst. Paden komen uit `webkitRelativePath`, met de map van `pakket.ttl` als wortel; zonder paden `'ongeldig-bestand'` | DM-009 |
| `kop` | — | `Kop` | Kopbalk en navigatie | Diensten |
| `overzicht` | — | `Overzicht` | Overzicht | Diensten |
| `opWijziging` | `luisteraar: (w: Wijziging) => void` | `() => void` (afmelden) | Alle schermen | Diensten |

```ts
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
```

### 3.2 Afspraak (GDO en dataproduct)

| Functie | Invoer | Uitvoer | Scherm | Bouw |
| --- | --- | --- | --- | --- |
| `leesAfspraak` | — | `Afspraak` | Afspraak | Diensten |
| `bekijkAfspraak` | `AfspraakInvoer` | `Voorbeeld` | Afspraak, tijdens het typen | Diensten, DM-013 |
| `wijzigAfspraak` | `AfspraakInvoer` | `Opgeslagen` | Afspraak | Diensten |
| `partijen` | — | `Keuze[]` | Afspraak, Stromen (uitgever) | Diensten |
| `maakPartij` | `{ naam: string }` | `Opgeslagen` | Afspraak, Stromen | Diensten |
| `zetOutput` | `attributen: Id[]` | `Opgeslagen` | Stromen: wat de afnemer ontvangt (8.4) | Diensten |

```ts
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
```

### 3.3 Stromen en de rol van een attribuut

| Functie | Invoer | Uitvoer | Scherm | Bouw |
| --- | --- | --- | --- | --- |
| `lijstStromen` | — | `StroomRegel[]` | Stromen | Diensten |
| `leesStroom` | `id: Id` | `Stroom` | Stromen | Diensten |
| `bekijkStroom` | `invoer: StroomInvoer, id?: Id` | `Voorbeeld` | Stromen, tijdens het typen | Diensten, DM-013 |
| `maakStroom` | `StroomInvoer` | `Opgeslagen` | Stromen | Diensten |
| `wijzigStroom` | `id: Id, invoer: StroomInvoer` | `Opgeslagen` | Stromen | Diensten |
| `verwijderStroom` | `id: Id` | `Opgeslagen` | Stromen | Diensten |
| `tabelStromenEnAttributen` | — | `RolTabel` | Stromen: tabel stromen en attributen (8.4) | Diensten |

```ts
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
```

### 3.4 Gegevens: gegevensverzamelingen en attributen

| Functie | Invoer | Uitvoer | Scherm | Bouw |
| --- | --- | --- | --- | --- |
| `boomGegevens` | — | `GegevensBoom[]` | Gegevens | Diensten |
| `leesGegevensverzameling` | `id: Id` | `Gegevensverzameling` | Gegevens | Diensten |
| `bekijkGegevensverzameling` | `invoer: GegevensverzamelingInvoer, id?: Id` | `Voorbeeld` | Gegevens, tijdens het typen | Diensten, DM-013 |
| `maakGegevensverzameling` | `GegevensverzamelingInvoer` | `Opgeslagen` | Gegevens | Diensten |
| `wijzigGegevensverzameling` | `id: Id, invoer: GegevensverzamelingInvoer` | `Opgeslagen` | Gegevens | Diensten |
| `verwijderGegevensverzameling` | `id: Id` | `Opgeslagen` | Gegevens | Diensten |
| `datatypen` | — | `DatatypeKeuze[]` | Attribuut | Diensten |
| `eenheden` | `{ grootheid?: Id }` | `Keuze[]` | Attribuut | Diensten |
| `grootheden` | — | `Keuze[]` | Attribuut | Diensten |
| `waardelijsten` | — | `Keuze[]` | Attribuut | Diensten |
| `attributen` | `{ metInput?: boolean }` | `Verwijzing[]` | Keuzelijsten van attributen, zoals het getoetste attribuut (alleen met input, PSA 8.5) | Diensten |
| `leesAttribuut` | `id: Id` | `Attribuut` | Scherm per attribuut | Diensten |
| `bekijkAttribuut` | `invoer: AttribuutInvoer, id?: Id` | `AttribuutVoorbeeld` | Attribuut, tijdens het typen | Diensten, DM-013 |
| `maakAttribuut` | `AttribuutInvoer` | `Opgeslagen` | Attribuut | Diensten |
| `wijzigAttribuut` | `id: Id, invoer: AttribuutInvoer` | `Opgeslagen` | Attribuut | Diensten |
| `bekijkVariabelenaam` | `id: Id, variabelenaam: string` | `{ geldig: boolean; meldingen: Melding[] }` | Attribuut, tijdens het typen | Diensten, DM-005 |
| `wijzigVariabelenaam` | `id: Id, variabelenaam: string` | `Opgeslagen & { aangepast: Verwijzing[] }` | Attribuut | Diensten, DM-005 |
| `verwijderAttribuut` | `id: Id` | `Opgeslagen` | Attribuut | Diensten |
| `verwijzingenNaar` | `id: Id` | `Verwijzing[]` | Elke verwijderknop: wat er daarna een melding krijgt | Diensten |

`wijzigVariabelenaam` past de naam en alle formules aan (PSA 4.1). Is de naam niet geldig, gereserveerd (ook `value` en `this`, die de sjablonen gebruiken) of al in gebruik, of valt het attribuut buiten de namespace van de specificatie, dan verandert er niets en staat de reden in `meldingen` (uitzondering in 1, punt 5).

```ts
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
```

### 3.5 Eisen

| Functie | Invoer | Uitvoer | Scherm | Bouw |
| --- | --- | --- | --- | --- |
| `soortenControle` | `getoetstAttribuut?: Id` (alleen de soorten die bij dat attribuut passen: naar zijn stroom en zijn datatype, DM-074) | `SoortControle[]` | Eis: keuzelijst Soort controle | Diensten (catalogus DM-004) |
| `dimensies` | — | `DimensieGroep[]` | Eis: keuzelijst dimensie (F2); Kwaliteit: knoppen | Diensten (O1) |
| `voorbereideEisen` | — | `VoorbereideEis[]` | Kwaliteit: voorbeelden per kwaliteitsattribuut; Eis: ingevuld formulier | Diensten (DM-065, ADR 0015) |
| `lijstEisen` | — | `EisGroep[]` (per eis ook `dimensie`) | Eisen, gegroepeerd per stroom; Kwaliteit: eisen per kwaliteitsattribuut | Diensten |
| `leesEis` | `id: Id` | `Eis` | Formulier kwaliteitseis | Diensten |
| `bekijkEis` | `invoer: EisInvoer, id?: Id` | `EisVoorbeeld` | Formulier, tijdens het typen | DM-005, DM-007, DM-013 |
| `maakEis` | `EisInvoer` | `Opgeslagen` | Formulier | Diensten, DM-006 |
| `wijzigEis` | `id: Id, invoer: EisInvoer` | `Opgeslagen` | Formulier | Diensten, DM-006 |
| `bevestigZin` | `id: Id, bevestigd: boolean` | `Opgeslagen` | Vinkje "Deze zin en het doel zeggen hetzelfde" | Diensten (zie 7) |
| `verwijderEis` | `id: Id` | `Opgeslagen` | Formulier | Diensten |

```ts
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
  /** dimensie: het NORA-kwaliteitsattribuut van de eis (dqv:inDimension), voor het scherm Kwaliteit. */
  eisen: { eis: Verwijzing; getoetstAttribuut: Verwijzing | null; oordeel: Oordeel; meldingen: Telling; dimensie: Id | null }[];
}

export type Niveau = 'attribuut' | 'levering' | 'stroom' | 'afspraak';

/** Voorbereide eis uit app/configuratie/voorbereide-eisen.ttl (DM-065, ADR 0015); gaat niet mee in het pakket. */
export interface VoorbereideEis {
  id: Id;
  code: string; // zoals CO-4
  kwaliteitsattribuut: Id;
  zin: string; // met ‹ › om wat de gebruiker invult
  naam: string;
  doel: string;
  melding: string;
  oordeel: Oordeel | null;
  niveau: Niveau;
  soort: Id | null;
  /** eis: opent een ingevuld eisformulier; attribuut: in de attribuutdefinitie; nog-niet: zie ontbreekt. */
  uitvoering: 'eis' | 'attribuut' | 'nog-niet';
  parameters: Record<string, string>;
  voorbeeld: string;
  ontbreekt: string;
}
```

### 3.6 Formules en voorwaarden

| Functie | Invoer | Uitvoer | Scherm | Bouw |
| --- | --- | --- | --- | --- |
| `analyseerFormule` | `tekst: string, soort: FormuleSoort, context: FormuleContext` | `FormuleAnalyse` | Formulier eis en afleidingsregel, bij elke toets | DM-005 |
| `vulAan` | `tekst: string, cursor: number, context: FormuleContext` | `Aanvulling[]` | Idem: aanvullen van variabelenamen en functies | DM-005 |

```ts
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
```

### 3.7 Afleidingsregels

| Functie | Invoer | Uitvoer | Scherm | Bouw |
| --- | --- | --- | --- | --- |
| `lijstAfleidingsregels` | — | `AfleidingsregelRegel[]` (in volgorde van uitvoering) | Afleidingsregels | DM-007 |
| `leesAfleidingsregel` | `id: Id` | `Afleidingsregel` | Formulier afleidingsregel | Diensten |
| `bekijkAfleidingsregel` | `invoer: AfleidingsregelInvoer, id?: Id` | `AfleidingsregelVoorbeeld` | Formulier, tijdens het typen | DM-005, DM-007, DM-013 |
| `maakAfleidingsregel` | `AfleidingsregelInvoer` | `Opgeslagen` | Formulier | Diensten, DM-006 |
| `wijzigAfleidingsregel` | `id: Id, invoer: AfleidingsregelInvoer` | `Opgeslagen` | Formulier | Diensten, DM-006 |
| `verwijderAfleidingsregel` | `id: Id` | `Opgeslagen` | Formulier | Diensten |

```ts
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
```

### 3.8 Testgevallen

Testgegevens zijn een eigen onderdeel: in het voorbeeld delen twee testgevallen hetzelfde bestand (`transport-25-dieren.ttl`), en de bestandsnamen staan in het manifest. Een testgeval verwijst naar zijn testgegevens.

| Functie | Invoer | Uitvoer | Scherm | Bouw |
| --- | --- | --- | --- | --- |
| `lijstTestgevallen` | — | `TestgevalGroep[]` (per eis en afleidingsregel) | Testgevallen | Diensten |
| `testgegevensFormulier` | `onderwerp: Id` | `TestFormulier` | Testgeval: formulier per knoop (8.6) | Diensten |
| `lijstTestgegevens` | — | `Verwijzing[]` | Testgeval: bestaande testgegevens kiezen | Diensten |
| `leesTestgegevens` | `id: Id` | `Testgegevens` | Testgeval | Diensten |
| `maakTestgegevens` | `TestgegevensInvoer` | `Opgeslagen` | Testgeval | Diensten, DM-006 |
| `wijzigTestgegevens` | `id: Id, invoer: TestgegevensInvoer` | `Opgeslagen` | Testgeval | Diensten, DM-006 |
| `verwijderTestgegevens` | `id: Id` | `Opgeslagen` | Testgeval | Diensten |
| `leesTestgeval` | `id: Id` | `Testgeval` | Testgeval | Diensten |
| `bekijkTestgeval` | `invoer: TestgevalInvoer, id?: Id` | `Voorbeeld` | Testgeval, tijdens het typen | Diensten, DM-013 |
| `maakTestgeval` | `TestgevalInvoer` | `Opgeslagen` | Testgeval | Diensten, DM-006 |
| `wijzigTestgeval` | `id: Id, invoer: TestgevalInvoer` | `Opgeslagen` | Testgeval | Diensten, DM-006 |
| `verwijderTestgeval` | `id: Id` | `Opgeslagen` | Testgeval | Diensten |
| `draaiTestgevallen` | `{ testgevallen?: Id[]; onderwerpen?: Id[] }` (beide leeg: alle) | `TestRun` | Knop Testen in de kopbalk (alle) en per eis of regel (onderwerpen) | DM-008 |
| `laatsteTestRun` | — | `TestRun \| null` | Testgevallen, Controle: tabblad Testuitkomsten | DM-008 |

**Verwacht rapport.** De gebruiker kiest bij Faalt alleen welke eisen of definities bij welke knoop een melding geven. Het manifest vergelijkt ook attribuut, constraint component en waarde (PSA 4.6). Die vult de dienstenlaag zelf in bij het opslaan en het exporteren: hij voert de regels uit op de testgegevens en valideert daarna alleen met de gekozen shapes, en neemt van de uitkomst de resultaten bij de gekozen knopen over. Een verwachting uit een ingelezen manifest blijft letterlijk bewaard tot de gebruiker het testgeval wijzigt. Geeft een gekozen eis bij de gekozen knoop geen resultaat, dan bewaart de app geen lege verwachting, maar geeft hij een melding bij het testgeval die de export blokkeert.

**Waarop de testgevallen draaien.** `draaiTestgevallen` draait op de bestanden die de generator maakt (PSA 5.1, DM-040), niet op de bestanden waaruit het pakket is geopend: SPARQL uit formules en voorwaarden in het werkbestand, afhankelijkheden en de verdeling over de bestanden zijn dus dezelfde als bij een export. Kan de generator het pakket niet maken (kringloop, fout in een formule), dan krijgt elk gekozen testgeval `Niet gedraaid` met de reden in `fout`. Testgegevens die geen geldige Turtle zijn, gaan mee zoals ze waren, zodat hun testgevallen die fout melden.

**Verwijderen.** Testgegevens die nog door een testgeval gebruikt worden, zijn te verwijderen (1, punt 5); de testgevallen in `gebruiktDoor` krijgen dan een melding die de export blokkeert.

**Namen van bestanden.** Bij een ingelezen pakket blijven de bestandsnamen van testgegevens en verwachtingsshapes en de lokale namen van de knopen bewaard. Bij nieuwe testgegevens maakt de app de bestandsnaam uit `naam` (kleine letters, koppeltekens), en voor een afleidingsregel de verwachtingsshape uit de naam van het testgeval.

```ts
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
```

### 3.9 Controle

| Functie | Invoer | Uitvoer | Scherm | Bouw |
| --- | --- | --- | --- | --- |
| `controleer` | — | `Controle` | Controle: tabblad Meldingen; kopbalk | Diensten (metashapes DM-004) |
| `afhankelijkheden` | — | `Afhankelijkheid[]` | Controle: tabblad Afhankelijkheden (F6) | DM-007 |
| `samenvattingAfhankelijkheden` | — | `string` | Controle: tabblad Afhankelijkheden, tekst boven de lijst (PSA 7) | DM-044 |

Het tabblad Testuitkomsten gebruikt `laatsteTestRun` (3.8).

`samenvattingAfhankelijkheden` vat de lijst van `afhankelijkheden` samen, bijvoorbeeld "3 eisen en 1 afleidingsregel. 3 steunen op een andere eis, definitie of afleidingsregel; 1 steunt nergens op. Op Aantal dieren binnen bereik steunen de meeste eisen en regels: 2. Er is geen kringloop." In `Afhankelijkheid.steuntOp` staan naast de condities en `dct:requires` ook de afleidingsregels die een attribuut berekenen dat de eis of regel toetst of leest, omdat die eerst draaien (PSA 4.7); `steunenErop` is daar het omgekeerde van.

```ts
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
```

### 3.10 Exporteren

| Functie | Invoer | Uitvoer | Scherm | Bouw |
| --- | --- | --- | --- | --- |
| `exportStatus` | — | `ExportStatus` | Exporteren | DM-006, DM-041 |
| `exporteer` | `versie: string` | `ExportUitkomst` | Exporteren | DM-006, DM-008, DM-041 |
| `bewaarExport` | `uitkomst: Export` | — | Exporteren: bestanden naar de schijf | DM-009 |

Zo werkt de export (DM-041):

- `blokkades` zijn de meldingen met `blokkeertExport` (PSA 4.2, 4.6, 4.7), plus wat de generator weigert en nog geen melding heeft. `exporteer` voegt daar een versie zonder drie delen (PSA 5.4, sleutel `export-versie`) en elk testgeval dat niet slaagt (PSA 4.6, 8.8, ADR 0009, sleutel `export-testgeval-...`) aan toe.
- `exporteer` draait alle testgevallen op het pakket dat het exporteert, met de gekozen versie en de datum van vandaag. Kan het pakket niet gemaakt worden of is de versie ongeldig, dan is `testRun` `null`. De run wordt ook `laatsteTestRun`.
- Na een geslaagde export zijn versie en datum die van de specificatie: `kop().versie` en `vorigeVersie` worden de geëxporteerde versie. Dat is een wijziging zoals elke andere: lokaal bewaard, met een `Wijziging` voor `export` en `afspraak`.

```ts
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
```

### 3.11 Alle functies samen

Dit is wat `app/src/lib/diensten/index.ts` aanbiedt. De tabellen hierboven en dit blok zeggen hetzelfde; bij verschil geldt dit blok.

```ts
export interface Diensten {
  // 3.1 Specificatie openen, kopbalk en navigatie
  nieuweSpecificatie(invoer: { naam: string; namespace?: string }): Promise<Kop>;
  openPakket(pakket: Bestanden, werkbestand?: string): Promise<Ingelezen>;
  recenteSpecificaties(): Promise<RecenteSpecificatie[]>;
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
```

## 4. Wat de API niet doet

- **Geen RDF, SPARQL of SHACL naar buiten.** Er is geen functie die Turtle, queries of shapes aan de presentatielaag geeft, behalve `Bestanden` bij openen en exporteren en `alleenSparql` (1, punt 11). Wil de ontwerper iets laten zien dat er niet in staat, dan vraagt hij een functie of een veld aan.
- **Geen volgorde, condities of rol met de hand.** Zie uitgangspunt 7.
- **Geen productiecontrole.** Testgevallen zijn de enige manier om data te controleren (PSA 1).
- **Niet in de PoC** (PSA 8.10): zoeken en filteren, dekkingsmatrix, graaf van afhankelijkheden, testen bij elke invoer. Die komen er als nieuwe functies bij; bestaande functies veranderen er niet voor.

## 5. Wijzigen van deze afspraak

- Een functie of veld toevoegen mag in de pull request die hem nodig heeft, met de wijziging in dit document. De ontwerper vraagt een ontbrekende functie aan in zijn pull request (rol ontwerper); de kernontwikkelaar levert hem.
- Een functie of veld wijzigen of weghalen vraagt het akkoord van ontwerper en kernontwikkelaar in de pull request.
- De TypeScript-typen in `app/src/lib/diensten/typen.ts` volgen dit document letterlijk. De eerste pull request die de dienstenlaag bouwt, maakt dat bestand. Daarna zijn document en bestand samen te wijzigen.
- Een lint-regel (`no-restricted-imports`) houdt invoer uit `kern/`, `n3`, `@comunica/*` en `shacl-engine` buiten `app/src/lib/diensten/` en `app/src/lib/kern/` tegen. De eerste pull request met een scherm (DM-012) zet die regel aan.

## 6. Verschillen en gevolgen voor de backlog

Gemeld aan de procesmanager; niet in dit werkpakket opgelost.

1. **Werkpakket voor de dienstenlaag ontbreekt.** De backlog heeft werkpakketten voor parser (DM-005), generator (DM-006), afhankelijkheden (DM-007), testrunner (DM-008) en opslag (DM-009), maar niet voor de CRUD-functies, de afgeleide gegevens (rol, kanaal, gebruikte attributen met `tools/input-output.rq` en de analysefeiten uit ADR 0003 app-configuratie), de metashapes in de app en `opWijziging`. Die functies staan hierboven als "Diensten". DM-012 tot en met DM-014 hebben ze nodig. Voorstel, op advies van de kernontwikkelaar in twee werkpakketten voor de kernontwikkelaar, beide vóór DM-012:
   - **Dienstenlaag lezen**: een pakket (met of zonder werkbestand) inlezen in de typen van dit document, met herkenning van de soort controle (ADR 0003 app-configuratie) en de afgeleide gegevens (rol, kanaal, gebruikte attributen). Na DM-005.
   - **Dienstenlaag wijzigen**: de functies die maken, wijzigen en verwijderen, `bekijk*`, de metashapes in de app, `opWijziging` en de meldingen. Na DM-004 en DM-007.
2. **Advies voor het oordeel.** PSA 8.5 zegt dat het oordeel vooraf ingevuld wordt met het advies uit de catalogus. De catalogus van DM-004 (ADR 0003 app-configuratie) heeft wel een advies voor de dimensie, geen advies voor het oordeel. `SoortControle.adviesOordeel` mag daarom `null` zijn; dan vult de app Blokkade in. Of de catalogus een advies voor het oordeel krijgt, is een vraag voor de architect bij DM-004.

## 7. Open punten

| Nr | Open punt | Eigenaar |
| --- | --- | --- |
| A1 | *Opgelost.* Het vinkje "Deze zin en het doel zeggen hetzelfde" (PSA 4.5, 8.5) staat als `dm:bevestigdeZin` in het werkbestand (ADR 0006, DM-037), en gaat dus mee bij export en import van het werkbestand. Het hoort alleen bij een kwaliteitseis: een afleidingsregel heeft geen doel om de zin mee te vergelijken (PSA 8.5), dus `bevestigZin` werkt op eisen. Vocabulaire 6.1 noemt ook de afleidingsregel; dat wordt rechtgezet in de voorstel-PR van DM-057 | Architect |
| A2 | De basis-IRI van een nieuwe specificatie. De gebruiker ziet geen IRI's (PSA 8.1), maar het pakket heeft een vaste namespace nodig. Voorstel: de app maakt er een uit de naam, en de gebruiker kan hem op het exportscherm aanpassen. `nieuweSpecificatie` neemt alvast een optionele `namespace`, zodat tests een vaste namespace kunnen gebruiken | Architect, ontwerper |
| A3 | Of de dienstenlaag in een Web Worker draait. Volgt uit de meting van N4 in DM-017; deze afspraak maakt het mogelijk zonder wijziging (uitgangspunt 2) | Kernontwikkelaar |
| A4 | Zinnen met verwijzingen: namen in een zin als link tonen, met `zin` als lijst van tekstdelen en verwijzingen. De PoC begint met tekst; dit kan later naast `zin` komen | Ontwerper |

## 8. Toetsing

| Wat | Hoe |
| --- | --- |
| De typen kloppen | De TypeScript-blokken in dit document samen vormen één bestand dat zonder fouten compileert met de `tsconfig` van `app/` (strikt) |
| Elk scherm heeft zijn functies | Elk onderdeel van PSA 8.3 en elke handeling in PSA 8.2 en 8.4 tot en met 8.8 staat in een tabel van hoofdstuk 3 (dekking hieronder) |
| Akkoord | Kernontwikkelaar en ontwerper hebben het document beoordeeld; hun bevindingen staan met de verwerking in hoofdstuk 9 |

**Dekking van PSA 8.**

| PSA 8 | Functies |
| --- | --- |
| 8.2 Kopbalk: naam, versie, Testen, Exporteren, meldingen per oordeel | `kop`, `draaiTestgevallen`, `exportStatus` |
| 8.2 Navigatie met meldingen per onderdeel | `kop` (`perOnderdeel`) |
| 8.2 Meldingenregel | `samenvatting` in `TestRun`, `Controle`; `Opgeslagen.meldingen` |
| 8.3 Beginscherm | `nieuweSpecificatie`, `leesBestanden`, `openPakket`, `recenteSpecificaties`, `openRecent` |
| 8.3 Overzicht | `overzicht` |
| 8.3 Afspraak | `leesAfspraak`, `bekijkAfspraak`, `wijzigAfspraak`, `partijen`, `maakPartij` |
| 8.3 Stromen, 8.4 | `lijstStromen`, `leesStroom`, `bekijkStroom`, `maakStroom`, `wijzigStroom`, `verwijderStroom`, `zetOutput`, `tabelStromenEnAttributen` |
| 8.3 Gegevens | `boomGegevens`, lezen, bekijken, maken, wijzigen en verwijderen van gegevensverzameling en attribuut, `datatypen`, `grootheden`, `eenheden`, `waardelijsten`, `attributen`, `bekijkVariabelenaam`, `wijzigVariabelenaam`, `verwijzingenNaar` |
| 8.3 Eisen, 8.5 kwaliteitseis | `lijstEisen`, `soortenControle`, `dimensies`, `attributen`, `bekijkEis`, maken, wijzigen en verwijderen van een eis, `bevestigZin`, `analyseerFormule`, `vulAan` |
| 8.3 Afleidingsregels, 8.5 afleidingsregel | `lijstAfleidingsregels`, `bekijkAfleidingsregel`, maken, wijzigen en verwijderen van een afleidingsregel, `analyseerFormule`, `vulAan` |
| 8.3 Testgevallen, 8.6 | `lijstTestgevallen`, `testgegevensFormulier`, lezen, bekijken, maken, wijzigen en verwijderen van testgegevens en testgevallen, `draaiTestgevallen`, `laatsteTestRun` |
| 8.3 Controle, 8.7 | `controleer`, `afhankelijkheden`, `laatsteTestRun` |
| 8.3 Exporteren, 8.8 | `exportStatus`, `exporteer`, `bewaarExport` |

## 9. Review

Beide reviews gaven "akkoord met opmerkingen", met akkoord zodra de punten met ernst "moet" verwerkt zijn.

**Kernontwikkelaar**

| Nr | Bevinding | Ernst | Verwerkt |
| --- | --- | --- | --- |
| K1 | Verwachting `{eis, knoop}` volstaat niet voor het manifest (pad, component, waarde) | Moet | 3.8 "Verwacht rapport"; `nietVastgesteld` met `gefaald`; definities kiesbaar |
| K2 | Testgegevens worden gedeeld en hebben bestandsnamen; nodig voor isomorfie (DM-006) | Moet | 3.8: `Testgegevens` als eigen onderdeel, ook in `Onderdeel`; `Knoop.sleutel` is de lokale naam; bestandsnamen blijven bewaard |
| K3 | PSA 5.1: zonder werkbestand zijn formules alleen als SPARQL te zien | Moet | 1, punt 11 en `FormuleAnalyse.alleenSparql` |
| K4 | Pakketgegevens (titel, maker, datum) ontbreken | Moet | `AfspraakInvoer.pakketTitel` en `maker`; datum bij export; `Kop.naam` |
| K5 | `bekijk*` bij elke toets alleen lokaal; nieuwste wint | Zou moeten | 1, punt 10; code `'vervangen'` |
| K6 | Foutmodel: onbekende id in invoer, mislukte lokale opslag | Zou moeten | 1, punt 5; code `'opslag'`; 1, punt 4 |
| K7 | Testen en export op een momentopname; versie in `TestRun` | Zou moeten | 1, punt 4; `TestRun.versie` |
| K8 | Type van het werkbestand; paden bij `leesBestanden` | Zou moeten | `Export.werkbestand: string`; 3.1 |
| K9 | Werkpakket voor de dienstenlaag splitsen | Zou moeten | 6, punt 1 |
| K10 | Optionele namespace bij een nieuwe specificatie | Suggestie | `nieuweSpecificatie`; A2 |

**Ontwerper**

| Nr | Bevinding | Ernst | Verwerkt |
| --- | --- | --- | --- |
| O1 | Waarden van `Plek.veld` vastleggen; `Melding.sleutel` als DOM-id | Moet | 2, `Plek` en `Melding` |
| O2 | Naam van het onderdeel bij een melding | Moet | `Plek extends Verwijzing` |
| O3 | Zin moet meeveranderen op elk formulier | Moet | `bekijkAfspraak`, `bekijkStroom`, `bekijkGegevensverzameling`, `bekijkTestgeval`; 1, punt 10 |
| O4 | Tekst voor de meldingenregel bij elke handeling; opgeloste meldingen | Moet | `samenvatting` in `Opgeslagen`, `Ingelezen`, `ExportUitkomst`; `Opgeslagen.opgelost` |
| O5 | Verouderde testuitkomst tonen | Moet | `verouderd` in `TestRun`, `TestgevalRegel`, `Testgeval` |
| O6 | Reactiviteit: gewijzigde id's, ook eigen wijzigingen, bij openen; `opWijziging` synchroon | Zou moeten | `Wijziging.ids`; 1, punten 4 en 8 |
| O7 | Parameters: datum, eenheid, standaardwaarde, "minstens één van"; soorten per attribuut | Zou moeten | 3.5 |
| O8 | Bron voor keuzelijsten van attributen | Zou moeten | `attributen` |
| O9 | `TestVeld.soort`, `kindGegevensverzameling`, eenheid | Zou moeten | 3.8 |
| O10 | Testen per eis eenduidig maken | Zou moeten | `draaiTestgevallen({ testgevallen, onderwerpen })` |
| O11 | Variabelenaam controleren tijdens het typen | Zou moeten | `bekijkVariabelenaam`; 1, punt 5 |
| O12 | Zinssjablonen als TypeScript-functies in `app/src/lib/diensten/zinnen.ts` | Zou moeten | Anders verwerkt: PSA 5 noemt de zinssjablonen configuratie die zonder release te vervangen is. Ze worden dus Mustache-sjablonen in `app/configuratie/` (ADR 0003 app-configuratie), beheerd door de ontwerper, ingevuld met gewone gegevens zonder RDF (1, punt 6) |
| O13 | Melding met tekst voor de lijst, tekst bij het veld en een actie | Suggestie | `tekstBijVeld`, `actie` |
| O14 | Zinnen met verwijzingen als link | Suggestie | Open punt A4 |

**Tweede ronde.** De ontwerper gaf akkoord. De kernontwikkelaar vroeg nog `'testgegevens'` in `Onderdeel` (verwerkt) en gaf twee suggesties: geen lege afgeleide verwachting, en wat er gebeurt bij het verwijderen van gebruikte testgegevens (beide verwerkt in 3.8). De ontwerper stelde voor zinnen nooit als HTML te tonen en de luisteraars vóór het aflopen van de wijziging aan te roepen (verwerkt in 1, punten 6 en 8), en wees op twee ADR's met nummer 0003 (`0003-bouwgereedschap-en-testframework.md` op `main` en `0003-app-configuratie.md` in PR 12). Dit document noemt daarom "ADR 0003 app-configuratie"; het nummer is aan PR 12.
Daarna gaf ook de kernontwikkelaar akkoord. Beide rollen zijn akkoord met deze versie.
