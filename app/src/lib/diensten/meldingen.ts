// Messages about the specification itself (PSA 4.2, 4.6, 4.7, 8.7; API `Melding`):
// - the metashapes of app/configuratie/metashapes.ttl (ADR 0004), run with shacl-engine on
//   the specification plus the manifest plus the analysis facts dm:leest and dm:berekent,
//   as tools/configuratie.py does; the facts live in memory only (PSA B26);
// - what the metashapes cannot see: formulas and conditions (Vocabulaire 4.1, 4.3), cycles
//   between rules (PSA 4.7), references to removed parts and test cases whose expected
//   result could not be made (API 3.8).
// The texts are the sh:message of each metashape until the sentence templates of DM-013.
import type * as RDF from '@rdfjs/types';
import { DataFactory, Parser, Store } from 'n3';
import metashapesTekst from '../../../configuratie/metashapes.ttl?raw';
import { kringloopTekst, leesAfhankelijkheidsinvoer, leidAfhankelijkhedenAf } from '../kern/afhankelijkheden';
import { valideer } from '../kern/valideren';
import { controleerFormule, formulecontext, risicodelen, risicoTekst } from './formules';
import { slug } from './schrijven';
import { waaromPastNiet } from './soortpast';
import { lokaleNaam, type Specificatie } from './specificatie';
import { NS, t } from './termen';
import type { Melding, Onderdeel, Oordeel, Telling } from './typen';

const { namedNode, quad } = DataFactory;

let metashapes: Store | null = null;
/** The metashapes, read once. */
export function leesMetashapes(): Store {
  metashapes ??= new Store(new Parser({ baseIRI: 'https://w3id.org/datamodeller/metashapes.ttl' }).parse(metashapesTekst));
  return metashapes;
}

const OORDEEL: Record<string, Oordeel> = {
  [NS.sh + 'Violation']: 'Blokkade',
  [NS.sh + 'Warning']: 'Waarschuwing',
  [NS.sh + 'Info']: 'Informatie',
};

export const ONDERDEELNAAM: Record<Onderdeel, string> = {
  afspraak: 'Afspraak',
  stroom: 'Stroom',
  gegevensverzameling: 'Gegevensverzameling',
  attribuut: 'Attribuut',
  eis: 'Eis',
  afleidingsregel: 'Afleidingsregel',
  testgeval: 'Testgeval',
  testgegevens: 'Testgegevens',
  export: 'Export',
};

/** The form field (`Plek.veld`, API 2) of a path, per kind of part. */
const VELD: Partial<Record<Onderdeel, Record<string, string>>> = {
  gegevensverzameling: { [NS.skos + 'prefLabel']: 'naam', [NS.skos + 'definition']: 'definitie' },
  attribuut: { [NS.skos + 'prefLabel']: 'naam', [NS.skos + 'definition']: 'definitie' },
  eis: {
    [NS.sh + 'path']: 'getoetstAttribuut',
    [NS.sh + 'severity']: 'oordeel',
    [NS.dqv + 'inDimension']: 'dimensie',
    [NS.sh + 'name']: 'naam',
    [NS.dct + 'description']: 'doel',
    [NS.sh + 'message']: 'melding',
    // Parameters of a kind of check (DM-047): the key is the local name, as in the catalogue.
    ...Object.fromEntries(
      ['minInclusive', 'maxInclusive', 'minExclusive', 'maxExclusive', 'minLength', 'maxLength', 'hasValue', 'in'].map((p) => [NS.sh + p, `parameters.${p}`]),
    ),
  },
  afleidingsregel: { [NS.rdfs + 'label']: 'naam' },
  stroom: {
    [NS.dct + 'type']: 'type',
    [NS.dct + 'publisher']: 'uitgever',
    [NS.dct + 'description']: 'beschrijving',
    [NS.dct + 'title']: 'naam',
    [NS.dct + 'conformsTo']: 'attributen',
  },
  afspraak: { [NS.dct + 'title']: 'titel', [NS.dct + 'description']: 'beschrijving', [NS.dct + 'publisher']: 'uitgever' },
};

/** Letters, digits and "-" only, so it can be a DOM id (API 2). */
const sleutelVan = (...delen: string[]): string => delen.map((d) => slug(d)).join('-');

interface Bevinding {
  sleutel: string;
  oordeel: Oordeel;
  tekst: string;
  over: string;
  veld?: string;
  blokkeertExport: boolean;
  actie?: string;
}

function alsMelding(s: Specificatie, b: Bevinding): Melding {
  const plek = s.verwijzing(b.over);
  const m: Melding = {
    sleutel: b.sleutel,
    oordeel: b.oordeel,
    tekst: `${ONDERDEELNAAM[plek.soort]} ${plek.naam}: ${b.tekst}`,
    tekstBijVeld: b.tekst,
    plek: b.veld ? { ...plek, veld: b.veld } : plek,
    blokkeertExport: b.blokkeertExport,
  };
  if (b.actie) m.actie = b.actie;
  return m;
}

/** The data graph of the metashapes: specification, manifest and analysis facts. */
export function metagraaf(s: Specificatie): Store {
  const g = new Store([...s.spec.getQuads(null, null, null, null), ...s.manifest.getQuads(null, null, null, null)]);
  const feit = (p: string, m: Map<string, string[]>) => {
    for (const [x, as] of m) for (const a of as) g.addQuad(quad(namedNode(x), namedNode(NS.dm + p), namedNode(a)));
  };
  feit('leest', s.analyse.leest);
  feit('berekent', s.analyse.berekent);
  return g;
}

/** Run the metashapes; the report as a store (for tests: compare with tools/configuratie.py). */
export async function draaiMetashapes(data: Store): Promise<Store> {
  return valideer(data, leesMetashapes());
}

const META = 'https://w3id.org/datamodeller/metashape#';
const TYPE = NS.rdf + 'type';

/**
 * The metashapes with their class target (sh:targetClass) replaced by `doelen`: per class, the
 * focus nodes to validate (sh:targetNode). Shapes with another class or another kind of
 * target are left out. Same shapes, same data graph, fewer focus nodes: the results for
 * those nodes are the same as in a full run (DM-083).
 */
function gerichteShapes(shapes: Store, doelen: Map<string, string[]>): Store {
  const uit = new Store();
  const neem = (x: RDF.Term) => {
    for (const q of shapes.getQuads(x, null, null, null)) {
      if (uit.has(q)) continue;
      if (q.predicate.value === NS.sh + 'targetClass') {
        for (const n of doelen.get(q.object.value) ?? []) uit.addQuad(quad(q.subject, namedNode(NS.sh + 'targetNode'), namedNode(n)));
        continue;
      }
      uit.addQuad(q);
      if (q.object.termType === 'BlankNode' || q.predicate.value === NS.sh + 'prefixes') neem(q.object);
    }
  };
  for (const q of shapes.getQuads(null, namedNode(NS.sh + 'targetClass'), null, null)) {
    if ((doelen.get(q.object.value) ?? []).length > 0) neem(q.subject);
  }
  return uit;
}

/** The named node a quad is about: its subject, or the named node a blank subject hangs from. */
function eigenaar(g: Store, q: RDF.Quad): string | null {
  let s: RDF.Term = q.subject;
  const gezien = new Set<string>();
  while (s.termType === 'BlankNode') {
    if (gezien.has(s.value)) return null;
    gezien.add(s.value);
    const boven: RDF.Quad | undefined = g.getQuads(null, null, s, null)[0];
    if (!boven) return null;
    s = boven.subject;
  }
  return s.termType === 'NamedNode' ? s.value : null;
}

const sleutelQuad = (q: RDF.Quad): string =>
  `${q.subject.termType}${q.subject.value} ${q.predicate.value} ${q.object.termType}${q.object.value}${q.object.termType === 'Literal' ? `^^${(q.object as RDF.Literal).datatype.value}@${(q.object as RDF.Literal).language}` : ''}`;

/**
 * Which focus nodes a change can affect, or null if only a full run is safe (DM-083). Safe
 * to narrow only when every changed triple of the metagraph is about a requirement
 * (dqv:Metric): the shapes on requirements read the requirement itself, definitions, streams
 * and the manifest, never another requirement; the shapes on attributes read the
 * requirements only through dm:leest. Anything else changed: null.
 */
function geraakt(oud: Store, nieuw: Store): { alle: Set<string>; eisen: string[]; attributen: string[] } | null {
  const inOud = new Map(oud.getQuads(null, null, null, null).map((q) => [sleutelQuad(q), q]));
  const inNieuw = new Map(nieuw.getQuads(null, null, null, null).map((q) => [sleutelQuad(q), q]));
  const weg = [...inOud].filter(([k]) => !inNieuw.has(k)).map(([, q]) => [oud, q] as const);
  const bij = [...inNieuw].filter(([k]) => !inOud.has(k)).map(([, q]) => [nieuw, q] as const);
  const isEis = (x: string) => [oud, nieuw].some((g) => g.has(quad(namedNode(x), namedNode(TYPE), namedNode(NS.dqv + 'Metric'))));
  const eisen = new Set<string>();
  const attributen = new Set<string>();
  for (const [g, q] of [...weg, ...bij]) {
    const e = eigenaar(g, q);
    if (e === null || !isEis(e)) return null;
    eisen.add(e);
    if (q.predicate.value === NS.dm + 'leest') attributen.add(q.object.value);
  }
  const bestaat = (x: string, klasse: string) => nieuw.has(quad(namedNode(x), namedNode(TYPE), namedNode(klasse)));
  return {
    alle: new Set([...eisen, ...attributen]),
    eisen: [...eisen].filter((x) => bestaat(x, NS.dqv + 'Metric')),
    attributen: [...attributen].filter((x) => bestaat(x, NS.rdf + 'Property')),
  };
}
/** The metashapes about the parameters of a kind of check (DM-047). */
const PARAMETERSHAPES = ['eis-grens-geen-getal', 'eis-grens-datatype', 'eis-waarde-datatype', 'eis-grenzen-volgorde', 'eis-lengte-geen-geheel-getal'];

let parametershapes: Store | null = null;
/** Only the parameter metashapes, with everything they point to (blank nodes, prefixes). */
function leesParametershapes(): Store {
  if (parametershapes) return parametershapes;
  const meta = leesMetashapes();
  const deel = new Store();
  const neem = (x: RDF.Term) => {
    for (const q of meta.getQuads(x, null, null, null)) {
      if (deel.has(q)) continue;
      deel.addQuad(q);
      if (q.object.termType === 'BlankNode' || q.predicate.value === NS.sh + 'prefixes') neem(q.object);
    }
  };
  for (const naam of PARAMETERSHAPES) neem(namedNode(META + naam));
  parametershapes = deel;
  return deel;
}


async function metashapeMeldingen(s: Specificatie, shapes: Store = leesMetashapes(), alleen?: string, graaf: Store = metagraaf(s)): Promise<Melding[]> {
  const meta = leesMetashapes();
  const rapport = await valideer(graaf, shapes);
  const uit: Melding[] = [];
  for (const r of rapport.getSubjects(t('rdf', 'type'), t('sh', 'ValidationResult'), null)) {
    const o = (p: string): RDF.Term | undefined => rapport.getObjects(r, t('sh', p), null)[0];
    const focus = o('focusNode');
    const shape = o('sourceShape');
    if (!focus || !shape) continue;
    if (alleen !== undefined && focus.value !== alleen) continue;
    const waarde = o('value');
    const pad = o('resultPath')?.value;
    const oordeel = OORDEEL[o('resultSeverity')?.value ?? ''] ?? 'Waarschuwing';
    const tekst = meta.getObjects(shape, t('sh', 'message'), null)[0]?.value ?? 'Er is iets niet in orde.';
    const soort = s.soortVan(focus.value);
    const veld = pad ? VELD[soort]?.[pad] : undefined;
    const delen = ['meta', lokaleNaam(shape.value), lokaleNaam(focus.value)];
    if (waarde && waarde.value !== focus.value) delen.push(lokaleNaam(waarde.value));
    if (pad) delen.push(lokaleNaam(pad));
    const b: Bevinding = { sleutel: sleutelVan(...delen), oordeel, tekst, over: focus.value, blokkeertExport: oordeel === 'Blokkade' };
    if (veld) b.veld = veld;
    if (shape.value.endsWith('testgeval-faalt') || shape.value.endsWith('testgeval-slaagt') || shape.value.endsWith('regel-testgeval')) b.actie = 'Testgeval toevoegen';
    uit.push(alsMelding(s, b));
  }
  return uit;
}

/**
 * The messages about the parameters of one requirement, for the form while typing (DM-047):
 * the same metashapes and keys as after saving, so the form shows each message once.
 */
export async function parameterMeldingen(s: Specificatie, eis: string): Promise<Melding[]> {
  // Only this requirement as focus node: the other 499 at N4 size took most of the time (DM-083).
  return metashapeMeldingen(s, gerichteShapes(leesParametershapes(), new Map([[NS.dqv + 'Metric', [eis]]])), eis);
}

/**
 * The metashape messages after a change from `vorige` to `s`: only the focus nodes the change
 * can affect run again, the rest keeps its messages (DM-083); a full run when that is not
 * safe to narrow (see `geraakt`) or there is nothing to start from.
 */
async function metaNaWijziging(s: Specificatie, vorige?: Specificatie): Promise<Melding[]> {
  const nieuw = metagraaf(s);
  s.metagraaf = nieuw;
  const basis = vorige?.metaMeldingen;
  const delta = basis && vorige ? geraakt(vorige.metagraaf ?? metagraaf(vorige), nieuw) : null;
  if (!basis || !delta) return metashapeMeldingen(s, leesMetashapes(), undefined, nieuw);
  // Messages about what the change touched are dropped (also of a requirement that is gone);
  // what still exists runs again.
  const blijft = basis.filter((m) => !delta.alle.has(m.plek.id));
  const doelen = new Map([
    [NS.dqv + 'Metric', delta.eisen],
    [NS.rdf + 'Property', delta.attributen],
  ]);
  if (delta.eisen.length + delta.attributen.length === 0) return blijft;
  return [...blijft, ...(await metashapeMeldingen(s, gerichteShapes(leesMetashapes(), doelen), undefined, nieuw))];
}

/** What the metashapes do not check; synchronous, so `bekijk*` can use the formula part. */
export function eigenMeldingen(s: Specificatie, alleen?: Set<string>): Melding[] {
  const uit: Bevinding[] = [];
  const mag = (id: string) => !alleen || alleen.has(id);
  // The same lookups for every formula: made once, not per requirement (DM-087).
  const context = formulecontext(s);

  // Formulas and conditions as typed (only with a working file: otherwise SPARQL only, PSA 5.1).
  for (const [eis, info] of s.eisen) {
    if (!mag(eis)) continue;
    const param = info.soort?.parameters.find((p) => p.pad === NS.dm + 'voorwaarde');
    if (!param) continue;
    const tekst = s.werkbestand.getObjects(eis, t('dm', 'voorwaarde'), null)[0]?.value;
    if (tekst === undefined && (s.zonderWerkbestand || s.spec.getObjects(eis, t('sh', 'sparql'), null).length > 0)) continue;
    const controle = controleerFormule(s, tekst ?? '', 'voorwaarde', undefined, context);
    controle.analyse.fouten.forEach((f, i) =>
      uit.push({ sleutel: sleutelVan('voorwaarde', lokaleNaam(eis), String(i)), oordeel: f.oordeel, tekst: f.tekst, over: eis, veld: `parameters.${param.sleutel}`, blokkeertExport: f.oordeel === 'Blokkade' }),
    );
    // ADR 0016: a part that can fail with the value of a used attribute gives two messages
    // for one error; advise a derivation rule. Only for a condition without errors.
    if (controle.ontleding.ok && controle.analyse.geldig) {
      const opNaam = context.opNaam;
      for (const r of risicodelen(controle.ontleding.boom, info.pad ? lokaleNaam(info.pad) : undefined)) {
        const a = opNaam.get(r.variabele);
        if (!a) continue;
        uit.push({
          sleutel: sleutelVan('voorwaarde-afleidingsregel', lokaleNaam(eis), r.soort, r.variabele),
          oordeel: 'Waarschuwing',
          tekst: risicoTekst(r.soort, s.naam(a).toLowerCase()),
          over: eis,
          veld: `parameters.${param.sleutel}`,
          blokkeertExport: false,
        });
      }
    }
  }
  // A saved kind of check that does not fit the tested attribute (DM-074). From the services,
  // not a metashape: the chosen kind (dct:type) is in the working file, which the metashapes
  // do not see, and a kind without parameters leaves no trace in the package.
  for (const [eis, info] of s.eisen) {
    if (!mag(eis) || !info.soort || !info.pad) continue;
    const reden = waaromPastNiet(s, info.pad, info.soort);
    if (reden) uit.push({ sleutel: sleutelVan('soort-past-niet', lokaleNaam(eis)), oordeel: 'Waarschuwing', tekst: reden, over: eis, veld: 'soort', blokkeertExport: false });
  }
  for (const regel of s.regels) {
    if (!mag(regel)) continue;
    const tekst = s.werkbestand.getObjects(regel, t('dm', 'formule'), null)[0]?.value;
    if (tekst === undefined && (s.zonderWerkbestand || s.spec.getObjects(regel, t('sh', 'construct'), null).length > 0)) continue;
    controleerFormule(s, tekst ?? '', 'formule', s.analyse.berekent.get(regel)?.[0], context).analyse.fouten.forEach((f, i) =>
      uit.push({ sleutel: sleutelVan('formule', lokaleNaam(regel), String(i)), oordeel: f.oordeel, tekst: f.tekst, over: regel, veld: 'formule', blokkeertExport: f.oordeel === 'Blokkade' }),
    );
    if ((s.analyse.berekent.get(regel) ?? []).length === 0 && s.spec.getQuads(null, t('sh', 'rule'), regel, null).length === 0) {
      uit.push({ sleutel: sleutelVan('regel-zonder-attribuut', lokaleNaam(regel)), oordeel: 'Blokkade', tekst: 'Kies het attribuut dat deze regel berekent.', over: regel, veld: 'berekendAttribuut', blokkeertExport: true });
    }
  }

  // Cycles between rules (PSA 4.7): saving works, the export is blocked.
  const afh = leidAfhankelijkhedenAf(leesAfhankelijkheidsinvoer(s.spec, s.analyse));
  for (const k of afh.kringlopen) {
    for (const r of k.regels) {
      if (!mag(r)) continue;
      uit.push({ sleutel: sleutelVan('kringloop', lokaleNaam(r)), oordeel: 'Blokkade', tekst: kringloopTekst(k, (x) => s.naam(x)), over: r, veld: 'formule', blokkeertExport: true });
    }
  }

  // A quantity or amount without its unit (PSA 4.1, table of datatypes; DM-067). A warning: the
  // export can go, but the package does not say in what the number is.
  for (const a of s.attributen.values()) {
    if (!mag(a.iri) || s.object(a.iri, t('qudt', 'unit'))) continue;
    const grootheid = s.object(a.iri, t('qudt', 'hasQuantityKind'))?.value;
    if (!grootheid && !s.geheugen.hoeveelheden.has(a.iri)) continue;
    const bedrag = grootheid === 'http://qudt.org/vocab/quantitykind/Currency';
    uit.push({
      sleutel: sleutelVan(bedrag ? 'bedrag-zonder-valuta' : 'hoeveelheid-zonder-eenheid', lokaleNaam(a.iri)),
      oordeel: 'Waarschuwing',
      tekst: bedrag ? 'Kies de valuta van dit bedrag.' : 'Kies de eenheid van deze hoeveelheid. Zonder eenheid zegt het pakket niet waarin het getal is uitgedrukt.',
      over: a.iri,
      veld: 'eenheid',
      blokkeertExport: false,
    });
  }

  // References to parts that are gone (API 1 point 5).
  for (const a of s.attributen.values()) {
    if (!mag(a.iri) || !a.gegevensverzameling || s.gegevensverzamelingen.includes(a.gegevensverzameling)) continue;
    uit.push({ sleutel: sleutelVan('gegevensverzameling-weg', lokaleNaam(a.iri)), oordeel: 'Blokkade', tekst: 'De gegevensverzameling van dit attribuut bestaat niet meer. Kies een andere.', over: a.iri, veld: 'gegevensverzameling', blokkeertExport: true });
  }
  for (const x of s.testgevallen) {
    if (!mag(x.iri)) continue;
    if (!x.onderwerp || (!s.eisen.has(x.onderwerp) && !s.regels.includes(x.onderwerp))) {
      uit.push({ sleutel: sleutelVan('testgeval-onderwerp', lokaleNaam(x.iri)), oordeel: 'Blokkade', tekst: 'De eis of afleidingsregel die dit testgeval test, bestaat niet meer.', over: x.iri, veld: 'onderwerp', blokkeertExport: true });
    }
    if (!x.data || !s.data.has(x.data)) {
      uit.push({ sleutel: sleutelVan('testgeval-testgegevens', lokaleNaam(x.iri)), oordeel: 'Blokkade', tekst: 'De testgegevens van dit testgeval bestaan niet meer.', over: x.iri, veld: 'testgegevens', blokkeertExport: true });
    }
    for (const m of s.geheugen.ontbrekend.get(x.iri) ?? []) {
      uit.push({
        sleutel: sleutelVan('verwachting-leeg', lokaleNaam(x.iri), lokaleNaam(m.eis), m.knoop),
        oordeel: 'Blokkade',
        tekst: `${s.naam(m.eis)} geeft bij ${s.knoopNaam(m.knoop)} geen melding in deze testgegevens. Pas de verwachting of de testgegevens aan.`,
        over: x.iri,
        veld: 'verwachting',
        blokkeertExport: true,
      });
    }
  }
  return uit.map((b) => alsMelding(s, b));
}

/** All messages, in the order of the navigation (PSA 8.3), then by key. */
export async function bepaalMeldingen(s: Specificatie, vorige?: Specificatie): Promise<Melding[]> {
  const volgorde: Onderdeel[] = ['afspraak', 'stroom', 'gegevensverzameling', 'attribuut', 'eis', 'afleidingsregel', 'testgeval', 'testgegevens', 'export'];
  const meta = await metaNaWijziging(s, vorige);
  s.metaMeldingen = meta;
  const alle = [...meta, ...eigenMeldingen(s)];
  const uniek = [...new Map(alle.map((m) => [m.sleutel, m])).values()];
  return uniek.sort((a, b) => volgorde.indexOf(a.plek.soort) - volgorde.indexOf(b.plek.soort) || a.sleutel.localeCompare(b.sleutel));
}

/** "2 blokkades en 1 waarschuwing" (PSA 8.7). */
export function telTekst(n: Telling): string {
  const delen: string[] = [];
  if (n.Blokkade) delen.push(`${n.Blokkade} ${n.Blokkade === 1 ? 'blokkade' : 'blokkades'}`);
  if (n.Waarschuwing) delen.push(`${n.Waarschuwing} ${n.Waarschuwing === 1 ? 'waarschuwing' : 'waarschuwingen'}`);
  if (n.Informatie) delen.push(`${n.Informatie} ${n.Informatie === 1 ? 'opmerking' : 'opmerkingen'}`);
  if (delen.length === 0) return 'geen meldingen';
  return delen.length === 1 ? (delen[0] ?? '') : `${delen.slice(0, -1).join(', ')} en ${delen.at(-1) ?? ''}`;
}

