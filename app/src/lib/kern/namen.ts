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

/** Local names of the numeric XSD datatypes (also NUMERIEK in tools/conformiteit.py). */
export const NUMERIEK = /^(integer|decimal|double|float|int|long|short|byte|nonNegativeInteger|positiveInteger|nonPositiveInteger|negativeInteger|unsigned\w+)$/;

/** All numeric XSD datatype IRIs that NUMERIEK accepts (unsigned* spelled out). */
export const NUMERIEKE_TYPEN: readonly string[] = [
  'integer', 'decimal', 'double', 'float', 'int', 'long', 'short', 'byte',
  'nonNegativeInteger', 'positiveInteger', 'nonPositiveInteger', 'negativeInteger',
  'unsignedLong', 'unsignedInt', 'unsignedShort', 'unsignedByte',
].map((l) => NS.xsd + l);

/** Whether a term is a literal with a numeric XSD datatype. */
export function isNumeriek(t: { termType: string; datatype?: { value: string } } | undefined): boolean {
  if (t?.termType !== 'Literal' || !t.datatype?.value.startsWith(NS.xsd)) return false;
  return NUMERIEK.test(t.datatype.value.slice(NS.xsd.length));
}

const GETAL = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;

/**
 * The exact decimal value of a numeric lexical form as a key: "0.50", "5E-1" and
 * "5.0e-1" all give "5e-1". No conversion to a JS number, so no loss above 2^53
 * or with long decimals. Same as getalsleutel in tools/conformiteit.py.
 */
export function getalSleutel(lexicaal: string): string | null {
  const tekst = lexicaal.trim();
  if (tekst === 'INF' || tekst === '+INF' || tekst === '-INF' || tekst === 'NaN') return tekst.replace(/^\+/, '');
  const m = GETAL.exec(tekst);
  if (!m || !(m[2] || m[3])) return null;
  const breuk = m[3] ?? '';
  const cijfers = ((m[2] ?? '') + breuk).replace(/^0+/, '');
  if (!cijfers) return '0';
  const zonderNullen = cijfers.replace(/0+$/, '');
  const exponent = Number(m[4] ?? '0') - breuk.length + (cijfers.length - zonderNullen.length);
  return `${m[1] === '-' ? '-' : ''}${zonderNullen}e${exponent}`;
}
