// A small Turtle writer for the package files (PSA 5.1). N3's Writer is correct but
// writes multi-line SPARQL as one escaped line and every blank node as _:b0; the
// package is also read by people, so this writer groups by subject, inlines blank
// nodes used once as [ ... ], writes RDF lists as ( ... ), long strings as """...""",
// and IRIs inside the package as paths relative to the file.
import type * as RDF from '@rdfjs/types';
import type { Store } from 'n3';

const RDF_NS = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const XSD = 'http://www.w3.org/2001/XMLSchema#';
const TYPE = RDF_NS + 'type';
const FIRST = RDF_NS + 'first';
const REST = RDF_NS + 'rest';
const NIL = RDF_NS + 'nil';

export interface TurtleOpties {
  /** IRI of the file itself; IRIs under its folder (or the package root) are written relative to it. */
  basis: string;
  /** Root of the package, e.g. file:///pakket/; IRIs outside it are never written relative. */
  wortel: string;
  /** Prefix -> namespace. Only prefixes that are used are written, in this order. */
  voorvoegsels: Record<string, string>;
  /** Comment lines above the prefixes, without '#'. */
  kop?: string[];
  /** Sort key for subjects (compared as text); ties by how the subject is written. */
  volgorde?: (onderwerp: RDF.Term) => string;
}

/** Predicates that come first in a subject block, in this order; the rest alphabetically. */
const EERST = [
  TYPE,
  'http://www.w3.org/2004/02/skos/core#prefLabel',
  'http://www.w3.org/2000/01/rdf-schema#label',
  'http://www.w3.org/ns/shacl#name',
  'http://purl.org/dc/terms/title',
  'http://www.w3.org/2004/02/skos/core#definition',
  'http://www.w3.org/2000/01/rdf-schema#comment',
  'http://www.w3.org/ns/shacl#path',
  'http://www.w3.org/ns/shacl#targetClass',
];

const rang = (p: string): number => {
  const i = EERST.indexOf(p);
  return i < 0 ? EERST.length : i;
};

/** Local names that need no escaping in a prefixed name (a safe subset of PN_LOCAL). */
const LOKAAL = /^[A-Za-z_][A-Za-z0-9_-]*$|^$/;

function relatief(iri: string, basis: string, wortel: string): string | null {
  if (!iri.startsWith(wortel) || !basis.startsWith(wortel)) return null;
  if (iri === basis) return '';
  if (iri.startsWith(basis + '#')) return iri.slice(basis.length);
  const map = basis.slice(0, basis.lastIndexOf('/') + 1);
  let op = map;
  let terug = '';
  while (!iri.startsWith(op)) {
    if (op.length <= wortel.length) return null;
    op = op.slice(0, op.slice(0, -1).lastIndexOf('/') + 1);
    terug += '../';
  }
  return terug + iri.slice(op.length);
}

function escape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t');
}

function langeTekst(s: string): string {
  // Inside """...""" only a backslash and a run of quotes at risk need escaping.
  return s.replace(/\\/g, '\\\\').replace(/"(?="")|"$/g, '\\"').replace(/\r/g, '\\r');
}

/** Write the quads of `store` as Turtle. Deterministic: the same graph gives the same text. */
export function schrijfTurtle(store: Store, opties: TurtleOpties): string {
  const quads = store.getQuads(null, null, null, null);
  const gebruikt = new Set<string>();

  // How each IRI is written, with the prefix it uses: worked out once per IRI (DM-087).
  const namen = new Map<string, [string, string | null]>();
  const voorvoegsels = Object.entries(opties.voorvoegsels);
  const naamVan = (iri: string): string => {
    let n = namen.get(iri);
    if (!n) {
      const rel = relatief(iri, opties.basis, opties.wortel);
      let beste: [string, string] | null = null;
      if (rel === null) {
        for (const [p, ns] of voorvoegsels) {
          if (iri.startsWith(ns) && LOKAAL.test(iri.slice(ns.length)) && (!beste || ns.length > beste[1].length)) beste = [p, ns];
        }
      }
      n = rel !== null ? [`<${rel}>`, null] : beste ? [`${beste[0]}:${iri.slice(beste[1].length)}`, beste[0]] : [`<${iri}>`, null];
      namen.set(iri, n);
    }
    if (n[1] !== null) gebruikt.add(n[1]);
    return n[0];
  };

  const letterlijk = (l: RDF.Literal): string => {
    const dt = l.datatype.value;
    if (dt === XSD + 'integer' && /^[+-]?\d+$/.test(l.value)) return l.value;
    if (dt === XSD + 'decimal' && /^[+-]?\d*\.\d+$/.test(l.value)) return l.value;
    if (dt === XSD + 'boolean' && (l.value === 'true' || l.value === 'false')) return l.value;
    const tekst = l.value.includes('\n') ? `"""${langeTekst(l.value)}"""` : `"${escape(l.value)}"`;
    if (l.language) return `${tekst}@${l.language}`;
    if (dt === XSD + 'string') return tekst;
    return `${tekst}^^${naamVan(dt)}`;
  };

  // Blank nodes: how often they occur as object, and whether they form a proper list.
  const alsObject = new Map<string, number>();
  for (const q of quads) if (q.object.termType === 'BlankNode') alsObject.set(q.object.value, (alsObject.get(q.object.value) ?? 0) + 1);
  // The quads per subject, read once: looking each subject up in the store again was most
  // of the time of writing a large package (DM-083). Order within a subject does not matter:
  // predicates and objects are sorted when written.
  const perOnderwerp = new Map<string, RDF.Quad[]>();
  for (const q of quads) {
    const k = q.subject.termType + ' ' + q.subject.value;
    const l = perOnderwerp.get(k);
    if (l) l.push(q);
    else perOnderwerp.set(k, [q]);
  }
  const vanOnderwerp = (s: RDF.Term): RDF.Quad[] => perOnderwerp.get(s.termType + ' ' + s.value) ?? [];

  /** The members of a well-formed list starting at `n`, or null. */
  const lijst = (n: RDF.Term): RDF.Term[] | null => {
    const leden: RDF.Term[] = [];
    const gezien = new Set<string>();
    let k = n;
    while (!(k.termType === 'NamedNode' && k.value === NIL)) {
      if (k.termType !== 'BlankNode' || gezien.has(k.value)) return null;
      if (k !== n && alsObject.get(k.value) !== 1) return null;
      gezien.add(k.value);
      const qs = vanOnderwerp(k);
      const eerste = qs.filter((q) => q.predicate.value === FIRST);
      const rest = qs.filter((q) => q.predicate.value === REST);
      const [e] = eerste;
      const [r] = rest;
      if (qs.length !== 2 || eerste.length !== 1 || rest.length !== 1 || !e || !r) return null;
      leden.push(e.object);
      k = r.object;
    }
    return leden;
  };

  const inline = new Set<string>();
  const lijsten = new Map<string, RDF.Term[]>();
  // Heads of lists first: a cell further down is then already inline and is skipped, so a
  // long list (the manifest's mf:entries) is walked once, not once per cell (DM-083).
  const inRest = new Set(quads.filter((q) => q.predicate.value === REST && q.object.termType === 'BlankNode').map((q) => q.object.value));
  const volgordeBlanco = [...alsObject.keys()].sort((a, b) => Number(inRest.has(a)) - Number(inRest.has(b)));
  for (const b of volgordeBlanco) {
    const n = alsObject.get(b);
    if (n !== 1 || inline.has(b)) continue;
    const node = { termType: 'BlankNode', value: b } as RDF.BlankNode;
    const l = lijst(node);
    if (l) {
      lijsten.set(b, l);
      // The list's own cells are written by the list; mark them inline too.
      let k: RDF.Term = node;
      while (k.termType === 'BlankNode') {
        inline.add(k.value);
        const volgende: RDF.Quad | undefined = vanOnderwerp(k).find((q) => q.predicate.value === REST);
        if (!volgende) break;
        k = volgende.object;
      }
    } else inline.add(b);
  }
  // A blank node that refers back to an ancestor cannot be inlined; detect cycles.
  const bezig = new Set<string>();
  // Proven safe: nothing reachable from it leads back (DM-083: a long list was walked per cell).
  const zeker = new Set<string>();
  const veilig = (b: string): boolean => {
    if (zeker.has(b)) return true;
    if (bezig.has(b)) return false;
    bezig.add(b);
    const ok = vanOnderwerp({ termType: 'BlankNode', value: b } as RDF.BlankNode).every(
      (q) => q.object.termType !== 'BlankNode' || !inline.has(q.object.value) || veilig(q.object.value),
    );
    bezig.delete(b);
    if (ok) zeker.add(b);
    return ok;
  };
  for (const b of [...inline]) if (!veilig(b)) inline.delete(b);

  const term = (t: RDF.Term, diepte: number): string => {
    if (t.termType === 'NamedNode') return t.value === TYPE ? 'a' : naamVan(t.value);
    if (t.termType === 'Literal') return letterlijk(t);
    if (t.termType === 'BlankNode') {
      const l = lijsten.get(t.value);
      if (l && inline.has(t.value)) return `( ${l.map((x) => term(x, diepte + 1)).join(' ')} )`;
      if (inline.has(t.value)) {
        const binnen = blok(t, diepte + 1);
        return binnen ? `[\n${binnen}\n${'    '.repeat(diepte)}]` : '[]';
      }
      return `_:${t.value}`;
    }
    throw new Error(`Onverwachte term in Turtle: ${t.termType}`);
  };

  /** Predicate-object lines of a subject, indented `diepte` levels. */
  function blok(s: RDF.Term, diepte: number): string {
    const perPredikaat = new Map<string, RDF.Term[]>();
    for (const q of vanOnderwerp(s)) {
      const l = perPredikaat.get(q.predicate.value) ?? [];
      l.push(q.object);
      perPredikaat.set(q.predicate.value, l);
    }
    const inspring = '    '.repeat(diepte);
    const regels = [...perPredikaat.entries()]
      .sort(([a], [b]) => rang(a) - rang(b) || naamVan(a).localeCompare(naamVan(b)))
      .map(([p, os]) => {
        const objecten = os.map((o) => term(o, diepte)).sort();
        return `${inspring}${term({ termType: 'NamedNode', value: p } as RDF.NamedNode, diepte)} ${objecten.join(' , ')}`;
      });
    return regels.join(' ;\n');
  }

  const onderwerpen = new Map<string, RDF.Term>();
  for (const q of quads) {
    if (q.subject.termType === 'BlankNode' && inline.has(q.subject.value)) continue;
    onderwerpen.set(q.subject.termType + q.subject.value, q.subject);
  }
  const volgorde = opties.volgorde ?? (() => '');
  const blokken = [...onderwerpen.values()]
    .map((s) => ({ s, kop: term(s, 0), v: volgorde(s) }))
    .sort((a, b) => (a.v < b.v ? -1 : a.v > b.v ? 1 : 0) || a.kop.localeCompare(b.kop))
    .map(({ s, kop }) => {
      // Write the subject first so that its prefix is counted.
      const binnen = blok(s, 1);
      return `${kop}\n${binnen} .`;
    });

  const kop = (opties.kop ?? []).map((r) => (r ? `# ${r}` : '#'));
  const prefixen = Object.entries(opties.voorvoegsels)
    .filter(([p]) => gebruikt.has(p))
    .map(([p, ns]) => `@prefix ${p}: <${ns}> .`);
  const delen = [kop.join('\n'), prefixen.join('\n'), blokken.join('\n\n')].filter((x) => x);
  return delen.join('\n\n') + '\n';
}
