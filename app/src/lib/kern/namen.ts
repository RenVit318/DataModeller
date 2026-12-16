// Namespaces and term helpers used throughout the core.
import { DataFactory } from 'n3';

const { namedNode } = DataFactory;

export const NS = {
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  owl: 'http://www.w3.org/2002/07/owl#',
  sh: 'http://www.w3.org/ns/shacl#',
  mf: 'http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#',
  sht: 'http://www.w3.org/ns/shacl-test#',
  math: 'http://www.w3.org/2005/xpath-functions/math#',
} as const;

export const rdf = (l: string) => namedNode(NS.rdf + l);
export const sh = (l: string) => namedNode(NS.sh + l);
export const owl = (l: string) => namedNode(NS.owl + l);
export const mf = (l: string) => namedNode(NS.mf + l);
export const sht = (l: string) => namedNode(NS.sht + l);
