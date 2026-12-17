import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-049 (Klaar als): a party can be added from Afspraak and Stroom without leaving the form;
// the overview names the next step for an empty, a half and a complete specification.
test.use({ actionTimeout: 15_000 });
const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;
test.use({ deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1, viewport: { width: 768, height: 1024 } });
async function foto(page: Page, naam: string) {
  if (SCHERMAFDRUKKEN) await page.screenshot({ path: `${SCHERMAFDRUKKEN}/${naam}.png`, fullPage: true });
}

const status = (page: Page) => page.locator('.meldingenregel [role="status"]');
const werkvlak = (page: Page) => page.locator('main#werkvlak');
const kop = (page: Page, naam: string) => werkvlak(page).getByRole('heading', { level: 2, name: naam, exact: true });
const veld = (page: Page, label: string) => werkvlak(page).getByLabel(label, { exact: true });
const volgende = (page: Page) => werkvlak(page).locator('.volgende');

async function naar(page: Page, onderdeel: string) {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
  await expect(kop(page, onderdeel)).toBeVisible();
}

async function nieuwePartij(page: Page, rol: string, naam: string) {
  await werkvlak(page).getByRole('button', { name: `Nieuwe partij als ${rol.toLowerCase()}` }).click();
  await veld(page, `Naam van de nieuwe partij (${rol.toLowerCase()})`).fill(naam);
  await werkvlak(page).getByRole('button', { name: 'Partij toevoegen' }).click();
  await expect(veld(page, rol).locator('option:checked')).toHaveText(naam);
}

test('partij toevoegen vanuit de keuzelijst en de volgende stap op het overzicht (DM-049)', async ({ page }) => {
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  await page.goto('/');
  await page.getByLabel('Naam', { exact: true }).fill('Specificatie Transport');
  await page.getByRole('button', { name: 'Nieuwe specificatie' }).click();
  await expect(kop(page, 'Overzicht')).toBeVisible();

  // Empty: the agreement comes first.
  await expect(volgende(page)).toContainText('Volgende stap: Afspraak.');
  await expect(volgende(page)).toContainText('Nog in te vullen: de leverancier, de afnemer en de titel van het dataproduct.');
  await foto(page, 'dm-049-1-leeg');
  await volgende(page).getByRole('button', { name: 'Afspraak invullen' }).click();
  await expect(kop(page, 'Afspraak')).toBeVisible();

  // Parties from the choice list, without leaving the form.
  await nieuwePartij(page, 'Leverancier', 'Vervoerder');
  await nieuwePartij(page, 'Afnemer', 'Toezichthouder');
  await expect(kop(page, 'Afspraak')).toBeVisible();
  await veld(page, 'Titel').fill('Diertransport');
  await foto(page, 'dm-049-2-partij-toevoegen');
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(status(page)).toContainText('Opgeslagen');

  // Half: the next step is a stream; its form adds a party too.
  await naar(page, 'Overzicht');
  await expect(volgende(page)).toContainText('Volgende stap: Stromen.');
  await expect(werkvlak(page).locator('.stappen li').first()).toContainText('Klaar: Afspraak: Leverancier');
  await volgende(page).getByRole('button', { name: 'Stroom toevoegen' }).click();
  await expect(kop(page, 'Nieuwe stroom')).toBeVisible();
  await veld(page, 'Naam').fill('Melding');
  await nieuwePartij(page, 'Uitgever', 'I&R-register');
  await expect(kop(page, 'Nieuwe stroom')).toBeVisible();
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, 'Stroom Melding')).toBeVisible();
  await expect(veld(page, 'Uitgever').locator('option:checked')).toHaveText('I&R-register');

  await naar(page, 'Overzicht');
  await expect(volgende(page)).toContainText('Volgende stap: Gegevens.');
  await foto(page, 'dm-049-3-half');
  expect(fouten).toEqual([]);
});

const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'];

test('complete specificatie: na Testen is Exporteren de volgende stap (DM-049)', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const code = await bundel(new URL('browser/export.ts', import.meta.url));
  await page.route(`${baseURL ?? ''}/__dm049/werkruimte.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm049/werkruimte.js', type: 'module' });
  await page.waitForFunction(() => typeof window.toonWerkruimte === 'function');
  await page.evaluate(([pk, wb]) => window.toonWerkruimte(pk, wb), [pakket, werkbestand] as const);
  await expect(kop(page, 'Overzicht')).toBeVisible();
  await expect(volgende(page)).toContainText('Volgende stap: Testen.');
  await page.getByRole('banner').getByRole('button', { name: 'Testen', exact: true }).click();
  await expect(volgende(page)).toContainText('Volgende stap: Exporteren. Er houdt niets de export tegen.');
  await expect(werkvlak(page).locator('.stappen li.af')).toHaveCount(7);
  await foto(page, 'dm-049-4-compleet');
});
