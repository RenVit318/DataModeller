// Bundle src/browser.ts with the example files embedded, into dist/.
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync, statSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

function readTree(dir) {
  const files = {};
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.ttl')) files[p.slice(dir.length + 1).split('\\').join('/')] = readFileSync(p, 'utf8');
    }
  };
  walk(dir);
  return files;
}

const bestanden = {
  name: 'bestanden',
  setup(b) {
    b.onResolve({ filter: /^virtual:bestanden$/ }, () => ({ path: 'bestanden', namespace: 'virtual' }));
    b.onLoad({ filter: /.*/, namespace: 'virtual' }, () => ({
      loader: 'js',
      contents: `export const voorbeelden = ${JSON.stringify(readTree(resolve(root, '../../voorbeelden')))};\n` +
        `export const extra = ${JSON.stringify(readTree(join(root, 'extra')))};\n`,
    }));
  },
};

mkdirSync(join(root, 'dist'), { recursive: true });
const result = await build({
  entryPoints: [join(root, 'src/browser.ts')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  outfile: join(root, 'dist/bundle.js'),
  plugins: [bestanden],
  define: { 'process.env.NODE_ENV': '"production"', global: 'globalThis' },
  metafile: true,
  logLevel: 'warning',
});
writeFileSync(join(root, 'dist/index.html'),
  '<!DOCTYPE html>\n<html lang="nl"><head><meta charset="utf-8"><title>DM-001 technische test</title></head>\n' +
  '<body><pre id="uitkomst">Bezig...</pre><script type="module" src="bundle.js"></script></body></html>\n');
const bytes = Object.values(result.metafile.outputs).reduce((n, o) => n + o.bytes, 0);
console.log(`dist/bundle.js: ${(bytes / 1024).toFixed(0)} KiB`);
