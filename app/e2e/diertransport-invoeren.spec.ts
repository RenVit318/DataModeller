import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-012 (Klaar als: the example Diertransport can be entered completely through the UI).
// The test types the whole example into the real app, with keyboard and mouse only, in the
// order of the work (PSA 8.1). Then it checks that all nine test cases pass, that the
// specification has no messages, and that the graph the app keeps in IndexedDB is the
// example's graph, with the same renaming as the services test of DM-023.
const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'] ?? '';

const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;
/** Optional screenshots for review (DM_SCHERMAFDRUKKEN=<map>), at device scale 2. */
async function foto(page: Page, naam: string) {
  if (SCHERMAFDRUKKEN) await page.screenshot({ path: `${SCHERMAFDRUKKEN}/${naam}.png`, fullPage: true });
}
test.use({ deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1 });

// A step that cannot be done fails fast instead of waiting for the test timeout.
test.use({ actionTimeout: 15_000 });

let code = '';
test.beforeAll(async () => {
  code = await bundel(new URL('browser/vergelijk.ts', import.meta.url));
});

const status = (page: Page) => page.locator('.meldingenregel [role="status"]');
const werkvlak = (page: Page) => page.locator('main#werkvlak');

async function naar(page: Page, onderdeel: string) {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: onderdeel, exact: true })).toBeVisible();
}

async function opslaan(page: Page, kop: string) {
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: kop })).toBeVisible();
  await expect(status(page)).toContainText('Opgeslagen');
}

const veld = (plek: Page | Locator, label: string) => plek.getByLabel(label, { exact: true });

async function partij(page: Page, naam: string) {
  // DM-049: a party is added from the choice list that needs it.
  await page.getByRole('button', { name: 'Nieuwe partij als opgesteld door' }).click();
  await veld(page, 'Naam van de nieuwe partij (opgesteld door)').fill(naam);
  await page.getByRole('button', { name: 'Partij toevoegen' }).click();
  await expect(page.getByRole('region', { name: 'Partijen' }).getByRole('listitem').filter({ hasText: new RegExp(`^${naam.replace(/[&-]/g, '.')}$`) })).toHaveCount(1);
}

async function gegevensverzameling(page: Page, naam: string, definitie: string) {
  await naar(page, 'Gegevens');
  await page.getByRole('button', { name: 'Gegevensverzameling toevoegen' }).click();
  await veld(page, 'Naam').fill(naam);
  await veld(page, 'Definitie').fill(definitie);
  await opslaan(page, `Gegevensverzameling ${naam}`);
}

interface AttribuutInvoer {
  naam: string;
  definitie: string;
  gv: string;
  datatype: string;
  verplicht?: boolean;
  meer?: boolean;
  kg?: boolean;
  naar?: string;
}
async function attribuut(page: Page, a: AttribuutInvoer) {
  await naar(page, 'Gegevens');
  await page.getByRole('button', { name: `Attribuut toevoegen aan ${a.gv}`, exact: true }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: 'Nieuw attribuut' })).toBeVisible();
  await veld(page, 'Naam').fill(a.naam);
  await veld(page, 'Definitie').fill(a.definitie);
  await expect(veld(page, 'Gegevensverzameling')).toHaveValue(/.+/);
  await veld(page, 'Datatype').selectOption({ label: a.datatype });
  if (a.kg) {
    await veld(page, 'Grootheid').selectOption({ label: 'Massa' });
    await veld(page, 'Eenheid').selectOption({ label: 'kilogram (kg)' });
  }
  if (a.naar) await veld(page, 'Verwijst naar').selectOption({ label: a.naar });
  if (a.verplicht === false) await veld(page, 'Verplicht').uncheck();
  if (a.meer) await veld(page, 'Meer dan één waarde mogelijk').check();
  await opslaan(page, `Attribuut ${a.naam}`);
}

interface EisInvoer {
  attribuut: string;
  soort: string;
  parameters: Record<string, string>;
  keuzes?: Record<string, string>;
  oordeel: 'Blokkade' | 'Waarschuwing';
  dimensie: string;
  naam: string;
  doel: string;
  melding: string;
}
async function eis(page: Page, e: EisInvoer) {
  await naar(page, 'Eisen');
  await werkvlak(page).getByRole('button', { name: 'Eis toevoegen' }).click();
  await veld(page, '1. Getoetst attribuut').selectOption({ label: e.attribuut });
  await veld(page, '2. Soort controle').selectOption({ label: e.soort });
  for (const [label, waarde] of Object.entries(e.parameters)) await page.getByLabel(label).fill(waarde);
  for (const [label, waarde] of Object.entries(e.keuzes ?? {})) await veld(page, label).selectOption({ label: waarde });
  await page.getByRole('radio', { name: e.oordeel, exact: true }).check();
  await veld(page, 'Dimensie').selectOption({ label: e.dimensie });
  await veld(page, '4. Naam').fill(e.naam);
  await veld(page, 'Doel').fill(e.doel);
  await veld(page, 'Melding').fill(e.melding);
  await opslaan(page, `Kwaliteitseis ${e.naam}`);
}

type Waarden = Record<string, string>;
interface KnoopInvoer {
  sleutel: string;
  waarden: Waarden;
  janee?: Waarden;
  /** Child nodes under the attribute Dier. */
  dieren?: KnoopInvoer[];
}
/** Fill a node; `groep` is the fieldset of the node, named "<data collection> <key>". */
async function vulKnoop(page: Page, groep: Locator, k: KnoopInvoer, gv: string) {
  await groep.getByLabel('Naam van de knoop', { exact: true }).first().fill(k.sleutel);
  await groep.getByLabel('Naam van de knoop', { exact: true }).first().press('Tab');
  const nu = page.getByRole('group', { name: `${gv} ${k.sleutel}`, exact: true });
  for (const [label, waarde] of Object.entries(k.waarden)) await nu.getByLabel(label, { exact: true }).first().fill(waarde);
  for (const [label, waarde] of Object.entries(k.janee ?? {})) await nu.getByLabel(label, { exact: true }).first().selectOption({ label: waarde });
  for (const kind of k.dieren ?? []) {
    await nu.getByRole('button', { name: `Dier toevoegen bij ${k.sleutel}` }).click();
    await vulKnoop(page, nu.getByRole('group', { name: /^Dier [a-z]\d+$/ }).last(), kind, 'Dier');
  }
}

interface TestgevalInvoer {
  naam: string;
  test: string;
  /** Existing test data by name, or new test data. */
  gegevens: string | { naam: string; knopen: { gv: string; knoop: KnoopInvoer }[] };
  verwachting: 'Slaagt' | { soort: 'Faalt' | 'Niet vastgesteld'; eis: string; knoop: string } | { soort: 'Uitkomst'; knoop: string; waarde: string; tolerantie: string };
  toelichting?: string;
}
async function testgeval(page: Page, t: TestgevalInvoer) {
  await naar(page, 'Testgevallen');
  await werkvlak(page).getByRole('button', { name: 'Testgeval toevoegen', exact: true }).click();
  await veld(page, 'Naam').fill(t.naam);
  await veld(page, 'Test').selectOption({ label: t.test });
  if (typeof t.gegevens === 'string') {
    await veld(page, 'Testgegevens').selectOption({ label: t.gegevens });
    await expect(veld(page, 'Naam van de testgegevens')).toHaveValue(t.gegevens);
  } else {
    await veld(page, 'Naam van de testgegevens').fill(t.gegevens.naam);
    for (const { gv, knoop } of t.gegevens.knopen) {
      await veld(page, 'Knoop toevoegen van').selectOption({ label: gv });
      await page.getByRole('button', { name: 'Knoop toevoegen', exact: true }).click();
      await vulKnoop(page, page.getByRole('group', { name: new RegExp(`^${gv} [a-z]\\d+$`) }).last(), knoop, gv);
    }
  }
  const v = t.verwachting;
  if (v === 'Slaagt') await page.getByRole('radio', { name: 'Slaagt' }).check();
  else if (v.soort === 'Uitkomst') {
    await expect(page.getByRole('radio', { name: 'Uitkomst' })).toBeChecked();
    await veld(page, 'Bij knoop').selectOption({ label: v.knoop });
    await veld(page, 'Verwachte uitkomst').fill(v.waarde);
    await veld(page, 'Tolerantie').fill(v.tolerantie);
  } else {
    await page.getByRole('radio', { name: v.soort }).check();
    await veld(page, 'Eis').selectOption({ label: v.eis });
    await veld(page, 'Bij knoop').selectOption({ label: v.knoop });
  }
  if (t.toelichting) await veld(page, 'Toelichting').fill(t.toelichting);
  await opslaan(page, `Testgeval ${t.naam}`);
}

const transport = (naam: string, t: string, dieren: string, gewicht: string, d: string) => ({
  naam,
  knopen: [{ gv: 'Diertransport', knoop: { sleutel: t, waarden: { 'Aantal dieren': dieren, 'Totaalgewicht (kg)': gewicht }, dieren: [{ sleutel: d, waarden: { Diernummer: 'NL123456789012' } }] } }],
});
const dier = (naam: string, k: string, nummer: string, bekend: string) => ({
  naam,
  knopen: [{ gv: 'Dier', knoop: { sleutel: k, waarden: { Diernummer: nummer }, janee: { 'Dier bestaat in register': bekend } } }],
});

test('het voorbeeld Diertransport is volledig via de UI in te voeren (DM-012)', async ({ page, baseURL }) => {
  test.setTimeout(600_000);
  const extern: string[] = [];
  const fouten: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL ?? '')) extern.push(r.url());
  });
  page.on('pageerror', (e) => fouten.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') fouten.push(m.text());
  });
  await page.goto('/');
  await foto(page, '1-beginscherm');

  // Beginscherm: a new specification with the example's web address.
  await veld(page, 'Naam').fill('Specificatie Diertransport');
  await page.getByText('Meer instellingen').click();
  await veld(page, 'Webadres voor de namen in het pakket').fill('https://example.org/diertransport#');
  await page.getByRole('button', { name: 'Nieuwe specificatie' }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: 'Overzicht' })).toBeVisible();

  // Afspraak: the parties first, so the forms can choose them.
  await naar(page, 'Afspraak');
  for (const p of ['Vervoerder', 'Toezichthouder', 'I&R-register', 'Datamodelleur']) await partij(page, p);
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(status(page)).toContainText('Opgeslagen');

  // Gegevens: data collections and attributes.
  await gegevensverzameling(page, 'Diertransport', 'Eén transport van levende dieren.');
  await gegevensverzameling(page, 'Dier', 'Een dier dat in een transport wordt vervoerd.');
  await attribuut(page, { naam: 'Aantal dieren', definitie: 'Het aantal levende dieren dat in het transport wordt vervoerd.', gv: 'Diertransport', datatype: 'Geheel getal' });
  await attribuut(page, { naam: 'Totaalgewicht', definitie: 'Het gezamenlijke gewicht van de vervoerde dieren.', gv: 'Diertransport', datatype: 'Hoeveelheid', kg: true });
  await attribuut(page, { naam: 'Gemiddeld gewicht per dier', definitie: 'Het totaalgewicht gedeeld door het aantal dieren.', gv: 'Diertransport', datatype: 'Hoeveelheid', kg: true, verplicht: false });
  await attribuut(page, { naam: 'Dier', definitie: 'Een dier in het transport.', gv: 'Diertransport', datatype: 'Verwijzing naar gegeven', naar: 'Dier', meer: true });
  await attribuut(page, { naam: 'Diernummer', definitie: 'Uniek nummer waarmee een dier in het I&R-register is geregistreerd.', gv: 'Dier', datatype: 'Tekst' });
  await attribuut(page, { naam: 'Dier bestaat in register', definitie: 'Of het diernummer in het I&R-register voorkomt.', gv: 'Dier', datatype: 'Ja/nee' });

  await naar(page, 'Gegevens');
  await page.getByRole('link', { name: 'Totaalgewicht', exact: true }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: 'Attribuut Totaalgewicht' })).toBeVisible();
  await foto(page, '2-attribuut-voor-stromen');

  // Afspraak: agreement, data product and what the consumer receives.
  await naar(page, 'Afspraak');
  await expect(veld(page, 'Naam van de specificatie')).toHaveValue('Specificatie Diertransport');
  await veld(page, 'Opgesteld door').selectOption({ label: 'Datamodelleur' });
  await veld(page, 'Leverancier').selectOption({ label: 'Vervoerder' });
  await veld(page, 'Afnemer').selectOption({ label: 'Toezichthouder' });
  await veld(page, 'Titel').fill('Diertransport');
  await veld(page, 'Beschrijving').fill('Gecontroleerde gegevens over transporten van levende dieren, met het gemiddeld gewicht per dier.');
  await veld(page, 'Uitgever').selectOption({ label: 'Vervoerder' });
  for (const a of ['Aantal dieren', 'Gemiddeld gewicht per dier', 'Dier', 'Diernummer']) await page.getByRole('checkbox', { name: a, exact: true }).check();
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(status(page)).toContainText('Opgeslagen');

  // Stromen.
  const stroom = async (naam: string, type: string, uitgever: string, beschrijving: string, attributen: string[]) => {
    await naar(page, 'Stromen');
    await werkvlak(page).getByRole('button', { name: 'Stroom toevoegen' }).click();
    await veld(page, 'Naam').fill(naam);
    await page.getByRole('radio', { name: new RegExp(`^${type}:`) }).check();
    await veld(page, 'Uitgever').selectOption({ label: uitgever });
    await veld(page, 'Beschrijving').fill(beschrijving);
    for (const a of attributen) await page.getByRole('checkbox', { name: a, exact: true }).check();
    await opslaan(page, `Stroom ${naam}`);
  };
  await stroom('Diertransportmelding', 'Bericht', 'Vervoerder', 'Melding die de vervoerder vóór vertrek uit zijn planningssysteem verstuurt.', ['Aantal dieren', 'Totaalgewicht', 'Dier', 'Diernummer']);
  await stroom('Opvraging I&R-register', 'Opvraging', 'I&R-register', 'Per diernummer wordt opgevraagd of het dier in het I&R-register staat.', ['Dier bestaat in register']);

  // Eisen, with the fields from the catalogue.
  await eis(page, {
    attribuut: 'Aantal dieren', soort: 'Bereikcontrole', parameters: { 'Ondergrens (telt mee)': '1', 'Bovengrens (telt mee)': '500' }, oordeel: 'Blokkade', dimensie: 'Domeinvaliditeit',
    naam: 'Aantal dieren binnen bereik', doel: 'Een transport heeft 1 tot en met 500 dieren. Berichten met een onmogelijk aantal worden niet verwerkt.', melding: 'Het aantal dieren ligt niet tussen 1 en 500.',
  });
  await eis(page, {
    attribuut: 'Totaalgewicht', soort: 'Consistentiecontrole', parameters: { Voorwaarde: 'gemiddeld_gewicht_per_dier <= 1000' }, oordeel: 'Waarschuwing', dimensie: 'Waarschijnlijkheid',
    naam: 'Gewicht per dier plausibel', doel: 'Een gemiddeld gewicht boven 1000 kg per dier wijst op een invoerfout.', melding: 'Het gemiddeld gewicht per dier is hoger dan 1000 kg.',
  });
  await eis(page, {
    attribuut: 'Diernummer', soort: 'Referentiecontrole', parameters: {}, keuzes: { 'Opgevraagd attribuut': 'Dier bestaat in register' }, oordeel: 'Blokkade', dimensie: 'Referentiële integriteit',
    naam: 'Diernummer bestaat in het register', doel: 'Een bericht over een onbekend dier mag niet worden verwerkt.', melding: 'Het diernummer komt niet voor in het I&R-register.',
  });

  await foto(page, '4-eis');

  // Afleidingsregel, with completion of a variable name while typing (F15).
  await naar(page, 'Afleidingsregels');
  await werkvlak(page).getByRole('button', { name: 'Afleidingsregel toevoegen' }).click();
  await veld(page, 'Berekend attribuut').selectOption({ label: 'Gemiddeld gewicht per dier' });
  const formule = page.getByRole('combobox', { name: 'Formule' });
  await formule.pressSequentially('totaalgewicht / aan');
  await expect(page.getByRole('option', { name: /aantal_dieren/ })).toBeVisible();
  await formule.press('ArrowDown');
  await formule.press('Enter');
  await expect(formule).toHaveValue('totaalgewicht / aantal_dieren');
  await formule.press('End');
  await formule.pressSequentially(' * x');
  // An unknown name is reported at once, next to the field and linked to it (F15, PSA 8.9).
  await expect(page.locator('#afleidingsregel-formule-fouten')).toContainText('x');
  await expect(formule).toHaveAttribute('aria-describedby', /afleidingsregel-formule-fouten/);
  await foto(page, '5-afleidingsregel-fout');
  for (let i = 0; i < 4; i++) await formule.press('Backspace');
  await expect(formule).toHaveValue('totaalgewicht / aantal_dieren');
  await veld(page, 'Naam').fill('Gemiddeld gewicht per dier');
  await opslaan(page, 'Afleidingsregel Gemiddeld gewicht per dier');

  // Testgevallen, in the order of the example's manifest.
  const AANTAL = 'Eis: Aantal dieren binnen bereik';
  const GEWICHT = 'Eis: Gewicht per dier plausibel';
  const BESTAAT = 'Eis: Diernummer bestaat in het register';
  await testgeval(page, { naam: 'Een transport met 25 dieren', test: AANTAL, gegevens: transport('Transport 25 dieren', 't1', '25', '12500,0', 'd1'), verwachting: 'Slaagt' });
  await testgeval(page, { naam: 'Een transport zonder dieren', test: AANTAL, gegevens: transport('Transport 0 dieren', 't2', '0', '12500,0', 'd2'), verwachting: { soort: 'Faalt', eis: 'Aantal dieren binnen bereik', knoop: 't2' } });
  await testgeval(page, { naam: '500 kg per dier is plausibel', test: GEWICHT, gegevens: 'Transport 25 dieren', verwachting: 'Slaagt' });
  await testgeval(page, { naam: '2000 kg per dier wijst op een invoerfout', test: GEWICHT, gegevens: transport('Transport 2000 kg per dier', 't3', '10', '20000,0', 'd3'), verwachting: { soort: 'Faalt', eis: 'Gewicht per dier plausibel', knoop: 't3' } });
  await testgeval(page, {
    naam: 'Zonder dieren wordt het gemiddeld gewicht niet berekend', test: GEWICHT, gegevens: 'Transport 0 dieren',
    verwachting: { soort: 'Niet vastgesteld', eis: 'Aantal dieren binnen bereik', knoop: 't2' },
    toelichting: 'De Blokkade-eis op het aantal faalt, dus de afleiding draait niet (sh:condition) en de eis op het gewicht geeft geen resultaat. Omdat die eis via dct:requires steunt op de gefaalde eis, is zijn meting Niet vastgesteld.',
  });
  await testgeval(page, {
    naam: 'Boven het maximum aantal dieren draait de afleiding niet', test: GEWICHT, gegevens: transport('Transport 600 dieren', 't5', '600', '12000000,0', 'd7'),
    verwachting: { soort: 'Niet vastgesteld', eis: 'Aantal dieren binnen bereik', knoop: 't5' },
    toelichting: 'De deling zou hier wel lukken (20000 kg per dier), maar sh:condition houdt de afleiding tegen omdat de Blokkade-eis op het aantal faalt. Daardoor geeft de eis op het gewicht geen tweede, misleidende melding.',
  });
  await testgeval(page, { naam: 'Een diernummer dat in het register staat', test: BESTAAT, gegevens: dier('Dier bekend', 'd4', 'NL123456789012', 'Ja'), verwachting: 'Slaagt' });
  await testgeval(page, { naam: 'Een diernummer dat niet in het register staat', test: BESTAAT, gegevens: dier('Dier onbekend', 'd5', 'NL999999999999', 'Nee'), verwachting: { soort: 'Faalt', eis: 'Diernummer bestaat in het register', knoop: 'd5' } });
  await testgeval(page, {
    naam: '1200 kg verdeeld over 4 dieren geeft 300 kg per dier', test: 'Afleidingsregel: Gemiddeld gewicht per dier', gegevens: transport('Transport 4 dieren 1200 kg', 't4', '4', '1200,0', 'd6'),
    verwachting: { soort: 'Uitkomst', knoop: 't4', waarde: '300', tolerantie: '0' },
  });

  await foto(page, '6-testgeval');

  // Testen from the header: all nine pass, announced in the message bar (PSA 8.2).
  await page.getByRole('banner').getByRole('button', { name: 'Testen' }).click();
  await expect(status(page)).toHaveText('9 van 9 testgevallen geslaagd', { timeout: 180_000 });
  await naar(page, 'Gegevens');
  await page.getByRole('link', { name: 'Totaalgewicht', exact: true }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: 'Attribuut Totaalgewicht' })).toBeVisible();
  await foto(page, '7-attribuut-klaar');
  await naar(page, 'Stromen');
  await foto(page, '3-stromen');
  await expect(page.getByRole('button', { name: /^Meldingen: 0 Blokkade, 0 Waarschuwing, 0 Informatie/ })).toBeVisible();

  // The kept specification is the example (isomorphic, with the renaming of DM-023).
  await page.route(`${baseURL ?? ''}/__dm012/vergelijk.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.addScriptTag({ url: '/__dm012/vergelijk.js', type: 'module' });
  await page.waitForFunction(() => typeof window.vergelijkMetVoorbeeld === 'function');
  const uitkomst = await page.evaluate(([p, w]) => window.vergelijkMetVoorbeeld(p, w), [pakket, werkbestand] as const);
  expect(uitkomst.verschillen).toEqual([]);
  expect(uitkomst.bestanden).toContain('tests/data/transport-25-dieren.ttl');

  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});
