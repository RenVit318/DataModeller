// Run dist/ (from build-browser.mjs) in headless Chromium via Playwright.
// A local HTTP server serves only index.html and bundle.js; every other request
// the page makes is reported, since the app must work without network access.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// CommonJS require, so a globally installed Playwright is found too.
const { chromium } = createRequire(import.meta.url)('playwright');

const dist = join(dirname(fileURLToPath(import.meta.url)), '../dist');
const types = { '/': 'text/html', '/index.html': 'text/html', '/bundle.js': 'text/javascript' };
const server = createServer((req, res) => {
  const type = types[req.url];
  if (!type) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': type }).end(readFileSync(join(dist, req.url === '/' ? 'index.html' : req.url)));
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const page = await browser.newPage();
const requests = [];
page.on('request', (r) => requests.push(r.url()));
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/');
await page.waitForFunction(() => window.dm001 !== undefined, null, { timeout: 120000 });
const result = await page.evaluate(() => window.dm001);
await browser.close();
server.close();

console.log(result.text ?? result.error);
const extraRequests = requests.filter((u) => u !== base + '/' && u !== base + '/bundle.js');
console.log(`\nNetwerkverzoeken buiten index.html en bundle.js: ${extraRequests.length}`);
for (const u of extraRequests) console.log('  ' + u);
if (errors.length) console.log('Fouten op de pagina:\n  ' + errors.join('\n  '));
process.exit(result.summary?.ok && extraRequests.length === 0 && errors.length === 0 ? 0 : 1);
