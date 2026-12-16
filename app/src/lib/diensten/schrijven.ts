// Small helpers for writing RDF in the stores of a specification, and the naming
// rules for new parts (PSA 4.1 "IRI's" for attributes; the rest is a choice of this
// package, see `docs/API.md` open point A2).
import type * as RDF from '@rdfjs/types';
import { DataFactory, type Store } from 'n3';
import { GERESERVEERD } from '../kern/formule';
import { NS, t } from './termen';

const { namedNode, literal, blankNode } = DataFactory;

export const iri = (x: string): RDF.NamedNode => namedNode(x);
export const nl = (tekst: string): RDF.Literal => literal(tekst, 'nl');
export const getypt = (waarde: string, xsd: string): RDF.Literal => literal(waarde, namedNode(NS.xsd + xsd));
export const nieuweKnoop = (): RDF.BlankNode => blankNode();

type Onderwerp = RDF.Quad_Subject | string;
const onderwerp = (s: Onderwerp): RDF.Quad_Subject => (typeof s === 'string' ? (s.startsWith('_:') ? blankNode(s.slice(2)) : iri(s)) : s);

/** Replace all values of (s, p) by `o` (none if null). */
export function zet(store: Store, s: Onderwerp, p: RDF.NamedNode, o: RDF.Quad_Object | null): void {
  const sub = onderwerp(s);
  store.removeQuads(store.getQuads(sub, p, null, null));
  if (o) store.addQuad(sub, p, o);
}

/** Replace a Dutch text; an empty text removes it (no empty literals in the package). */
export function zetTekst(store: Store, s: Onderwerp, p: RDF.NamedNode, tekst: string): void {
  const schoon = tekst.trim();
  zet(store, s, p, schoon ? nl(schoon) : null);
}

/** Replace an IRI value; null removes it. */
export function zetIri(store: Store, s: Onderwerp, p: RDF.NamedNode, waarde: string | null): void {
  zet(store, s, p, waarde ? iri(waarde) : null);
}

export function voegToe(store: Store, s: Onderwerp, p: RDF.NamedNode, o: RDF.Quad_Object): void {
  store.addQuad(onderwerp(s), p, o);
}

/** Remove a resource: all its triples, and the blank nodes it alone points to, recursively. */
export function verwijderBron(store: Store, s: Onderwerp): void {
  const sub = onderwerp(s);
  const quads = store.getQuads(sub, null, null, null);
  store.removeQuads(quads);
  for (const q of quads) {
    if (q.object.termType === 'BlankNode' && store.getQuads(null, null, q.object, null).length === 0) verwijderBron(store, q.object);
  }
}

/** Remove every triple that points to `o`. */
export function verwijderVerwijzingen(store: Store, o: string): void {
  store.removeQuads(store.getQuads(null, null, iri(o), null));
}

/** Rename an IRI in subject, predicate and object position. */
export function hernoem(store: Store, oud: string, nieuw: string): void {
  const o = iri(oud);
  const n = iri(nieuw);
  const quads = [...store.getQuads(o, null, null, null), ...store.getQuads(null, o, null, null), ...store.getQuads(null, null, o, null)];
  const uniek = [...new Set(quads)];
  store.removeQuads(uniek);
  for (const q of uniek) {
    store.addQuad(
      q.subject.equals(o) ? n : q.subject,
      q.predicate.equals(o) ? n : (q.predicate as RDF.NamedNode),
      q.object.equals(o) ? n : q.object,
    );
  }
}

/** The members of an RDF list. */
export function leesLijst(store: Store, kop: RDF.Term | null | undefined): RDF.Term[] {
  const uit: RDF.Term[] = [];
  let n = kop;
  const gezien = new Set<string>();
  while (n && n.value !== NS.rdf + 'nil' && !gezien.has(n.value)) {
    gezien.add(n.value);
    const eerste = store.getObjects(n, t('rdf', 'first'), null)[0];
    if (eerste) uit.push(eerste);
    n = store.getObjects(n, t('rdf', 'rest'), null)[0];
  }
  return uit;
}

/** Replace the list at (s, p) by one with `leden`. */
export function zetLijst(store: Store, s: Onderwerp, p: RDF.NamedNode, leden: RDF.Quad_Object[]): void {
  const sub = onderwerp(s);
  for (const oud of store.getObjects(sub, p, null)) {
    store.removeQuads(store.getQuads(sub, p, oud, null));
    if (oud.termType === 'BlankNode') verwijderBron(store, oud);
  }
  let rest: RDF.Quad_Object = iri(NS.rdf + 'nil');
  for (let i = leden.length - 1; i >= 0; i--) {
    const knoop = blankNode();
    store.addQuad(knoop, t('rdf', 'first'), leden[i] as RDF.Quad_Object);
    store.addQuad(knoop, t('rdf', 'rest'), rest);
    rest = knoop;
  }
  store.addQuad(sub, p, rest);
}

// --- names --------------------------------------------------------------------------------

const zonderAccenten = (x: string): string => x.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'en');

/** "Aantal dieren binnen bereik" -> "aantal-dieren-binnen-bereik"; file names and other local names. */
export function slug(naam: string): string {
  const s = zonderAccenten(naam.toLowerCase()).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s || 'naamloos';
}

/** PSA 4.1: the variable name is the name in small letters with underscores, a valid `variabele` (Vocabulaire 4.1). */
export function variabelenaamUit(naam: string): string {
  let v = zonderAccenten(naam.toLowerCase()).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!/^[a-z]/.test(v)) v = 'a_' + v;
  if (v === 'a_') v = 'attribuut';
  if (GERESERVEERD.includes(v)) v += '_waarde';
  return v;
}

/** A valid variable name: Vocabulaire 4.1 `variabele`, and not reserved. */
export const isVariabelenaam = (v: string): boolean => /^[a-z][a-z0-9_]*$/.test(v) && !GERESERVEERD.includes(v);

/** "Diertransport" -> "Diertransport", "laad ruimte" -> "LaadRuimte": a class name. */
export function klassenaam(naam: string): string {
  const woorden = zonderAccenten(naam).split(/[^A-Za-z0-9]+/).filter(Boolean);
  const s = woorden.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');
  return /^[A-Za-z]/.test(s) ? s : 'Gegevensverzameling' + s;
}

/** "I&R-register" -> "IenR-register": a party keeps its spelling, without spaces. */
export function partijnaam(naam: string): string {
  const s = zonderAccenten(naam.trim()).replace(/\s+/g, '-').replace(/[^A-Za-z0-9_-]/g, '');
  return s || 'Partij';
}

/** `basis`, or `basis-2`, `basis-3`, ... (with `_` for variable names) until `vrij` says yes. */
export function uniek(basis: string, vrij: (kandidaat: string) => boolean, teken = '-'): string {
  if (vrij(basis)) return basis;
  for (let i = 2; ; i++) if (vrij(`${basis}${teken}${i}`)) return `${basis}${teken}${i}`;
}

/** A number as typed (decimal comma allowed) to a literal: integer without comma, otherwise decimal. */
export function getalLiteral(tekst: string): RDF.Literal | null {
  const s = tekst.trim().replace(/\s/g, '');
  if (/^[-+]?\d+$/.test(s)) return getypt(s, 'integer');
  if (/^[-+]?\d*[,.]\d+$/.test(s)) return getypt(s.replace(',', '.'), 'decimal');
  return null;
}
