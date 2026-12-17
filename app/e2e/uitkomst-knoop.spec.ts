import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-086: an expected outcome cannot be saved without the node it is about; with one node the
// app picks it. Runs in Chromium with the real services on the example Diertransport.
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

test('een uitkomsttestgeval is niet op te slaan zonder “Bij gegeven” (DM-086)', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  const code = await bundel(new URL('browser/export.ts', import.meta.url));
  await page.route(`${baseURL ?? ''}/__dm086/werkruimte.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm086/werkruimte.js', type: 'module' });
  await page.waitForFunction(() => typeof window.toonWerkruimte === 'function');
  await page.evaluate(([pk, wb]) => window.toonWerkruimte(pk, wb), [pakket, werkbestand] as const);

  // One transport in the test data: the app picks it.
  await naar(page, 'Testgevallen');
  await werkvlak(page).getByRole('button', { name: 'Testgeval toevoegen', exact: true }).click();
  await veld(page, 'Naam').fill('25 transporten van 500 kg');
  await veld(page, 'Test').selectOption({ label: 'Afleidingsregel: Gemiddeld gewicht per dier' });
  await expect(page.getByRole('radio', { name: 'Uitkomst' })).toBeChecked();
  await expect(veld(page, 'Bij gegeven').locator('option:checked')).toHaveText('Kies…');
  await veld(page, 'Testgegevens').selectOption({ label: 'Transport 25 dieren' });
  await expect(veld(page, 'Bij gegeven').locator('option:checked')).toHaveText('Diertransport 1');

  // Two transports: the user has to choose; saving without a choice is refused.
  await veld(page, 'Testgegevens').selectOption({ label: 'Nieuwe testgegevens' });
  await veld(page, 'Naam van de testgegevens').fill('Twee transporten');
  for (let i = 0; i < 2; i++) {
    await veld(page, 'Nieuw gegeven van').selectOption({ label: 'Diertransport' });
    await werkvlak(page).getByRole('button', { name: 'Gegeven toevoegen', exact: true }).click();
    // The transport chosen before is not in these test data; the first new one takes its place.
    if (i === 0) await expect(veld(page, 'Bij gegeven').locator('option:checked')).toHaveText('Diertransport 6');
  }
  for (const naam of ['Diertransport 6', 'Diertransport 7']) {
    const g = werkvlak(page).getByRole('group', { name: naam, exact: true });
    await g.getByLabel('Aantal dieren', { exact: true }).first().fill('4');
    await g.getByLabel('Totaalgewicht (kg)', { exact: true }).first().fill('1200,0');
  }
  await veld(page, 'Bij gegeven').selectOption({ label: 'Kies…' });
  await veld(page, 'Verwachte uitkomst').fill('300');
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(status(page)).toHaveText('Niet opgeslagen: kies bij welk gegeven de uitkomst hoort.');
  await expect(veld(page, 'Bij gegeven')).toBeFocused();
  await expect(veld(page, 'Bij gegeven')).toHaveAccessibleDescription(/Kies bij welk gegeven de uitkomst hoort\./);
  await expect(kop(page, 'Nieuw testgeval')).toBeVisible();
  if (SCHERMAFDRUKKEN) await page.screenshot({ path: `${SCHERMAFDRUKKEN}/dm-086-bij-gegeven.png` });

  await veld(page, 'Bij gegeven').selectOption({ label: 'Diertransport 7' });
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, 'Testgeval 25 transporten van 500 kg')).toBeVisible();
  expect(fouten).toEqual([]);
});
