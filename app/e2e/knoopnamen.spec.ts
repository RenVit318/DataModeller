import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-053 (Klaar als): new test data without typing node names; the app names nodes itself and
// shows them in plain language, and an empty field reads "Niet ingevuld". Runs in Chromium with the real services on the example Diertransport.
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

test('testgegevens zonder knoopnamen, in gewone taal (DM-053)', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  const code = await bundel(new URL('browser/export.ts', import.meta.url));
  await page.route(`${baseURL ?? ''}/__dm053/werkruimte.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm053/werkruimte.js', type: 'module' });
  await page.waitForFunction(() => typeof window.toonWerkruimte === 'function');
  await page.evaluate(([pk, wb]) => window.toonWerkruimte(pk, wb), [pakket, werkbestand] as const);

  // A new test case with new test data: one animal that is not in the register.
  await naar(page, 'Testgevallen');
  await werkvlak(page).getByRole('button', { name: 'Testgeval toevoegen', exact: true }).click();
  await veld(page, 'Naam').fill('Nog een onbekend dier');
  await veld(page, 'Test').selectOption({ label: 'Eis: Diernummer bestaat in het register' });
  await veld(page, 'Naam van de testgegevens').fill('Dier dat niemand kent');
  await veld(page, 'Nieuw gegeven van').selectOption({ label: 'Dier' });
  await werkvlak(page).getByRole('button', { name: 'Gegeven toevoegen', exact: true }).click();

  // The app names the node: the example has Dier 1 to 7, so this is Dier 8. Nothing to type.
  const dier = werkvlak(page).getByRole('group', { name: 'Dier 8', exact: true });
  await expect(dier).toBeVisible();
  await expect(werkvlak(page).getByLabel('Naam van de knoop')).toHaveCount(0);
  // "Leeg" now reads "Niet ingevuld". Whether the animal is in the register is requested from
  // the I&R-register, not delivered, so it starts empty (a supplier's yes/no field starts at Ja;
  // see knopen.test.ts, the example has no such field).
  const bestaat = dier.getByLabel('Dier bestaat in register', { exact: true });
  await expect(bestaat.locator('option:checked')).toHaveText('Niet ingevuld');
  await expect(bestaat.locator('option')).toHaveText(['Niet ingevuld', 'Ja', 'Nee']);
  await dier.getByLabel('Diernummer', { exact: true }).fill('NL555555555555');
  await bestaat.selectOption({ label: 'Nee' });

  // The expectation names the node in the same plain words.
  await page.getByRole('radio', { name: 'Faalt' }).check();
  await veld(page, 'Eis').selectOption({ label: 'Diernummer bestaat in het register' });
  await expect(veld(page, 'Bij gegeven').locator('option')).toContainText(['Dier 8']);
  await veld(page, 'Bij gegeven').selectOption({ label: 'Dier 8' });
  if (SCHERMAFDRUKKEN) await page.screenshot({ path: `${SCHERMAFDRUKKEN}/dm-053-knoopnamen.png`, fullPage: true });
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, 'Testgeval Nog een onbekend dier')).toBeVisible();

  // The new test case passes with the real services, next to the nine of the example.
  await page.getByRole('banner').getByRole('button', { name: 'Testen', exact: true }).click();
  await expect(status(page)).toHaveText('10 van 10 testgevallen geslaagd');
  expect(fouten).toEqual([]);
});
