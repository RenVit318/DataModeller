import { expect, test, type Page } from '@playwright/test';

// DM-067 (Klaar als: Hoeveelheid without a unit gives a message at Eenheid and stays
// Hoeveelheid). Before, the app saved it as a Decimaal getal without saying so.
test.use({ actionTimeout: 15_000 });

const werkvlak = (page: Page) => page.locator('main#werkvlak');
const kop = (page: Page, naam: string) => werkvlak(page).getByRole('heading', { level: 2, name: naam, exact: true });
const veld = (page: Page, label: string) => werkvlak(page).getByLabel(label, { exact: true });
const bijEenheid = (page: Page) => werkvlak(page).locator('#attribuut-eenheid-meldingen');

test('een hoeveelheid zonder eenheid blijft een hoeveelheid en krijgt een melding bij Eenheid (DM-067)', async ({ page }) => {
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  await page.goto('/');
  await page.getByLabel('Naam', { exact: true }).fill('Specificatie Melkvee');
  await page.getByRole('button', { name: 'Nieuwe specificatie' }).click();
  await expect(kop(page, 'Overzicht')).toBeVisible();

  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: /^Gegevens( |$)/ }).click();
  await page.getByRole('button', { name: 'Gegevensverzameling toevoegen' }).click();
  await veld(page, 'Naam').fill('Bedrijf');
  await veld(page, 'Definitie').fill('Een melkveebedrijf.');
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, 'Gegevensverzameling Bedrijf')).toBeVisible();

  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: /^Gegevens( |$)/ }).click();
  await page.getByRole('button', { name: 'Attribuut toevoegen aan Bedrijf', exact: true }).click();
  await veld(page, 'Naam').fill('Melkproductie');
  await veld(page, 'Datatype').selectOption({ label: 'Hoeveelheid' });
  // DM-050: not before the user could choose a unit; once they leave Eenheid empty, it shows.
  await expect(bijEenheid(page)).toHaveCount(0);
  await veld(page, 'Eenheid').focus();
  await veld(page, 'Naam').focus();
  await expect(bijEenheid(page)).toContainText('Kies de eenheid van deze hoeveelheid');
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, 'Attribuut Melkproductie')).toBeVisible();

  // After saving: still Hoeveelheid, the message stays at Eenheid, the export is not blocked by it.
  await expect(veld(page, 'Datatype').locator('option:checked')).toHaveText('Hoeveelheid');
  await expect(bijEenheid(page)).toContainText('Waarschuwing');
  await expect(bijEenheid(page)).toContainText('Kies de eenheid van deze hoeveelheid');

  // Choosing a unit makes the message go.
  await veld(page, 'Eenheid').selectOption({ index: 1 });
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(bijEenheid(page)).toHaveCount(0);
  await expect(veld(page, 'Datatype').locator('option:checked')).toHaveText('Hoeveelheid');
  expect(fouten).toEqual([]);
});
