// The Mustache templates for sh:select and sh:construct (app/configuratie/sjablonen.ttl,
// ADR 0004). Same subset and the same rendering as `render` in tools/configuratie.py:
// variables without escaping, sections over lists and yes/no values, inverted sections,
// and standalone section tags that disappear with their whole line.
import { Parser, Store } from 'n3';
import sjablonenTekst from '../../../configuratie/sjablonen.ttl?raw';
import { t } from './termen';

export type Waarde = string | boolean | Context[];
export interface Context {
  [naam: string]: Waarde;
}

const SJABLOON = 'https://w3id.org/datamodeller/sjabloon#';

let gelezen: Store | null = null;

/** The text (rdf:value) of a template in sjablonen.ttl, such as "consistentiecontrole". */
export function sjabloon(naam: string): string {
  gelezen ??= new Store(new Parser().parse(sjablonenTekst));
  const tekst = gelezen.getObjects(SJABLOON + naam, t('rdf', 'value'), null)[0]?.value;
  if (tekst === undefined) throw new Error(`Onbekend sjabloon: ${naam}`);
  return tekst;
}

/** The template a kind of check names with dm:sjabloon, by its local name. */
export const sjabloonNaam = (iri: string): string => (iri.startsWith(SJABLOON) ? iri.slice(SJABLOON.length) : iri);

const STANDALONE = /^[ \t]*(\{\{[#^/][^}]+\}\})[ \t]*\n/gm;
const TAG = /\{\{([#^/]?)\s*([\w.]+)\s*\}\}/g;

function zoek(stapel: Context[], naam: string): Waarde {
  for (let i = stapel.length - 1; i >= 0; i--) {
    const c = stapel[i];
    if (c && Object.prototype.hasOwnProperty.call(c, naam)) return c[naam] as Waarde;
  }
  throw new Error(`Onbekende sjabloonwaarde: ${naam}`);
}

function voerUit(tekst: string, stapel: Context[]): string {
  const uit: string[] = [];
  let pos = 0;
  const tag = new RegExp(TAG.source, 'g');
  for (;;) {
    tag.lastIndex = pos;
    const m = tag.exec(tekst);
    if (!m) break;
    uit.push(tekst.slice(pos, m.index));
    const soort = m[1] ?? '';
    const naam = m[2] ?? '';
    if (soort === '') {
      uit.push(String(zoek(stapel, naam)));
      pos = tag.lastIndex;
      continue;
    }
    if (soort === '/') throw new Error(`Losse sluittag: ${naam}`);
    let diepte = 1;
    let scan = tag.lastIndex;
    let binnen: RegExpExecArray | null = null;
    while (diepte > 0) {
      tag.lastIndex = scan;
      binnen = tag.exec(tekst);
      if (!binnen) throw new Error(`Sectie niet gesloten: ${naam}`);
      if (binnen[2] === naam && (binnen[1] === '#' || binnen[1] === '^')) diepte++;
      else if (binnen[2] === naam && binnen[1] === '/') diepte--;
      scan = tag.lastIndex;
    }
    const lijf = tekst.slice(m.index + m[0].length, binnen?.index ?? m.index);
    const waarde = zoek(stapel, naam);
    const items: Context[] = Array.isArray(waarde) ? waarde : waarde ? [{}] : [];
    if (soort === '#') for (const item of items) uit.push(voerUit(lijf, [...stapel, item]));
    else if (items.length === 0) uit.push(voerUit(lijf, stapel));
    pos = scan;
  }
  uit.push(tekst.slice(pos));
  return uit.join('');
}

/** Fill in a template with plain values (no RDF), as the generator does (DM-006). */
export function vulIn(tekst: string, context: Context): string {
  return voerUit(tekst.replace(STANDALONE, '$1'), [context]);
}

/** A list for a template section, with `eerste` and `laatste` per element. */
export function lijst(items: Context[]): Context[] {
  return items.map((x, i) => ({ ...x, eerste: i === 0, laatste: i === items.length - 1 }));
}
