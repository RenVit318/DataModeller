// Entry for the browser test of DM-014: the control overview and the table of streams and
// attributes, mounted with the real services on a package that the test passes in.
import { mount } from 'svelte';
import { maakDiensten, type Bestanden, type Plek } from '../../src/lib/diensten';
import ControleScherm from '../../src/lib/schermen/Controle.svelte';
import TabelStromenEnAttributen from '../../src/lib/schermen/TabelStromenEnAttributen.svelte';

declare global {
  interface Window {
    toonControle: (pakket: Bestanden, werkbestand: string | undefined) => Promise<void>;
    /** Removes test cases by name through the services, as the user would on the test case screen. */
    verwijderTestgevallen: (namen: string[]) => Promise<string[]>;
    gaNaarGeklikt: string[];
  }
}

const diensten = maakDiensten();
window.gaNaarGeklikt = [];
window.toonControle = async (pakket, werkbestand) => {
  document.body.innerHTML = '<main id="dm014"></main>';
  const doel = document.getElementById('dm014') as HTMLElement;
  const gaNaar = (p: Plek) => void window.gaNaarGeklikt.push(p.naam);
  mount(TabelStromenEnAttributen, { target: doel, props: { diensten, gaNaar } });
  mount(ControleScherm, { target: doel, props: { diensten, gaNaar } });
  await diensten.openPakket(pakket, werkbestand);
};
window.verwijderTestgevallen = async (namen) => {
  const regels = (await diensten.lijstTestgevallen()).flatMap((g) => g.testgevallen).filter((r) => namen.includes(r.testgeval.naam));
  const uit: string[] = [];
  for (const r of regels) uit.push((await diensten.verwijderTestgeval(r.testgeval.id)).samenvatting);
  return uit;
};
