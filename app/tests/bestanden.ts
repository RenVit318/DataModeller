// Test helper: read all Turtle files under a directory into a Bestanden map.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Bestanden } from '../src/lib/kern';

export function leesMap(wortel: string): Bestanden {
  const bestanden: Bestanden = {};
  const loop = (map: string) => {
    for (const naam of readdirSync(map)) {
      const pad = join(map, naam);
      if (statSync(pad).isDirectory()) loop(pad);
      else if (naam.endsWith('.ttl')) bestanden[relative(wortel, pad).split('\\').join('/')] = readFileSync(pad, 'utf8');
    }
  };
  loop(wortel);
  return bestanden;
}
