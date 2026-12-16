// Integration test for DM-023 ("Klaar als"):
// 1. the example Diertransport, built from empty through the service functions, gives a
//    graph isomorphic with the example read from disk (DM-022), with the renaming below;
// 2. the metashapes in the app give the same results on the deliberately broken example
//    as tools/configuratie.py expects (app/configuratie/tests/manifest.ttl).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Parser, Store } from 'n3';
import { beforeAll, describe, expect, it } from 'vitest';
import { type Bestanden, type Melding, maakDiensten, specificatieVan } from '../../src/lib/diensten';
import { draaiMetashapes, metagraaf } from '../../src/lib/diensten/meldingen';
import { Specificatie } from '../../src/lib/diensten/specificatie';
import { resultaatSleutels } from '../../src/lib/kern/manifest';
import { leesMap } from '../bestanden';
import { bouwVoorbeeld, ex } from './diertransport';
import { graaf } from './graaf';

const wortel = new URL('../../../voorbeelden/diertransport/', import.meta.url);
const alles = leesMap(fileURLToPath(wortel));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));

describe('het voorbeeld vanaf leeg opbouwen (Klaar als 1)', () => {
  let gebouwd: Awaited<ReturnType<typeof bouwVoorbeeld>>;
  beforeAll(async () => {
    gebouwd = await bouwVoorbeeld();
  }, 60_000);

  it('geeft een graaf isomorf met het ingelezen voorbeeld', () => {
    const s = specificatieVan(gebouwd.d);
    expect(s).not.toBeNull();
    const verwacht = graaf(new Specificatie(pakket, werkbestand));
    const gekregen = graaf(s as Specificatie, gebouwd.hernoem);
    expect(Object.keys(gekregen).sort()).toEqual(Object.keys(verwacht).sort());
    for (const bestand of Object.keys(verwacht)) expect(gekregen[bestand], bestand).toEqual(verwacht[bestand]);
  });

  it('maakt attributen, definities, gegevensverzamelingen, partijen en shapes met de IRI van het voorbeeld (PSA 4.1)', () => {
    const { ids } = gebouwd;
    expect([ids.aantal, ids.totaal, ids.gemiddeld, ids.dier, ids.diernummer, ids.bestaat]).toEqual(
      ['aantal_dieren', 'totaalgewicht', 'gemiddeld_gewicht_per_dier', 'dier', 'diernummer', 'dier_bestaat_in_register'].map(ex),
    );
    expect([ids.Diertransport, ids.Dier, ids.Vervoerder, ids['I&R-register']]).toEqual(['Diertransport', 'Dier', 'Vervoerder', 'IenR-register'].map(ex));
  });

  it('slaagt voor alle negen testgevallen in de testrunner (DM-008)', async () => {
    const run = await gebouwd.d.draaiTestgevallen();
    expect(run.uitkomsten.filter((u) => u.uitkomst !== 'Geslaagd').map((u) => `${u.testgeval.naam}: ${u.verschil.join(' ')} ${u.fout ?? ''}`)).toEqual([]);
    expect(run.geslaagd).toBe(9);
  });

  it('geeft op het opgebouwde voorbeeld geen meldingen, net als op het ingelezen voorbeeld', async () => {
    const c = await gebouwd.d.controleer();
    expect(c.meldingen.map((m) => m.tekst)).toEqual([]);
    expect(c.exportGeblokkeerd).toBe(false);
    const ingelezen = maakDiensten();
    await ingelezen.openPakket(pakket, werkbestand);
    expect((await ingelezen.controleer()).meldingen.map((m) => m.tekst)).toEqual([]);
  });
});

// --- 2. metashapes on the deliberately broken example -------------------------------------------

const configuratie = new URL('../../configuratie/tests/', import.meta.url);
const foutVoorbeeld = readFileSync(fileURLToPath(new URL('fout-voorbeeld.ttl', configuratie)), 'utf8');
const metaManifest = new Store(
  new Parser({ baseIRI: new URL('manifest.ttl', configuratie).href }).parse(readFileSync(fileURLToPath(new URL('manifest.ttl', configuratie)), 'utf8')),
);
const verwachtRapport = () => {
  const test = new URL('manifest.ttl#fout-voorbeeld', configuratie).href;
  const r = metaManifest.getObjects(test, 'http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#result', null)[0];
  if (!r) throw new Error('geen verwacht rapport');
  return { store: metaManifest, wortel: r };
};

describe('metashapes in de app (Klaar als 2)', () => {
  it('geven op het bewust foute voorbeeld dezelfde resultaten als tools/configuratie.py verwacht', async () => {
    const s = new Specificatie({ 'pakket.ttl': foutVoorbeeld }, undefined);
    const rapport = await draaiMetashapes(metagraaf(s));
    const wortel = rapport.getSubjects('http://www.w3.org/1999/02/22-rdf-syntax-ns#type', 'http://www.w3.org/ns/shacl#ValidationReport', null)[0];
    expect(wortel).toBeDefined();
    const v = verwachtRapport();
    const verwacht = resultaatSleutels(v.store, v.wortel);
    expect(verwacht).toHaveLength(39);
    expect(resultaatSleutels(rapport, wortel as never)).toEqual(verwacht);
  });

  it('komen als meldingen bij het juiste onderdeel en veld uit controleer()', async () => {
    const d = maakDiensten();
    await d.openPakket({ 'pakket.ttl': foutVoorbeeld });
    const meta = (await d.controleer()).meldingen.filter((m) => m.sleutel.startsWith('meta-'));
    const v = verwachtRapport();
    const SH = 'http://www.w3.org/ns/shacl#';
    const lokaal = (x: string) => x.slice(Math.max(x.lastIndexOf('#'), x.lastIndexOf('/')) + 1);
    const verwacht = v.store.getObjects(v.wortel, SH + 'result', null).map((r) => {
      const o = (p: string) => v.store.getObjects(r, SH + p, null)[0]?.value ?? '';
      return `${lokaal(o('sourceShape'))} ${o('focusNode')} ${o('resultSeverity') === SH + 'Violation' ? 'Blokkade' : 'Waarschuwing'}`;
    });
    const gekregen = meta.map((m: Melding) => `${m.sleutel.split('-').slice(1).join('-').replace(/-.*$/, '')}`);
    expect(gekregen).toHaveLength(verwacht.length);
    // Every expected result has a message at its focus node with the same judgement.
    for (const regel of verwacht) {
      const [shape, focus, oordeel] = regel.split(' ');
      const m = meta.find((x) => x.plek.id === focus && x.oordeel === oordeel && x.sleutel.startsWith(`meta-${shape}`));
      expect(m, regel).toBeDefined();
    }
    const eisMelding = meta.find((m) => m.sleutel.startsWith('meta-eis-melding-eis-gewicht-per-dier'));
    expect(eisMelding?.plek).toMatchObject({ soort: 'eis', id: ex('eis-gewicht-per-dier'), veld: 'melding' });
    expect(eisMelding?.tekst).toBe('Eis Gewicht per dier plausibel: De eis heeft geen melding bij falen.');
    expect(eisMelding?.blokkeertExport).toBe(false);
  });
});
