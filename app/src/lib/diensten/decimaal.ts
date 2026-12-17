// DM-073: exact decimal arithmetic for the bounds of an expected outcome. Floating point turned
// a tolerance of 0,0005 into 0,0005000000000000004 after saving; with scaled integers the
// value the user typed comes back as typed (trailing zeros aside).

/** A decimal as an integer and a number of decimals: 0,0005 is { n: 5n, schaal: 4 }. */
export interface Decimaal {
  n: bigint;
  schaal: number;
}

/** "0,0005", "-2", "0.392" or "+1,5"; null for anything else, such as an exponent. */
export function leesDecimaal(tekst: string): Decimaal | null {
  const m = /^([-+]?)(\d*)(?:[.,](\d+))?$/.exec(tekst.trim().replace(/\s/g, ''));
  if (!m || (!m[2] && !m[3])) return null;
  const breuk = m[3] ?? '';
  const n = BigInt(`${m[2] || '0'}${breuk}`);
  return { n: m[1] === '-' ? -n : n, schaal: breuk.length };
}

const opSchaal = (d: Decimaal, schaal: number): bigint => d.n * 10n ** BigInt(schaal - d.schaal);

export function plus(a: Decimaal, b: Decimaal): Decimaal {
  const schaal = Math.max(a.schaal, b.schaal);
  return { n: opSchaal(a, schaal) + opSchaal(b, schaal), schaal };
}

export function verschil(a: Decimaal, b: Decimaal): Decimaal {
  return plus(a, { n: -b.n, schaal: b.schaal });
}

/** Half of a decimal, exact: one more decimal when needed. */
export function helft(a: Decimaal): Decimaal {
  const d = { n: a.n * 10n, schaal: a.schaal + 1 };
  return { n: d.n / 2n, schaal: d.schaal };
}

/** The shortest notation, with a point (Turtle) or a comma (screen): 0.0005, 26, -2.5. */
export function decimaalTekst(d: Decimaal, scheiding: '.' | ',' = '.'): string {
  let { n, schaal } = d;
  while (schaal > 0 && n % 10n === 0n) {
    n /= 10n;
    schaal--;
  }
  const negatief = n < 0n;
  const cijfers = (negatief ? -n : n).toString().padStart(schaal + 1, '0');
  const heel = cijfers.slice(0, cijfers.length - schaal);
  const breuk = cijfers.slice(cijfers.length - schaal);
  return `${negatief ? '-' : ''}${heel}${breuk ? scheiding + breuk : ''}`;
}
