import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-072 (Klaar als): the hint at Soort controle names the stream and the reason why only
// Externe beoordeling fits a requested attribute. Runs in Chromium on the example Diertransport.
const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'];
const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;
test.use({ actionTimeout: 15_000, viewport: { width: 768, height: 1024 }, deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1 });

const werkvlak = (page: Page) => page.locator('main#werkvlak');
const kop = (page: Page, naam: string) => werkvlak(page).getByRole('heading', { level: 2, name: naam, exact: true });
const veld = (page: Page, label: string) => werkvlak(page).getByLabel(label, { exact: true });

async function naar(page: Page, onderdeel: string) {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
  await expect(kop(page, onderdeel)).toBeVisible();
}

test('uitleg waarom bij een opgevraagd attribuut alleen Externe beoordeling past (DM-072)', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  const code = await bundel(new URL('browser/export.ts', import.meta.url));
  await page.route(`${baseURL ?? ''}/__dm072/werkruimte.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm072/werkruimte.js', type: 'module' });
  await page.waitForFunction(() => typeof window.toonWerkruimte === 'function');
  await page.evaluate(([pk, wb]) => window.toonWerkruimte(pk, wb), [pakket, werkbestand] as const);

  await naar(page, 'Eisen');
  await werkvlak(page).getByRole('button', { name: 'Eis toevoegen' }).click();
  const soort = veld(page, '2. Soort controle');

  // A requested attribute: the hint names the stream, the reason and where Referentiecontrole fits.
  await veld(page, '1. Getoetst attribuut').selectOption({ label: 'Dier bestaat in register' });
  await expect(soort.locator('option:not([value=""])')).toHaveText(['Externe beoordeling']);
  await expect(soort).toHaveAccessibleDescription(/‘Dier bestaat in register’ zit niet in het bericht van de leverancier/);
  await expect(soort).toHaveAccessibleDescription(/via de stroom ‘Opvraging I&R-register’/);
  await expect(soort).toHaveAccessibleDescription(/Daarom past hier alleen ‘Externe beoordeling’\./);
  await expect(soort).toHaveAccessibleDescription(/Kies dan dat attribuut uit het bericht en ‘Referentiecontrole’\./);
  if (SCHERMAFDRUKKEN) await page.screenshot({ path: `${SCHERMAFDRUKKEN}/dm-072-uitleg.png` });

  // An attribute from the message keeps the short line.
  await veld(page, '1. Getoetst attribuut').selectOption({ label: 'Aantal dieren' });
  await expect(soort).toHaveAccessibleDescription(/^Alleen de soorten die bij Aantal dieren passen\./);
  expect(fouten).toEqual([]);
});
