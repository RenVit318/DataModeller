import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-073 (Klaar als): a decimal tolerance stays as typed after saving, in the field and in the
// sentence. Runs in Chromium with the real services on the example Diertransport.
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

test('tolerantie 0,0005 blijft 0,0005 na Opslaan, in veld en zin (DM-073)', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  const code = await bundel(new URL('browser/export.ts', import.meta.url));
  await page.route(`${baseURL ?? ''}/__dm073/werkruimte.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm073/werkruimte.js', type: 'module' });
  await page.waitForFunction(() => typeof window.toonWerkruimte === 'function');
  await page.evaluate(([pk, wb]) => window.toonWerkruimte(pk, wb), [pakket, werkbestand] as const);

  await naar(page, 'Testgevallen');
  await werkvlak(page).getByRole('button', { name: 'Testgeval toevoegen', exact: true }).click();
  await veld(page, 'Naam').fill('300 kg per dier met een kleine marge');
  await veld(page, 'Test').selectOption({ label: 'Afleidingsregel: Gemiddeld gewicht per dier' });
  const opties = await veld(page, 'Testgegevens').locator('option').allInnerTexts();
  await veld(page, 'Testgegevens').selectOption({ label: opties.find((o) => /1200/.test(o)) ?? '' });
  await expect(page.getByRole('radio', { name: 'Uitkomst' })).toBeChecked();
  await veld(page, 'Bij gegeven').selectOption({ label: 'Diertransport 4' });
  await veld(page, 'Verwachte uitkomst').fill('300');
  await veld(page, 'Tolerantie').fill('0,0005');
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, 'Testgeval 300 kg per dier met een kleine marge')).toBeVisible();

  // Read back from the saved package: the same numbers, not 0,0004999999999881766.
  await expect(veld(page, 'Tolerantie')).toHaveValue('0,0005');
  await expect(veld(page, 'Verwachte uitkomst')).toHaveValue('300');
  await expect(werkvlak(page).getByText(/voor Diertransport 4 de uitkomst 300 kg, met een marge van 0,0005 kg\./).first()).toBeVisible();
  if (SCHERMAFDRUKKEN) await page.screenshot({ path: `${SCHERMAFDRUKKEN}/dm-073-tolerantie.png`, fullPage: true });

  await page.getByRole('banner').getByRole('button', { name: 'Testen', exact: true }).click();
  await expect(status(page)).toHaveText('10 van 10 testgevallen geslaagd');
  expect(fouten).toEqual([]);
});
