// The choice lists of the app (docs/API.md 3.4 and 3.5): quantity kinds, units and NORA
// dimensions from app/configuratie/keuzelijsten.ttl, and value lists from the SKOS lists
// the project publishes in waardelijsten/ (PSA 5, B25, B30, B32). The NORA dimensions are the
// full framework with NORA's own IRIs (DM-025, ADR 0009).
import type * as RDF from '@rdfjs/types';
import { DataFactory, Parser, Store } from 'n3';
import keuzelijstenTekst from '../../../configuratie/keuzelijsten.ttl?raw';
import { NS, t } from './termen';
import type { DimensieGroep, Id, Keuze } from './typen';

const waardelijstBestanden = import.meta.glob('../../../../waardelijsten/*.ttl', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;

export interface Waardelijst extends Keuze {
  /** The concepts of the list (skos:inScheme), in alphabetical order of their names. */
  begrippen: Keuze[];
}

export interface Keuzelijsten {
  grootheden: Keuze[];
  /** Units with the quantity kinds they belong to. */
  eenheden: (Keuze & { grootheden: Id[] })[];
  dimensies: DimensieGroep[];
  waardelijsten: Waardelijst[];
}

const nl = (store: Store, s: RDF.Term, p: RDF.NamedNode): string => {
  const lits = store.getObjects(s, p, null).filter((o) => o.termType === 'Literal') as RDF.Literal[];
  return (lits.find((l) => l.language === 'nl') ?? lits[0])?.value ?? '';
};

const lokaal = (x: string): string => x.slice(Math.max(x.lastIndexOf('#'), x.lastIndexOf('/')) + 1);

function keuze(store: Store, s: RDF.Term): Keuze {
  const naam = nl(store, s, t('skos', 'prefLabel')) || lokaal(s.value);
  const uitleg = nl(store, s, t('skos', 'definition'));
  return uitleg ? { id: s.value, naam, uitleg } : { id: s.value, naam };
}

const opNaam = (a: Keuze, b: Keuze): number => a.naam.localeCompare(b.naam, 'nl');
const vanType = (store: Store, klasse: string): RDF.Term[] => store.getSubjects(t('rdf', 'type'), DataFactory.namedNode(klasse), null);

/** Read the choice lists from Turtle texts; exported for tests. */
export function leesKeuzelijsten(configuratie: string, waardelijsten: string[]): Keuzelijsten {
  const store = new Store(new Parser().parse(configuratie));
  const grootheden = vanType(store, NS.qudt + 'QuantityKind').map((g) => keuze(store, g)).sort(opNaam);
  const eenheden = vanType(store, NS.qudt + 'Unit')
    .map((e) => ({ ...keuze(store, e), grootheden: store.getObjects(e, t('qudt', 'hasQuantityKind'), null).map((g) => g.value) }))
    .sort(opNaam);
  const dimensies = vanType(store, NS.dqv + 'Category')
    .map((c) => ({
      hoofddimensie: keuze(store, c),
      kwaliteitsattributen: store
        .getSubjects(t('dqv', 'inCategory'), c, null)
        .map((d) => keuze(store, d))
        .sort(opNaam),
    }))
    .sort((a, b) => opNaam(a.hoofddimensie, b.hoofddimensie));

  const lijsten = new Store();
  for (const tekst of waardelijsten) lijsten.addQuads(new Parser().parse(tekst));
  const waardelijstKeuzes = vanType(lijsten, NS.skos + 'ConceptScheme')
    .map((l) => ({
      ...keuze(lijsten, l),
      begrippen: lijsten
        .getSubjects(t('skos', 'inScheme'), l, null)
        .map((b) => keuze(lijsten, b))
        .sort(opNaam),
    }))
    .sort(opNaam);
  return { grootheden, eenheden, dimensies, waardelijsten: waardelijstKeuzes };
}

let cache: Keuzelijsten | null = null;

/** The choice lists of the app configuration, read once. */
export function keuzelijsten(): Keuzelijsten {
  cache ??= leesKeuzelijsten(keuzelijstenTekst, Object.values(waardelijstBestanden));
  return cache;
}

const kopie = (k: Keuze): Keuze => ({ ...k });

export function grootheden(): Keuze[] {
  return keuzelijsten().grootheden.map(kopie);
}

/** Units, of one quantity kind if given (an unknown quantity kind gives none). */
export function eenheden(grootheid?: Id): Keuze[] {
  return keuzelijsten()
    .eenheden.filter((e) => !grootheid || e.grootheden.includes(grootheid))
    .map(({ id, naam, uitleg }) => (uitleg ? { id, naam, uitleg } : { id, naam }));
}

export function dimensies(): DimensieGroep[] {
  return keuzelijsten().dimensies.map((g) => ({ hoofddimensie: kopie(g.hoofddimensie), kwaliteitsattributen: g.kwaliteitsattributen.map(kopie) }));
}

export function waardelijst(id: Id): Waardelijst | null {
  return keuzelijsten().waardelijsten.find((l) => l.id === id) ?? null;
}
