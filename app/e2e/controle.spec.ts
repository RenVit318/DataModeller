import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import type { Melding } from '../src/lib/diensten';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-014 (Klaar als: shows the outcomes of the example, with a table and a text summary).
// The control overview and the table of streams and attributes run in Chromium with the real
// services on the example Diertransport; see e2e/browser/controle.ts for the two stand-ins.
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

const melding = (sleutel: string, oordeel: Melding['oordeel'], soort: Melding['plek']['soort'], naam: string, tekst: string, blokkeert: boolean): Melding => ({
  sleutel,
  oordeel,
  tekst,
  tekstBijVeld: tekst,
  plek: { soort, id: `x-${sleutel}`, naam },
  blokkeertExport: blokkeert,
});

async function toon(page: Page, baseURL: string | undefined, p: Record<string, string>, meldingen: Melding[] = []) {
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
  await page.evaluate(([pk, w, m]) => window.toonControle(pk, w, m), [p, werkbestand, meldingen] as const);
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
  if (SCHERMAFDRUKKEN) await page.locator('section.controle').screenshot({ path: `${SCHERMAFDRUKKEN}/afhankelijkheden.png` });
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'Testuitkomsten' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(meldingenTab).toBeFocused();
  expect(fouten).toEqual([]);
});

test('meldingen: samenvatting, sorteren op oordeel en onderdeel, Ga naar (PSA 8.7)', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const meldingen = [
    melding('info', 'Informatie', 'attribuut', 'Diernummer', 'Het attribuut Diernummer heeft geen eenheid nodig.', false),
    melding('testgeval-ontbreekt', 'Waarschuwing', 'eis', 'Aantal dieren binnen bereik', 'De eis Aantal dieren binnen bereik heeft geen testgeval dat moet falen. Voeg er een toe, bijvoorbeeld met 0 dieren.', false),
    melding('kringloop', 'Blokkade', 'afleidingsregel', 'Gemiddeld gewicht per dier', 'De afleidingsregel Gemiddeld gewicht per dier steunt op zichzelf.', true),
  ];
  const { fouten } = await toon(page, baseURL, pakket, meldingen);
  const sectie = page.locator('section.controle');
  await expect(sectie.getByRole('listitem').filter({ hasText: 'Blokkade' })).toHaveText('⛔ Blokkade: 1');
  const paneel = page.getByRole('tabpanel', { name: 'Meldingen' });
  const oordelen = () => paneel.getByRole('row').locator('td:first-child').allInnerTexts();
  await expect.poll(oordelen).toEqual(['⛔ Blokkade', '⚠ Waarschuwing', 'ℹ Informatie']);
  await paneel.getByLabel('Sorteren op').selectOption('onderdeel');
  await expect.poll(oordelen).toEqual(['ℹ Informatie', '⚠ Waarschuwing', '⛔ Blokkade']);
  await expect(paneel.getByRole('row', { name: /steunt op zichzelf/ })).toContainText('Houdt de export tegen');
  await paneel.getByRole('button', { name: 'Ga naar: Gemiddeld gewicht per dier' }).click();
  expect(await page.evaluate(() => window.gaNaarGeklikt)).toEqual(['Gemiddeld gewicht per dier']);
  if (SCHERMAFDRUKKEN) await sectie.screenshot({ path: `${SCHERMAFDRUKKEN}/meldingen.png` });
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
