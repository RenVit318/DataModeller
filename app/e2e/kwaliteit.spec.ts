import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-065 (Klaar als): the Kwaliteit screen shows the 9 NORA dimensions and 32 quality attributes
// from keuzelijsten.ttl, the requirements of the specification per quality attribute and the
// prepared requirements; a prepared requirement that can be made now opens a filled-in form that
// gives a valid requirement once the tested attribute is chosen; one that cannot yet is greyed
// out with what is missing. On an upright tablet (768×1024), with 44 px touch targets.
const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'];
const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;

test.use({ deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1, viewport: { width: 768, height: 1024 } });

async function foto(page: Page, naam: string) {
  if (!SCHERMAFDRUKKEN) return;
  // A full-page picture repeats the sticky header and message bar; keep them in place.
  await page.addStyleTag({ content: '.kopbalk, .meldingenregel { position: static !important; }' });
  await page.screenshot({ path: `${SCHERMAFDRUKKEN}/${naam}.png`, fullPage: true });
}

let code = '';
test.beforeAll(async () => {
  code = await bundel(new URL('browser/export.ts', import.meta.url));
});

const werkvlak = (page: Page) => page.locator('main#werkvlak');
const nav = (page: Page) => page.getByRole('navigation', { name: 'Onderdelen' });
const dimensies = (page: Page) => werkvlak(page).getByRole('list', { name: 'Dimensies' }).getByRole('button');
const attributen = (page: Page) => werkvlak(page).getByRole('list', { name: /^Kwaliteitsattributen van / }).getByRole('button');
const voorbeeld = (page: Page, code: string) => werkvlak(page).getByRole('list', { name: 'Voorbeelden om mee te beginnen' }).getByRole('listitem').filter({ has: page.locator('.code').getByText(code, { exact: true }) });

/** Elements smaller than the touch target, as "text (height)". */
const teKlein = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('nav a, main button, main input[type="text"], main select')]
      .filter((e) => e.offsetParent !== null)
      .map((e) => ({ tekst: (e.textContent || e.id).trim().slice(0, 40), hoogte: e.getBoundingClientRect().height }))
      .filter((e) => e.hoogte < 44)
      .map((e) => `${e.tekst} (${Math.round(e.hoogte)})`),
  );

async function toon(page: Page, baseURL: string | undefined) {
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') fouten.push(m.text());
  });
  await page.route(`${baseURL ?? ''}/__dm065/werkruimte.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm065/werkruimte.js', type: 'module' });
  await page.waitForFunction(() => typeof window.toonWerkruimte === 'function');
  await page.evaluate(([pk, wb]) => window.toonWerkruimte(pk, wb), [pakket, werkbestand] as const);
  await nav(page).getByRole('link', { name: /^Kwaliteit/ }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: 'Kwaliteit volgens NORA' })).toBeVisible();
  return fouten;
}

test('negen dimensies en 32 kwaliteitsattributen, met de eisen van het voorbeeld', async ({ page, baseURL }) => {
  const fouten = await toon(page, baseURL);
  await expect(dimensies(page)).toHaveCount(9);
  await expect(dimensies(page).locator('.tegel-naam')).toHaveText([
    'Juistheid',
    'Compleetheid',
    'Validiteit',
    'Consistentie',
    'Actualiteit',
    'Precisie',
    'Plausibiliteit',
    'Traceerbaarheid',
    'Begrijpelijkheid',
  ]);
  await foto(page, 'dm-065-1-dimensies');
  expect(await teKlein(page)).toEqual([]);

  let totaal = 0;
  for (const knop of await dimensies(page).all()) {
    await knop.click();
    await expect(knop).toHaveAttribute('aria-pressed', 'true');
    totaal += await attributen(page).count();
  }
  expect(totaal).toBe(32);

  // Validiteit: the range requirement of the example is under Domeinvaliditeit.
  await dimensies(page).filter({ hasText: 'Validiteit' }).click();
  await expect(dimensies(page).filter({ hasText: 'Validiteit' })).toContainText('1 eis');
  // The register check of the example points to Referentiële integriteit, which NORA puts under Consistentie.
  await expect(dimensies(page).filter({ hasText: 'Consistentie' })).toContainText('1 eis');
  await attributen(page).filter({ hasText: 'Domeinvaliditeit' }).click();
  await expect(werkvlak(page).getByRole('link', { name: 'Aantal dieren binnen bereik' })).toBeVisible();
  await expect(voorbeeld(page, 'VA-3')).toContainText('Kan nu');
  await expect(voorbeeld(page, 'VA-4')).toContainText('Bij het attribuut');
  await foto(page, 'dm-065-2-domeinvaliditeit');
  expect(await teKlein(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);

  // Plausibiliteit: a requirement on a computed attribute cannot be made yet; greyed out, with why.
  await dimensies(page).filter({ hasText: 'Plausibiliteit' }).click();
  await attributen(page).filter({ hasText: 'Waarschijnlijkheid' }).click();
  await expect(werkvlak(page).getByRole('link', { name: 'Gewicht per dier plausibel' })).toBeVisible();
  const pl2 = voorbeeld(page, 'PL-2');
  await expect(pl2).toContainText('Kan nog niet');
  await expect(pl2).toContainText('Wat ontbreekt:');
  await expect(pl2.getByRole('button')).toHaveCount(0);
  await foto(page, 'dm-065-3-waarschijnlijkheid');
  expect(fouten).toEqual([]);
});

test('een voorbereide eis opent een ingevuld eisformulier en wordt een geldige eis', async ({ page, baseURL }) => {
  const fouten = await toon(page, baseURL);
  await dimensies(page).filter({ hasText: 'Precisie' }).click();
  await attributen(page).filter({ hasText: 'Opslagprecisie' }).click();
  await expect(werkvlak(page).getByText('Nog geen eisen bij opslagprecisie.')).toBeVisible();
  await voorbeeld(page, 'PR-3').getByRole('button', { name: 'Gebruik deze eis PR-3' }).click();

  await expect(werkvlak(page).getByRole('heading', { level: 2, name: 'Nieuwe kwaliteitseis' })).toBeVisible();
  await expect(werkvlak(page).getByRole('note', { name: 'Voorbereide eis PR-3' })).toBeVisible();
  const veld = (label: string) => werkvlak(page).getByLabel(label, { exact: true });
  await expect(veld('2. Soort controle').locator('option:checked')).toHaveText('Formaatcontrole');
  await expect(veld('Patroon')).toHaveValue('^-?[0-9]+(\\.[0-9]{1,2})?$');
  await expect(veld('Dimensie').locator('option:checked')).toHaveText('Opslagprecisie');
  await expect(werkvlak(page).getByRole('radio', { name: /Waarschuwing/ })).toBeChecked();
  await expect(veld('4. Naam')).toHaveValue('Aantal decimalen');
  await expect(veld('Melding')).toHaveValue('De waarde heeft te veel decimalen.');

  await veld('1. Getoetst attribuut').selectOption({ label: 'Totaalgewicht' });
  await expect(werkvlak(page).getByRole('region', { name: '5. In gewone taal' })).toContainText('totaalgewicht');
  await foto(page, 'dm-065-4-ingevuld-formulier');
  await werkvlak(page).getByRole('button', { name: 'Opslaan' }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: 'Kwaliteitseis Aantal decimalen' })).toBeVisible();
  // Valid: nothing is wrong; what is left are the two test cases every new requirement still
  // needs (PSA 4.6), under "Nog te doen" since DM-050.
  await expect(werkvlak(page).getByRole('region', { name: 'Meldingen', exact: true })).toHaveCount(0);
  const teDoen = werkvlak(page).getByRole('region', { name: 'Nog te doen' }).getByRole('listitem');
  await expect(teDoen).toHaveText([/geen testgeval dat moet falen.*nodig voor de export/, /geen testgeval dat moet slagen.*nodig voor de export/]);

  // Back on the Kwaliteit screen the new requirement counts and is listed.
  await nav(page).getByRole('link', { name: /^Kwaliteit/ }).click();
  await dimensies(page).filter({ hasText: 'Precisie' }).click();
  await expect(attributen(page).filter({ hasText: 'Opslagprecisie' })).toContainText('1 eis');
  await attributen(page).filter({ hasText: 'Opslagprecisie' }).click();
  await expect(werkvlak(page).getByRole('link', { name: 'Aantal decimalen' })).toBeVisible();
  await foto(page, 'dm-065-5-na-opslaan');
  expect(fouten).toEqual([]);
});
