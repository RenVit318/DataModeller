import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { leesMap } from '../tests/bestanden';

// DM-063: a second reference example, the KPI calculation of dairy emissions, typed into the
// real app with keyboard and mouse only, in the order of the work (PSA 8.1). The test times
// each part, runs all test cases from the header, exports through the export screen and keeps
// the exported files (OPFS stands in for the folder the user picks). With DM_MELKVEE_UIT=<map>
// it writes the times and the exported package there, for voorbeelden/melkvee-emissies/.
const UIT = process.env.DM_MELKVEE_UIT;
test.use({ deviceScaleFactor: 1, actionTimeout: 15_000 });

const status = (page: Page) => page.locator('.meldingenregel [role="status"]');
const werkvlak = (page: Page) => page.locator('main#werkvlak');
const veld = (plek: Page | Locator, label: string) => plek.getByLabel(label, { exact: true });

async function foto(page: Page, naam: string) {
  if (UIT) await page.screenshot({ path: `${UIT}/${naam}.png`, fullPage: true });
}

async function naar(page: Page, onderdeel: string) {
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: new RegExp(`^${onderdeel}( |$)`) }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: onderdeel, exact: true })).toBeVisible();
}

async function opslaan(page: Page, kop: string) {
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: kop })).toBeVisible();
  await expect(status(page)).toContainText('Opgeslagen');
}

async function partij(page: Page, naam: string) {
  // DM-049: a party is added from the choice list that needs it.
  await page.getByRole('button', { name: 'Nieuwe partij als opgesteld door' }).click();
  await veld(page, 'Naam van de nieuwe partij (opgesteld door)').fill(naam);
  await page.getByRole('button', { name: 'Partij toevoegen' }).click();
  await expect(page.getByRole('region', { name: 'Partijen' }).getByRole('listitem').filter({ hasText: new RegExp(`^${naam}$`) })).toHaveCount(1);
}

interface AttribuutInvoer {
  naam: string;
  definitie: string;
  datatype: string;
  grootheid?: string;
  eenheid?: string;
  verplicht?: boolean;
}
async function attribuut(page: Page, a: AttribuutInvoer) {
  await naar(page, 'Gegevens');
  await page.getByRole('button', { name: 'Attribuut toevoegen aan Melkveebedrijf', exact: true }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: 'Nieuw attribuut' })).toBeVisible();
  await veld(page, 'Naam').fill(a.naam);
  await veld(page, 'Definitie').fill(a.definitie);
  await veld(page, 'Datatype').selectOption({ label: a.datatype });
  if (a.grootheid) await veld(page, 'Grootheid').selectOption({ label: a.grootheid });
  if (a.eenheid) await veld(page, 'Eenheid').selectOption({ label: a.eenheid });
  if (a.verplicht === false) await veld(page, 'Verplicht').uncheck();
  await opslaan(page, `Attribuut ${a.naam}`);
}

interface EisInvoer {
  attribuut: string;
  soort: string;
  parameters: Record<string, string>;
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
  await page.getByRole('radio', { name: e.oordeel, exact: true }).check();
  await veld(page, 'Dimensie').selectOption({ label: e.dimensie });
  await veld(page, '4. Naam').fill(e.naam);
  await veld(page, 'Doel').fill(e.doel);
  await veld(page, 'Melding').fill(e.melding);
  await opslaan(page, `Kwaliteitseis ${e.naam}`);
}

async function afleidingsregel(page: Page, naam: string, berekend: string, formule: string) {
  await naar(page, 'Afleidingsregels');
  await werkvlak(page).getByRole('button', { name: 'Afleidingsregel toevoegen' }).click();
  await veld(page, 'Berekend attribuut').selectOption({ label: berekend });
  const f = page.getByRole('combobox', { name: 'Formule' });
  await f.fill(formule);
  await f.press('Escape');
  await veld(page, 'Naam').fill(naam);
  await opslaan(page, `Afleidingsregel ${naam}`);
}

type Bedrijf = Record<string, string>;
const GEMIDDELD: Bedrijf = {
  UBN: '1234567',
  'Aantal melkkoeien': '100',
  'Melkproductie (kg)': '900000',
  'Oppervlakte cultuurgrond (ha)': '50',
  'Emissiefactor ammoniak (kg per jaar)': '13',
  'Emissiefactor methaan (kg per jaar)': '126',
};

interface TestgevalInvoer {
  naam: string;
  test: string;
  gegevens: string | { naam: string; sleutel: string; waarden: Bedrijf };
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
    await veld(page, 'Nieuw gegeven van').selectOption({ label: 'Melkveebedrijf' });
    await page.getByRole('button', { name: 'Gegeven toevoegen', exact: true }).click();
    // The app names the node itself (DM-053): b2 in the example is the second Melkveebedrijf.
    const nu = page.getByRole('group', { name: `Melkveebedrijf ${t.gegevens.sleutel.slice(1)}`, exact: true });
    await expect(nu).toBeVisible();
    for (const [label, waarde] of Object.entries(t.gegevens.waarden)) await nu.getByLabel(label, { exact: true }).first().fill(waarde);
  }
  const v = t.verwachting;
  if (v === 'Slaagt') await page.getByRole('radio', { name: 'Slaagt' }).check();
  else if (v.soort === 'Uitkomst') {
    await expect(page.getByRole('radio', { name: 'Uitkomst' })).toBeChecked();
    await veld(page, 'Bij gegeven').selectOption({ label: v.knoop });
    await veld(page, 'Verwachte uitkomst').fill(v.waarde);
    await veld(page, 'Tolerantie').fill(v.tolerantie);
  } else {
    await page.getByRole('radio', { name: v.soort }).check();
    await veld(page, 'Eis').selectOption({ label: v.eis });
    await veld(page, 'Bij gegeven').selectOption({ label: v.knoop });
  }
  if (t.toelichting) await veld(page, 'Toelichting').fill(t.toelichting);
  await opslaan(page, `Testgeval ${t.naam}`);
}

const bedrijf = (naam: string, sleutel: string, anders: Bedrijf) => ({ naam, sleutel, waarden: { ...GEMIDDELD, ...anders } });

test('het voorbeeld Melkvee-emissies is via de UI in te voeren, te testen en te exporteren (DM-063)', async ({ page, baseURL }) => {
  test.setTimeout(900_000);
  const extern: string[] = [];
  const fouten: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL ?? '') && !r.url().startsWith('blob:')) extern.push(r.url());
  });
  page.on('pageerror', (e) => fouten.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') fouten.push(m.text());
  });
  const tijden: Record<string, number> = {};
  let t0 = Date.now();
  const klaar = (deel: string) => {
    const nu = Date.now();
    tijden[deel] = (nu - t0) / 1000;
    t0 = nu;
  };

  // Count what the user does: clicks and changed fields (a checkbox counts once, as a click).
  await page.addInitScript(() => {
    const w = window as unknown as { dmTeller: { klik: number; veld: number } };
    w.dmTeller = { klik: 0, veld: 0 };
    document.addEventListener('click', () => w.dmTeller.klik++, true);
    document.addEventListener('change', (e) => {
      if (!(e.target instanceof HTMLInputElement && ['checkbox', 'radio'].includes(e.target.type))) w.dmTeller.veld++;
    }, true);
  });
  await page.goto('/');
  await page.evaluate(() => {
    (window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker = () => navigator.storage.getDirectory();
  });
  await veld(page, 'Naam').fill('Specificatie Emissie-KPI melkvee');
  await page.getByText('Meer instellingen').click();
  await veld(page, 'Webadres voor de namen in het pakket').fill('https://example.org/melkvee#');
  await page.getByRole('button', { name: 'Nieuwe specificatie' }).click();
  await expect(werkvlak(page).getByRole('heading', { level: 2, name: 'Overzicht' })).toBeVisible();

  await naar(page, 'Afspraak');
  for (const p of ['Melkveehouder', 'Provincie', 'Emissieregistratie', 'Datamodelleur']) await partij(page, p);
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(status(page)).toContainText('Opgeslagen');
  klaar('partijen');

  await naar(page, 'Gegevens');
  await page.getByRole('button', { name: 'Gegevensverzameling toevoegen' }).click();
  await veld(page, 'Naam').fill('Melkveebedrijf');
  await veld(page, 'Definitie').fill('Een melkveebedrijf in één rapportagejaar.');
  await opslaan(page, 'Gegevensverzameling Melkveebedrijf');

  await attribuut(page, { naam: 'UBN', definitie: 'Het uniek bedrijfsnummer waaronder het bedrijf is geregistreerd.', datatype: 'Tekst' });
  await attribuut(page, { naam: 'Aantal melkkoeien', definitie: 'Het gemiddeld aantal melk- en kalfkoeien van 2 jaar en ouder op het bedrijf in het rapportagejaar, afgerond op een heel dier.', datatype: 'Geheel getal' });
  await attribuut(page, { naam: 'Melkproductie', definitie: 'De hoeveelheid melk die het bedrijf in het rapportagejaar heeft geleverd.', datatype: 'Hoeveelheid', grootheid: 'Massa', eenheid: 'kilogram (kg)' });
  await attribuut(page, { naam: 'Oppervlakte cultuurgrond', definitie: 'De oppervlakte cultuurgrond die het bedrijf in het rapportagejaar in gebruik had.', datatype: 'Hoeveelheid', grootheid: 'Oppervlakte', eenheid: 'hectare (ha)' });
  await attribuut(page, { naam: 'Emissiefactor ammoniak', definitie: 'De ammoniakemissie uit de stal in kg NH3 per dierplaats per jaar volgens bijlage V van de Omgevingsregeling, voor het huisvestingssysteem van het bedrijf.', datatype: 'Hoeveelheid', grootheid: 'Massa per tijd', eenheid: 'kilogram per jaar (kg/jaar)' });
  await attribuut(page, { naam: 'Emissiefactor methaan', definitie: 'De methaanemissie uit pensfermentatie in kg CH4 per melkkoe per jaar.', datatype: 'Hoeveelheid', grootheid: 'Massa per tijd', eenheid: 'kilogram per jaar (kg/jaar)' });
  await attribuut(page, { naam: 'Ammoniakemissie', definitie: 'De ammoniakemissie uit de stal in het rapportagejaar, in kg NH3.', datatype: 'Hoeveelheid', grootheid: 'Massa', eenheid: 'kilogram (kg)', verplicht: false });
  await attribuut(page, { naam: 'Ammoniakemissie per hectare', definitie: 'De ammoniakemissie uit de stal gedeeld door de oppervlakte cultuurgrond, in kg NH3 per hectare (KPI).', datatype: 'Hoeveelheid', grootheid: 'Massa per oppervlakte', eenheid: 'kilogram per hectare (kg/ha)', verplicht: false });
  await attribuut(page, { naam: 'Melkproductie per koe', definitie: 'De melkproductie gedeeld door het aantal melkkoeien, in kg melk per koe per jaar.', datatype: 'Hoeveelheid', grootheid: 'Massa', eenheid: 'kilogram (kg)', verplicht: false });
  await attribuut(page, { naam: 'Methaanemissie', definitie: 'De methaanemissie uit pensfermentatie in het rapportagejaar, in kg CH4.', datatype: 'Hoeveelheid', grootheid: 'Massa', eenheid: 'kilogram (kg)', verplicht: false });
  await attribuut(page, { naam: 'Methaanvoetafdruk per kg melk', definitie: 'De methaanemissie uit pensfermentatie omgerekend naar CO2-equivalenten (GWP100 = 28) per kg geleverde melk, in kg CO2-eq per kg melk (KPI).', datatype: 'Hoeveelheid', grootheid: 'Massaverhouding', eenheid: 'kilogram per kilogram (kg/kg)', verplicht: false });
  klaar('gegevens');
  await naar(page, 'Gegevens');
  await page.getByRole('link', { name: 'Emissiefactor ammoniak', exact: true }).click();
  await foto(page, 'attribuut-met-eenheid');

  await naar(page, 'Afspraak');
  await veld(page, 'Opgesteld door').selectOption({ label: 'Datamodelleur' });
  await veld(page, 'Leverancier').selectOption({ label: 'Melkveehouder' });
  await veld(page, 'Afnemer').selectOption({ label: 'Provincie' });
  await veld(page, 'Titel').fill('Emissie-KPI melkveebedrijf');
  await veld(page, 'Beschrijving').fill('Per melkveebedrijf en rapportagejaar de ammoniakemissie per hectare en de methaanvoetafdruk per kg melk, berekend uit de jaaropgave en de emissiefactoren.');
  await veld(page, 'Uitgever').selectOption({ label: 'Melkveehouder' });
  for (const a of ['UBN', 'Ammoniakemissie per hectare', 'Methaanvoetafdruk per kg melk']) await page.getByRole('checkbox', { name: a, exact: true }).check();
  await werkvlak(page).getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(status(page)).toContainText('Opgeslagen');
  klaar('afspraak');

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
  await stroom('Jaaropgave melkveebedrijf', 'Bericht', 'Melkveehouder', 'De gegevens die de melkveehouder na afloop van het rapportagejaar opgeeft.', ['UBN', 'Aantal melkkoeien', 'Melkproductie', 'Oppervlakte cultuurgrond']);
  await stroom('Opvraging emissiefactoren', 'Opvraging', 'Emissieregistratie', 'Per bedrijf worden de emissiefactoren opgevraagd die horen bij het huisvestingssysteem en de diercategorie.', ['Emissiefactor ammoniak', 'Emissiefactor methaan']);
  klaar('stromen');

  await eis(page, {
    attribuut: 'Aantal melkkoeien', soort: 'Bereikcontrole', parameters: { 'Ondergrens (telt mee)': '1', 'Bovengrens (telt mee)': '1000' }, oordeel: 'Blokkade', dimensie: 'Domeinvaliditeit',
    naam: 'Aantal melkkoeien binnen bereik', doel: 'Een melkveebedrijf heeft 1 tot en met 1000 melkkoeien. Zonder koeien zijn de KPI\'s niet te berekenen.', melding: 'Het aantal melkkoeien ligt niet tussen 1 en 1000.',
  });
  await eis(page, {
    attribuut: 'UBN', soort: 'Formaatcontrole', parameters: { Patroon: '^[0-9]{1,7}$' }, oordeel: 'Blokkade', dimensie: 'Formaatvaliditeit',
    naam: 'UBN bestaat uit cijfers', doel: 'Een UBN bestaat uit 1 tot 7 cijfers, zodat de KPI\'s aan het juiste bedrijf worden gekoppeld.', melding: 'Het UBN bestaat niet uit 1 tot 7 cijfers.',
  });
  await eis(page, {
    attribuut: 'Oppervlakte cultuurgrond', soort: 'Bereikcontrole', parameters: { 'Ondergrens (telt niet mee)': '0' }, oordeel: 'Blokkade', dimensie: 'Domeinvaliditeit',
    naam: 'Oppervlakte groter dan nul', doel: 'De ammoniakemissie per hectare is alleen te berekenen als het bedrijf grond in gebruik heeft.', melding: 'De oppervlakte cultuurgrond is niet groter dan 0 ha.',
  });
  await eis(page, {
    attribuut: 'Emissiefactor ammoniak', soort: 'Externe beoordeling', parameters: { 'Ondergrens (telt mee)': '3', 'Bovengrens (telt mee)': '13' }, oordeel: 'Waarschuwing', dimensie: 'Domeinvaliditeit',
    naam: 'Emissiefactor ammoniak volgens de Omgevingsregeling', doel: 'Voor melk- en kalfkoeien liggen de factoren in bijlage V van de Omgevingsregeling tussen 3 en 13 kg NH3 per dierplaats per jaar.', melding: 'De emissiefactor ammoniak ligt niet tussen 3 en 13 kg NH3 per dierplaats per jaar.',
  });
  await eis(page, {
    attribuut: 'Melkproductie', soort: 'Consistentiecontrole', parameters: { Voorwaarde: 'melkproductie_per_koe >= 4000 and melkproductie_per_koe <= 14000' }, oordeel: 'Waarschuwing', dimensie: 'Waarschijnlijkheid',
    naam: 'Melkproductie per koe plausibel', doel: 'Een melkkoe geeft 4000 tot 14000 kg melk per jaar. Een waarde daarbuiten wijst op een invoerfout in de melkproductie of het aantal koeien.', melding: 'De melkproductie per koe ligt niet tussen 4000 en 14000 kg per jaar.',
  });
  await eis(page, {
    attribuut: 'Oppervlakte cultuurgrond', soort: 'Consistentiecontrole', parameters: { Voorwaarde: 'ammoniakemissie_per_hectare <= 100' }, oordeel: 'Waarschuwing', dimensie: 'Waarschijnlijkheid',
    naam: 'Ammoniakemissie per hectare plausibel', doel: 'Meer dan 100 kg NH3 per hectare uit de stal wijst op een fout in het aantal koeien of de oppervlakte.', melding: 'De ammoniakemissie per hectare is hoger dan 100 kg NH3.',
  });
  klaar('eisen');
  await naar(page, 'Eisen');
  await werkvlak(page).getByRole('button', { name: 'Eis toevoegen' }).click();
  await veld(page, '1. Getoetst attribuut').selectOption({ label: 'Emissiefactor methaan' });
  await foto(page, 'eis-opgevraagd-attribuut');
  // Leaving the half-filled form asks first (DM-046): this one is not kept.
  await page.getByRole('navigation', { name: 'Onderdelen' }).getByRole('link', { name: /^Afleidingsregels( |$)/ }).click();
  await page.getByRole('alertdialog', { name: 'Wijzigingen nog niet opgeslagen' }).getByRole('button', { name: 'Niet opslaan' }).click();

  await afleidingsregel(page, 'Ammoniakemissie', 'Ammoniakemissie', 'aantal_melkkoeien * emissiefactor_ammoniak');
  await afleidingsregel(page, 'Ammoniakemissie per hectare', 'Ammoniakemissie per hectare', 'ammoniakemissie / oppervlakte_cultuurgrond');
  await afleidingsregel(page, 'Melkproductie per koe', 'Melkproductie per koe', 'melkproductie / aantal_melkkoeien');
  await afleidingsregel(page, 'Methaanemissie', 'Methaanemissie', 'aantal_melkkoeien * emissiefactor_methaan');
  await afleidingsregel(page, 'Methaanvoetafdruk per kg melk', 'Methaanvoetafdruk per kg melk', 'methaanemissie * 28 / melkproductie');
  klaar('afleidingsregels');
  await foto(page, 'afleidingsregel');

  const E = (n: string) => `Eis: ${n}`;
  const AANTAL = 'Aantal melkkoeien binnen bereik';
  const UBN = 'UBN bestaat uit cijfers';
  const OPP = 'Oppervlakte groter dan nul';
  const FACTOR = 'Emissiefactor ammoniak volgens de Omgevingsregeling';
  const MELK = 'Melkproductie per koe plausibel';
  const NH3HA = 'Ammoniakemissie per hectare plausibel';
  await testgeval(page, { naam: 'Een bedrijf met 100 melkkoeien', test: E(AANTAL), gegevens: bedrijf('Gemiddeld bedrijf', 'b1', {}), verwachting: 'Slaagt' });
  await testgeval(page, { naam: 'Een bedrijf zonder melkkoeien', test: E(AANTAL), gegevens: bedrijf('Bedrijf zonder koeien', 'b2', { 'Aantal melkkoeien': '0' }), verwachting: { soort: 'Faalt', eis: AANTAL, knoop: 'Melkveebedrijf 2' } });
  await testgeval(page, { naam: 'Een UBN van 7 cijfers', test: E(UBN), gegevens: 'Gemiddeld bedrijf', verwachting: 'Slaagt' });
  await testgeval(page, { naam: 'Een UBN met letters', test: E(UBN), gegevens: bedrijf('UBN met letters', 'b3', { UBN: 'NL12345' }), verwachting: { soort: 'Faalt', eis: UBN, knoop: 'Melkveebedrijf 3' } });
  await testgeval(page, { naam: 'Een bedrijf met 50 ha', test: E(OPP), gegevens: 'Gemiddeld bedrijf', verwachting: 'Slaagt' });
  await testgeval(page, { naam: 'Een bedrijf zonder grond', test: E(OPP), gegevens: bedrijf('Bedrijf zonder grond', 'b4', { 'Oppervlakte cultuurgrond (ha)': '0' }), verwachting: { soort: 'Faalt', eis: OPP, knoop: 'Melkveebedrijf 4' } });
  await testgeval(page, { naam: 'Een emissiefactor uit de Omgevingsregeling', test: E(FACTOR), gegevens: 'Gemiddeld bedrijf', verwachting: 'Slaagt' });
  await testgeval(page, { naam: 'Een emissiefactor van 25 kg', test: E(FACTOR), gegevens: bedrijf('Emissiefactor te hoog', 'b5', { 'Emissiefactor ammoniak (kg per jaar)': '25' }), verwachting: { soort: 'Faalt', eis: FACTOR, knoop: 'Melkveebedrijf 5' } });
  await testgeval(page, { naam: '9000 kg melk per koe is plausibel', test: E(MELK), gegevens: 'Gemiddeld bedrijf', verwachting: 'Slaagt' });
  await testgeval(page, { naam: '20000 kg melk per koe wijst op een invoerfout', test: E(MELK), gegevens: bedrijf('Melkproductie te hoog', 'b6', { 'Melkproductie (kg)': '2000000' }), verwachting: { soort: 'Faalt', eis: MELK, knoop: 'Melkveebedrijf 6' } });
  await testgeval(page, {
    naam: 'Zonder melkkoeien is de melkproductie per koe niet vast te stellen', test: E(MELK), gegevens: 'Bedrijf zonder koeien',
    verwachting: { soort: 'Niet vastgesteld', eis: AANTAL, knoop: 'Melkveebedrijf 2' },
    toelichting: 'Bij 0 koeien faalt de Blokkade-eis op het aantal, dus de afleiding van de melkproductie per koe draait niet en deze eis is niet vast te stellen.',
  });
  await testgeval(page, { naam: '26 kg ammoniak per hectare is plausibel', test: E(NH3HA), gegevens: 'Gemiddeld bedrijf', verwachting: 'Slaagt' });
  await testgeval(page, { naam: '130 kg ammoniak per hectare wijst op een invoerfout', test: E(NH3HA), gegevens: bedrijf('Intensief bedrijf', 'b7', { 'Aantal melkkoeien': '400', 'Melkproductie (kg)': '3600000', 'Oppervlakte cultuurgrond (ha)': '40' }), verwachting: { soort: 'Faalt', eis: NH3HA, knoop: 'Melkveebedrijf 7' } });
  await testgeval(page, {
    naam: 'Zonder grond wordt de ammoniakemissie per hectare niet berekend', test: E(NH3HA), gegevens: 'Bedrijf zonder grond',
    verwachting: { soort: 'Niet vastgesteld', eis: OPP, knoop: 'Melkveebedrijf 4' },
    toelichting: 'De Blokkade-eis op de oppervlakte faalt, dus de afleiding per hectare draait niet en deze eis is niet vast te stellen.',
  });
  await testgeval(page, { naam: '100 koeien met factor 13 op 50 ha geeft 26 kg per hectare', test: 'Afleidingsregel: Ammoniakemissie per hectare', gegevens: 'Gemiddeld bedrijf', verwachting: { soort: 'Uitkomst', knoop: 'Melkveebedrijf 1', waarde: '26', tolerantie: '0' } });
  await testgeval(page, { naam: '100 koeien met factor 126 en 900000 kg melk geeft 0,392 kg CO2-eq per kg', test: 'Afleidingsregel: Methaanvoetafdruk per kg melk', gegevens: 'Gemiddeld bedrijf', verwachting: { soort: 'Uitkomst', knoop: 'Melkveebedrijf 1', waarde: '0,392', tolerantie: '0,0005' } });
  klaar('testgevallen');
  await foto(page, 'testgeval');

  await page.getByRole('banner').getByRole('button', { name: 'Testen' }).click();
  await expect(status(page)).toHaveText(/van 16 testgevallen geslaagd/, { timeout: 180_000 });
  const testuitslag = (await status(page).textContent()) ?? '';
  klaar('testen');
  await foto(page, 'na-testen');

  await naar(page, 'Exporteren');
  await page.getByRole('group', { name: 'Voorstellen voor het versienummer' }).getByRole('button').first().click();
  await page.getByRole('button', { name: 'Testen en exporteren' }).click();
  await expect(page.getByRole('heading', { name: /Export gelukt/ })).toBeVisible({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Bewaren in een map…' }).click();
  await expect(page.getByText(/is bewaard in de gekozen map/).first()).toBeVisible();
  klaar('exporteren');
  await foto(page, 'export');

  const opgeslagen = await page.evaluate(async () => {
    const uit: Record<string, string> = {};
    async function loop(map: FileSystemDirectoryHandle, pad: string) {
      for await (const [naam, h] of (map as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
        if (h.kind === 'directory') await loop(h as FileSystemDirectoryHandle, `${pad}${naam}/`);
        else uit[`${pad}${naam}`] = await (await (h as FileSystemFileHandle).getFile()).text();
      }
    }
    await loop(await navigator.storage.getDirectory(), '');
    return uit;
  });
  const teller = await page.evaluate(() => (window as unknown as { dmTeller: { klik: number; veld: number } }).dmTeller);
  if (UIT) writeFileSync(`${UIT}/uitkomst.json`, JSON.stringify({ tijden, teller, testuitslag, bestanden: opgeslagen, extern, fouten }, null, 2));
  expect(testuitslag).toBe('16 van 16 testgevallen geslaagd');
  // The export has the files of voorbeelden/melkvee-emissies/, which is this export (version 1.0.0).
  const voorbeeld = Object.keys(leesMap(fileURLToPath(new URL('../../voorbeelden/melkvee-emissies/', import.meta.url)))).filter((p) => p.endsWith('.ttl'));
  expect(Object.keys(opgeslagen).map((p) => p.replace(/^[^/]+\//, '')).sort()).toEqual(voorbeeld.sort());
  expect(Object.keys(opgeslagen).every((p) => p.startsWith('specificatie-emissie-kpi-melkvee-1.0.0/'))).toBe(true);
  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});
