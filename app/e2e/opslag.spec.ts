import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { build, type Rolldown } from 'vite';
import { leesMap } from '../tests/bestanden';
import { leesZip } from '../tests/zip';

// DM-009 in Chromium: the specification is kept in IndexedDB and survives a reload; the
// browser is asked to keep the storage; an export is saved to disk (ZIP download, or a
// folder via the File System Access API) and that folder, chosen again, reads back to the
// same package. Nothing is requested outside the app.
const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'];

let code = '';
async function bundel(): Promise<string> {
  if (code) return code;
  const uit = await build({
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    logLevel: 'warn',
    build: {
      write: false,
      sourcemap: false,
      lib: { entry: fileURLToPath(new URL('browser/opslag.ts', import.meta.url)), formats: ['es'], fileName: 'opslag' },
    },
  });
  const outputs = (Array.isArray(uit) ? uit : [uit]) as Rolldown.RolldownOutput[];
  const chunks = outputs.flatMap((o) => o.output).filter((c) => c.type === 'chunk');
  if (chunks.length !== 1 || !chunks[0]) throw new Error(`Verwacht één bundel, kreeg ${chunks.length}`);
  code = chunks[0].code;
  return code;
}

async function laad(page: Page, basis: string): Promise<void> {
  const js = await bundel();
  await page.route(`${basis}/__dm009/opslag.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: js }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm009/opslag.js', type: 'module' });
  await page.waitForFunction(() => typeof window.dm009 === 'object');
}

function bewaak(page: Page, basis: string) {
  const extern: string[] = [];
  const fouten: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(basis) && !r.url().startsWith('blob:')) extern.push(r.url());
  });
  page.on('pageerror', (e) => fouten.push(String(e)));
  return { extern, fouten };
}

test('IndexedDB: na herladen staat de specificatie bij de recente en slagen de testgevallen', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const basis = baseURL ?? '';
  const { extern, fouten } = bewaak(page, basis);
  await laad(page, basis);
  const eerst = await page.evaluate(([p, w]) => window.dm009.open(p, w), [pakket, werkbestand] as const);
  expect(eerst.recent).toHaveLength(1);

  await page.reload();
  await page.addScriptTag({ url: '/__dm009/opslag.js', type: 'module' });
  await page.waitForFunction(() => typeof window.dm009 === 'object');
  const daarna = await page.evaluate(() => window.dm009.heropen());
  expect(daarna.recent.map((r) => r.id)).toEqual(eerst.recent.map((r) => r.id));
  expect(daarna.kop).toEqual(eerst.kop);
  expect(daarna.samenvatting).toBe('9 van 9 testgevallen geslaagd');
  // persist() was asked; whether Chromium grants it depends on its heuristics, so only log it.
  test.info().annotations.push({ type: 'navigator.storage.persisted()', description: String(daarna.blijvend) });

  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});

test('export als ZIP-download; de uitgepakte map, opnieuw gekozen, geeft hetzelfde pakket', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const basis = baseURL ?? '';
  const { extern, fouten } = bewaak(page, basis);
  await laad(page, basis);
  // Without the File System Access API (as in Firefox and Safari) the export is a ZIP download.
  await page.evaluate(() => {
    delete (window as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  });
  const uit = await page.evaluate(([p, w]) => window.dm009.exporteer(p, w), [pakket, werkbestand] as const);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.evaluate(([e, p, w]) => window.dm009.bewaar(e, p, w), [uit, pakket, werkbestand] as const),
  ]);
  expect(download.suggestedFilename()).toBe('specificatie-diertransport-2.1.0.zip');
  const pad = await download.path();
  const bestanden = leesZip(new Uint8Array(readFileSync(pad)));
  expect(Object.keys(bestanden).every((p) => p.startsWith('specificatie-diertransport-2.1.0/'))).toBe(true);
  expect(bestanden['specificatie-diertransport-2.1.0/app/werkbestand.ttl']).toBe(uit.werkbestand);

  // Unpack and choose the folder again, as a user would with Specificatie openen.
  const map = mkdtempSync(join(tmpdir(), 'dm009-'));
  for (const [p, t] of Object.entries(bestanden)) {
    mkdirSync(dirname(join(map, p)), { recursive: true });
    writeFileSync(join(map, p), t);
  }
  await page.evaluate(() => {
    const i = document.createElement('input');
    i.type = 'file';
    i.webkitdirectory = true;
    i.id = 'kies-map';
    document.body.append(i);
  });
  await page.setInputFiles('#kies-map', join(map, 'specificatie-diertransport-2.1.0'));
  const weer = await page.evaluate(() => window.dm009.leesMap(document.querySelector<HTMLInputElement>('#kies-map') as HTMLInputElement));
  expect(weer).toEqual(uit);

  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});

test('export in een map via de File System Access API', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const basis = baseURL ?? '';
  const { extern, fouten } = bewaak(page, basis);
  await laad(page, basis);
  // The origin private file system stands in for the folder the user would pick.
  await page.evaluate(() => {
    (window as { showDirectoryPicker?: unknown }).showDirectoryPicker = () => navigator.storage.getDirectory();
  });
  const uit = await page.evaluate(([p, w]) => window.dm009.exporteer(p, w), [pakket, werkbestand] as const);
  await page.evaluate(([e, p, w]) => window.dm009.bewaar(e, p, w), [uit, pakket, werkbestand] as const);
  const geschreven = await page.evaluate(async (paden) => {
    const wortel = await (await navigator.storage.getDirectory()).getDirectoryHandle('specificatie-diertransport-2.1.0');
    const uit: Record<string, string> = {};
    for (const pad of paden) {
      const delen = pad.split('/');
      const naam = delen.pop() ?? pad;
      let map = wortel;
      for (const d of delen) map = await map.getDirectoryHandle(d);
      uit[pad] = await (await (await map.getFileHandle(naam)).getFile()).text();
    }
    return uit;
  }, [...Object.keys(uit.pakket), 'app/werkbestand.ttl']);
  expect(geschreven).toEqual({ ...uit.pakket, 'app/werkbestand.ttl': uit.werkbestand });

  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});
