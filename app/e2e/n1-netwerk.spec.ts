import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page, type Request, test } from '@playwright/test';
import { leesMap } from '../tests/bestanden';

// DM-017, PSA N1 (in the PoC: the app makes no network requests). Only the real UI, no
// injected scripts: load the app, then take the browser offline and go through every
// screen with the example Diertransport: open the folder, every part and form, the control
// overview with all test cases, export as ZIP, reload and open again from the recent list.
// Every request the page makes is logged; the log must hold no request outside the app,
// and after loading none at all.
const voorbeeld = fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url));

function kopieVanVoorbeeld(): string {
  // A copy, so the browser reads a folder named like an exported package.
  const map = join(mkdtempSync(join(tmpdir(), 'dm017-')), 'specificatie-diertransport');
  for (const [p, t] of Object.entries(leesMap(voorbeeld))) {
    mkdirSync(dirname(join(map, p)), { recursive: true });
    writeFileSync(join(map, p), t);
  }
  return map;
}

interface Verzoek {
  fase: string;
  url: string;
  soort: string;
}

const werkvlak = (page: Page) => page.locator('#werkvlak');
const naar = async (page: Page, naam: string) => {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${naam}`) }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2 }).first()).toBeVisible();
};

test('N1: geen netwerkverzoeken; na het laden werkt elk scherm offline', async ({ page, context, baseURL }) => {
  test.setTimeout(180_000);
  const basis = baseURL ?? '';
  const verzoeken: Verzoek[] = [];
  const fouten: string[] = [];
  let fase = 'laden';
  page.on('request', (r: Request) => verzoeken.push({ fase, url: r.url(), soort: r.resourceType() }));
  page.on('requestfailed', (r) => fouten.push(`mislukt: ${r.url()} (${r.failure()?.errorText ?? ''})`));
  page.on('pageerror', (e) => fouten.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') fouten.push(m.text());
  });
  // Without the File System Access API the export is a ZIP download (as in Firefox, Safari).
  await page.addInitScript(() => {
    delete (window as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'DataModeller' })).toBeVisible();
  await page.waitForLoadState('networkidle');

  // From here on the browser has no network at all.
  fase = 'offline';
  await context.setOffline(true);

  await page.setInputFiles('#open-map', kopieVanVoorbeeld());
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: 'Overzicht' })).toBeVisible({ timeout: 60_000 });

  // Every part, and in each list the first item's form.
  for (const [deel, item] of [
    ['Afspraak', null],
    ['Stromen', 'Diertransportmelding'],
    ['Gegevens', 'Totaalgewicht'],
    ['Eisen', 'Gewicht per dier plausibel'],
    ['Afleidingsregels', 'Gemiddeld gewicht per dier'],
    ['Testgevallen', 'Een transport met 25 dieren'],
  ] as const) {
    await naar(page, deel);
    if (item) {
      await werkvlak(page).getByRole('link', { name: item, exact: true }).first().click();
      await expect(werkvlak(page).getByRole('heading', { level: 2 }).first()).toContainText(item);
    }
  }

  // Control overview: every tab, and all test cases.
  await naar(page, 'Controle');
  for (const tab of await page.getByRole('tablist', { name: 'Onderdelen van de controle' }).getByRole('tab').all()) await tab.click();
  await page.getByRole('button', { name: 'Alle testgevallen draaien' }).click();
  await expect(page.getByText('9 van 9 testgevallen geslaagd').first()).toBeVisible({ timeout: 60_000 });

  // Export and save as ZIP.
  await naar(page, 'Exporteren');
  await page.getByLabel('Versienummer van deze export').fill('2.1.1');
  await page.getByRole('button', { name: 'Testen en exporteren' }).click();
  await expect(page.getByRole('heading', { name: /Export gelukt/ })).toBeVisible({ timeout: 60_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Downloaden als ZIP' }).click()]);
  expect(download.suggestedFilename()).toBe('specificatie-diertransport-2.1.1.zip');

  // Reload (from the browser cache only: offline) and open from the recent list.
  fase = 'herladen';
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'DataModeller' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  fase = 'offline na herladen';
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Specificatie Diertransport' }).first().click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: 'Overzicht' })).toBeVisible({ timeout: 60_000 });
  await naar(page, 'Controle');
  await page.getByRole('tab', { name: 'Testuitkomsten' }).click();
  await page.getByRole('button', { name: 'Alle testgevallen draaien' }).click();
  await expect(page.getByText('9 van 9 testgevallen geslaagd').first()).toBeVisible({ timeout: 60_000 });

  const uit = process.env.DM017_NETWERKLOG;
  if (uit) writeFileSync(uit, JSON.stringify(verzoeken, null, 2));
  // blob: and data: URLs are made by the page itself (the ZIP download), not network traffic.
  const netwerk = verzoeken.filter((v) => !v.url.startsWith('blob:') && !v.url.startsWith('data:'));
  expect(netwerk.filter((v) => !v.url.startsWith(basis))).toEqual([]);
  expect(netwerk.filter((v) => v.fase.startsWith('offline'))).toEqual([]);
  expect(fouten).toEqual([]);
});
