import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';

// DM-064 (follow-up of DM-046): input that is not saved survives closing or reloading the
// tab as a draft in local storage, without a browser dialog. The overview lists the drafts;
// the form offers to restore or discard its draft. Saving, discarding and "Niet opslaan"
// remove it. Drafts belong to one specification.
const VOORBEELD = fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url));

test.use({ actionTimeout: 15_000 });

const werkvlak = (page: Page) => page.locator('main#werkvlak');
const veld = (plek: Page | Locator, label: string) => plek.getByLabel(label, { exact: true });
const concepten = (page: Page) => page.getByRole('region', { name: 'Niet opgeslagen' });
const aanbod = (page: Page) => page.getByRole('region', { name: 'Niet-opgeslagen concept' });

function bewaak(page: Page) {
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  page.on('dialog', (d) => {
    fouten.push(`Dialoogvenster van de browser: ${d.type()} ${d.message()}`);
    void d.dismiss();
  });
  return fouten;
}
async function naar(page: Page, onderdeel: string) {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
}
async function kop(page: Page, naam: string) {
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: naam, exact: true })).toBeVisible();
}
async function stroom(page: Page) {
  await naar(page, 'Stromen');
  await werkvlak(page).getByRole('link', { name: 'Diertransportmelding', exact: true }).click();
  await kop(page, 'Stroom Diertransportmelding');
}
/** Reload the tab and open the specification again from "Laatst geopend". */
async function herlaad(page: Page, naam = 'Specificatie Diertransport') {
  await page.reload();
  await page.getByRole('region', { name: 'Laatst geopend' }).getByRole('button', { name: naam, exact: true }).click();
  await kop(page, 'Overzicht');
}

test('een concept overleeft herladen en is te herstellen of weg te gooien', async ({ page }) => {
  test.setTimeout(180_000);
  const fouten = bewaak(page);
  await page.goto('/');
  await page.locator('#open-map').setInputFiles(VOORBEELD);
  await kop(page, 'Overzicht');
  await expect(concepten(page)).toHaveCount(0);

  // Typed, not saved, tab reloaded: no dialog, and the overview lists the draft.
  await stroom(page);
  const oud = await veld(page, 'Beschrijving').inputValue();
  await veld(page, 'Beschrijving').fill('Concept van de beschrijving.');
  await page.waitForTimeout(600);
  await herlaad(page);
  await expect(concepten(page).getByRole('link')).toHaveText(['Stroom Diertransportmelding']);

  // The form shows what is stored and offers the draft; restore puts it back, unsaved.
  await concepten(page).getByRole('link', { name: 'Stroom Diertransportmelding' }).click();
  await kop(page, 'Stroom Diertransportmelding');
  await expect(aanbod(page)).toContainText('niet zijn opgeslagen');
  await expect(veld(page, 'Beschrijving')).toHaveValue(oud);
  await aanbod(page).getByRole('button', { name: 'Wijzigingen herstellen' }).click();
  await expect(veld(page, 'Beschrijving')).toHaveValue('Concept van de beschrijving.');
  await expect(werkvlak(page).getByText('Nog niet opgeslagen')).toBeVisible();
  await expect(aanbod(page)).toHaveCount(0);
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(werkvlak(page).getByText('Nog niet opgeslagen')).toHaveCount(0);
  await herlaad(page);
  await expect(concepten(page)).toHaveCount(0);
  await stroom(page);
  await expect(veld(page, 'Beschrijving')).toHaveValue('Concept van de beschrijving.');
  await expect(aanbod(page)).toHaveCount(0);

  // Weggooien: the stored value stays, the draft is gone for good.
  await veld(page, 'Beschrijving').fill('Weg te gooien.');
  await page.waitForTimeout(600);
  await herlaad(page);
  await stroom(page);
  await aanbod(page).getByRole('button', { name: 'Weggooien' }).click();
  await expect(aanbod(page)).toHaveCount(0);
  await expect(veld(page, 'Beschrijving')).toHaveValue('Concept van de beschrijving.');
  await herlaad(page);
  await expect(concepten(page)).toHaveCount(0);

  // "Niet opslaan" in the question removes the draft too.
  await stroom(page);
  await veld(page, 'Beschrijving').fill('Niet opslaan.');
  await page.waitForTimeout(600);
  await naar(page, 'Overzicht');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Niet opslaan' }).click();
  await kop(page, 'Overzicht');
  await herlaad(page);
  await expect(concepten(page)).toHaveCount(0);

  // A new requirement: the draft keeps the form, back to it from the overview.
  await naar(page, 'Eisen');
  await werkvlak(page).getByRole('button', { name: 'Eis toevoegen' }).click();
  await kop(page, 'Nieuwe kwaliteitseis');
  await veld(page, 'Doel').fill('Een doel dat nog niet is opgeslagen.');
  await page.waitForTimeout(600);
  await herlaad(page);
  await concepten(page).getByRole('link', { name: 'De nieuwe kwaliteitseis' }).click();
  await kop(page, 'Nieuwe kwaliteitseis');
  await aanbod(page).getByRole('button', { name: 'Wijzigingen herstellen' }).click();
  await expect(veld(page, 'Doel')).toHaveValue('Een doel dat nog niet is opgeslagen.');
  await naar(page, 'Overzicht');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Niet opslaan' }).click();

  expect(fouten).toEqual([]);
});

test('sluiten van het tabblad direct na het typen bewaart het concept; alleen bij de eigen specificatie', async ({ context }) => {
  test.setTimeout(120_000);
  let page = await context.newPage();
  const fouten = bewaak(page);
  await page.goto('/');
  await page.locator('#open-map').setInputFiles(VOORBEELD);
  await kop(page, 'Overzicht');
  await naar(page, 'Afspraak');
  await kop(page, 'Afspraak');
  await veld(page, 'Titel').fill('Titel bij het sluiten');
  // At once, before the regular save of the draft: the tab closes (pagehide).
  await page.close({ runBeforeUnload: true });

  page = await context.newPage();
  fouten.push(...bewaak(page));
  await page.goto('/');
  // Another specification has no drafts of this one.
  await veld(page, 'Naam').fill('Andere specificatie');
  await page.getByRole('button', { name: 'Nieuwe specificatie' }).click();
  await kop(page, 'Overzicht');
  await expect(concepten(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Specificatie sluiten' }).click();

  await page.getByRole('region', { name: 'Laatst geopend' }).getByRole('button', { name: 'Specificatie Diertransport', exact: true }).click();
  await kop(page, 'Overzicht');
  await concepten(page).getByRole('link', { name: 'De afspraak' }).click();
  await kop(page, 'Afspraak');
  await aanbod(page).getByRole('button', { name: 'Wijzigingen herstellen' }).click();
  await expect(veld(page, 'Titel')).toHaveValue('Titel bij het sluiten');
  expect(fouten).toEqual([]);
});
