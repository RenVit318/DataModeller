import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-051 (ADR 0014): the app works on a tablet, held flat and upright. The example is put in
// IndexedDB with the services (as in opslag.spec.ts), then opened in the real app from
// "Laatst geopend". On each size the navigation is visible without a menu button (sidebar when
// flat, a row of tabs when upright), the page does not scroll sideways, and every button,
// navigation link and field is at least 44 pixels high (WCAG 2.5.5).
const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'];

let code = '';
test.beforeAll(async () => {
  code = await bundel(new URL('browser/opslag.ts', import.meta.url));
});

async function openVoorbeeld(page: Page, basis: string) {
  await page.route(`${basis}/__dm051/opslag.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm051/opslag.js', type: 'module' });
  await page.waitForFunction(() => typeof window.dm009 === 'object');
  await page.evaluate(([p, w]) => window.dm009.open(p, w), [pakket, werkbestand] as const);
  await page.reload();
  await page.getByRole('region', { name: 'Laatst geopend' }).getByRole('button').first().click();
}

/** Elements smaller than the touch target, as "text (height)". */
const teKlein = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('nav a, main button, header button, main input[type="text"], main select')]
      .filter((e) => e.offsetParent !== null)
      .map((e) => ({ tekst: (e.textContent || e.getAttribute('aria-label') || e.id).trim().slice(0, 40), hoogte: e.getBoundingClientRect().height }))
      .filter((e) => e.hoogte < 44)
      .map((e) => `${e.tekst} (${Math.round(e.hoogte)})`),
  );

for (const [breedte, hoogte, stand, navigatie] of [
  [1024, 768, 'liggend', 'zijbalk'],
  [768, 1024, 'staand', 'tabs'],
] as const) {
  test(`tablet ${stand} (${breedte}×${hoogte}): navigatie als ${navigatie}, grote knoppen, niet horizontaal scrollen`, async ({ page, baseURL }) => {
    test.setTimeout(180_000);
    const basis = baseURL ?? '';
    const fouten: string[] = [];
    page.on('pageerror', (e) => fouten.push(String(e)));
    await page.setViewportSize({ width: breedte, height: hoogte });
    await openVoorbeeld(page, basis);

    const nav = page.getByRole('navigation', { name: 'Onderdelen' });
    await expect(nav).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu' })).toBeHidden();
    const vak = await nav.boundingBox();
    if (navigatie === 'tabs') expect(vak?.width).toBeGreaterThan(breedte * 0.9);
    else expect(vak?.width).toBeLessThan(breedte / 3);

    for (const [onderdeel, open] of [
      ['Gegevens', 'Totaalgewicht'],
      ['Eisen', 'Gewicht per dier plausibel'],
      ['Testgevallen', null],
    ] as const) {
      await nav.getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
      await expect(page.locator('main#werkvlak').getByRole('heading', { level: 2, name: onderdeel, exact: true })).toBeVisible();
      if (open) await page.locator('main#werkvlak').getByRole('link', { name: open, exact: true }).first().click();
      await expect(page.locator('main#werkvlak h2')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(breedte);
      expect(await teKlein(page)).toEqual([]);
    }
    expect(fouten).toEqual([]);
  });
}
