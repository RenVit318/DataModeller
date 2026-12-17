// DM-017, PSA N4: run with METING=1 (npm run meting). Not part of the normal test run: at
// full size the test button alone takes minutes. Writes the timings to METING_UIT, each step as it ends to METING_VOORTGANG.
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { geheugenOpslag, maakDiensten } from '../../src/lib/diensten';
import { meetN4, samenvatting } from './n4-meting';

describe.runIf(process.env.METING)('meting N4 in Node', () => {
  const voortgang = process.env.METING_VOORTGANG;
  it('meet de stappen van een test na een invoer', async () => {
    const stappen = samenvatting(await meetN4({ d: maakDiensten({ opslag: geheugenOpslag() }), klaar: (s) => voortgang && appendFileSync(voortgang, `${JSON.stringify(s)}\n`) }));
    console.table(stappen);
    if (process.env.METING_UIT) writeFileSync(process.env.METING_UIT, JSON.stringify(stappen, null, 2));
    expect(stappen.find((s) => s.stap.startsWith('Alle testgevallen'))?.uitkomst).toBe('1020 van 1020 testgevallen geslaagd');
  }, 3_600_000);
});
