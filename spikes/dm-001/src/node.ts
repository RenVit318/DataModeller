// Node runner. Usage: tsx src/node.ts [path to voorbeelden]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Files } from './kern.js';
import { formatSummary, runAll } from './alles.js';

export function readTree(root: string): Files {
  const files: Files = {};
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.ttl')) files[relative(root, p).split('\\').join('/')] = readFileSync(p, 'utf8');
    }
  };
  walk(root);
  return files;
}

const here = fileURLToPath(new URL('.', import.meta.url));
const voorbeelden = resolve(process.argv[2] ?? join(here, '../../../voorbeelden'));
const summary = await runAll(readTree(voorbeelden), readTree(join(here, '../extra')));
console.log(formatSummary(summary, `Node ${process.version}`));
process.exit(summary.ok ? 0 : 1);
