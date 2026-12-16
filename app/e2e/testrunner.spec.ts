import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-008 (Klaar als: all test cases of the example pass in the app) and the open point of
// DM-003: the core runs in the browser. The services are bundled with the app's Vite
// configuration and served from the app's own origin; nothing else may be requested.
const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'];

test('het voorbeeld Diertransport: 9 van 9 testgevallen geslaagd in Chromium', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const code = await bundel(new URL('browser/testrunner.ts', import.meta.url));
  const basis = baseURL ?? '';
  const extern: string[] = [];
  const fouten: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(basis)) extern.push(r.url());
  });
  page.on('pageerror', (e) => fouten.push(String(e)));
  await page.route(`${basis}/__dm008/testrunner.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm008/testrunner.js', type: 'module' });
  await page.waitForFunction(() => typeof window.draaiPakket === 'function');

  const run = await page.evaluate(([p, w]) => window.draaiPakket(p, w), [pakket, werkbestand] as const);
  expect(run.samenvatting).toBe('9 van 9 testgevallen geslaagd');
  expect(run.uitkomsten.filter((u) => u.uitkomst !== 'Geslaagd')).toEqual([]);

  // Mutation: a stricter maximum must make two test cases fail in the browser too.
  const streng = { ...pakket, 'shapes.ttl': (pakket['shapes.ttl'] ?? '').replace('sh:maxInclusive 500', 'sh:maxInclusive 20') };
  const gefaald = await page.evaluate(([p, w]) => window.draaiPakket(p, w), [streng, werkbestand] as const);
  expect(gefaald.samenvatting).toBe('7 van 9 testgevallen geslaagd');

  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});
