// DM-080 (ADR 0016): a condition that computes something that can fail with the value of a
// used attribute (divisor, sqrt, ln, log, ^) gets a message at the field Voorwaarde that
// advises a derivation rule. Verdict Waarschuwing, does not block the export. Not for the
// tested attribute itself, and not for * or +.
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, type EisInvoer, type Melding, maakDiensten } from '../../src/lib/diensten';
import { leesMap } from '../bestanden';
import { ex } from './diertransport';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';

let d: Dienstenlaag;
beforeEach(async () => {
  d = maakDiensten();
  await d.openPakket(pakket, alles['app/werkbestand.ttl']);
});

const consistentie = (attribuut: string, voorwaarde: string): EisInvoer => ({
  getoetstAttribuut: ex(attribuut),
  soort: SOORT + 'Consistentiecontrole',
  parameters: { voorwaarde },
  oordeel: 'Waarschuwing',
  dimensie: null,
  naam: 'Proef',
  doel: '',
  melding: '',
});
const advies = (ms: Melding[]) => ms.filter((m) => m.sleutel.startsWith('voorwaarde-afleidingsregel'));

describe('voorwaarde die rekent met een gebruikt attribuut (DM-080, ADR 0016)', () => {
  it('meldt een deling door een gebruikt attribuut bij Voorwaarde, als Waarschuwing', async () => {
    const v = await d.bekijkEis(consistentie('totaalgewicht', 'totaalgewicht / aantal_dieren <= 1000'));
    const ms = advies(v.meldingen);
    expect(ms.map((m) => [m.oordeel, m.blokkeertExport, m.plek.veld])).toEqual([['Waarschuwing', false, 'parameters.voorwaarde']]);
    expect(ms[0]?.tekstBijVeld).toBe(
      'Deze voorwaarde deelt door ‘aantal dieren’. Is ‘aantal dieren’ fout, dan krijgt de leverancier twee meldingen voor één fout. Reken die deling eerst uit met een afleidingsregel en gebruik die uitkomst hier.',
    );
    expect(ms[0]?.tekstBijVeld).not.toMatch(/Waarschuwing/);
    // After saving: the same message, also in the control overview.
    const { id } = await d.maakEis(consistentie('totaalgewicht', 'totaalgewicht / aantal_dieren <= 1000'));
    expect(advies((await d.leesEis(id)).meldingen)).toHaveLength(1);
    expect(advies((await d.controleer()).meldingen)).toHaveLength(1);
  });

  it('meldt niets als de deler het getoetste attribuut is', async () => {
    const v = await d.bekijkEis(consistentie('aantal_dieren', 'totaalgewicht / aantal_dieren <= 1000'));
    expect(advies(v.meldingen)).toEqual([]);
  });

  it('meldt wortel, logaritme en macht met een gebruikt attribuut', async () => {
    const soorten = async (voorwaarde: string) => advies((await d.bekijkEis(consistentie('totaalgewicht', voorwaarde))).meldingen).map((m) => m.tekstBijVeld.split('.')[0]);
    expect(await soorten('sqrt(aantal_dieren) > 0')).toEqual(['Deze voorwaarde neemt de wortel van ‘aantal dieren’']);
    expect(await soorten('ln(aantal_dieren) > 0')).toEqual(['Deze voorwaarde neemt de logaritme van ‘aantal dieren’']);
    expect(await soorten('log(gemiddeld_gewicht_per_dier; aantal_dieren) > 0')).toEqual([
      'Deze voorwaarde neemt de logaritme van ‘gemiddeld gewicht per dier’',
      'Deze voorwaarde neemt de logaritme van ‘aantal dieren’',
    ]);
    expect(await soorten('aantal_dieren ^ 2 > totaalgewicht')).toEqual(['Deze voorwaarde rekent een macht met ‘aantal dieren’']);
  });

  it('meldt niets bij vermenigvuldigen en optellen, of zonder gebruikt attribuut', async () => {
    for (const v of ['totaalgewicht * aantal_dieren > 0', 'totaalgewicht + aantal_dieren > 0', 'totaalgewicht / 2 <= 1000']) {
      expect(advies((await d.bekijkEis(consistentie('totaalgewicht', v))).meldingen), v).toEqual([]);
    }
  });

  it('het voorbeeld zelf krijgt deze melding niet', async () => {
    expect(advies((await d.controleer()).meldingen)).toEqual([]);
  });
});
