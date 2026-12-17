import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-060 (Klaar als): the requirement form lists only the kinds of check that fit the tested
// attribute (soortenControle, DM-055) and says why; a stored kind that no longer fits stays
// visible with a warning; the read-back sentence follows the input while filling in and stands
// next to the goal (PSA 8.5 step 5). Real services on the example Diertransport.
const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'];
const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;

test.use({ deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1, viewport: { width: 1280, height: 900 } });

async function foto(page: Page, naam: string) {
  if (SCHERMAFDRUKKEN) await page.screenshot({ path: `${SCHERMAFDRUKKEN}/${naam}.png`, fullPage: true });
}

let code = '';
test.beforeAll(async () => {
  // The same entry as the export screen test: the workspace on a given package.
  code = await bundel(new URL('browser/export.ts', import.meta.url));
});

const werkvlak = (page: Page) => page.locator('main#werkvlak');
const veld = (page: Page, label: string) => werkvlak(page).getByLabel(label, { exact: true });
const soortOpties = (page: Page) => veld(page, '2. Soort controle').locator('option:not([value=""])');
const zin = (page: Page) => werkvlak(page).getByRole('region', { name: '5. In gewone taal' });

async function toon(page: Page, baseURL: string | undefined) {
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') fouten.push(m.text());
  });
  await page.route(`${baseURL ?? ''}/__dm060/werkruimte.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm060/werkruimte.js', type: 'module' });
  await page.waitForFunction(() => typeof window.toonWerkruimte === 'function');
  await page.evaluate(([pk, wb]) => window.toonWerkruimte(pk, wb), [pakket, werkbestand] as const);
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: /^Eisen/ }).click();
  return fouten;
}

test('een stored eis: alleen passende soorten, en een soort die niet meer past blijft zichtbaar', async ({ page, baseURL }) => {
  const fouten = await toon(page, baseURL);
  await werkvlak(page).getByRole('link', { name: 'Diernummer bestaat in het register' }).click();
  const soort = veld(page, '2. Soort controle');
  await expect(soort.locator('option:checked')).toHaveText('Referentiecontrole');
  await expect(werkvlak(page).getByText('Alleen de soorten die bij Diernummer passen.')).toBeVisible();
  // Diernummer is text: no Bereikcontrole (DM-074).
  await expect(soortOpties(page)).toHaveText(['Formaatcontrole', 'Lengtecontrole', 'Consistentiecontrole', 'Referentiecontrole']);
  await expect(zin(page)).toContainText('Als bij een dier diernummer niet in het register voorkomt, volgt een blokkade');

  // Another attribute: only the external check fits; the stored kind stays, with a warning.
  await veld(page, '1. Getoetst attribuut').selectOption({ label: 'Dier bestaat in register' });
  await expect(soortOpties(page)).toHaveText(['Externe beoordeling', 'Referentiecontrole']);
  await expect(soort.locator('optgroup[label="Past niet bij dit attribuut"] option')).toHaveText('Referentiecontrole');
  await expect(soort.locator('option:checked')).toHaveText('Referentiecontrole');
  await expect(werkvlak(page).getByText('Deze soort past niet bij Dier bestaat in register.')).toBeVisible();
  // The sentence follows the unsaved choice.
  await expect(zin(page)).toContainText('Als bij een dier dier bestaat in register niet in het register voorkomt');
  await foto(page, 'dm-060-soort-past-niet');

  // Back to the stored attribute: the warning is gone.
  await veld(page, '1. Getoetst attribuut').selectOption({ label: 'Diernummer' });
  await expect(soortOpties(page)).toHaveCount(4);
  await expect(werkvlak(page).getByText(/Deze soort past niet/)).toHaveCount(0);
  expect(fouten).toEqual([]);
});

test('een nieuwe eis: eerst het attribuut, dan de soorten, en de zin volgt het typen naast het doel', async ({ page, baseURL }) => {
  const fouten = await toon(page, baseURL);
  await werkvlak(page).getByRole('button', { name: 'Eis toevoegen' }).click();
  await expect(werkvlak(page).getByText('Kies eerst het getoetste attribuut; dan zie je alleen de soorten die erbij passen.')).toBeVisible();
  await expect(soortOpties(page)).toHaveCount(6);
  await expect(zin(page)).toContainText('Vul het formulier in; de zin verschijnt hier.');

  await veld(page, '1. Getoetst attribuut').selectOption({ label: 'Totaalgewicht' });
  await expect(werkvlak(page).getByText('Alleen de soorten die bij Totaalgewicht passen.')).toBeVisible();
  await expect(soortOpties(page)).not.toContainText(['Externe beoordeling']);
  await veld(page, '2. Soort controle').selectOption({ label: 'Bereikcontrole' });
  await werkvlak(page).getByLabel(/^Bovengrens \(telt mee\)/).fill('40000');
  await expect(zin(page)).toContainText('Als bij een diertransport totaalgewicht hoger is dan 40000 kg, volgt een blokkade.');

  // Each change shows up in the sentence, without saving.
  await werkvlak(page).getByLabel(/^Bovengrens \(telt mee\)/).fill('30000');
  await expect(zin(page)).toContainText('hoger is dan 30000 kg');
  await page.getByRole('radio', { name: 'Waarschuwing', exact: true }).check();
  await expect(zin(page)).toContainText('volgt een waarschuwing');
  await veld(page, 'Melding').fill('Het totaalgewicht is hoger dan 30 ton.');
  await expect(zin(page)).toContainText('volgt een waarschuwing: "Het totaalgewicht is hoger dan 30 ton."');

  // The goal stands next to the sentence, so the user can compare them (PSA 8.5 step 5).
  await expect(werkvlak(page).getByText('Doel in je eigen woorden: nog niet ingevuld')).toBeVisible();
  await veld(page, 'Doel').fill('Een vrachtwagen mag niet zwaarder zijn dan 30 ton.');
  await expect(werkvlak(page).getByText('Doel in je eigen woorden: Een vrachtwagen mag niet zwaarder zijn dan 30 ton.')).toBeVisible();
  // The sentence stays in view while the user is at the bottom of the form.
  await veld(page, 'Melding').scrollIntoViewIfNeeded();
  await expect(zin(page)).toBeInViewport();
  await foto(page, 'dm-060-nieuwe-eis');
  expect(fouten).toEqual([]);
});
