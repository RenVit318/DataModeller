// Entry for the browser test of DM-014: the control overview and the table of streams and
// attributes, mounted with the real services on a package that the test passes in.
//
// Until DM-023 (PR 35) merges, the services on main lack `controleer` and `afhankelijkheden`.
// The stand-ins below use only public read functions: the dependencies are what the services
// already derive per requirement and rule (voorliggende eisen, voorwaarden), and the messages
// are those the test passes in. Replace them with the real functions once DM-023 is merged.
import { mount } from 'svelte';
import { maakDiensten, type Afhankelijkheid, type Bestanden, type Controle, type Diensten, type Melding, type Telling, type Verwijzing } from '../../src/lib/diensten';
import ControleScherm from '../../src/lib/schermen/Controle.svelte';
import TabelStromenEnAttributen from '../../src/lib/schermen/TabelStromenEnAttributen.svelte';

declare global {
  interface Window {
    toonControle: (pakket: Bestanden, werkbestand: string | undefined, meldingen: Melding[]) => Promise<void>;
    gaNaarGeklikt: string[];
  }
}

type Lezen = ReturnType<typeof maakDiensten>;

async function afhankelijkheden(d: Lezen): Promise<Afhankelijkheid[]> {
  const steuntOp = new Map<string, { regel: Verwijzing; op: Verwijzing[]; waarom: string }>();
  for (const g of await d.lijstEisen())
    for (const e of g.eisen) {
      const a = (await d.leesEis(e.eis.id)).afgeleid.voorliggendeEisen;
      steuntOp.set(e.eis.id, { regel: e.eis, op: a.waarde, waarom: a.waarom });
    }
  for (const r of await d.lijstAfleidingsregels()) {
    const a = (await d.leesAfleidingsregel(r.regel.id)).afgeleid.voorwaarden;
    steuntOp.set(r.regel.id, { regel: r.regel, op: a.waarde, waarom: a.waarom });
  }
  return [...steuntOp.values()].map((x) => ({
    regel: x.regel,
    steuntOp: { waarde: x.op, waarom: x.waarom },
    steunenErop: [...steuntOp.values()].filter((y) => y.op.some((v) => v.id === x.regel.id)).map((y) => y.regel),
    meldingen: [],
  }));
}

function controle(meldingen: Melding[]): Controle {
  const telling: Telling = { Blokkade: 0, Waarschuwing: 0, Informatie: 0 };
  for (const m of meldingen) telling[m.oordeel] += 1;
  const exportGeblokkeerd = meldingen.some((m) => m.blokkeertExport);
  return {
    samenvatting: `Stand-in: ${meldingen.length} meldingen; ${exportGeblokkeerd ? 'de export is geblokkeerd' : 'de export kan'}.`,
    meldingen,
    telling,
    exportGeblokkeerd,
  };
}

window.gaNaarGeklikt = [];
window.toonControle = async (pakket, werkbestand, meldingen) => {
  const d = maakDiensten();
  const diensten: Pick<Diensten, 'controleer' | 'afhankelijkheden'> & Lezen = {
    ...d,
    controleer: async () => controle(meldingen),
    afhankelijkheden: () => afhankelijkheden(d),
  };
  document.body.innerHTML = '<main id="dm014"></main>';
  const doel = document.getElementById('dm014') as HTMLElement;
  const gaNaar = (p: Verwijzing) => void window.gaNaarGeklikt.push(p.naam);
  mount(TabelStromenEnAttributen, { target: doel, props: { diensten, gaNaar } });
  mount(ControleScherm, { target: doel, props: { diensten, gaNaar } });
  await d.openPakket(pakket, werkbestand);
};
