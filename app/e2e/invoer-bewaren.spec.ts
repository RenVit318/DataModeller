import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';

// DM-046 (Klaar als: filled-in but unsaved fields are not lost unless the user chooses so,
// on every form, without a browser dialog). Leaving a form with unsaved input, by the
// navigation, a link or "Specificatie sluiten", shows a question in the work area with
// Opslaan en verder, Niet opslaan and Terug naar het formulier. Opening a stored part and
// leaving it without a change asks nothing.
const VOORBEELD = fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url));

test.use({ actionTimeout: 15_000 });

const werkvlak = (page: Page) => page.locator('main#werkvlak');
const vraag = (page: Page) => page.getByRole('alertdialog', { name: 'Wijzigingen nog niet opgeslagen' });
const status = (page: Page) => page.locator('.meldingenregel [role="status"]');
const veld = (plek: Page | Locator, label: string) => plek.getByLabel(label, { exact: true });

function bewaak(page: Page) {
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  // A browser dialog (alert, confirm, beforeunload) is not allowed (PSA 8.9).
  page.on('dialog', (d) => {
    fouten.push(`Dialoogvenster van de browser: ${d.type()} ${d.message()}`);
    void d.dismiss();
  });
  return fouten;
}

async function naar(page: Page, onderdeel: string) {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
}
async function kop(page: Page, naam: string | RegExp) {
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: naam, exact: typeof naam === 'string' })).toBeVisible();
}

async function openVoorbeeld(page: Page) {
  await page.goto('/');
  await page.locator('#open-map').setInputFiles(VOORBEELD);
  await kop(page, 'Overzicht');
}

async function nieuweSpecificatie(page: Page) {
  await page.goto('/');
  await veld(page, 'Naam').fill('Proef DM-046');
  await page.getByRole('button', { name: 'Nieuwe specificatie' }).click();
  await kop(page, 'Overzicht');
}

test('een opgeslagen onderdeel openen en verlaten vraagt niets, op elk formulier', async ({ page }) => {
  test.setTimeout(240_000);
  const fouten = bewaak(page);
  await openVoorbeeld(page);

  const schermen: { nav: string; kop: string; lijst: Locator }[] = [
    { nav: 'Stromen', kop: 'Stromen', lijst: werkvlak(page).locator('ul.stromen a') },
    { nav: 'Gegevens', kop: 'Gegevens', lijst: werkvlak(page).locator('ul.boom a') },
    { nav: 'Eisen', kop: 'Eisen', lijst: werkvlak(page).locator('ul.eisen a') },
    { nav: 'Afleidingsregels', kop: 'Afleidingsregels', lijst: werkvlak(page).locator('ol.regels a') },
    { nav: 'Testgevallen', kop: 'Testgevallen', lijst: werkvlak(page).locator('section[aria-labelledby="testgevallen-kop"] li a') },
  ];
  let bekeken = 0;
  for (const s of schermen) {
    await naar(page, s.nav);
    await kop(page, s.kop);
    const n = await s.lijst.count();
    expect(n, `onderdelen op ${s.nav}`).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      await s.lijst.nth(i).click();
      await expect(werkvlak(page).locator('form')).toBeVisible();
      // Give the form time to load and to fill in its own values.
      await page.waitForTimeout(400);
      await expect(werkvlak(page).getByText('Nog niet opgeslagen')).toHaveCount(0);
      await naar(page, s.nav);
      await expect(vraag(page)).toHaveCount(0);
      await kop(page, s.kop);
      bekeken++;
    }
  }
  // The agreement, and a new part of each kind.
  await naar(page, 'Afspraak');
  await kop(page, 'Afspraak');
  await page.waitForTimeout(400);
  await naar(page, 'Overzicht');
  await expect(vraag(page)).toHaveCount(0);
  for (const [nav, knop, nieuw] of [
    ['Stromen', 'Stroom toevoegen', 'Nieuwe stroom'],
    ['Gegevens', 'Gegevensverzameling toevoegen', 'Nieuwe gegevensverzameling'],
    ['Eisen', 'Eis toevoegen', 'Nieuwe kwaliteitseis'],
    ['Afleidingsregels', 'Afleidingsregel toevoegen', 'Nieuwe afleidingsregel'],
    ['Testgevallen', 'Testgeval toevoegen', 'Nieuw testgeval'],
  ] as const) {
    await naar(page, nav);
    await werkvlak(page).getByRole('button', { name: knop, exact: true }).click();
    await kop(page, nieuw);
    await page.waitForTimeout(400);
    await naar(page, 'Overzicht');
    await expect(vraag(page)).toHaveCount(0);
    await kop(page, 'Overzicht');
  }
  expect(bekeken).toBeGreaterThan(20);
  expect(fouten).toEqual([]);
});

test('niet-opgeslagen invoer: terug, niet opslaan, of opslaan en verder', async ({ page }) => {
  test.setTimeout(120_000);
  const fouten = bewaak(page);
  await nieuweSpecificatie(page);

  // A new data collection, left through the navigation.
  await naar(page, 'Gegevens');
  await werkvlak(page).getByRole('button', { name: 'Gegevensverzameling toevoegen' }).click();
  await kop(page, 'Nieuwe gegevensverzameling');
  await veld(page, 'Naam').fill('Diertransport');
  await expect(werkvlak(page).getByText('Nog niet opgeslagen')).toBeVisible();
  await naar(page, 'Stromen');
  await expect(vraag(page)).toBeVisible();
  await expect(vraag(page)).toContainText('de nieuwe gegevensverzameling');
  await expect(vraag(page).getByRole('button', { name: 'Opslaan en verder' })).toBeFocused();

  // Terug naar het formulier: the input is still there, the screen did not change.
  await vraag(page).getByRole('button', { name: 'Terug naar het formulier' }).click();
  await expect(vraag(page)).toHaveCount(0);
  await kop(page, 'Nieuwe gegevensverzameling');
  await expect(veld(page, 'Naam')).toHaveValue('Diertransport');

  // Escape is the same as Terug.
  await naar(page, 'Stromen');
  await expect(vraag(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(vraag(page)).toHaveCount(0);
  await expect(veld(page, 'Naam')).toHaveValue('Diertransport');

  // Opslaan en verder: saved, then on to where the user was going.
  await naar(page, 'Stromen');
  await vraag(page).getByRole('button', { name: 'Opslaan en verder' }).click();
  await kop(page, 'Stromen');
  await naar(page, 'Gegevens');
  await expect(werkvlak(page).getByRole('link', { name: 'Diertransport' })).toBeVisible();

  // An existing part, changed, left by a link on the form: Niet opslaan.
  await werkvlak(page).getByRole('link', { name: 'Diertransport' }).click();
  await kop(page, 'Gegevensverzameling Diertransport');
  await veld(page, 'Definitie').fill('Eén transport van levende dieren.');
  await werkvlak(page).getByRole('link', { name: 'Alle gegevens' }).click();
  await expect(vraag(page)).toContainText('gegevensverzameling Diertransport');
  await vraag(page).getByRole('button', { name: 'Niet opslaan' }).click();
  await kop(page, 'Gegevens');
  await expect(status(page)).toContainText('niet opgeslagen');
  await werkvlak(page).getByRole('link', { name: 'Diertransport' }).click();
  await expect(veld(page, 'Definitie')).toHaveValue('');

  // A change undone by the user is no change.
  await veld(page, 'Naam').fill('Diertransport2');
  await veld(page, 'Naam').fill('Diertransport');
  await naar(page, 'Overzicht');
  await expect(vraag(page)).toHaveCount(0);
  await kop(page, 'Overzicht');

  // Saving with the button: no question after it.
  await naar(page, 'Stromen');
  await werkvlak(page).getByRole('button', { name: 'Stroom toevoegen' }).click();
  await veld(page, 'Naam').fill('KLM');
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await kop(page, 'Stroom KLM');
  await expect(werkvlak(page).getByText('Nog niet opgeslagen')).toHaveCount(0);
  await naar(page, 'Overzicht');
  await expect(vraag(page)).toHaveCount(0);

  // The agreement, with a party typed but not added: both are kept by Opslaan en verder.
  await naar(page, 'Afspraak');
  await kop(page, 'Afspraak');
  await veld(page, 'Naam van de specificatie').fill('Specificatie Diertransport');
  await page.getByRole('button', { name: 'Nieuwe partij als leverancier' }).click();
  await veld(page, 'Naam van de nieuwe partij (leverancier)').fill('Vervoerder');
  await naar(page, 'Overzicht');
  await expect(vraag(page)).toContainText('de nieuwe partij Vervoerder en de afspraak');
  await vraag(page).getByRole('button', { name: 'Opslaan en verder' }).click();
  await kop(page, 'Overzicht');
  await naar(page, 'Afspraak');
  await expect(veld(page, 'Naam van de specificatie')).toHaveValue('Specificatie Diertransport');
  await expect(page.getByRole('region', { name: 'Partijen' }).getByRole('listitem')).toHaveText(['Vervoerder']);
  // The new party was added first, so the agreement saved it as supplier (DM-049).
  await expect(veld(page, 'Leverancier').locator('option:checked')).toHaveText('Vervoerder');

  // Deleting a changed part asks nothing.
  await naar(page, 'Stromen');
  await werkvlak(page).getByRole('link', { name: 'KLM' }).click();
  await veld(page, 'Beschrijving').fill('Wordt verwijderd.');
  await werkvlak(page).getByRole('button', { name: 'Verwijderen' }).click();
  await werkvlak(page).getByRole('button', { name: 'Ja, verwijderen' }).click();
  await kop(page, 'Stromen');
  await expect(vraag(page)).toHaveCount(0);

  expect(fouten).toEqual([]);
});

test('elk formulier vraagt bij niet-opgeslagen invoer', async ({ page }) => {
  test.setTimeout(180_000);
  const fouten = bewaak(page);
  await openVoorbeeld(page);

  /** Open a form, change one field, leave: the question must come; then back, and discard. */
  async function controleer(open: () => Promise<void>, wijzig: () => Promise<void>, wat: string | RegExp) {
    await open();
    await page.waitForTimeout(300);
    await wijzig();
    await naar(page, 'Overzicht');
    await expect(vraag(page), String(wat)).toBeVisible();
    await expect(vraag(page)).toContainText(wat);
    await vraag(page).getByRole('button', { name: 'Niet opslaan' }).click();
    await kop(page, 'Overzicht');
  }
  const kies = async (nav: string, link: string) => {
    await naar(page, nav);
    await werkvlak(page).getByRole('link', { name: link, exact: true }).first().click();
  };

  await controleer(() => naar(page, 'Afspraak'), () => veld(page, 'Titel').fill('Anders'), 'de afspraak');
  await controleer(() => kies('Stromen', 'Diertransportmelding'), () => veld(page, 'Beschrijving').fill('Anders'), 'stroom Diertransportmelding');
  await controleer(
    async () => {
      await naar(page, 'Gegevens');
      await werkvlak(page).locator('ul.boom > li > a').filter({ hasText: /^Dier$/ }).click();
    },
    () => veld(page, 'Definitie').fill('Anders'),
    'gegevensverzameling Dier',
  );
  await controleer(() => kies('Gegevens', 'Aantal dieren'), () => veld(page, 'Verplicht').uncheck(), 'attribuut Aantal dieren');
  await controleer(() => kies('Gegevens', 'Aantal dieren'), () => veld(page, 'Variabelenaam').fill('aantal'), 'attribuut Aantal dieren');
  await controleer(
    async () => {
      await naar(page, 'Eisen');
      await werkvlak(page).locator('ul.eisen a').first().click();
    },
    () => veld(page, 'Doel').fill('Anders'),
    /kwaliteitseis /,
  );
  await controleer(
    async () => {
      await naar(page, 'Afleidingsregels');
      await werkvlak(page).locator('ol.regels a').first().click();
    },
    () => veld(page, 'Naam').fill('Anders'),
    /afleidingsregel /,
  );
  await controleer(
    async () => {
      await naar(page, 'Testgevallen');
      await werkvlak(page).locator('ul.testgevallen a').first().click();
    },
    () => veld(page, 'Toelichting').fill('Anders'),
    /testgeval /,
  );
  await controleer(
    async () => {
      await naar(page, 'Testgevallen');
      await werkvlak(page).locator('ul.testgevallen a').first().click();
    },
    () => veld(page, 'Naam van de testgegevens').fill('Anders'),
    /testgeval /,
  );
  await controleer(
    async () => {
      await naar(page, 'Testgevallen');
      await werkvlak(page).locator('section[aria-labelledby="testgevallen-kop"] ul:not(.testgevallen) a').first().click();
    },
    () => veld(page, 'Naam van de testgegevens').fill('Anders'),
    /testgegevens /,
  );

  // Closing the specification asks too; Opslaan en verder saves, then closes.
  await kies('Stromen', 'Diertransportmelding');
  await veld(page, 'Beschrijving').fill('Bewaard bij het sluiten.');
  await page.getByRole('button', { name: 'Specificatie sluiten' }).click();
  await expect(vraag(page)).toContainText('stroom Diertransportmelding');
  await vraag(page).getByRole('button', { name: 'Opslaan en verder' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'DataModeller' })).toBeVisible();
  await page.getByRole('region', { name: 'Laatst geopend' }).getByRole('button').first().click();
  await kies('Stromen', 'Diertransportmelding');
  await expect(veld(page, 'Beschrijving')).toHaveValue('Bewaard bij het sluiten.');

  expect(fouten).toEqual([]);
});
