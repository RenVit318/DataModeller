// Integration test for DM-008: the services run the test cases of the example
// Diertransport (Klaar als: all pass in the app) and describe differences in Dutch.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { type Bestanden, isDienstFout, maakDiensten } from '../../src/lib/diensten';
import { leesMap } from '../bestanden';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));

const ex = (l: string) => `https://example.org/diertransport#${l}`;
const tg = (naam: string) => `file:///pakket/tests/manifest.ttl#${naam}`;

async function geopend(bestanden: Bestanden = pakket) {
  const d = maakDiensten();
  await d.openPakket(bestanden, werkbestand);
  return d;
}

/** The example with one change in a file. */
function gemuteerd(pad: string, van: RegExp | string, naar: string): Bestanden {
  const origineel = pakket[pad] ?? '';
  const nieuw = origineel.replace(van, naar);
  expect(nieuw).not.toBe(origineel);
  return { ...pakket, [pad]: nieuw };
}

describe('draaiTestgevallen op het voorbeeld Diertransport', () => {
  it('alle 9 testgevallen slagen (Klaar als DM-008)', async () => {
    const d = await geopend();
    const run = await d.draaiTestgevallen();
    expect(run.aantal).toBe(9);
    expect(run.geslaagd).toBe(9);
    expect(run.samenvatting).toBe('9 van 9 testgevallen geslaagd');
    expect(run.verouderd).toBe(false);
    expect(run.versie).toBe(1);
    expect(Number.isNaN(Date.parse(run.moment))).toBe(false);
    expect(run.uitkomsten.filter((u) => u.uitkomst !== 'Geslaagd' || u.verschil.length > 0 || u.fout)).toEqual([]);
    expect(run.uitkomsten.map((u) => u.testgeval.id)).toEqual([
      tg('aantal-slaagt'),
      tg('aantal-faalt'),
      tg('gewicht-slaagt'),
      tg('gewicht-faalt'),
      tg('gewicht-niet-vastgesteld'),
      tg('gewicht-niet-vastgesteld-boven-maximum'),
      tg('bestaat-slaagt'),
      tg('bestaat-faalt'),
      tg('afleiding-gemiddeld-gewicht'),
    ]);
    const eerste = run.uitkomsten[0];
    expect(eerste?.testgeval).toEqual({ soort: 'testgeval', id: tg('aantal-slaagt'), naam: 'Een transport met 25 dieren' });
    expect(eerste?.onderwerp).toEqual({ soort: 'eis', id: ex('eis-aantal-dieren'), naam: 'Aantal dieren binnen bereik' });
  });

  it('draait alleen de gekozen testgevallen en onderwerpen', async () => {
    const d = await geopend();
    const perId = await d.draaiTestgevallen({ testgevallen: [tg('bestaat-faalt')] });
    expect(perId.uitkomsten.map((u) => u.testgeval.id)).toEqual([tg('bestaat-faalt')]);
    expect(perId.samenvatting).toBe('1 van 1 testgeval geslaagd');

    const perOnderwerp = await d.draaiTestgevallen({ onderwerpen: [ex('afl-gemiddeld-gewicht')], testgevallen: [tg('aantal-slaagt')] });
    expect(perOnderwerp.uitkomsten.map((u) => u.testgeval.id)).toEqual([tg('aantal-slaagt'), tg('afleiding-gemiddeld-gewicht')]);
  });

  it('weigert een onbekend testgeval', async () => {
    const d = await geopend();
    const fout = await d.draaiTestgevallen({ testgevallen: [tg('bestaat-niet')] }).catch((e: unknown) => e);
    expect(isDienstFout(fout) && fout.code).toBe('onbekend-id');
  });

  it('bewaart de laatste run en toont de uitkomst bij de testgevallen', async () => {
    const d = await geopend();
    expect(await d.laatsteTestRun()).toBeNull();
    const voor = (await d.lijstTestgevallen()).flatMap((g) => g.testgevallen.map((r) => r.uitkomst));
    expect(new Set(voor)).toEqual(new Set(['Niet gedraaid']));

    const run = await d.draaiTestgevallen({ onderwerpen: [ex('eis-aantal-dieren')] });
    expect(await d.laatsteTestRun()).toEqual(run);
    const groep = (await d.lijstTestgevallen()).find((g) => g.onderwerp.id === ex('eis-aantal-dieren'));
    expect(groep?.testgevallen.map((r) => [r.uitkomst, r.verouderd])).toEqual([
      ['Geslaagd', false],
      ['Geslaagd', false],
    ]);
    const andere = (await d.lijstTestgevallen()).find((g) => g.onderwerp.id === ex('eis-gewicht-per-dier'));
    expect(andere?.testgevallen.every((r) => r.uitkomst === 'Niet gedraaid')).toBe(true);
    expect((await d.leesTestgeval(tg('aantal-faalt'))).uitkomst?.uitkomst).toBe('Geslaagd');
    expect((await d.leesTestgeval(tg('gewicht-faalt'))).uitkomst).toBeNull();

    // A new package starts without a run.
    await d.openPakket(pakket, werkbestand);
    expect(await d.laatsteTestRun()).toBeNull();
  });
});

describe('verschillen in gewoon Nederlands', () => {
  it('een strengere grens geeft Mislukt met een zin per verschil', async () => {
    const d = await geopend(gemuteerd('shapes.ttl', 'sh:maxInclusive 500', 'sh:maxInclusive 20'));
    const run = await d.draaiTestgevallen();
    expect(run.samenvatting).toBe('7 van 9 testgevallen geslaagd');
    const mislukt = run.uitkomsten.filter((u) => u.uitkomst === 'Mislukt').map((u) => [u.testgeval.id, u.verschil]);
    const zin = 'Niet verwacht was een melding van Aantal dieren binnen bereik bij Diertransport 1 (Aantal dieren, waarde 25), maar die kwam er wel.';
    expect(mislukt).toEqual([
      [tg('aantal-slaagt'), [zin]],
      [tg('gewicht-slaagt'), [zin]],
    ]);
  });

  it('een gemiste melding zegt wat verwacht was', async () => {
    const d = await geopend(gemuteerd('shapes.ttl', 'sh:minInclusive 1 ;', 'sh:minInclusive 0 ;'));
    const run = await d.draaiTestgevallen({ testgevallen: [tg('aantal-faalt')] });
    expect(run.uitkomsten[0]?.uitkomst).toBe('Mislukt');
    expect(run.uitkomsten[0]?.verschil).toEqual([
      'Verwacht was een melding van Aantal dieren binnen bereik bij Diertransport 2 (Aantal dieren, waarde 0), maar die kwam er niet.',
    ]);
  });

  it('een testgeval dat niet kan draaien, krijgt Niet gedraaid met de reden', async () => {
    const d = await geopend(gemuteerd('tests/data/dier-bekend.ttl', /\.\s*$/, ''));
    const run = await d.draaiTestgevallen();
    expect(run.samenvatting).toBe('8 van 9 testgevallen geslaagd; 1 niet gedraaid');
    const u = run.uitkomsten.find((x) => x.uitkomst !== 'Geslaagd');
    expect(u?.testgeval.id).toBe(tg('bestaat-slaagt'));
    expect(u?.uitkomst).toBe('Niet gedraaid');
    expect(u?.fout).toMatch(/^Het testgeval kon niet draaien: /);
  });
});

describe('verwachting Niet vastgesteld volgt dct:requires (PSA 4.6, 4.7)', () => {
  it('in het voorbeeld zijn twee testgevallen Niet vastgesteld', async () => {
    const d = await geopend();
    const groep = (await d.lijstTestgevallen()).find((g) => g.onderwerp.id === ex('eis-gewicht-per-dier'));
    expect(groep?.testgevallen.map((r) => r.verwachting)).toEqual(['slaagt', 'faalt', 'nietVastgesteld', 'nietVastgesteld']);
  });

  it('zonder dct:requires op de gewichtseis is het verwachte rapport een gewone fout van een andere eis', async () => {
    const d = await geopend(gemuteerd('shapes.ttl', /\n\s*dct:requires [^;]+;/, ''));
    const groep = (await d.lijstTestgevallen()).find((g) => g.onderwerp.id === ex('eis-gewicht-per-dier'));
    expect(groep?.testgevallen.map((r) => r.verwachting)).toEqual(['slaagt', 'faalt', 'faalt', 'faalt']);
    expect((await d.draaiTestgevallen()).geslaagd).toBe(9);
  });
});

describe('uitkomsten overal gelijk (DM-048)', () => {
  it('leesAttribuut, leesEis en leesAfleidingsregel tonen de uitkomst van de laatste run, zoals lijstTestgevallen', async () => {
    const d = await geopend();
    const voor = await d.leesEis(ex('eis-aantal-dieren'));
    expect(voor.testgevallen.length).toBeGreaterThan(0);
    expect(voor.testgevallen.every((t) => t.uitkomst === 'Niet gedraaid')).toBe(true);

    await d.draaiTestgevallen();
    const lijst = new Map((await d.lijstTestgevallen()).flatMap((g) => g.testgevallen.map((t) => [t.testgeval.id, t] as const)));
    const delen = [
      await d.leesAttribuut(ex('aantal_dieren')),
      await d.leesEis(ex('eis-aantal-dieren')),
      await d.leesAfleidingsregel(ex('afl-gemiddeld-gewicht')),
    ];
    for (const deel of delen) {
      expect(deel.testgevallen.length).toBeGreaterThan(0);
      for (const t of deel.testgevallen) {
        expect(t.uitkomst).toBe('Geslaagd');
        expect(t).toEqual(lijst.get(t.testgeval.id));
      }
    }

    // After a change the outcome stays, marked as from before the change.
    await d.wijzigAfspraak({ ...(await d.leesAfspraak()).invoer, pakketTitel: 'Anders' });
    const daarna = await d.leesEis(ex('eis-aantal-dieren'));
    expect(daarna.testgevallen.every((t) => t.uitkomst === 'Geslaagd' && t.verouderd)).toBe(true);
  });
});
