import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { bundel } from './bundel';

// DM-017, PSA N4 in Chromium: the steps of a test after an input on a specification of 200
// attributes and 500 requirements (tests/meting/omvang.ts), in the page, with the services
// bundled as in the app. Only with METING=1 (npm run meting:browser): the test button alone
// takes minutes at this size. Writes the timings to METING_UIT.
test.skip(!process.env.METING, 'Alleen bij een meting (METING=1)');

test('meting N4 in Chromium', async ({ page, baseURL }) => {
  test.setTimeout(3_600_000);
  const code = await bundel(new URL('browser/meting.ts', import.meta.url));
  const basis = baseURL ?? '';
  const extern: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(basis)) extern.push(r.url());
  });
  await page.route(`${basis}/__dm017/meting.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  await page.goto('/');
  await page.addScriptTag({ url: '/__dm017/meting.js', type: 'module' });
  await page.waitForFunction(() => typeof window.meetN4 === 'function');
  const uitkomst = await page.evaluate(() => window.meetN4({ herhaling: 5, volledig: 1 }));
  console.table(uitkomst);
  if (process.env.METING_UIT) writeFileSync(process.env.METING_UIT, JSON.stringify(uitkomst, null, 2));
  expect(uitkomst.find((s) => s.stap.startsWith('Alle testgevallen'))?.uitkomst).toBe('1020 van 1020 testgevallen geslaagd');
  expect(extern).toEqual([]);
});
