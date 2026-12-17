import { expect, test, type Page } from '@playwright/test';

// DM-050 (Klaar als): a browser test per case of the usability review (G3) and the melkvee
// report (finding 10); every message appears once.
test.use({ actionTimeout: 15_000, viewport: { width: 768, height: 1024 } });
const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;
test.use({ deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1 });
async function foto(page: Page, naam: string) {
  if (SCHERMAFDRUKKEN) await page.screenshot({ path: `${SCHERMAFDRUKKEN}/${naam}.png`, fullPage: true });
}

const werkvlak = (page: Page) => page.locator('main#werkvlak');
const kop = (page: Page, naam: string) => werkvlak(page).getByRole('heading', { level: 2, name: naam, exact: true });
const veld = (page: Page, label: string) => werkvlak(page).getByLabel(label, { exact: true });
const vraag = (page: Page) => page.getByRole('alertdialog');
/** Every message text on the form: next to fields, live formula errors and the lists. */
const meldingen = (page: Page) => werkvlak(page).locator('.veldmeldingen li, .fouten li, .meldingen li');
/** The preview of a form has answered (it runs a moment after each change). */
const rust = (page: Page) => page.waitForTimeout(700);

async function naar(page: Page, onderdeel: string) {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
  if (await vraag(page).isVisible()) await vraag(page).getByRole('button', { name: 'Niet opslaan' }).click();
  await expect(kop(page, onderdeel)).toBeVisible();
}

async function eenmaal(page: Page) {
  const teksten = await meldingen(page).allInnerTexts();
  expect(new Set(teksten).size, teksten.join(' | ')).toBe(teksten.length);
}

test('meldingen komen niet te vroeg, niet dubbel en zonder IRI-namen (DM-050)', async ({ page }) => {
  test.setTimeout(90_000);
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  await page.goto('/');
  await page.getByLabel('Naam', { exact: true }).fill('Specificatie Transport');
  await page.getByRole('button', { name: 'Nieuwe specificatie' }).click();
  await expect(kop(page, 'Overzicht')).toBeVisible();

  // A new data collection and attribute: no messages before the user could fill anything in.
  await naar(page, 'Gegevens');
  await werkvlak(page).getByRole('button', { name: 'Gegevensverzameling toevoegen' }).click();
  await rust(page);
  await expect(meldingen(page)).toHaveCount(0);
  await veld(page, 'Naam').fill('Transport');
  await veld(page, 'Definitie').fill('Een transport.');
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, 'Gegevensverzameling Transport')).toBeVisible();

  await naar(page, 'Gegevens');
  await werkvlak(page).getByRole('button', { name: 'Attribuut toevoegen aan Transport', exact: true }).click();
  await rust(page);
  await expect(meldingen(page)).toHaveCount(0);
  await veld(page, 'Naam').fill('Aantal dieren');
  await veld(page, 'Definitie').fill('Het aantal dieren.');
  await veld(page, 'Datatype').selectOption({ label: 'Geheel getal' });
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, 'Attribuut Aantal dieren')).toBeVisible();
  // Still missing in the normal order of the work: apart, under "Nog te doen" (finding 10).
  const teDoen = werkvlak(page).getByRole('region', { name: 'Nog te doen' });
  await expect(teDoen).toContainText('komt via geen enkele stroom binnen');
  await expect(teDoen).toContainText('overbodig');
  await expect(werkvlak(page).getByRole('region', { name: 'Meldingen', exact: true })).toHaveCount(0);
  await eenmaal(page);
  await foto(page, 'dm-050-1-nog-te-doen');

  // A new derivation rule: nothing before typing; an unknown name once, without "x.(bij “x”)".
  await naar(page, 'Afleidingsregels');
  await werkvlak(page).getByRole('button', { name: 'Afleidingsregel toevoegen' }).click();
  await rust(page);
  await expect(meldingen(page)).toHaveCount(0);
  const formule = werkvlak(page).getByRole('combobox', { name: /Formule/ });
  await formule.fill('x + 1');
  await rust(page);
  await expect(meldingen(page).filter({ hasText: 'variabelenaam x' })).toHaveCount(1);
  await expect(meldingen(page).filter({ hasText: '(bij' })).toHaveCount(0);
  await eenmaal(page);
  await foto(page, 'dm-050-2-formule-eenmaal');
  // Emptied and left: "De formule is leeg" once.
  await formule.fill('');
  await veld(page, 'Naam').focus();
  await rust(page);
  await expect(meldingen(page).filter({ hasText: 'De formule is leeg' })).toHaveCount(1);
  await eenmaal(page);

  // A new test case: no "Kies de testgegevens" while filling in the test data.
  await naar(page, 'Testgevallen');
  await werkvlak(page).getByRole('button', { name: /toevoegen/ }).first().click();
  await rust(page);
  await expect(meldingen(page).filter({ hasText: 'testgegevens' })).toHaveCount(0);

  // A requirement saved without a name is not called by its IRI.
  await naar(page, 'Eisen');
  await werkvlak(page).getByRole('button', { name: /toevoegen/ }).first().click();
  await rust(page);
  await expect(meldingen(page)).toHaveCount(0);
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, 'Kwaliteitseis zonder naam')).toBeVisible();
  await expect(werkvlak(page)).not.toContainText('eis-eis');
  await expect(werkvlak(page).locator('#eis-naam-meldingen')).toContainText('De eis heeft geen naam');
  await expect(werkvlak(page).getByRole('region', { name: 'Nog te doen' })).toContainText('Eis zonder naam: De eis heeft geen testgeval dat moet slagen');
  await eenmaal(page);
  await foto(page, 'dm-050-3-eis-zonder-naam');
  expect(fouten).toEqual([]);
});
