// Dependencies between derivation rules and requirements (PSA 4.7, B9):
// sh:condition and sh:order for rules, dct:requires for requirements, and
// detection of cycles between rules, which block the export.
//
// The derivation itself (leidAfhankelijkhedenAf) works on plain IRIs, so the
// services layer can feed it from its own model. leesAfhankelijkheidsinvoer
// builds that input from a shapes graph; pasAfhankelijkhedenToe writes the
// result back as standard terms.
import type * as RDF from '@rdfjs/types';
import { DataFactory, type Store } from 'n3';
import { NS, rdf, sh } from './namen';

const { namedNode, literal } = DataFactory;

export const DCT = 'http://purl.org/dc/terms/';
const dct = (l: string) => namedNode(DCT + l);

/** A Blokkade definition or Blokkade requirement (sh:severity sh:Violation) on one attribute. */
export interface Blokkade {
  shape: string;
  attribuut: string;
}

export interface EisInvoer {
  eis: string;
  /** The tested attribute (sh:path). */
  getoetst: string;
  /** Attributes the check uses besides the tested one. */
  gebruikt: string[];
}

export interface RegelInvoer {
  regel: string;
  /** Attributes in the WHERE part. */
  leest: string[];
  /** Attributes in the CONSTRUCT template. */
  berekent: string[];
}

export interface AfhankelijkheidsInvoer {
  blokkades: Blokkade[];
  eisen: EisInvoer[];
  regels: RegelInvoer[];
}

/** Rules that depend on each other in a circle, in a stable order. */
export interface Kringloop {
  regels: string[];
  /** Attributes through which the rules depend on each other. */
  attributen: string[];
}

export interface Afhankelijkheden {
  /** Rule -> shapes for sh:condition, sorted. */
  condities: Map<string, string[]>;
  /** Rule -> sh:order (1 for a rule that reads no computed attribute). Absent for rules in a cycle. */
  volgorde: Map<string, number>;
  /** Requirement -> shapes for dct:requires, sorted. */
  vereist: Map<string, string[]>;
  /** Rule -> rules that compute an attribute it reads. */
  steuntOpRegels: Map<string, string[]>;
  /** Cycles between rules; each one blocks the export (PSA 4.7). */
  kringlopen: Kringloop[];
}

const gesorteerd = (s: Iterable<string>): string[] => [...new Set(s)].sort();

function voegToe<K, V>(m: Map<K, V[]>, k: K, v: V): void {
  const l = m.get(k);
  if (l) l.push(v);
  else m.set(k, [v]);
}

/**
 * Derive sh:condition, sh:order and dct:requires following PSA 4.7:
 * - a rule gets sh:condition to the Blokkade shapes of the attributes it reads;
 * - a rule that reads a computed attribute gets a higher sh:order than the
 *   rule that computes it (sh:order is the length of the longest chain of
 *   rules ending in it, so independent rules share a number);
 * - a requirement gets dct:requires to the Blokkade shapes of the attributes
 *   it uses, except those of the attribute it tests; for a computed attribute
 *   it inherits all conditions of the computing rule instead (also those on
 *   its own attribute), and of the rules that rule depends on in turn.
 * A shape never requires itself.
 */
export function leidAfhankelijkhedenAf(invoer: AfhankelijkheidsInvoer): Afhankelijkheden {
  const blokkadesVan = new Map<string, string[]>();
  for (const b of invoer.blokkades) voegToe(blokkadesVan, b.attribuut, b.shape);
  const berekendDoor = new Map<string, string[]>();
  for (const r of invoer.regels) for (const a of r.berekent) voegToe(berekendDoor, a, r.regel);

  const condities = new Map<string, string[]>();
  const steuntOpRegels = new Map<string, string[]>();
  for (const r of invoer.regels) {
    condities.set(r.regel, gesorteerd(r.leest.flatMap((a) => blokkadesVan.get(a) ?? [])));
    steuntOpRegels.set(r.regel, gesorteerd(r.leest.flatMap((a) => berekendDoor.get(a) ?? [])));
  }

  const kringlopen = vindKringlopen(invoer.regels, steuntOpRegels);
  const inKringloop = new Set(kringlopen.flatMap((k) => k.regels));

  const volgorde = new Map<string, number>();
  const bepaal = (regel: string): number => {
    const bekend = volgorde.get(regel);
    if (bekend !== undefined) return bekend;
    let n = 1;
    for (const v of steuntOpRegels.get(regel) ?? []) if (!inKringloop.has(v)) n = Math.max(n, bepaal(v) + 1);
    volgorde.set(regel, n);
    return n;
  };
  for (const r of invoer.regels) if (!inKringloop.has(r.regel)) bepaal(r.regel);

  // All conditions of a rule plus those of the rules it depends on (transitively).
  const geerfd = (regel: string): Set<string> => {
    const uit = new Set<string>();
    const gezien = new Set<string>();
    const stap = (r: string) => {
      if (gezien.has(r)) return;
      gezien.add(r);
      for (const c of condities.get(r) ?? []) uit.add(c);
      for (const v of steuntOpRegels.get(r) ?? []) stap(v);
    };
    stap(regel);
    return uit;
  };

  const vereist = new Map<string, string[]>();
  for (const e of invoer.eisen) {
    const uit = new Set<string>();
    for (const a of e.gebruikt) {
      const regels = berekendDoor.get(a);
      if (regels) {
        for (const r of regels) for (const c of geerfd(r)) uit.add(c);
      } else if (a !== e.getoetst) {
        for (const s of blokkadesVan.get(a) ?? []) uit.add(s);
      }
    }
    uit.delete(e.eis);
    vereist.set(e.eis, gesorteerd(uit));
  }

  return { condities, volgorde, vereist, steuntOpRegels, kringlopen };
}

/** Strongly connected components (Tarjan) with more than one rule, or a rule that reads what it computes. */
function vindKringlopen(regels: RegelInvoer[], steuntOp: Map<string, string[]>): Kringloop[] {
  const index = new Map<string, number>();
  const laag = new Map<string, number>();
  const getal = (m: Map<string, number>, k: string): number => m.get(k) ?? Number.POSITIVE_INFINITY;
  const stapel: string[] = [];
  const opStapel = new Set<string>();
  const uit: Kringloop[] = [];
  let teller = 0;

  const bezoek = (v: string) => {
    index.set(v, teller);
    laag.set(v, teller);
    teller++;
    stapel.push(v);
    opStapel.add(v);
    for (const w of steuntOp.get(v) ?? []) {
      if (!index.has(w)) {
        bezoek(w);
        laag.set(v, Math.min(getal(laag, v), getal(laag, w)));
      } else if (opStapel.has(w)) {
        laag.set(v, Math.min(getal(laag, v), getal(index, w)));
      }
    }
    if (laag.get(v) === index.get(v)) {
      const comp: string[] = [];
      let w: string | undefined;
      do {
        w = stapel.pop();
        if (w === undefined) break;
        opStapel.delete(w);
        comp.push(w);
      } while (w !== v);
      if (comp.length > 1 || (steuntOp.get(v) ?? []).includes(v)) {
        const leden = new Set(comp);
        const attributen = regels
          .filter((r) => leden.has(r.regel))
          .flatMap((r) => r.berekent.filter((a) => regels.some((s) => leden.has(s.regel) && s.leest.includes(a))));
        uit.push({ regels: gesorteerd(comp), attributen: gesorteerd(attributen) });
      }
    }
  };
  for (const r of [...regels].sort((a, b) => a.regel.localeCompare(b.regel))) if (!index.has(r.regel)) bezoek(r.regel);
  return uit.sort((a, b) => (a.regels[0] ?? '').localeCompare(b.regels[0] ?? ''));
}

// --- Reading the input from a shapes graph -------------------------------

/** Prefix -> namespace from the sh:declare of a sh:prefixes node (SHACL 5.2.1). */
function prefixMap(shapes: Store, node: RDF.Term | undefined): Map<string, string> {
  const m = new Map<string, string>();
  if (!node) return m;
  for (const d of shapes.getObjects(node, sh('declare'), null)) {
    const p = shapes.getObjects(d, sh('prefix'), null)[0]?.value;
    const ns = shapes.getObjects(d, sh('namespace'), null)[0]?.value;
    if (p !== undefined && ns !== undefined) m.set(p, ns);
  }
  return m;
}

/** Remove comments, string literals and IRIs that are no terms of the query text itself. */
function zonderTekst(q: string): string {
  return q.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|#[^\n]*/g, (m) =>
    m.startsWith('#') ? '' : ' "" ',
  );
}

/** IRIs in a piece of SPARQL that are known attributes: <iri> and prefixed names. */
function attributenIn(q: string, prefixen: Map<string, string>, attributen: Set<string>): string[] {
  const uit: string[] = [];
  for (const m of q.matchAll(/<([^<>\s]*)>|(?<![\w$?:])([A-Za-z][\w.-]*)?:([A-Za-z_][\w-]*)/g)) {
    const ns = prefixen.get(m[2] ?? '');
    const iri = m[1] ?? (ns !== undefined && m[3] !== undefined ? ns + m[3] : undefined);
    if (iri !== undefined && attributen.has(iri)) uit.push(iri);
  }
  return gesorteerd(uit);
}

/** Split a CONSTRUCT query into template and WHERE part. */
function splitsConstruct(q: string): { sjabloon: string; waar: string } {
  const m = /\bWHERE\b/i.exec(q);
  if (!m) return { sjabloon: q, waar: '' };
  return { sjabloon: q.slice(0, m.index), waar: q.slice(m.index) };
}

const isBlokkade = (shapes: Store, s: RDF.Term) =>
  shapes.getObjects(s, sh('severity'), null).some((t) => t.equals(sh('Violation')));

/**
 * Build the input for leidAfhankelijkhedenAf from a graph with the model and
 * the shapes (attributes are the rdf:Property resources and every sh:path):
 * - a Blokkade is a property shape with a direct IRI sh:path and sh:severity sh:Violation;
 * - a requirement is a property shape that is also a dqv:Metric; it uses the
 *   attributes named in its sh:sparql/sh:select (the tested one via $PATH does not count);
 * - a rule is a sh:SPARQLRule; it reads the attributes in the WHERE part of
 *   its sh:construct and computes those in the template.
 * This follows the analysis facts dm:leest and dm:berekent of ADR 0004, by
 * finding attribute IRIs in the query text rather than parsing the query.
 */
export function leesAfhankelijkheidsinvoer(shapes: Store): AfhankelijkheidsInvoer {
  const attributen = new Set<string>();
  for (const s of shapes.getSubjects(rdf('type'), rdf('Property'), null)) attributen.add(s.value);
  for (const q of shapes.match(null, sh('path'), null)) if (q.object.termType === 'NamedNode') attributen.add(q.object.value);

  const blokkades: Blokkade[] = [];
  const eisen: EisInvoer[] = [];
  for (const s of shapes.getSubjects(rdf('type'), sh('PropertyShape'), null)) {
    const pad = shapes.getObjects(s, sh('path'), null)[0];
    if (s.termType !== 'NamedNode' || pad?.termType !== 'NamedNode') continue;
    if (isBlokkade(shapes, s)) blokkades.push({ shape: s.value, attribuut: pad.value });
    if (!shapes.has(DataFactory.quad(s, rdf('type'), namedNode('http://www.w3.org/ns/dqv#Metric')))) continue;
    const gebruikt: string[] = [];
    for (const c of shapes.getObjects(s, sh('sparql'), null)) {
      const select = shapes.getObjects(c, sh('select'), null)[0]?.value ?? '';
      const px = prefixMap(shapes, shapes.getObjects(c, sh('prefixes'), null)[0]);
      gebruikt.push(...attributenIn(zonderTekst(select), px, attributen));
    }
    eisen.push({ eis: s.value, getoetst: pad.value, gebruikt: gesorteerd(gebruikt.filter((a) => a !== pad.value)) });
  }

  const regels: RegelInvoer[] = [];
  for (const r of shapes.getSubjects(rdf('type'), sh('SPARQLRule'), null)) {
    if (r.termType !== 'NamedNode') continue;
    const construct = shapes.getObjects(r, sh('construct'), null)[0]?.value ?? '';
    const px = prefixMap(shapes, shapes.getObjects(r, sh('prefixes'), null)[0]);
    const { sjabloon, waar } = splitsConstruct(zonderTekst(construct));
    regels.push({ regel: r.value, leest: attributenIn(waar, px, attributen), berekent: attributenIn(sjabloon, px, attributen) });
  }

  const opIri = <T>(k: (x: T) => string) => (a: T, b: T) => k(a).localeCompare(k(b));
  return {
    blokkades: blokkades.sort(opIri((b) => b.shape + ' ' + b.attribuut)),
    eisen: eisen.sort(opIri((e) => e.eis)),
    regels: regels.sort(opIri((r) => r.regel)),
  };
}

/**
 * Replace sh:condition, sh:order and dct:requires in the graph by the derived
 * ones. Rules in a cycle get no sh:order; the export is blocked anyway.
 */
export function pasAfhankelijkhedenToe(shapes: Store, afh: Afhankelijkheden): void {
  for (const [regel, cs] of afh.condities) {
    const r = namedNode(regel);
    shapes.removeQuads(shapes.getQuads(r, sh('condition'), null, null));
    shapes.removeQuads(shapes.getQuads(r, sh('order'), null, null));
    for (const c of cs) shapes.addQuad(r, sh('condition'), namedNode(c));
    const n = afh.volgorde.get(regel);
    if (n !== undefined) shapes.addQuad(r, sh('order'), literal(String(n), namedNode(NS.xsd + 'integer')));
  }
  for (const [eis, vs] of afh.vereist) {
    const e = namedNode(eis);
    shapes.removeQuads(shapes.getQuads(e, dct('requires'), null, null));
    for (const v of vs) shapes.addQuad(e, dct('requires'), namedNode(v));
  }
}

/** True if the derived dependencies stop the export (PSA 4.7: a cycle between rules). */
export const blokkeertExport = (afh: Afhankelijkheden): boolean => afh.kringlopen.length > 0;

/**
 * Plain Dutch text for a cycle, for the list of messages (PSA 8.7).
 * `naam` gives the name the user knows for a rule or attribute IRI.
 */
export function kringloopTekst(k: Kringloop, naam: (iri: string) => string): string {
  const regels = k.regels.map((r) => `"${naam(r)}"`);
  const lijst = regels.length === 1 ? (regels[0] ?? '') : `${regels.slice(0, -1).join(', ')} en ${regels.at(-1) ?? ''}`;
  const via = k.attributen.map(naam).join(', ');
  return regels.length === 1
    ? `De afleidingsregel ${lijst} gebruikt de waarde die hij zelf berekent (${via}). Zo kan hij nooit rekenen; de export is geblokkeerd. Haal ${via} uit de formule.`
    : `De afleidingsregels ${lijst} wachten op elkaar via ${via}. Zo kan geen van deze regels rekenen; de export is geblokkeerd. Laat één van de formules een ander attribuut gebruiken.`;
}
