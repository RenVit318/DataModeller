// The N4 measurement (DM-017): the steps of "a test after an input" on a specification of
// 200 attributes and 500 requirements, each timed a number of times. Shared by the Node run
// (tests/meting/n4.test.ts) and the browser run (e2e/meting.spec.ts).
import { type Dienstenlaag, maakDiensten } from '../../src/lib/diensten';
import { eisIri, N4, ontwerp, regelIri, schrijfOmvang, type Omvang, zeker } from './omvang';

export interface Stap {
  stap: string;
  ms: number[];
  /** What the step returned, to show it did the work (e.g. "2 van 2 testgevallen geslaagd"). */
  uitkomst: string;
}

const mediaan = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? zeker(s[(s.length - 1) / 2]) : (zeker(s[s.length / 2 - 1]) + zeker(s[s.length / 2])) / 2;
};
export const samenvatting = (stappen: Stap[]) =>
  stappen.map((s) => ({ stap: s.stap, mediaan: Math.round(mediaan(s.ms)), min: Math.round(Math.min(...s.ms)), max: Math.round(Math.max(...s.ms)), n: s.ms.length, uitkomst: s.uitkomst }));

export async function meetN4(
  opties: { omvang?: Omvang; herhaling?: number; volledig?: number; d?: Dienstenlaag; klaar?: (s: Stap) => void } = {},
): Promise<Stap[]> {
  const o = ontwerp(opties.omvang ?? N4);
  const herhaling = opties.herhaling ?? 5;
  const d = opties.d ?? maakDiensten();
  const stappen: Stap[] = [];
  const meet = async (stap: string, n: number, f: (i: number) => Promise<string>) => {
    const s: Stap = { stap, ms: [], uitkomst: '' };
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      s.uitkomst = await f(i);
      s.ms.push(performance.now() - t0);
    }
    stappen.push(s);
    opties.klaar?.(s);
  };

  const { pakket, werkbestand } = schrijfOmvang(o);
  await meet('Specificatie openen', 1, async () => (await d.openPakket(pakket, werkbestand)).samenvatting);

  // The requirement changed: the range check on the first number, which 2 consistency
  // checks and 1 rule rely on (dct:requires, sh:condition).
  const eis = zeker(o.eisen[0]);
  const eisId = eisIri(eis);
  const steunend = [
    ...o.eisen.filter((e) => e.andere.includes(eis.getoetst)).map(eisIri),
    ...o.regels.filter((r) => r.invoer.includes(eis.getoetst)).map(regelIri),
  ];
  const invoer = (await d.leesEis(eisId)).invoer;
  const wijzigingen = (i: number) => ({ ...invoer, parameters: { ...invoer.parameters, maxInclusive: String(1000 + ((i + 1) % 2)) } });

  await meet('Eis bekijken (formulier, live)', herhaling, async (i) => `${(await d.bekijkEis(wijzigingen(i), eisId)).meldingen.length} meldingen`);
  await meet('Eis wijzigen (opslaan)', herhaling, async (i) => `${(await d.wijzigEis(eisId, wijzigingen(i))).meldingen.length} meldingen`);
  await meet('Testgevallen van de gewijzigde eis', herhaling, async () => (await d.draaiTestgevallen({ onderwerpen: [eisId] })).samenvatting);
  await meet(`Testgevallen van de eis en wat erop steunt (${steunend.length})`, herhaling, async () => (await d.draaiTestgevallen({ onderwerpen: [eisId, ...steunend] })).samenvatting);
  await meet('Invoer plus test van de eis (wijzigen en testen)', herhaling, async (i) => {
    await d.wijzigEis(eisId, wijzigingen(i));
    return (await d.draaiTestgevallen({ onderwerpen: [eisId, ...steunend] })).samenvatting;
  });
  await meet('Controle (meldingen en afhankelijkheden)', herhaling, async () => (await d.controleer()).samenvatting);
  await meet('Alle testgevallen (testknop PoC)', opties.volledig ?? 1, async () => (await d.draaiTestgevallen()).samenvatting);
  return stappen;
}
