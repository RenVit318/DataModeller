import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { leesMap } from '../tests/bestanden';
import { bundel } from './bundel';

// DM-039: rekenfouten (math: outside its domain, a double divided by zero) are SPARQL
// errors in the bundled app too, as in tools/conformiteit.py. The patches in
// src/lib/kern/rekenfouten.ts only work when the bundle holds one copy of Comunica's
// expression evaluator; this test runs the whole suite in Chromium to show that.
const voorbeelden = leesMap(fileURLToPath(new URL('../../voorbeelden/', import.meta.url)));

test('testsuite Soorten controle met rekenfouten: 56 van 56 in Chromium', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const code = await bundel(new URL('browser/rekenfouten.ts', import.meta.url));
  const basis = baseURL ?? '';
  const fouten: string[] = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  await page.route(`${basis}/__dm039/rekenfouten.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm039/rekenfouten.js', type: 'module' });
  await page.waitForFunction(() => typeof window.draaiSuite === 'function');

  const run = await page.evaluate((b) => window.draaiSuite(b, 'soorten-controle/tests/manifest.ttl'), voorbeelden);
  expect(run.gefaald).toEqual([]);
  expect(run.aantal).toBe(56);
  expect(fouten).toEqual([]);
});
