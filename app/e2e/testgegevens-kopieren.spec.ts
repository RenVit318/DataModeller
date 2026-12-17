import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-069 (Klaar als): copying a set of test data and changing one field gives a new set; the
// old one stays the same. Runs in Chromium with the real services on the example Diertransport.
const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'];
const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;
test.use({ actionTimeout: 15_000, viewport: { width: 768, height: 1024 }, deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1 });

const werkvlak = (page: Page) => page.locator('main#werkvlak');
const kop = (page: Page, naam: string) => werkvlak(page).getByRole('heading', { level: 2, name: naam, exact: true });
const veld = (page: Page, label: string) => werkvlak(page).getByLabel(label, { exact: true });
const status = (page: Page) => page.locator('.meldingenregel [role="status"]');

async function naar(page: Page, onderdeel: string) {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
  await expect(kop(page, onderdeel)).toBeVisible();
}

test('testgegevens kopiëren als nieuwe set en één waarde aanpassen (DM-069)', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  const code = await bundel(new URL('browser/export.ts', import.meta.url));
  await page.route(`${baseURL ?? ''}/__dm069/werkruimte.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm069/werkruimte.js', type: 'module' });
  await page.waitForFunction(() => typeof window.toonWerkruimte === 'function');
  await page.evaluate(([pk, wb]) => window.toonWerkruimte(pk, wb), [pakket, werkbestand] as const);

  // A new test case on existing test data with 25 animals.
  await naar(page, 'Testgevallen');
  await werkvlak(page).getByRole('button', { name: 'Testgeval toevoegen', exact: true }).click();
  await veld(page, 'Naam').fill('Een transport met 30 dieren');
  await veld(page, 'Test').selectOption({ label: 'Eis: Aantal dieren binnen bereik' });
  const opties = await veld(page, 'Testgegevens').locator('option').allInnerTexts();
  const origineel = opties.find((o) => /25/.test(o)) ?? '';
  expect(origineel).not.toBe('');
  await veld(page, 'Testgegevens').selectOption({ label: origineel });
  await expect(veld(page, 'Naam van de testgegevens')).toHaveValue(origineel);
  const aantal = werkvlak(page).getByLabel(/^Aantal dieren/).first();
  await expect(aantal).toHaveValue('25');

  // Copy, change one value, save.
  await werkvlak(page).getByRole('button', { name: 'Kopiëren als nieuwe testgegevens' }).click();
  await expect(veld(page, 'Naam van de testgegevens')).toHaveValue(`${origineel} (kopie)`);
  await expect(veld(page, 'Naam van de testgegevens')).toBeFocused();
  await expect(veld(page, 'Testgegevens').locator('option:checked')).toHaveText('Nieuwe testgegevens');
  await expect(aantal).toHaveValue('25');
  // The copy gets node names of its own (DM-053): the example already has Diertransport 1 to 5.
  await expect(werkvlak(page).getByRole('group', { name: 'Diertransport 6', exact: true })).toBeVisible();
  await veld(page, 'Naam van de testgegevens').fill('Transport met 30 dieren');
  await aantal.fill('30');
  if (SCHERMAFDRUKKEN) await page.screenshot({ path: `${SCHERMAFDRUKKEN}/dm-069-kopie.png`, fullPage: true });
  await page.getByRole('radio', { name: 'Slaagt' }).check();
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, 'Testgeval Een transport met 30 dieren')).toBeVisible();
  await expect(veld(page, 'Testgegevens').locator('option:checked')).toHaveText('Transport met 30 dieren');
  await expect(aantal).toHaveValue('30');

  // The original is unchanged and still used by its own test case only.
  await naar(page, 'Testgevallen');
  await werkvlak(page).getByRole('link', { name: origineel, exact: true }).click();
  await expect(kop(page, `Testgegevens ${origineel}`)).toBeVisible();
  await expect(werkvlak(page).getByLabel(/^Aantal dieren/).first()).toHaveValue('25');

  // The new test case passes with the real services.
  await page.getByRole('banner').getByRole('button', { name: 'Testen', exact: true }).click();
  await expect(status(page)).toHaveText('10 van 10 testgevallen geslaagd');
  expect(fouten).toEqual([]);
});
