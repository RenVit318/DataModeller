// Prepared requirements per NORA quality attribute (DM-065, ADR 0015): read from
// app/configuratie/voorbereide-eisen.ttl. Like a kind of check, a prepared requirement is a
// help for filling in the form; it never goes into the package itself (PSA 4.5).
import type * as RDF from '@rdfjs/types';
import { DataFactory, Parser, Store } from 'n3';
import voorbereidTekst from '../../../configuratie/voorbereide-eisen.ttl?raw';
import { NS, t } from './termen';
import type { Niveau, Oordeel, VoorbereideEis } from './typen';

const OORDELEN: Record<string, Oordeel> = {
  [NS.sh + 'Violation']: 'Blokkade',
  [NS.sh + 'Warning']: 'Waarschuwing',
  [NS.sh + 'Info']: 'Informatie',
};
const NIVEAUS: Record<string, Niveau> = {
  'https://w3id.org/datamodeller/niveau#Attribuut': 'attribuut',
  'https://w3id.org/datamodeller/niveau#Levering': 'levering',
  'https://w3id.org/datamodeller/niveau#Stroom': 'stroom',
  'https://w3id.org/datamodeller/niveau#Afspraak': 'afspraak',
};
const DEFINITIE = NS.soort + 'Definitie';

const nl = (store: Store, s: RDF.Term, p: RDF.NamedNode): string => {
  const lits = store.getObjects(s, p, null).filter((o) => o.termType === 'Literal') as RDF.Literal[];
  return (lits.find((l) => l.language === 'nl') ?? lits[0])?.value ?? '';
};
const lokaal = (x: string): string => x.slice(Math.max(x.lastIndexOf('#'), x.lastIndexOf('/')) + 1);

/** Read prepared requirements from a Turtle text, ordered by code; exported for tests. */
export function leesVoorbereideEisen(tekst: string): VoorbereideEis[] {
  const store = new Store(new Parser().parse(tekst));
  const schema = DataFactory.namedNode('https://w3id.org/datamodeller/voorbereide-eis#');
  return store
    .getSubjects(t('skos', 'inScheme'), schema, null)
    .map((s): VoorbereideEis => {
      const een = (p: RDF.NamedNode) => store.getObjects(s, p, null)[0]?.value ?? null;
      const soort = een(t('dm', 'soortControle'));
      const parameters: Record<string, string> = {};
      for (const p of store.getObjects(s, t('sh', 'parameter'), null)) {
        const pad = store.getObjects(p, t('sh', 'path'), null)[0]?.value;
        const waarde = store.getObjects(p, t('sh', 'defaultValue'), null)[0]?.value;
        if (pad && waarde !== undefined) parameters[lokaal(pad)] = waarde;
      }
      const niveau = NIVEAUS[een(t('dm', 'niveau')) ?? ''];
      if (!niveau) throw new Error(`Voorbereide eis ${s.value} heeft geen bekend niveau.`);
      const kwaliteitsattribuut = een(t('dqv', 'inDimension'));
      if (!kwaliteitsattribuut) throw new Error(`Voorbereide eis ${s.value} heeft geen kwaliteitsattribuut.`);
      return {
        id: s.value,
        code: een(t('skos', 'notation')) ?? lokaal(s.value),
        kwaliteitsattribuut,
        zin: nl(store, s, t('skos', 'prefLabel')),
        naam: nl(store, s, t('skos', 'altLabel')),
        doel: nl(store, s, t('skos', 'definition')),
        melding: nl(store, s, t('sh', 'message')),
        oordeel: OORDELEN[een(t('sh', 'severity')) ?? ''] ?? null,
        niveau,
        soort,
        uitvoering: !soort ? 'nog-niet' : soort === DEFINITIE ? 'attribuut' : 'eis',
        parameters,
        voorbeeld: nl(store, s, t('skos', 'example')),
        ontbreekt: nl(store, s, t('skos', 'scopeNote')),
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code, 'nl', { numeric: true }));
}

let cache: VoorbereideEis[] | null = null;

/** The prepared requirements of the app configuration, read once; copies, so callers may change them. */
export function voorbereideEisen(): VoorbereideEis[] {
  cache ??= leesVoorbereideEisen(voorbereidTekst);
  return cache.map((e) => ({ ...e, parameters: { ...e.parameters } }));
}
