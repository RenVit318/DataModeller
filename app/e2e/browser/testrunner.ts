// Entry for the browser test of DM-008: the services and core, bundled by Vite as in
// the app, run the test cases of a package that the test passes in.
import { maakDiensten, type Bestanden, type TestRun } from '../../src/lib/diensten';

declare global {
  interface Window {
    draaiPakket: (pakket: Bestanden, werkbestand: string | undefined) => Promise<TestRun>;
  }
}

window.draaiPakket = async (pakket, werkbestand) => {
  const d = maakDiensten();
  await d.openPakket(pakket, werkbestand);
  return d.draaiTestgevallen();
};
