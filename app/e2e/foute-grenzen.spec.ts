import { expect, test, type Page } from '@playwright/test';

// DM-047 (Klaar als: the UI shows the message at the field). A bound that is no number, or a
// lower bound above the upper bound, gets a message at its own field while typing and after
// saving; saving itself works (PSA 8.1, melden niet tegenhouden).
test.use({ actionTimeout: 15_000 });

const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;
/** Optional screenshots for review (DM_SCHERMAFDRUKKEN=<map>), at device scale 2. */
async function foto(page: Page, naam: string) {
  if (SCHERMAFDRUKKEN) await page.screenshot({ path: `${SCHERMAFDRUKKEN}/${naam}.png`, fullPage: true });
}
test.use({ deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1 });

const werkvlak = (page: Page) => page.locator('main#werkvlak');
const kop = (page: Page, naam: string) => werkvlak(page).getByRole('heading', { level: 2, name: naam, exact: true });
const veld = (page: Page, label: string) => werkvlak(page).getByLabel(label, { exact: true });
const opslaan = (page: Page) => werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();

async function naar(page: Page, onderdeel: string) {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
  await expect(kop(page, onderdeel)).toBeVisible();
}

test('een foute grens krijgt een melding bij het veld, tijdens het typen en na opslaan (DM-047)', async ({ page }) => {
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  await page.goto('/');
  await page.getByLabel('Naam', { exact: true }).fill('Specificatie Transport');
  await page.getByRole('button', { name: 'Nieuwe specificatie' }).click();
  await expect(kop(page, 'Overzicht')).toBeVisible();

  // An attribute that comes in with a stream, so a requirement can test it (PSA 4.2).
  await naar(page, 'Gegevens');
  await page.getByRole('button', { name: 'Gegevensverzameling toevoegen' }).click();
  await veld(page, 'Naam').fill('Transport');
  await veld(page, 'Definitie').fill('Eén transport.');
  await opslaan(page);
  await expect(kop(page, 'Gegevensverzameling Transport')).toBeVisible();
  await naar(page, 'Gegevens');
  await page.getByRole('button', { name: 'Attribuut toevoegen aan Transport', exact: true }).click();
  await veld(page, 'Naam').fill('Aantal dieren');
  await veld(page, 'Definitie').fill('Het aantal dieren van het transport.');
  await veld(page, 'Datatype').selectOption({ label: 'Geheel getal' });
  await opslaan(page);
  await expect(kop(page, 'Attribuut Aantal dieren')).toBeVisible();
  await werkvlak(page).getByRole('button', { name: 'Stroom toevoegen' }).click();
  await expect(kop(page, 'Nieuwe stroom')).toBeVisible();
  await veld(page, 'Naam').fill('Transportbericht');
  await opslaan(page);
  await expect(kop(page, 'Attribuut Aantal dieren')).toBeVisible();

  // The requirement form: "abc" as lower bound, the finding of the usability review (B3).
  await werkvlak(page).getByRole('button', { name: 'Eis toevoegen', exact: true }).click();
  await expect(kop(page, 'Nieuwe kwaliteitseis')).toBeVisible();
  await veld(page, '2. Soort controle').selectOption({ label: 'Bereikcontrole' });
  const onder = werkvlak(page).getByLabel(/^Ondergrens \(telt mee\)/);
  const boven = werkvlak(page).getByLabel(/^Bovengrens \(telt mee\)/);
  const geenGetal = /Deze grens is geen getal en geen datum/;
  await onder.fill('abc');
  await boven.fill('500');
  // While typing: at the lower bound, not at the upper bound.
  await expect(onder).toHaveAccessibleDescription(geenGetal);
  await expect(boven).not.toHaveAccessibleDescription(geenGetal);
  await foto(page, 'dm-047-1-geen-getal');

  // A number that is too high: the message changes to the order of the bounds.
  await onder.fill('600');
  await expect(onder).toHaveAccessibleDescription(/De ondergrens ligt niet onder de bovengrens/);
  await expect(onder).not.toHaveAccessibleDescription(geenGetal);
  await foto(page, 'dm-047-2-volgorde');

  // Saving works and keeps the message at the field, once.
  await onder.fill('abc');
  await veld(page, '4. Naam').fill('Aantal binnen bereik');
  await opslaan(page);
  await expect(kop(page, 'Kwaliteitseis Aantal binnen bereik')).toBeVisible();
  await expect(onder).toHaveValue('abc');
  await expect(onder).toHaveAccessibleDescription(geenGetal);
  await expect(werkvlak(page).locator('.veldmeldingen li').filter({ hasText: geenGetal })).toHaveCount(1);

  // A good bound: the message disappears.
  await onder.fill('1');
  await expect(onder).not.toHaveAccessibleDescription(geenGetal);
  await opslaan(page);
  await expect(werkvlak(page).locator('.veldmeldingen li').filter({ hasText: geenGetal })).toHaveCount(0);
  await foto(page, 'dm-047-3-goed');
  expect(fouten).toEqual([]);
});
