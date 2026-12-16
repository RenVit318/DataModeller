// The Mustache subset of ADR 0004 (app/configuratie/sjablonen.ttl, zinnen.ttl):
// variables without escaping, sections and inverted sections. Same behaviour as
// render() in tools/configuratie.py, so both read the configuration alike.
//
// A section over a list repeats per element; over any other truthy value (true,
// a non-empty text, an object) it renders once. An unknown name is an error, so a
// typing error in a template does not silently drop text.

export type Sjabloonwaarde = string | number | boolean | Sjabloongegevens | Sjabloonwaarde[] | null;
export interface Sjabloongegevens {
  [naam: string]: Sjabloonwaarde;
}

const STANDALONE = /^[ \t]*(\{\{[#^/][^}]+\}\})[ \t]*\n/gm;
const TAG = /\{\{([#^/]?)\s*([\w.]+)\s*\}\}/g;

function zoek(stapel: Sjabloonwaarde[], naam: string): Sjabloonwaarde {
  for (let i = stapel.length - 1; i >= 0; i--) {
    const c = stapel[i];
    if (c !== null && typeof c === 'object' && !Array.isArray(c) && naam in c) return c[naam] ?? null;
  }
  throw new Error(`onbekende sjabloonwaarde: ${naam}`);
}

function waar(v: Sjabloonwaarde): boolean {
  if (Array.isArray(v)) return v.length > 0;
  return v !== null && v !== false && v !== '' && v !== 0;
}

function voer(tekst: string, stapel: Sjabloonwaarde[]): string {
  let uit = '';
  let pos = 0;
  const tag = new RegExp(TAG.source, 'g');
  for (;;) {
    tag.lastIndex = pos;
    const m = tag.exec(tekst);
    if (!m) break;
    uit += tekst.slice(pos, m.index);
    const [, soort, naam] = m as unknown as [string, string, string];
    if (soort === '') {
      const v = zoek(stapel, naam);
      uit += v === null ? '' : String(v);
      pos = tag.lastIndex;
      continue;
    }
    if (soort === '/') throw new Error(`losse sluittag: ${naam}`);
    let diepte = 1;
    let scan = tag.lastIndex;
    let binnen: RegExpExecArray | null = null;
    while (diepte > 0) {
      tag.lastIndex = scan;
      binnen = tag.exec(tekst);
      if (!binnen) throw new Error(`sectie niet gesloten: ${naam}`);
      if (binnen[2] === naam && (binnen[1] === '#' || binnen[1] === '^')) diepte++;
      else if (binnen[2] === naam && binnen[1] === '/') diepte--;
      scan = tag.lastIndex;
    }
    const lichaam = tekst.slice(m.index + m[0].length, (binnen as RegExpExecArray).index);
    const v = zoek(stapel, naam);
    const items = Array.isArray(v) ? v : waar(v) ? [v] : [];
    if (soort === '#') for (const item of items) uit += voer(lichaam, [...stapel, item]);
    else if (items.length === 0) uit += voer(lichaam, stapel);
    pos = scan;
  }
  return uit + tekst.slice(pos);
}

/** Fill a template with plain data. */
export function vulSjabloon(sjabloon: string, gegevens: Sjabloongegevens): string {
  return voer(sjabloon.replace(STANDALONE, '$1'), [gegevens]);
}

/**
 * Elements of a list with their place, for joining in a sentence:
 * `eerste`, `laatste`, `voorlaatste` (before "en") and `tussen` (before ", ").
 */
export function metPlaats<T extends Sjabloongegevens>(lijst: T[]): (T & Sjabloongegevens)[] {
  return lijst.map((x, i) => ({
    ...x,
    eerste: i === 0,
    laatste: i === lijst.length - 1,
    voorlaatste: i === lijst.length - 2,
    tussen: i < lijst.length - 2,
  }));
}
