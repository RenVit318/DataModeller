import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-048 (Klaar als): after Testen every screen with test cases shows the same outcome as the
// list Testgevallen, also the screen that is open while the test cases run. Runs in Chromium
// with the real services on the example Diertransport.
const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'];
const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;

test.use({ deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1, actionTimeout: 15_000 });

let code = '';
test.beforeAll(async () => {
  code = await bundel(new URL('browser/export.ts', import.meta.url));
});

const werkvlak = (page: Page) => page.locator('main#werkvlak');
const kop = (page: Page, naam: string) => werkvlak(page).getByRole('heading', { level: 2, name: naam, exact: true });

async function naar(page: Page, onderdeel: string) {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
  await expect(kop(page, onderdeel)).toBeVisible();
}

/** The lines under the heading "Testgevallen" (or "7. Testgevallen") of the open part. */
const regels = (page: Page): Locator =>
  werkvlak(page).locator('xpath=.//h3[contains(normalize-space(.), "Testgevallen")]/following-sibling::ul[1]/li');

/** Test case name → outcome, as the list Testgevallen shows it. */
async function lijstUitkomsten(page: Page): Promise<Map<string, string>> {
  await naar(page, 'Testgevallen');
  const uit = new Map<string, string>();
  for (const li of await werkvlak(page).locator('ul.testgevallen > li').all()) {
    const naam = (await li.getByRole('link').innerText()).trim();
    const uitkomst = /(Geslaagd|Mislukt|Niet gedraaid)/.exec(await li.innerText())?.[1] ?? '';
    uit.set(naam, uitkomst);
  }
  return uit;
}

async function vergelijk(page: Page, lijst: Map<string, string>) {
  const items = await regels(page).all();
  expect(items.length).toBeGreaterThan(0);
  for (const li of items) {
    const naam = (await li.getByRole('link').first().innerText()).trim();
    expect(lijst.has(naam), naam).toBe(true);
    await expect(li).toContainText(lijst.get(naam) ?? '?');
  }
}

test('na Testen tonen attribuut, eis en afleidingsregel dezelfde uitkomst als de lijst Testgevallen (DM-048)', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const basis = baseURL ?? '';
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  await page.route(`${basis}/__dm048/werkruimte.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm048/werkruimte.js', type: 'module' });
  await page.waitForFunction(() => typeof window.toonWerkruimte === 'function');
  await page.evaluate(([pk, wb]) => window.toonWerkruimte(pk, wb), [pakket, werkbestand] as const);

  // The attribute screen is open while the test cases run from the header.
  await naar(page, 'Gegevens');
  await werkvlak(page).getByRole('link', { name: 'Aantal dieren', exact: true }).first().click();
  await expect(kop(page, 'Attribuut Aantal dieren')).toBeVisible();
  await expect(regels(page).first()).toContainText('Niet gedraaid');
  await page.getByRole('banner').getByRole('button', { name: 'Testen', exact: true }).click();
  await expect(page.locator('.meldingenregel [role="status"]')).toHaveText('9 van 9 testgevallen geslaagd');
  await expect(regels(page).filter({ hasText: 'Niet gedraaid' })).toHaveCount(0);
  await expect(regels(page).first()).toContainText('Geslaagd');
  if (SCHERMAFDRUKKEN) await werkvlak(page).screenshot({ path: `${SCHERMAFDRUKKEN}/attribuut-na-testen.png` });

  const lijst = await lijstUitkomsten(page);
  expect(lijst.size).toBe(9);
  expect([...lijst.values()].every((u) => u === 'Geslaagd')).toBe(true);

  await naar(page, 'Gegevens');
  await werkvlak(page).getByRole('link', { name: 'Aantal dieren', exact: true }).first().click();
  await expect(kop(page, 'Attribuut Aantal dieren')).toBeVisible();
  await vergelijk(page, lijst);

  await naar(page, 'Eisen');
  await werkvlak(page).getByRole('link', { name: 'Aantal dieren binnen bereik', exact: true }).first().click();
  await expect(kop(page, 'Kwaliteitseis Aantal dieren binnen bereik')).toBeVisible();
  await vergelijk(page, lijst);

  await naar(page, 'Afleidingsregels');
  await werkvlak(page).getByRole('link', { name: 'Gemiddeld gewicht per dier', exact: true }).first().click();
  await expect(kop(page, 'Afleidingsregel Gemiddeld gewicht per dier')).toBeVisible();
  await vergelijk(page, lijst);

  expect(fouten).toEqual([]);
});
