// A synthetic specification of the size in PSA N4 (200 attributes, 500 requirements),
// for the measurement of N4 and N1 (DM-017, open point O6). Uses no Node modules, so the
// browser measurement can bundle it.
//
// Per data collection (4 by default): 40 whole numbers, 5 texts and 5 computed
// attributes (50 attributes); 40 range checks, 5 length checks and 80 consistency checks
// (125 requirements); 5 derivation rules. Each requirement has a test case that passes and
// one that fails, each rule one test case with an expected outcome. The expected messages
// of a failing test case are worked out here from the meaning of each check, independently
// of the app and of tools/conformiteit.py.
//
// The design (`ontwerp`) is entered in two ways that must give the same specification:
// - `bouwOmvang`: through the service functions, as a user would (slow at this size);
// - `schrijfOmvang`: straight to the files the app keeps locally (momentopname, PSA 5.1),
//   so the full size can be opened in seconds. A test checks both agree on a small size.
import { type Bestanden, type Dienstenlaag, type Id, maakDiensten } from '../../src/lib/diensten';

const NS = 'https://example.org/omvang#';
const NORA = 'http://www.noraonline.nl/wiki/';
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';
const GOED_GETAL = 50;
const GOEDE_TEKST = 'abc';

export interface Omvang {
  gegevensverzamelingen: number;
  getallen: number;
  teksten: number;
  berekend: number;
  consistentie: number;
}

/** PSA N4: 4 × 50 = 200 attributes, 4 × (40 + 5 + 80) = 500 requirements. */
export const N4: Omvang = { gegevensverzamelingen: 4, getallen: 40, teksten: 5, berekend: 5, consistentie: 80 };

type Waarden = Map<string, number | string>;

interface OntwerpAttribuut {
  naam: string;
  gv: number;
  datatype: 'geheelGetal' | 'tekst' | 'decimaal';
  verplicht: boolean;
}
interface OntwerpEis {
  naam: string;
  gv: number;
  soort: 'Bereikcontrole' | 'Lengtecontrole' | 'Consistentiecontrole';
  getoetst: string;
  /** Variables of the condition other than the tested attribute. */
  andere: string[];
  parameters: Record<string, string>;
  oordeel: 'Blokkade' | 'Waarschuwing';
  dimensie: string;
  faalt: (w: Waarden) => boolean;
}
interface OntwerpRegel {
  naam: string;
  gv: number;
  berekend: string;
  invoer: [string, string];
}
interface OntwerpData {
  naam: string;
  gv: number;
  sleutel: string;
  waarden: Waarden;
}
interface OntwerpTestgeval {
  naam: string;
  /** Index in `eisen`, or in `regels` when `regel` is set. */
  onderwerp: number;
  regel?: boolean;
  data: number;
  /** Indexes in `eisen` that give a message; empty: passes. Undefined for a rule. */
  meldingen?: number[];
}
export interface Ontwerp {
  omvang: Omvang;
  attributen: OntwerpAttribuut[];
  eisen: OntwerpEis[];
  regels: OntwerpRegel[];
  data: OntwerpData[];
  testgevallen: OntwerpTestgeval[];
}

/** A value that must be there; the design is wrong when it is not. */
export function zeker<T>(x: T | undefined | null): T {
  if (x === undefined || x === null) throw new Error('Ontwerp van de meting is niet compleet');
  return x;
}

const twee = (i: number) => String(i + 1).padStart(2, '0');
const naamGetal = (g: number, i: number) => `g${g + 1}_getal_${twee(i)}`;
const naamTekst = (g: number, i: number) => `g${g + 1}_tekst_${twee(i)}`;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Consistency check k on numbers i and j: "n_i - n_j <= c". With all numbers 50 and the
 * range 0..1000, a range failure (-1) never breaks a consistency check (c >= 100).
 */
function paar(k: number, getallen: number) {
  const i = k % getallen;
  const sprong = 1 + Math.floor(k / getallen) * 7;
  const j = (i + sprong) % getallen === i ? (i + 1) % getallen : (i + sprong) % getallen;
  return { i, j, c: 100 + 10 * k };
}

export function ontwerp(o: Omvang = N4): Ontwerp {
  const attributen: OntwerpAttribuut[] = [];
  const eisen: OntwerpEis[] = [];
  const regels: OntwerpRegel[] = [];
  const data: OntwerpData[] = [];
  const testgevallen: OntwerpTestgeval[] = [];
  const G = o.gegevensverzamelingen;

  for (let g = 0; g < G; g++) {
    for (let i = 0; i < o.getallen; i++) attributen.push({ naam: naamGetal(g, i), gv: g, datatype: 'geheelGetal', verplicht: true });
    for (let i = 0; i < o.teksten; i++) attributen.push({ naam: naamTekst(g, i), gv: g, datatype: 'tekst', verplicht: true });
    for (let r = 0; r < o.berekend; r++) attributen.push({ naam: `g${g + 1}_berekend_${twee(r)}`, gv: g, datatype: 'decimaal', verplicht: false });
  }
  // What breaks each requirement: its index within the data collection decides.
  const breek: Waarden[] = [];
  for (let g = 0; g < G; g++) {
    for (let i = 0; i < o.getallen; i++) {
      const v = naamGetal(g, i);
      eisen.push({
        naam: `Bereik ${v}`, gv: g, soort: 'Bereikcontrole', getoetst: v, andere: [], parameters: { minInclusive: '0', maxInclusive: '1000' },
        oordeel: 'Blokkade', dimensie: 'Domeinvaliditeit', faalt: (w) => (w.get(v) as number) < 0 || (w.get(v) as number) > 1000,
      });
      breek.push(new Map([[v, -1]]));
    }
    for (let i = 0; i < o.teksten; i++) {
      const v = naamTekst(g, i);
      eisen.push({
        naam: `Lengte ${v}`, gv: g, soort: 'Lengtecontrole', getoetst: v, andere: [], parameters: { maxLength: '20' },
        oordeel: 'Blokkade', dimensie: 'Formaatvaliditeit', faalt: (w) => String(w.get(v)).length > 20,
      });
      breek.push(new Map([[v, 'x'.repeat(21)]]));
    }
    for (let k = 0; k < o.consistentie; k++) {
      const { i, j, c } = paar(k, o.getallen);
      const [vi, vj] = [naamGetal(g, i), naamGetal(g, j)];
      eisen.push({
        naam: `Consistentie ${twee(k)} van G${g + 1}`, gv: g, soort: 'Consistentiecontrole', getoetst: vi, andere: [vj],
        parameters: { voorwaarde: `${vi} - ${vj} <= ${c}` }, oordeel: 'Waarschuwing', dimensie: 'Waarschijnlijkheid',
        faalt: (w) => (w.get(vi) as number) - (w.get(vj) as number) > c,
      });
      breek.push(new Map([[vi, GOED_GETAL + c + 1]]));
    }
  }
  for (let g = 0; g < G; g++)
    for (let r = 0; r < o.berekend; r++)
      regels.push({
        naam: `Regel ${twee(r)} van G${g + 1}`, gv: g, berekend: `g${g + 1}_berekend_${twee(r)}`,
        invoer: [naamGetal(g, (2 * r) % o.getallen), naamGetal(g, (2 * r + 1) % o.getallen)],
      });

  const waarden = (g: number, wijzig: Waarden = new Map()): Waarden => {
    const w: Waarden = new Map();
    for (let i = 0; i < o.getallen; i++) w.set(naamGetal(g, i), GOED_GETAL);
    for (let i = 0; i < o.teksten; i++) w.set(naamTekst(g, i), GOEDE_TEKST);
    for (const [k, v] of wijzig) w.set(k, v);
    return w;
  };
  const meldingen = (g: number, w: Waarden) => eisen.flatMap((e, n) => (e.gv === g && e.faalt(w) ? [n] : []));

  for (let g = 0; g < G; g++) {
    const w = waarden(g);
    if (meldingen(g, w).length > 0) throw new Error('Goede testgegevens breken een eis');
    data.push({ naam: `Goed G${g + 1}`, gv: g, sleutel: `goed${g + 1}`, waarden: w });
  }
  for (const [n, e] of eisen.entries()) {
    const w = waarden(e.gv, breek[n]);
    const m = meldingen(e.gv, w);
    if (!m.includes(n)) throw new Error(`De testgegevens van eis ${n + 1} breken die eis niet`);
    data.push({ naam: `Fout ${n + 1}`, gv: e.gv, sleutel: `fout${n + 1}`, waarden: w });
    testgevallen.push({ naam: `Eis ${n + 1} slaagt`, onderwerp: n, data: e.gv, meldingen: [] });
    testgevallen.push({ naam: `Eis ${n + 1} faalt`, onderwerp: n, data: data.length - 1, meldingen: m });
  }
  for (const [n, r] of regels.entries()) testgevallen.push({ naam: `Regel ${n + 1}`, onderwerp: n, regel: true, data: r.gv });
  return { omvang: o, attributen, eisen, regels, data, testgevallen };
}

export const aantallen = (o: Ontwerp) => ({
  attributen: o.attributen.length,
  eisen: o.eisen.length,
  regels: o.regels.length,
  testgegevens: o.data.length,
  testgevallen: o.testgevallen.length,
});

/** The IRI the app gives each requirement and rule, for the measurement of one input. */
export const eisIri = (e: { naam: string }) => `${NS}eis-${slug(e.naam)}`;
export const regelIri = (r: { naam: string }) => `${NS}afl-${slug(r.naam)}`;

/** Enter the design through the service functions, as a user would. */
export async function bouwOmvang(o: Ontwerp, d: Dienstenlaag = maakDiensten()): Promise<Dienstenlaag> {
  await d.nieuweSpecificatie({ naam: 'Omvang N4', namespace: NS });
  const leverancier = (await d.maakPartij({ naam: 'Leverancier' })).id;
  const afnemer = (await d.maakPartij({ naam: 'Afnemer' })).id;
  await d.wijzigAfspraak({
    pakketTitel: 'Omvang N4', maker: leverancier, leverancier, afnemer, titel: 'Omvang N4',
    beschrijving: 'Synthetische specificatie voor de meting van N4.', uitgever: leverancier,
  });
  const gv: Id[] = [];
  for (let g = 0; g < o.omvang.gegevensverzamelingen; g++)
    gv.push((await d.maakGegevensverzameling({ naam: `G${g + 1}`, definitie: `Gegevensverzameling ${g + 1} van de meting.` })).id);
  const attr = new Map<string, Id>();
  for (const a of o.attributen) {
    const { id } = await d.maakAttribuut({
      naam: a.naam, definitie: `Attribuut ${a.naam} van de meting.`, gegevensverzameling: zeker(gv[a.gv]), datatype: a.datatype,
      verplicht: a.verplicht, meerdereWaarden: false, oordeelBijFout: 'Blokkade',
    });
    attr.set(a.naam, id);
  }
  const invoer = o.attributen.filter((a) => a.datatype !== 'decimaal').map((a) => zeker(attr.get(a.naam)));
  await d.maakStroom({ naam: 'Levering', type: 'Bericht', uitgever: leverancier, beschrijving: 'De levering van de leverancier.', attributen: invoer });
  const eis: Id[] = [];
  for (const e of o.eisen)
    eis.push(
      (
        await d.maakEis({
          getoetstAttribuut: zeker(attr.get(e.getoetst)), soort: SOORT + e.soort, parameters: e.parameters, oordeel: e.oordeel,
          dimensie: NORA + e.dimensie, naam: e.naam, doel: `Doel van ${e.naam}.`, melding: `${e.naam} is niet gehaald.`,
        })
      ).id,
    );
  const regel: Id[] = [];
  for (const r of o.regels)
    regel.push((await d.maakAfleidingsregel({ berekendAttribuut: zeker(attr.get(r.berekend)), formule: r.invoer.join(' + '), naam: r.naam })).id);
  const data: Id[] = [];
  for (const t of o.data) {
    const waarden = [...t.waarden].map(([naam, w]) => ({ attribuut: zeker(attr.get(naam)), waarden: [{ soort: 'tekst' as const, waarde: String(w) }] }));
    data.push((await d.maakTestgegevens({ naam: t.naam, knopen: [{ sleutel: t.sleutel, gegevensverzameling: zeker(gv[t.gv]), waarden }] })).id);
  }
  for (const t of o.testgevallen) {
    const onderwerp = t.regel ? zeker(regel[t.onderwerp]) : zeker(eis[t.onderwerp]);
    const verwachting = t.regel
      ? { soort: 'uitkomst' as const, knoop: zeker(o.data[t.data]).sleutel, waarde: String(2 * GOED_GETAL), tolerantie: '0' }
      : zeker(t.meldingen).length === 0
        ? { soort: 'slaagt' as const }
        : { soort: 'faalt' as const, meldingen: zeker(t.meldingen).map((m) => ({ eis: zeker(eis[m]), knoop: zeker(o.data[t.data]).sleutel })) };
    await d.maakTestgeval({ naam: t.naam, onderwerp, testgegevens: zeker(data[t.data]), verwachting, toelichting: '' });
  }
  return d;
}

// ---------------------------------------------------------------------------------------
// The same design as the files of a local copy (momentopname): pakket and werkbestand.

const lijst = (xs: string[]) => xs.join(' , ');
const PREFIX = (namen: string[]) =>
  namen
    .map(
      (n) =>
        `@prefix ${n}: <${
          {
            ex: NS, xsd: 'http://www.w3.org/2001/XMLSchema#', rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
            rdfs: 'http://www.w3.org/2000/01/rdf-schema#', owl: 'http://www.w3.org/2002/07/owl#', skos: 'http://www.w3.org/2004/02/skos/core#',
            sh: 'http://www.w3.org/ns/shacl#', dct: 'http://purl.org/dc/terms/', dqv: 'http://www.w3.org/ns/dqv#', dcat: 'http://www.w3.org/ns/dcat#',
            odrl: 'http://www.w3.org/ns/odrl/2/', prov: 'http://www.w3.org/ns/prov#', foaf: 'http://xmlns.com/foaf/0.1/',
            stroom: 'https://w3id.org/datamodeller/stroomtype#', dm: 'https://w3id.org/datamodeller#',
            mf: 'http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#', sht: 'http://www.w3.org/ns/shacl-test#',
          }[n]
        }> .`,
    )
    .join('\n');
const tekstLit = (s: string) => JSON.stringify(s);
const waardeLit = (w: number | string) => (typeof w === 'number' ? String(w) : tekstLit(w));
const XSD = { geheelGetal: 'xsd:integer', tekst: 'xsd:string', decimaal: 'xsd:decimal' } as const;

export function schrijfOmvang(o: Ontwerp): { pakket: Bestanden; werkbestand: string } {
  const G = o.omvang.gegevensverzamelingen;
  const blokkadeOp = (v: string) => o.eisen.filter((e) => e.getoetst === v && e.oordeel === 'Blokkade').map((e) => `ex:${eisIri(e).slice(NS.length)}`);
  const vereist = (vars: string[]) => vars.flatMap((v) => [`ex:def-${v}`, ...blokkadeOp(v)]);

  const pakket = `${PREFIX(['ex', 'dct', 'dcat', 'odrl', 'prov', 'foaf', 'stroom'])}

ex:pakket-omvang-n4 a dct:Standard ; dct:title "Omvang N4"@nl ; dct:creator ex:Leverancier ;
    dct:hasPart <model.ttl> , <shapes.ttl> , <tests/manifest.ttl> .
ex:gdo-omvang-n4 a odrl:Agreement ; odrl:assignee ex:Afnemer ; odrl:assigner ex:Leverancier ;
    odrl:permission [ odrl:action odrl:use ; odrl:target ex:dp-omvang-n4 ] ; odrl:uid ex:gdo-omvang-n4 .
ex:dp-omvang-n4 a dcat:Dataset ; dct:title "Omvang N4"@nl ; dct:conformsTo ex:pakket-omvang-n4 ;
    dct:description "Synthetische specificatie voor de meting van N4."@nl ; dct:publisher ex:Leverancier ;
    prov:wasDerivedFrom ex:stroom-levering .
ex:stroom-levering a dcat:Dataset ; dct:title "Levering"@nl ;
    dct:conformsTo ${lijst(Array.from({ length: G }, (_, g) => `ex:Herkomst-G${g + 1}`))} ;
    dct:description "De levering van de leverancier."@nl ; dct:publisher ex:Leverancier ; dct:type stroom:Bericht .
ex:Afnemer a foaf:Agent ; foaf:name "Afnemer" .
ex:Leverancier a foaf:Agent ; foaf:name "Leverancier" .
`;

  const model = [
    PREFIX(['ex', 'xsd', 'rdf', 'rdfs', 'owl', 'skos', 'sh']),
    '<> a owl:Ontology ; rdfs:label "Gegevensmodel Omvang N4"@nl .',
    ...Array.from({ length: G }, (_, g) => `ex:G${g + 1} a rdfs:Class ; skos:prefLabel "G${g + 1}"@nl ; skos:definition "Gegevensverzameling ${g + 1} van de meting."@nl .`),
    ...o.attributen.map(
      (a) => `ex:${a.naam} a rdf:Property ; skos:prefLabel "${a.naam}"@nl ; skos:definition "Attribuut ${a.naam} van de meting."@nl .
ex:def-${a.naam} a sh:PropertyShape ; sh:path ex:${a.naam} ; sh:datatype ${XSD[a.datatype]} ; sh:maxCount 1 ;${a.verplicht ? ' sh:minCount 1 ;' : ''} sh:severity sh:Violation .`,
    ),
  ].join('\n\n');

  const eisTtl = (e: OntwerpEis) => {
    const kop = `ex:${eisIri(e).slice(NS.length)} a dqv:Metric , sh:PropertyShape ;
    sh:name ${tekstLit(e.naam)}@nl ; sh:path ex:${e.getoetst} ; dct:description ${tekstLit(`Doel van ${e.naam}.`)}@nl ;
    dqv:inDimension <${NORA}${e.dimensie}> ; sh:message ${tekstLit(`${e.naam} is niet gehaald.`)}@nl ;
    sh:severity ${e.oordeel === 'Blokkade' ? 'sh:Violation' : 'sh:Warning'}`;
    if (e.soort === 'Bereikcontrole') return `${kop} ; sh:minInclusive ${e.parameters.minInclusive} ; sh:maxInclusive ${e.parameters.maxInclusive} .`;
    if (e.soort === 'Lengtecontrole') return `${kop} ; sh:maxLength ${e.parameters.maxLength} .`;
    const filter = (e.parameters.voorwaarde ?? '').replace(/\b(g\d+_\w+)/g, '?$1');
    return `${kop} ;
    dct:requires ${lijst(vereist(e.andere))} ;
    sh:sparql [ sh:prefixes ex:prefixen ; sh:select """
            SELECT $this ?value WHERE {
                $this $PATH ?value .
                BIND (?value AS ?${e.getoetst})
${e.andere.map((v) => `                $this ex:${v} ?${v} .`).join('\n')}
                FILTER (!COALESCE(${filter}, false))
            }""" ] .`;
  };
  const regelTtl = (r: OntwerpRegel) => `ex:${regelIri(r).slice(NS.length)} a sh:SPARQLRule ;
    rdfs:label ${tekstLit(r.naam)}@nl ; rdfs:comment ${tekstLit(`Formule: ${r.invoer.join(' + ')}`)}@nl ;
    sh:condition ${lijst(vereist(r.invoer))} ;
    sh:construct """
        CONSTRUCT { $this ex:${r.berekend} ?${r.berekend} }
        WHERE {
            $this ex:${r.invoer[0]} ?${r.invoer[0]} ;
                  ex:${r.invoer[1]} ?${r.invoer[1]} .
            BIND (xsd:decimal(?${r.invoer[0]} + ?${r.invoer[1]}) AS ?${r.berekend})
        }""" ;
    sh:order 1 ; sh:prefixes ex:prefixen .`;
  const shapes = [
    PREFIX(['ex', 'xsd', 'rdfs', 'owl', 'sh', 'dct', 'dqv']),
    '<> a owl:Ontology ; rdfs:label "Controleshapes Omvang N4"@nl ; owl:imports <model.ttl> .',
    `ex:prefixen sh:declare [ sh:namespace "http://www.w3.org/2001/XMLSchema#"^^xsd:anyURI ; sh:prefix "xsd" ] ,
    [ sh:namespace "${NS}"^^xsd:anyURI ; sh:prefix "ex" ] .`,
    ...Array.from({ length: G }, (_, g) => {
      const defs = o.attributen.filter((a) => a.gv === g && a.datatype !== 'decimaal').map((a) => `ex:def-${a.naam}`);
      const eisen = o.eisen.filter((e) => e.gv === g).map((e) => `ex:${eisIri(e).slice(NS.length)}`);
      return `ex:Herkomst-G${g + 1} a sh:NodeShape ; rdfs:label "G${g + 1} in de stroom Levering"@nl ; sh:targetClass ex:G${g + 1} ;
    sh:property ${lijst([...defs, ...eisen])} .`;
    }),
    ...o.eisen.map(eisTtl),
    ...Array.from({ length: G }, (_, g) => {
      const r = o.regels.filter((x) => x.gv === g).map((x) => `ex:${regelIri(x).slice(NS.length)}`);
      return r.length ? `ex:Verwerking-G${g + 1} a sh:NodeShape ; rdfs:label "Verwerking van een g${g + 1}"@nl ; sh:targetClass ex:G${g + 1} ; sh:rule ${lijst(r)} .` : '';
    }),
    ...o.regels.map(regelTtl),
  ].join('\n\n');

  const bestanden: Bestanden = { 'pakket.ttl': pakket, 'model.ttl': model, 'shapes.ttl': shapes };
  for (const t of o.data)
    bestanden[`tests/data/${slug(t.naam)}.ttl`] = `${PREFIX(['ex'])}\n\nex:${t.sleutel} a ex:G${t.gv + 1} ;\n${[...t.waarden]
      .map(([k, v]) => `    ex:${k} ${waardeLit(v)}`)
      .join(' ;\n')} .\n`;

  const resultaat = (e: OntwerpEis, knoop: string, w: number | string) =>
    `[ a sh:ValidationResult ; sh:focusNode ex:${knoop} ; sh:resultPath ex:${e.getoetst} ;
            sh:resultSeverity ${e.oordeel === 'Blokkade' ? 'sh:Violation' : 'sh:Warning'} ;
            sh:sourceConstraintComponent sh:${{ Bereikcontrole: w as number < 0 ? 'MinInclusive' : 'MaxInclusive', Lengtecontrole: 'MaxLength', Consistentiecontrole: 'SPARQL' }[e.soort]}ConstraintComponent ;
            sh:sourceShape ex:${eisIri(e).slice(NS.length)} ; sh:value ${waardeLit(w)} ]`;
  const entries = o.testgevallen.map((t) => {
    const d = zeker(o.data[t.data]);
    const bestand = `data/${slug(d.naam)}.ttl`;
    if (t.regel) {
      const r = zeker(o.regels[t.onderwerp]);
      const s = slug(t.naam);
      bestanden[`tests/verwacht/${s}.ttl`] = `${PREFIX(['ex', 'rdfs', 'owl', 'sh'])}

<> a owl:Ontology ; rdfs:label ${tekstLit(`Verwachte uitkomst ${r.naam.charAt(0).toLowerCase()}${r.naam.slice(1)}`)}@nl ; owl:imports <../../shapes.ttl> .
ex:verwacht-${s} a sh:NodeShape ; sh:targetNode ex:${d.sleutel} ;
    sh:property [ sh:path ex:${r.berekend} ; sh:minCount 1 ; sh:minInclusive ${2 * GOED_GETAL} ; sh:maxInclusive ${2 * GOED_GETAL} ] .
`;
      return `<#${s}> a sht:Validate ; rdfs:label ${tekstLit(t.naam)}@nl ; dct:subject ex:${regelIri(r).slice(NS.length)} ;
    mf:action [ sht:dataGraph <${bestand}> ; sht:shapesGraph <verwacht/${s}.ttl> ] ;
    mf:result [ a sh:ValidationReport ; sh:conforms true ] ; mf:status sht:approved .`;
    }
    const e = zeker(o.eisen[t.onderwerp]);
    const m = t.meldingen ?? [];
    const rapport = m.length
      ? `[ a sh:ValidationReport ; sh:conforms false ;\n        sh:result ${m.map((n) => resultaat(zeker(o.eisen[n]), d.sleutel, zeker(d.waarden.get(zeker(o.eisen[n]).getoetst)))).join(' ,\n            ')} ]`
      : '[ a sh:ValidationReport ; sh:conforms true ]';
    return `<#${slug(t.naam)}> a sht:Validate ; rdfs:label ${tekstLit(t.naam)}@nl ; dct:subject ex:${eisIri(e).slice(NS.length)} ;
    mf:action [ sht:dataGraph <${bestand}> ; sht:shapesGraph <../shapes.ttl> ] ;
    mf:result ${rapport} ; mf:status sht:approved .`;
  });
  bestanden['tests/manifest.ttl'] = [
    PREFIX(['ex', 'rdfs', 'sh', 'dct', 'mf', 'sht']),
    `<> a mf:Manifest ; mf:entries ( ${o.testgevallen.map((t) => `<#${slug(t.naam)}>`).join(' ')} ) .`,
    ...entries,
  ].join('\n\n');

  const werkbestand = [
    PREFIX(['dm', 'ex', 'dct']),
    ...o.regels.map((r) => `ex:${regelIri(r).slice(NS.length)} dm:formule ${tekstLit(r.invoer.join(' + '))} .`),
    ...o.eisen.map(
      (e) => `ex:${eisIri(e).slice(NS.length)} dct:type <${SOORT}${e.soort}>${e.parameters.voorwaarde ? ` ; dm:voorwaarde ${tekstLit(e.parameters.voorwaarde)}` : ''} .`,
    ),
    ...o.attributen.filter((a) => a.datatype === 'decimaal').map((a) => `ex:${a.naam} dm:gegevensverzameling ex:G${a.gv + 1} .`),
  ].join('\n\n');
  return { pakket: bestanden, werkbestand };
}
