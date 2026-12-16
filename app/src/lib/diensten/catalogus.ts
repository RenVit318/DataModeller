// The catalogue of kinds of check (app/configuratie/soorten-controle.ttl, ADR 0004):
// reading it into `SoortControle`, and recognising the kind of a requirement in a package.
import type * as RDF from '@rdfjs/types';
import { Parser, Store } from 'n3';
import catalogusTekst from '../../../configuratie/soorten-controle.ttl?raw';
import { NS, t } from './termen';
import type { Afgeleid, Id, Kanaal, Parameter, SoortControle, VeldSoort } from './typen';

export interface CatalogusParameter extends Parameter {
  /** The SHACL term on the requirement, or dm:voorwaarde / dm:leest for a template value. */
  pad: string;
  /** Set for template values: the variable name in the SPARQL template. */
  varName?: string;
}

export interface CatalogusSoort extends SoortControle {
  parameters: CatalogusParameter[];
  constraintComponenten: string[];
  /** All dimension advices (dm:standaardDimensie), the first is `adviesDimensie`. */
  dimensies: Id[];
  heeftSjabloon: boolean;
  /** The template for sh:select (dm:sjabloon), if any. */
  sjabloon?: string;
}

const KANALEN: Record<string, Kanaal> = {
  [NS.stroom + 'Bericht']: 'Bericht',
  [NS.stroom + 'Opvraging']: 'Opvraging',
  [NS.stroom + 'Deskundigenbeoordeling']: 'Deskundigenbeoordeling',
};

export const kanaalVan = (iri: string | undefined): Kanaal | null => (iri ? (KANALEN[iri] ?? null) : null);

const nl = (store: Store, s: RDF.Term, p: RDF.NamedNode): string => {
  const lits = store.getObjects(s, p, null).filter((o) => o.termType === 'Literal') as RDF.Literal[];
  return (lits.find((l) => l.language === 'nl') ?? lits[0])?.value ?? '';
};

function veldSoort(pad: string, datatype: string | undefined, klasse: string | undefined): VeldSoort {
  if (pad === NS.dm + 'voorwaarde') return 'voorwaarde';
  if (klasse === NS.rdf + 'Property') return 'attribuut';
  if (pad === NS.sh + 'pattern') return 'patroon';
  if (pad === NS.sh + 'in') return 'keuze';
  if (datatype === NS.xsd + 'string') return 'tekst';
  if (datatype === NS.xsd + 'boolean') return 'janee';
  // Bounds (sh:minInclusive ...) and counts: a number. A date bound follows the
  // tested attribute; the form gets that from `soortenControle(getoetstAttribuut)`.
  return 'getal';
}

function leesParameter(store: Store, p: RDF.Term): CatalogusParameter & { volgorde: number } {
  const pad = store.getObjects(p, t('sh', 'path'), null)[0]?.value ?? '';
  const varName = store.getObjects(p, t('sh', 'varName'), null)[0]?.value;
  const datatype = store.getObjects(p, t('sh', 'datatype'), null)[0]?.value;
  const klasse = store.getObjects(p, t('sh', 'class'), null)[0]?.value;
  const optioneel = store.getObjects(p, t('sh', 'optional'), null)[0]?.value === 'true';
  const lokaal = pad.slice(pad.lastIndexOf(pad.includes('#') ? '#' : '/') + 1);
  const param: CatalogusParameter & { volgorde: number } = {
    sleutel: varName ?? lokaal,
    naam: nl(store, p, t('sh', 'name')),
    uitleg: nl(store, p, t('sh', 'description')),
    soort: veldSoort(pad, datatype, klasse),
    verplicht: !optioneel,
    pad,
    volgorde: Number(store.getObjects(p, t('sh', 'order'), null)[0]?.value ?? 0),
  };
  if (varName) param.varName = varName;
  return param;
}

/** Read the catalogue; only the kinds in the collection soort:PoC, in the order of skos:hasTopConcept. */
export function leesCatalogus(tekst: string = catalogusTekst): CatalogusSoort[] {
  const store = new Store(new Parser().parse(tekst));
  const inPoc = new Set(store.getObjects(t('soort', 'PoC'), t('skos', 'member'), null).map((x) => x.value));
  const volgorde = store
    .getQuads(t('soort', ''), t('skos', 'hasTopConcept'), null, null)
    .map((q) => q.object)
    .filter((s) => inPoc.has(s.value));
  return volgorde.map((s) => {
    const parameters = store
      .getObjects(s, t('sh', 'parameter'), null)
      .map((p) => leesParameter(store, p))
      .sort((a, b) => a.volgorde - b.volgorde)
      .map((p): CatalogusParameter => {
        const { volgorde, ...rest } = p;
        void volgorde;
        return rest;
      });
    const dimensies = store.getObjects(s, t('dm', 'standaardDimensie'), null).map((d) => d.value);
    const naam = nl(store, s, t('skos', 'prefLabel'));
    const advies: Afgeleid<Id> | null = dimensies[0]
      ? { waarde: dimensies[0], waarom: `Advies uit de catalogus voor de soort controle ${naam}.` }
      : null;
    const stroomtypen = store
      .getObjects(s, t('dm', 'stroomtype'), null)
      .map((x) => kanaalVan(x.value))
      .filter((k): k is Kanaal => k !== null);
    const soort: CatalogusSoort = {
      id: s.value,
      naam,
      uitleg: nl(store, s, t('skos', 'definition')),
      parameters,
      adviesDimensie: advies,
      adviesOordeel: null,
      stroomtypen,
      constraintComponenten: store.getObjects(s, t('dm', 'constraintComponent'), null).map((x) => x.value),
      dimensies,
      heeftSjabloon: store.getObjects(s, t('dm', 'sjabloon'), null).length > 0,
    };
    const sjabloon = store.getObjects(s, t('dm', 'sjabloon'), null)[0]?.value;
    if (sjabloon) soort.sjabloon = sjabloon;
    // All parameters optional: at least one must be filled (PSA 8.5, API 3.5).
    if (parameters.length > 1 && parameters.every((p) => !p.verplicht)) soort.minstensEenVan = parameters.map((p) => p.sleutel);
    return soort;
  });
}

export const DEFINITIE = NS.soort + 'Definitie';

/**
 * Recognise the kind of check of a requirement (ADR 0004, "Herkennen"): first the type of
 * the stream whose shape holds the requirement; then, with sh:sparql, the kind with
 * sh:SPARQLConstraintComponent for that stream type, otherwise the kind of which a
 * parameter sh:path is on the requirement. Returns null if no kind fits.
 */
export function herkenSoort(
  catalogus: CatalogusSoort[],
  stroomtype: Kanaal | null,
  heeftSparql: boolean,
  predicaten: Set<string>,
): CatalogusSoort | null {
  const kandidaten = catalogus.filter((s) => s.id !== DEFINITIE && (stroomtype === null || s.stroomtypen.includes(stroomtype)));
  if (heeftSparql) return kandidaten.find((s) => s.constraintComponenten.includes(NS.sh + 'SPARQLConstraintComponent')) ?? null;
  return kandidaten.find((s) => s.parameters.some((p) => predicaten.has(p.pad))) ?? null;
}

/** The public form of a kind, without the catalogue internals. */
export function alsSoortControle(s: CatalogusSoort): SoortControle {
  const uit: SoortControle = {
    id: s.id,
    naam: s.naam,
    uitleg: s.uitleg,
    parameters: s.parameters.map((p): Parameter => {
      const uit: Parameter = { sleutel: p.sleutel, naam: p.naam, uitleg: p.uitleg, soort: p.soort, verplicht: p.verplicht };
      if (p.keuzes) uit.keuzes = p.keuzes;
      if (p.eenheid) uit.eenheid = p.eenheid;
      if (p.standaard) uit.standaard = p.standaard;
      return uit;
    }),
    adviesDimensie: s.adviesDimensie,
    adviesOordeel: s.adviesOordeel,
    stroomtypen: s.stroomtypen,
  };
  if (s.minstensEenVan) uit.minstensEenVan = s.minstensEenVan;
  return uit;
}
