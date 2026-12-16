// Entry for the browser test of DM-039: the core, bundled by Vite as in the app, runs
// the test suite Soorten controle, including the calculation errors.
import { draaiManifest, type Bestanden } from '../../src/lib/kern';

declare global {
  interface Window {
    draaiSuite: (bestanden: Bestanden, manifest: string) => Promise<{ aantal: number; gefaald: string[] }>;
  }
}

window.draaiSuite = async (bestanden, manifest) => {
  const uitkomst = await draaiManifest(bestanden, manifest);
  return { aantal: uitkomst.length, gefaald: uitkomst.filter((u) => !u.geslaagd).map((u) => `${u.naam}: ${u.fout ?? ''}`) };
};
