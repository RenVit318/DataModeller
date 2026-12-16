import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { build, type Rolldown } from 'vite';
import { leesMap } from '../tests/bestanden';

// DM-008 (Klaar als: all test cases of the example pass in the app) and the open point of
// DM-003: the core runs in the browser. The services are bundled with the app's Vite
// configuration and served from the app's own origin; nothing else may be requested.
const alles = leesMap(fileURLToPath(new URL('../../voorbeelden/diertransport/', import.meta.url)));
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const werkbestand = alles['app/werkbestand.ttl'];

async function bundel(): Promise<string> {
  const uit = await build({
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    logLevel: 'warn',
    build: {
      write: false,
      sourcemap: false,
      lib: { entry: fileURLToPath(new URL('browser/testrunner.ts', import.meta.url)), formats: ['es'], fileName: 'testrunner' },
    },
  });
  const outputs = (Array.isArray(uit) ? uit : [uit]) as Rolldown.RolldownOutput[];
  const chunks = outputs.flatMap((o) => o.output).filter((c) => c.type === 'chunk');
  if (chunks.length !== 1 || !chunks[0]) throw new Error(`Verwacht één bundel, kreeg ${chunks.length}`);
  return chunks[0].code;
}

test('het voorbeeld Diertransport: 9 van 9 testgevallen geslaagd in Chromium', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const code = await bundel();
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
