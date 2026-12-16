import { expect, test, type Page } from '@playwright/test';

// DM-045 (Klaar als: from an empty specification to an attribute with a quality requirement via
// the button on the attribute screen, without a dead-end form; the attribute field always
// shows the stored value). A requirement tests what comes in (PSA 4.2, 8.5), so an attribute
// without a stream first gets one, from its own screen (PSA 8.1, N3).
test.use({ actionTimeout: 15_000 });

const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;
/** Optional screenshots for review (DM_SCHERMAFDRUKKEN=<map>), at device scale 2. */
async function foto(page: Page, naam: string) {
  if (SCHERMAFDRUKKEN) await page.screenshot({ path: `${SCHERMAFDRUKKEN}/${naam}.png`, fullPage: true });
}
test.use({ deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1 });

const status = (page: Page) => page.locator('.meldingenregel [role="status"]');
const werkvlak = (page: Page) => page.locator('main#werkvlak');
const kop = (page: Page, naam: string) => werkvlak(page).getByRole('heading', { level: 2, name: naam, exact: true });
const veld = (page: Page, label: string) => werkvlak(page).getByLabel(label, { exact: true });

async function naar(page: Page, onderdeel: string) {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
  await expect(kop(page, onderdeel)).toBeVisible();
}

async function attribuut(page: Page, naam: string) {
  await naar(page, 'Gegevens');
  await page.getByRole('button', { name: 'Attribuut toevoegen aan Transport', exact: true }).click();
  await veld(page, 'Naam').fill(naam);
  await veld(page, 'Definitie').fill(`De ${naam.toLowerCase()} van het transport.`);
  await veld(page, 'Datatype').selectOption({ label: 'Geheel getal' });
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, `Attribuut ${naam}`)).toBeVisible();
}

/** The requirement form, opened from the attribute screen: the tested attribute is filled in. */
async function eisVanaf(page: Page, attr: string, naam: string) {
  await werkvlak(page).getByRole('button', { name: 'Eis toevoegen', exact: true }).click();
  await expect(kop(page, 'Nieuwe kwaliteitseis')).toBeVisible();
  const getoetst = veld(page, '1. Getoetst attribuut');
  await expect(getoetst.locator('option:checked')).toHaveText(attr);
  await veld(page, '2. Soort controle').selectOption({ label: 'Bereikcontrole' });
  await werkvlak(page).getByLabel(/^Ondergrens \(telt mee\)/).fill('1');
  await veld(page, '4. Naam').fill(naam);
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, `Kwaliteitseis ${naam}`)).toBeVisible();
  await expect(getoetst.locator('option:checked')).toHaveText(attr);
}

test('een eis toevoegen vanaf een attribuut zonder stroom loopt niet dood (DM-045)', async ({ page }) => {
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  await page.goto('/');
  await page.getByLabel('Naam', { exact: true }).fill('Specificatie Transport');
  await page.getByRole('button', { name: 'Nieuwe specificatie' }).click();
  await expect(kop(page, 'Overzicht')).toBeVisible();

  await naar(page, 'Gegevens');
  await page.getByRole('button', { name: 'Gegevensverzameling toevoegen' }).click();
  await veld(page, 'Naam').fill('Transport');
  await veld(page, 'Definitie').fill('Eén transport.');
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(kop(page, 'Gegevensverzameling Transport')).toBeVisible();

  // 1. No stream yet: no "Eis toevoegen" that leads to an empty field, but the way via a stream.
  await attribuut(page, 'Aantal dieren');
  await expect(werkvlak(page).getByRole('button', { name: 'Eis toevoegen', exact: true })).toHaveCount(0);
  await expect(werkvlak(page).getByText('Dit attribuut zit nog in geen enkele stroom.')).toBeVisible();
  await foto(page, 'dm-045-1-geen-stroom');
  await werkvlak(page).getByRole('button', { name: 'Stroom toevoegen' }).click();
  await expect(kop(page, 'Nieuwe stroom')).toBeVisible();
  await expect(werkvlak(page).getByRole('checkbox', { name: 'Aantal dieren' })).toBeChecked();
  await veld(page, 'Naam').fill('Transportbericht');
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  // Back on the attribute, which now comes in.
  await expect(kop(page, 'Attribuut Aantal dieren')).toBeVisible();
  await expect(status(page)).toContainText('je kunt nu een eis toevoegen', { ignoreCase: true });
  await eisVanaf(page, 'Aantal dieren', 'Minstens één dier');

  // 2. A stream exists: put the attribute in it without leaving the screen.
  await attribuut(page, 'Aantal kooien');
  await expect(werkvlak(page).getByRole('button', { name: 'Eis toevoegen', exact: true })).toHaveCount(0);
  await expect(veld(page, 'Komt binnen via')).toHaveValue(/.+/); // the only stream is chosen beforehand
  await foto(page, 'dm-045-2-opnemen-in-stroom');
  await werkvlak(page).getByRole('button', { name: 'Opnemen in stroom' }).click();
  const knop = werkvlak(page).getByRole('button', { name: 'Eis toevoegen', exact: true });
  await expect(knop).toBeFocused();
  await expect(status(page)).toContainText('komt nu binnen via Transportbericht');
  await eisVanaf(page, 'Aantal kooien', 'Minstens één kooi');

  // 3. The stored value stays visible when its attribute no longer comes in.
  await naar(page, 'Stromen');
  await werkvlak(page).getByRole('link', { name: 'Transportbericht' }).click();
  await werkvlak(page).getByRole('checkbox', { name: 'Aantal kooien' }).uncheck();
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(status(page)).toContainText('Opgeslagen');
  await naar(page, 'Eisen');
  await werkvlak(page).getByRole('link', { name: 'Minstens één kooi' }).click();
  await expect(kop(page, 'Kwaliteitseis Minstens één kooi')).toBeVisible();
  await expect(veld(page, '1. Getoetst attribuut').locator('option:checked')).toHaveText('Aantal kooien (komt via geen stroom binnen)');
  await foto(page, 'dm-045-3-opgeslagen-waarde');

  expect(fouten).toEqual([]);
});
