import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-014 (Klaar als: shows the outcomes of the example, with a table and a text summary).
// The control overview and the table of streams and attributes run in Chromium with the real
// services on the example Diertransport.
const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'];
const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;

// Screenshots for a person are taken at device scale 2.
test.use({ deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1 });

let code = '';
test.beforeAll(async () => {
  code = await bundel(new URL('browser/controle.ts', import.meta.url));
});

async function toon(page: Page, baseURL: string | undefined, p: Record<string, string>) {
  const basis = baseURL ?? '';
  const extern: string[] = [];
  const fouten: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(basis)) extern.push(r.url());
  });
  page.on('pageerror', (e) => fouten.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') fouten.push(m.text());
  });
  await page.route(`${basis}/__dm014/controle.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm014/controle.js', type: 'module' });
  await page.waitForFunction(() => typeof window.toonControle === 'function');
  await page.evaluate(([pk, w]) => window.toonControle(pk, w), [p, werkbestand] as const);
  return { extern, fouten };
}

test('tabel stromen en attributen van het voorbeeld, met samenvatting (PSA 8.4)', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const { extern, fouten } = await toon(page, baseURL, pakket);
  const sectie = page.getByRole('region', { name: 'Stromen en attributen' }).first();
  await expect(page.getByText('6 attributen: 3 doorgeleverd, 2 alleen input en 1 berekend. 1 attribuut komt binnen via een opvraging.')).toBeVisible();
  const tabel = sectie.getByRole('table');
  await expect(tabel.getByRole('row')).toHaveCount(7);
  const berekend = tabel.getByRole('row', { name: /Gemiddeld gewicht per dier/ });
  await expect(berekend.getByRole('cell').nth(0)).toHaveText('Geen stroom');
  await expect(berekend.getByRole('cell').nth(1)).toHaveText('Ja');
  await expect(berekend.getByRole('cell').nth(2)).toHaveText('ƒ Berekend');
  await expect(berekend.getByRole('cell').nth(3)).toHaveText(
    'Komt via geen enkele stroom binnen en staat in het dataproduct. Wordt berekend met de afleidingsregel Gemiddeld gewicht per dier.',
  );
  await expect(tabel.getByRole('row', { name: /Dier bestaat in register/ })).toContainText('extern: Opvraging');
  if (SCHERMAFDRUKKEN) await sectie.screenshot({ path: `${SCHERMAFDRUKKEN}/stromen-en-attributen.png` });
  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});

test('testuitkomsten van het voorbeeld: 9 van 9 geslaagd, gemeld zonder de focus te verplaatsen (PSA 8.6, 8.7, 8.9)', async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  const { extern, fouten } = await toon(page, baseURL, pakket);
  await page.getByRole('tab', { name: 'Testuitkomsten' }).click();
  const paneel = page.getByRole('tabpanel', { name: 'Testuitkomsten' });
  await expect(paneel.getByRole('status')).toHaveText('De testgevallen zijn nog niet gedraaid.');
  await paneel.getByRole('button', { name: 'Alle testgevallen draaien' }).click();
  await expect(paneel.getByRole('status')).toHaveText('9 van 9 testgevallen geslaagd', { timeout: 120_000 });
  const tabel = paneel.getByRole('table');
  await expect(tabel.getByRole('cell').filter({ hasText: '✔ Geslaagd' })).toHaveCount(9);
  // The focus stays on the button while the outcome is announced (PSA 8.9).
  await expect(paneel.getByRole('button', { name: 'Alle testgevallen draaien' })).toBeFocused();
  if (SCHERMAFDRUKKEN) await page.locator('section.controle').screenshot({ path: `${SCHERMAFDRUKKEN}/testuitkomsten.png` });
  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});

test('een strengere eis: twee testgevallen mislukt, met het verschil in gewone taal (mutatie)', async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  const streng = { ...pakket, 'shapes.ttl': (pakket['shapes.ttl'] ?? '').replace('sh:maxInclusive 500', 'sh:maxInclusive 20') };
  await toon(page, baseURL, streng);
  await page.getByRole('tab', { name: 'Testuitkomsten' }).click();
  const paneel = page.getByRole('tabpanel', { name: 'Testuitkomsten' });
  await paneel.getByRole('button', { name: 'Alle testgevallen draaien' }).click();
  await expect(paneel.getByRole('status')).toHaveText('7 van 9 testgevallen geslaagd', { timeout: 120_000 });
  const mislukt = paneel.getByRole('row').filter({ hasText: '✘ Mislukt' });
  await expect(mislukt).toHaveCount(2);
  await expect(mislukt.first()).toContainText('Niet verwacht was een melding van');
  if (SCHERMAFDRUKKEN) await page.locator('section.controle').screenshot({ path: `${SCHERMAFDRUKKEN}/testuitkomsten-mislukt.png` });
});

test('afhankelijkheden van het voorbeeld en de tabbladen met het toetsenbord (PSA 8.7, 8.9)', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const { fouten } = await toon(page, baseURL, pakket);
  const meldingenTab = page.getByRole('tab', { name: 'Meldingen' });
  await meldingenTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Afhankelijkheden' })).toBeFocused();
  await expect(page.getByRole('tab', { name: 'Afhankelijkheden' })).toHaveAttribute('aria-selected', 'true');
  const paneel = page.getByRole('tabpanel', { name: 'Afhankelijkheden' });
  const tabel = paneel.getByRole('table');
  await expect(tabel.getByRole('row', { name: /^Gemiddeld gewicht per dier/ }).getByRole('cell').first()).toHaveText(
    'Aantal dieren, Totaalgewicht, Aantal dieren binnen bereik',
  );
  await expect(tabel.getByRole('row', { name: /^Aantal dieren binnen bereik/ }).getByRole('cell').nth(2)).toHaveText(
    'Gewicht per dier plausibel, Gemiddeld gewicht per dier',
  );
  await expect(tabel.getByRole('row', { name: /^Gemiddeld gewicht per dier/ }).getByRole('cell').nth(2)).toHaveText('Gewicht per dier plausibel');
  await expect(paneel.locator('p.samenvatting')).toHaveText(
    '3 eisen en 1 afleidingsregel. 3 steunen op een andere eis, definitie of afleidingsregel; 1 steunt nergens op. ' +
      'Op Aantal dieren binnen bereik steunen de meeste eisen en regels: 2. Er is geen kringloop.',
  );
  if (SCHERMAFDRUKKEN) await page.locator('section.controle').screenshot({ path: `${SCHERMAFDRUKKEN}/afhankelijkheden.png` });
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'Testuitkomsten' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(meldingenTab).toBeFocused();
  expect(fouten).toEqual([]);
});

test('meldingen van het voorbeeld, ook na een wijziging; sorteren en Ga naar (PSA 8.7)', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const { extern, fouten } = await toon(page, baseURL, pakket);
  const sectie = page.locator('section.controle');
  await expect(sectie.getByText('Geen meldingen; de export kan.')).toBeVisible();
  const paneel = page.getByRole('tabpanel', { name: 'Meldingen' });
  await expect(paneel).toContainText('Er zijn geen meldingen.');

  // Removing two test cases through the services: the screen follows the change (API 1 point 8).
  const opgeslagen = await page.evaluate(() =>
    window.verwijderTestgevallen(['Een transport zonder dieren', '1200 kg verdeeld over 4 dieren geeft 300 kg per dier']),
  );
  expect(opgeslagen).toEqual(['Opgeslagen; 1 nieuwe melding', 'Opgeslagen; 1 nieuwe melding']);
  await expect(sectie.getByText('1 blokkade en 1 waarschuwing; de export is geblokkeerd.')).toBeVisible();
  await expect(sectie.getByRole('listitem').filter({ hasText: 'Blokkade' })).toHaveText('⛔ Blokkade: 1');
  const rijen = paneel.getByRole('row');
  await expect(rijen).toHaveCount(3);
  const blokkade = rijen.filter({ hasText: 'De eis heeft geen testgeval dat moet falen.' });
  await expect(blokkade).toContainText('⛔ Blokkade');
  await expect(blokkade).toContainText('Kwaliteitseis: Aantal dieren binnen bereik');
  await expect(blokkade).toContainText('Houdt de export tegen');
  await expect(rijen.filter({ hasText: 'De afleidingsregel heeft geen testgeval.' })).toContainText('Geen bezwaar');

  const kolom = (n: number) => paneel.locator('tbody tr').locator(`td:nth-child(${n})`).allInnerTexts();
  await expect.poll(() => kolom(1)).toEqual(['⛔ Blokkade', '⚠ Waarschuwing']);
  await paneel.getByLabel('Sorteren op').selectOption('onderdeel');
  await expect.poll(() => kolom(3)).toEqual(['Kwaliteitseis: Aantal dieren binnen bereik', 'Afleidingsregel: Gemiddeld gewicht per dier']);

  await paneel.getByRole('button', { name: 'Testgeval toevoegen: Gemiddeld gewicht per dier' }).click();
  expect(await page.evaluate(() => window.gaNaarGeklikt)).toEqual(['Gemiddeld gewicht per dier']);
  if (SCHERMAFDRUKKEN) await sectie.screenshot({ path: `${SCHERMAFDRUKKEN}/meldingen.png` });
  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});

test('werkt op 320 pixels breed zonder horizontaal te scrollen, behalve in de tabellen (PSA 8.9)', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 320, height: 800 });
  await toon(page, baseURL, pakket);
  await expect(page.getByRole('table').first()).toBeVisible();
  const breedte = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(breedte).toBeLessThanOrEqual(320);
});
