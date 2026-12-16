// DM-051 (ADR 0014): the design rules come from one place and meet PSA 8.9.
// Reads the bundled NL Design System tokens and basis.css, resolves var() chains as the
// browser would for :root, and checks the colour pairs the screens use for text.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const map = new URL('../', import.meta.url);
const lees = (pad: string) => readFileSync(new URL(pad, map), 'utf8');
const css = lees('ontwerp/nlds-start.css') + lees('basis.css');

/** Custom properties in source order; a later declaration wins, as in the cascade. */
const tokens = new Map<string, string>();
for (const [, naam = '', w = ''] of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) tokens.set(naam, w.trim());

function waarde(naam: string, diepte = 0): string {
  const w = tokens.get(naam);
  if (w === undefined) throw new Error(`Onbekend token ${naam}`);
  if (diepte > 20) throw new Error(`Kringverwijzing bij ${naam}`);
  const v = /^var\((--[a-z0-9-]+)\)$/.exec(w);
  return v?.[1] ? waarde(v[1], diepte + 1) : w;
}

function luminantie(hex: string): number {
  let h = hex.replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const kanaal = (i: number) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * kanaal(0) + 0.7152 * kanaal(2) + 0.0722 * kanaal(4);
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminantie(a), luminantie(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

// Text colour on surface, as the screens combine them.
const TEKST: [string, string][] = [
  ['--app-tekst', '--app-vlak'],
  ['--app-tekst', '--app-vlak-zacht'],
  ['--app-band-tekst', '--app-band'],
  ['--app-link', '--app-band'],
  ['--app-tekst-zacht', '--app-band'],
  ['--app-tekst', '--basis-color-default-bg-hover'],
  ['--app-tekst-zacht', '--app-vlak'],
  ['--app-tekst-zacht', '--app-vlak-zacht'],
  ['--app-link', '--app-vlak'],
  ['--app-link-hover', '--app-accent-heel-zacht'],
  ['--app-accent-tekst', '--app-vlak'],
  ['--app-accent-tekst', '--app-accent-heel-zacht'],
  ['--basis-color-accent-1-inverse-color-default', '--app-accent'],
  ['--basis-color-accent-1-inverse-color-default', '--app-accent-hover'],
  ['--basis-color-accent-1-color-document', '--app-accent-zacht'],
  ['--app-blokkade', '--app-vlak'],
  ['--app-blokkade', '--app-waarschuwing-vlak'],
  ['--app-waarschuwing', '--app-vlak'],
  ['--app-waarschuwing', '--app-waarschuwing-vlak'],
  ['--app-informatie', '--app-vlak'],
  ['--app-informatie', '--app-informatie-vlak'],
  ['--app-tekst', '--app-informatie-vlak'],
  ['--app-tekst', '--app-waarschuwing-vlak'],
  ['--app-tekst', '--app-blokkade-vlak'],
  ['--app-geslaagd', '--app-vlak'],
  ['--app-geslaagd-tekst', '--app-geslaagd-vlak'],
  ['--basis-color-disabled-color-default', '--basis-color-disabled-bg-default'],
  ['--basis-focus-color', '--basis-focus-background-color'],
];

// Borders that mark a control or the focus need 3:1 (WCAG 1.4.11).
const RAND: [string, string][] = [
  ['--app-veldrand', '--app-vlak'],
  ['--app-veldrand', '--app-vlak-zacht'],
  ['--app-accent', '--app-vlak'],
  ['--basis-focus-outline-color', '--app-vlak'],
  ['--basis-focus-outline-color', '--basis-focus-background-color'],
];

describe('ontwerpregels (DM-051)', () => {
  it.each(TEKST)('tekst %s op %s heeft minstens 4,5:1', (voor, achter) => {
    expect(contrast(waarde(voor), waarde(achter))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(RAND)('rand %s op %s heeft minstens 3:1', (voor, achter) => {
    expect(contrast(waarde(voor), waarde(achter))).toBeGreaterThanOrEqual(3);
  });

  it('de focus is zichtbaar: een lijn van minstens 2 px', () => {
    expect(waarde('--basis-focus-outline-style')).not.toBe('none');
    expect(waarde('--basis-focus-outline-width')).toBe('0.125rem');
  });

  it('de schermen gebruiken geen eigen kleuren, alleen tokens', () => {
    const svelte = readdirSync(map).filter((f) => f.endsWith('.svelte'));
    const metKleur = svelte.filter((f) => /#[0-9a-f]{3,8}\b|rgb\(/i.test(lees(f).split('<style>')[1] ?? ''));
    expect(metKleur).toEqual([]);
  });

  it('geen externe bronnen: geen url() of webadres in de stijl (PSA 6)', () => {
    expect(css).not.toMatch(/url\(|@import\s+['"]?https?:|@font-face/);
  });
});
