// Read-back sentences of a package (PSA 7, 8.5; DM-013): gathers the plain data the
// templates in app/configuratie/zinnen.ttl agree on, from a read package, and fills them.
// The DM-023 change side can call the same functions after storing a form, and the
// test runner (DM-008) uses `zinBijResultaat` for messages on test data.
import type * as RDF from '@rdfjs/types';
import type { Store } from 'n3';
import { ontleedFormule, ontleedVoorwaarde, type Knoop } from '../kern/formule';
import { knoopNummer } from './knoopnaam';
import type { Specificatie } from './specificatie';
import { NS, t } from './termen';
import type { AfspraakInvoer, Oordeel, StroomInvoer, TestgevalInvoer } from './typen';
import {
  eenheidSymbool,
  heeftSjabloon,
  hoofdletter,
  inZin,
  leesFormule,
  leesVoorwaarde,
  lijstTekst,
  ofTekst,
  oordeelTekst,
  type Variabelen,
  vul,
} from './zinnen';

const lokaleNaam = (iri: string): string => iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);

const OORDELEN: Record<string, Oordeel> = {
  [NS.sh + 'Violation']: 'Blokkade',
  [NS.sh + 'Warning']: 'Waarschuwing',
  [NS.sh + 'Info']: 'Informatie',
};

const oordeelVan = (spec: Specificatie, iri: string): Oordeel =>
  OORDELEN[spec.object(iri, t('sh', 'severity'))?.value ?? ''] ?? 'Blokkade';

/** Name of an attribute or data collection inside a sentence. */
const naamInZin = (spec: Specificatie, iri: string | null | undefined): string => (iri ? inZin(spec.naam(iri)) : '');

const gegevensverzamelingVan = (spec: Specificatie, attribuut: string | null): string =>
  naamInZin(spec, attribuut ? spec.attributen.get(attribuut)?.gegevensverzameling : null);

const eenheidVanAttribuut = (spec: Specificatie, attribuut: string | null): string =>
  attribuut ? eenheidSymbool(spec.object(attribuut, t('qudt', 'unit'))?.value) : '';

/** Variable name -> name and unit, for reading formulas back. */
export function variabelenVoorZin(spec: Specificatie): Variabelen {
  const uit: Record<string, { naam: string; eenheid: string }> = {};
  for (const a of spec.attributen.keys()) uit[lokaleNaam(a)] = { naam: naamInZin(spec, a), eenheid: eenheidVanAttribuut(spec, a) };
  return uit;
}

/**
 * Attributes behind `dct:requires` or `sh:condition`: a definition stands for its
 * attribute, a requirement for its tested attribute (a Blokkade on that attribute),
 * as in the example of PSA 8.5.
 */
function voorliggendeAttributen(spec: Specificatie, iris: string[]): string[] {
  const uit: string[] = [];
  for (const iri of iris) {
    const a = spec.eisen.get(iri)?.pad ?? spec.object(iri, t('sh', 'path'))?.value ?? null;
    const naam = a ? naamInZin(spec, a) : spec.naam(iri);
    if (!uit.includes(naam)) uit.push(naam);
  }
  return uit;
}

function lijst(spec: Specificatie, kop: RDF.Term | null): RDF.Term[] {
  const uit: RDF.Term[] = [];
  let n = kop;
  while (n && n.value !== NS.rdf + 'nil') {
    const x = spec.object(n, t('rdf', 'first'));
    if (x) uit.push(x);
    n = spec.object(n, t('rdf', 'rest'));
  }
  return uit;
}

/** A value as the user reads it: decimal comma, the name of a concept. */
function waardeTekst(spec: Specificatie, term: RDF.Term, eenheid = ''): string {
  if (term.termType !== 'Literal') return spec.naam(term.value);
  const getal = /(decimal|double|float|integer|int|long|short)$/.test(term.datatype.value);
  const tekst = getal ? term.value.replace('.', ',') : term.value;
  return getal && eenheid ? `${tekst} ${eenheid}` : tekst;
}

// --- requirements ----------------------------------------------------------------------------

const MET_EENHEID = new Set(['minInclusive', 'maxInclusive', 'minExclusive', 'maxExclusive', 'hasValue']);

function afwijking(spec: Specificatie, id: string): { afwijking: string; meldingBij: string } {
  const info = spec.eisen.get(id);
  const pad = info?.pad ?? null;
  const attribuut = naamInZin(spec, pad);
  const soort = info?.soort ? lokaleNaam(info.soort.id) : null;
  const onbekend = { afwijking: vul('afwijking-onbekend', { attribuut }), meldingBij: '' };
  if (!info?.soort) return onbekend;

  if (soort === 'Consistentiecontrole') {
    const tekst = spec.object(id, t('dm', 'voorwaarde'), spec.werkbestand)?.value;
    const o = tekst === undefined ? null : ontleedVoorwaarde(tekst);
    if (!o?.ok) return { afwijking: vul('afwijking-Consistentiecontrole', { alleenSparql: true, voorwaardeNiet: '', attribuut }), meldingBij: '' };
    const voorwaardeNiet = leesVoorwaarde(o.boom, variabelenVoorZin(spec), true);
    const meldingBij = pad && !o.variabelen.includes(lokaleNaam(pad)) ? attribuut : '';
    return { afwijking: vul('afwijking-Consistentiecontrole', { alleenSparql: false, voorwaardeNiet, attribuut }), meldingBij };
  }
  if (soort === 'Referentiecontrole') {
    const opgevraagd = naamInZin(spec, spec.gebruikteAttributen(id)[0]);
    return { afwijking: vul('afwijking-Referentiecontrole', { attribuut, opgevraagd }), meldingBij: '' };
  }
  if (soort === 'Formaatcontrole') {
    const patroon = spec.object(id, t('sh', 'pattern'))?.value ?? '';
    const opties = spec.object(id, t('sh', 'flags'))?.value ?? '';
    return { afwijking: vul('afwijking-Formaatcontrole', { attribuut, patroon, opties }), meldingBij: '' };
  }

  const eenheid = eenheidVanAttribuut(spec, pad);
  const grenzen: string[] = [];
  for (const p of info.soort.parameters) {
    const sleutel = lokaleNaam(p.pad);
    if (!heeftSjabloon(`parameter-${sleutel}`)) continue;
    const v = spec.spec.getObjects(id, p.pad, null)[0];
    if (!v) continue;
    const waarde =
      sleutel === 'in'
        ? lijstTekst(lijst(spec, v).map((x) => waardeTekst(spec, x)))
        : waardeTekst(spec, v, MET_EENHEID.has(sleutel) ? eenheid : '');
    grenzen.push(vul(`parameter-${sleutel}`, { waarde }));
  }
  if (grenzen.length === 0) return onbekend;
  return { afwijking: vul('afwijking-grenzen', { attribuut, grenzen: ofTekst(grenzen) }), meldingBij: '' };
}

/** The read-back sentence of a requirement (PSA 8.5, step 5). */
export function zinEis(spec: Specificatie, id: string): string {
  const info = spec.eisen.get(id);
  const voorliggend = voorliggendeAttributen(
    spec,
    spec.spec.getObjects(id, t('dct', 'requires'), null).map((x) => x.value),
  );
  const { afwijking: a, meldingBij } = afwijking(spec, id);
  const extern = info?.stroom != null && info.stroom.kanaal !== 'Bericht';
  return hoofdletter(
    vul('eis', {
      gegevensverzameling: gegevensverzamelingVan(spec, info?.pad ?? null),
      afwijking: a,
      oordeel: oordeelTekst(oordeelVan(spec, id)),
      melding: spec.tekst(id, t('sh', 'message')),
      meldingBij,
      voorliggend: voorliggend.length > 0 ? lijstTekst(voorliggend) : '',
      meervoud: voorliggend.length > 1,
      extern,
      stroom: info?.stroom ? spec.naam(info.stroom.iri) : '',
    }),
  );
}

// --- attributes ----------------------------------------------------------------------------------

function datatypeTekst(spec: Specificatie, id: string): string {
  const invoer = spec.attribuutInvoer(id);
  return vul(`datatype-${invoer.datatype}`, {
    eenheid: eenheidSymbool(invoer.eenheid),
    eenTeken: invoer.eenTeken === true,
    waardelijst: invoer.waardelijst ? spec.naam(invoer.waardelijst) : '',
    verwijstNaar: naamInZin(spec, invoer.verwijstNaar),
  });
}

/** The read-back sentence of an attribute definition (PSA 4.1). */
export function zinAttribuut(spec: Specificatie, id: string): string {
  const invoer = spec.attribuutInvoer(id);
  const regel = spec.regels.find((r) => spec.analyse.berekent.get(r)?.includes(id));
  return hoofdletter(
    vul('attribuut', {
      naam: invoer.naam || lokaleNaam(id),
      datatype: datatypeTekst(spec, id),
      gegevensverzameling: gegevensverzamelingVan(spec, id),
      verplicht: invoer.verplicht,
      meerdere: invoer.meerdereWaarden,
      oordeel: oordeelTekst(invoer.oordeelBijFout),
      regel: regel ? spec.naam(regel) : '',
    }),
  );
}

// --- derivation rules and formulas ---------------------------------------------------------------

/** The read-back sentence of a derivation rule (PSA 4.4). */
export function zinAfleidingsregel(spec: Specificatie, id: string): string {
  const berekend = spec.analyse.berekent.get(id)?.[0] ?? null;
  const tekst = spec.object(id, t('dm', 'formule'), spec.werkbestand)?.value;
  const o = tekst === undefined ? null : ontleedFormule(tekst);
  const voorwaarden = voorliggendeAttributen(
    spec,
    spec.spec.getObjects(id, t('sh', 'condition'), null).map((x) => x.value),
  );
  return hoofdletter(
    vul('afleidingsregel', {
      berekend: berekend ? spec.naam(berekend) : spec.naam(id),
      gegevensverzameling: gegevensverzamelingVan(spec, berekend),
      formule: o?.ok ? leesFormule(o.boom, variabelenVoorZin(spec)) : '',
      voorwaarden: voorwaarden.length > 0 ? lijstTekst(voorwaarden) : '',
      meervoud: voorwaarden.length > 1,
    }),
  );
}

/** `FormuleAnalyse.zin` of a parsed formula or condition (API 3.6). */
export function zinFormule(boom: Knoop, soort: 'formule' | 'voorwaarde', v: Variabelen): string {
  return soort === 'formule'
    ? vul('formule', { formule: leesFormule(boom, v) })
    : vul('voorwaarde', { voorwaarde: leesVoorwaarde(boom, v) });
}

// --- agreement, streams, data collections and test cases (DM-055) ------------------------------

const naamOfLeeg = (spec: Specificatie, iri: string | null | undefined): string => (iri ? spec.naam(iri) : '');

/** The read-back sentence of the agreement (PSA 8.4). */
export function zinAfspraak(spec: Specificatie, invoer: AfspraakInvoer, output: string[]): string {
  return hoofdletter(
    vul('afspraak', {
      titel: invoer.titel,
      leverancier: naamOfLeeg(spec, invoer.leverancier),
      afnemer: naamOfLeeg(spec, invoer.afnemer),
      output: output.length > 0 ? lijstTekst(spec.vasteVolgorde(output).map((a) => naamInZin(spec, a))) : '',
    }),
  );
}

/** The read-back sentence of a stream (PSA 4.2, 8.4). */
export function zinStroom(spec: Specificatie, invoer: StroomInvoer): string {
  const attributen = spec.vasteVolgorde(invoer.attributen.filter((a) => spec.attributen.has(a)));
  return hoofdletter(
    vul('stroom', {
      naam: invoer.naam,
      type: vul(`stroomtype-${invoer.type}`),
      uitgever: naamOfLeeg(spec, invoer.uitgever),
      attributen: attributen.length > 0 ? lijstTekst(attributen.map((a) => naamInZin(spec, a))) : '',
      meervoud: attributen.length > 1,
      extern: invoer.type !== 'Bericht',
    }),
  );
}

/** The read-back sentence of a data collection (PSA 4.1). */
export function zinGegevensverzameling(spec: Specificatie, naam: string, attributen: string[]): string {
  return hoofdletter(
    vul('gegevensverzameling', {
      naam: inZin(naam),
      attributen: attributen.length > 0 ? lijstTekst(spec.vasteVolgorde(attributen).map((a) => naamInZin(spec, a))) : '',
      meervoud: attributen.length > 1,
    }),
  );
}

function onderwerpTekst(spec: Specificatie, id: string): string {
  if (spec.eisen.has(id)) return vul('onderwerp-eis', { naam: spec.naam(id) });
  if (spec.regels.includes(id)) return vul('onderwerp-afleidingsregel', { naam: spec.naam(id) });
  return vul('onderwerp-onbekend');
}

/** A number as the user reads it, with the unit of the computed attribute. */
const getalMetEenheid = (tekst: string, eenheid: string): string => (eenheid ? `${tekst} ${eenheid}` : tekst);

/** The read-back sentence of a test case (PSA 4.6, 8.6), also for a form that is not saved yet. */
export function zinTestgeval(spec: Specificatie, invoer: Pick<TestgevalInvoer, 'onderwerp' | 'testgegevens' | 'verwachting'>): string {
  const onderwerp = onderwerpTekst(spec, invoer.onderwerp);
  const v = invoer.verwachting;
  let verwachting: string;
  switch (v.soort) {
    case 'slaagt':
      verwachting = vul('verwachting-slaagt', { onderwerp });
      break;
    case 'faalt': {
      const knopen = [...new Set(v.meldingen.map((m) => m.knoop).filter((k) => k))].map((k) => spec.knoopNaam(k));
      verwachting = vul('verwachting-faalt', { onderwerp, knopen: knopen.length > 0 ? lijstTekst(knopen) : '' });
      break;
    }
    case 'nietVastgesteld': {
      const gefaald = [...new Set(v.gefaald.map((m) => m.eis))].map((e) => onderwerpTekst(spec, e));
      verwachting = vul('verwachting-nietVastgesteld', { onderwerp, gefaald: lijstTekst(gefaald), meervoud: gefaald.length > 1 });
      break;
    }
    case 'uitkomst': {
      const berekend = spec.analyse.berekent.get(invoer.onderwerp)?.[0] ?? null;
      const eenheid = eenheidVanAttribuut(spec, berekend);
      const geenMarge = !v.tolerantie || Number(v.tolerantie.replace(',', '.')) === 0;
      verwachting = vul('verwachting-uitkomst', {
        onderwerp,
        knoop: v.knoop ? spec.knoopNaam(v.knoop) : '',
        waarde: getalMetEenheid(v.waarde, eenheid),
        tolerantie: geenMarge ? '' : getalMetEenheid(v.tolerantie, eenheid),
      });
      break;
    }
  }
  return hoofdletter(vul('testgeval', { testgegevens: invoer.testgegevens ? spec.naam(invoer.testgegevens) : '', verwachting }));
}

// --- messages on data (validation results) -------------------------------------------------------

/** One validation result, as SHACL reports it (PSA 4.6). */
export interface Resultaat {
  focusNode: string;
  /** The attribute (`sh:resultPath`). */
  pad: string | null;
  waarde: RDF.Term | null;
  /** The requirement or definition (`sh:sourceShape`). */
  bron: string | null;
  component: string | null;
  oordeel: Oordeel;
  /** True if a condition could not be computed, such as division by zero (DM-029). */
  nietTeBerekenen?: boolean;
}

/** The sentence of a message on data: "Blokkade bij diertransport 1 (aantal dieren is 600): ...". */
export function zinBijResultaat(spec: Specificatie, r: Resultaat): string {
  const attribuutNaam = r.pad ? spec.naam(r.pad) : '';
  let tekst: string;
  if (r.bron && spec.eisen.has(r.bron)) {
    tekst = spec.tekst(r.bron, t('sh', 'message')) || vul('eis-zonder-melding', { Attribuut: hoofdletter(attribuutNaam), eis: spec.naam(r.bron) });
  } else {
    const component = r.component ? lokaleNaam(r.component) : '';
    const sjabloon = heeftSjabloon(`definitie-${component}`) ? `definitie-${component}` : 'definitie-anders';
    const opAttribuut = r.pad && spec.attributen.has(r.pad);
    tekst = vul(sjabloon, {
      Attribuut: hoofdletter(attribuutNaam),
      datatype: opAttribuut && r.pad ? datatypeTekst(spec, r.pad) : '',
      verwijstNaar: opAttribuut && r.pad ? naamInZin(spec, spec.attribuutInvoer(r.pad).verwijstNaar) : '',
      eis: '',
    });
  }
  const gegevensverzameling = gegevensverzamelingVan(spec, r.pad);
  return vul('resultaat', {
    oordeel: r.oordeel,
    gegevensverzameling,
    // "diertransport 2" rather than "diertransport t2" (DM-084).
    knoop: gegevensverzameling ? knoopNummer(lokaleNaam(r.focusNode)) : lokaleNaam(r.focusNode),
    attribuut: inZin(attribuutNaam),
    waarde: r.waarde ? waardeTekst(spec, r.waarde, eenheidVanAttribuut(spec, r.pad)) : '',
    tekst,
    nietTeBerekenen: r.nietTeBerekenen === true,
  });
}

/** The results of a SHACL validation report, read for `zinBijResultaat`. */
export function resultatenUitRapport(rapport: Store): Resultaat[] {
  const o = (s: RDF.Term, p: string) => rapport.getObjects(s, t('sh', p), null)[0] ?? null;
  return rapport
    .getObjects(null, t('sh', 'result'), null)
    .map((r) => ({
      focusNode: o(r, 'focusNode')?.value ?? '',
      pad: o(r, 'resultPath')?.value ?? null,
      waarde: o(r, 'value'),
      bron: o(r, 'sourceShape')?.value ?? null,
      component: o(r, 'sourceConstraintComponent')?.value ?? null,
      oordeel: OORDELEN[o(r, 'resultSeverity')?.value ?? ''] ?? 'Blokkade',
    }));
}
