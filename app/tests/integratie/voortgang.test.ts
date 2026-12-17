// DM-049: the overview names what is done and the next step, for an empty, a half and a
// complete specification, in the order of the navigation (PSA 8.3).
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { type Bestanden, type Diensten, geheugenOpslag, maakDiensten } from '../../src/lib/diensten';
import { voortgang } from '../../src/lib/schermen/voortgang';
import { leesMap } from '../bestanden';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));

async function stand(d: Diensten) {
  return voortgang({
    afspraak: await d.leesAfspraak(),
    stromen: await d.lijstStromen(),
    gegevens: await d.boomGegevens(),
    eisen: await d.lijstEisen(),
    regels: (await d.lijstAfleidingsregels()).length,
    testgevallen: await d.lijstTestgevallen(),
    run: await d.laatsteTestRun(),
    export: await d.exportStatus(),
  });
}

describe('voortgang op het overzicht (DM-049)', () => {
  it('volgt de volgorde van de navigatie', async () => {
    const d = maakDiensten();
    await d.openPakket(pakket, werkbestand);
    const v = await stand(d);
    expect(v.stappen.map((s) => s.naam)).toEqual(['Afspraak', 'Stromen', 'Gegevens', 'Eisen', 'Afleidingsregels', 'Testgevallen', 'Testen', 'Exporteren']);
  });

  it('lege specificatie: eerst de afspraak', async () => {
    const d = maakDiensten({ opslag: geheugenOpslag() });
    await d.nieuweSpecificatie({ naam: 'Leeg' });
    const v = await stand(d);
    expect(v.volgende?.naam).toBe('Afspraak');
    expect(v.volgende?.tekst).toBe('Nog in te vullen: de leverancier, de afnemer en de titel van het dataproduct.');
    expect(v.stappen.filter((s) => s.af).map((s) => s.naam)).toEqual(['Afleidingsregels']);
  });

  it('halve specificatie: een eis zonder slaag-testgeval wordt genoemd (melkveerapport, knelpunt 8)', async () => {
    const d = maakDiensten();
    // The example without the passing test case of one requirement.
    const manifest = (pakket['tests/manifest.ttl'] ?? '').replace('<#aantal-slaagt> <#aantal-faalt>', '<#aantal-faalt>').replace(/<#aantal-slaagt> a sht:Validate ;[^]*?sht:approved \.\n/, '');
    expect(manifest).not.toBe(pakket['tests/manifest.ttl']);
    await d.openPakket({ ...pakket, 'tests/manifest.ttl': manifest }, werkbestand);
    const v = await stand(d);
    expect(v.volgende?.naam).toBe('Testgevallen');
    expect(v.volgende?.tekst).toBe('8 testgevallen. Bij ‘Aantal dieren binnen bereik’: de eis heeft geen testgeval dat moet slagen.');
    expect(v.volgende?.naar).toMatchObject({ scherm: 'testgevallen', nieuw: { soort: 'testgeval' } });
  });

  it('complete specificatie: eerst testen, daarna exporteren', async () => {
    const d = maakDiensten();
    await d.openPakket(pakket, werkbestand);
    const voor = await stand(d);
    expect(voor.volgende?.naam).toBe('Testen');
    expect(voor.volgende?.tekst).toBe('Nog niet getest: kies Testen bovenaan.');
    await d.draaiTestgevallen();
    const na = await stand(d);
    expect(na.stappen.filter((s) => !s.af).map((s) => s.naam)).toEqual(['Exporteren']);
    expect(na.volgende?.tekst).toBe('Er houdt niets de export tegen.');
    expect(na.volgende?.actie).toBe('Exporteren');
  });
});
