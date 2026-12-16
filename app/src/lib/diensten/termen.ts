// Namespaces the services read in a package, its working file and the app configuration.
import { DataFactory } from 'n3';

const { namedNode } = DataFactory;

export const NS = {
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  owl: 'http://www.w3.org/2002/07/owl#',
  sh: 'http://www.w3.org/ns/shacl#',
  dct: 'http://purl.org/dc/terms/',
  dcat: 'http://www.w3.org/ns/dcat#',
  odrl: 'http://www.w3.org/ns/odrl/2/',
  prov: 'http://www.w3.org/ns/prov#',
  skos: 'http://www.w3.org/2004/02/skos/core#',
  dqv: 'http://www.w3.org/ns/dqv#',
  qudt: 'http://qudt.org/schema/qudt/',
  foaf: 'http://xmlns.com/foaf/0.1/',
  mf: 'http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#',
  sht: 'http://www.w3.org/ns/shacl-test#',
  iop: 'https://w3id.org/iadopt/ont/',
  dm: 'https://w3id.org/datamodeller#',
  stroom: 'https://w3id.org/datamodeller/stroomtype#',
  soort: 'https://w3id.org/datamodeller/soort-controle#',
} as const;

type Voorvoegsel = keyof typeof NS;

/** `t('dct', 'title')` is the named node dct:title. */
export const t = (ns: Voorvoegsel, lokaal: string) => namedNode(NS[ns] + lokaal);
