// DM-083: after a change only the metashapes for what the change touched run again. The
// messages must be exactly those of a full run, after every kind of change.
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Bestanden, type Dienstenlaag, type EisInvoer, maakDiensten, type Melding, specificatieVan } from '../../src/lib/diensten';
import { bepaalMeldingen } from '../../src/lib/diensten/meldingen';
import type { Specificatie } from '../../src/lib/diensten/specificatie';
import { leesMap } from '../bestanden';
import { ex } from './diertransport';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const pakket: Bestanden = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const SOORT = 'https://w3id.org/datamodeller/soort-controle#';
const NORA = 'https://example.org/nora-placeholder#Juistheid';

let d: Dienstenlaag;
beforeEach(async () => {
  d = maakDiensten();
  await d.openPakket(pakket, alles['app/werkbestand.ttl']);
});

const vorm = (ms: Melding[]) => ms.map((m) => `${m.sleutel} | ${m.oordeel} | ${m.tekst} | ${m.plek.veld ?? ''}`).sort();
/** The messages after the change equal those of a full run on the same state. */
async function gelijkAanVolledig(stap: string) {
  const s = specificatieVan(d) as Specificatie;
  const kopie = s.kopie();
  kopie.metaMeldingen = null;
  expect(vorm((await d.controleer()).meldingen), stap).toEqual(vorm(await bepaalMeldingen(kopie)));
}
const eis = (x: Partial<EisInvoer>): EisInvoer => ({
  getoetstAttribuut: ex('aantal_dieren'),
  soort: SOORT + 'Bereikcontrole',
  parameters: { minInclusive: '1' },
  oordeel: 'Blokkade',
  dimensie: NORA,
  naam: 'Proef',
  doel: 'Doel.',
  melding: 'Melding.',
  ...x,
});

describe('meldingen na een wijziging zijn gelijk aan een volledige controle (DM-083)', () => {
  it('bij wijzigen, toevoegen en verwijderen van eisen, ook met fouten en voorwaarden', async () => {
    const bestaand = ex('eis-aantal-dieren');
    const invoer = (await d.leesEis(bestaand)).invoer;
    await d.wijzigEis(bestaand, { ...invoer, parameters: { ...invoer.parameters, maxInclusive: '400' } });
    await gelijkAanVolledig('grens gewijzigd');
    await d.wijzigEis(bestaand, { ...invoer, parameters: { ...invoer.parameters, minInclusive: 'abc' } });
    await gelijkAanVolledig('foute grens');
    await d.wijzigEis(bestaand, { ...invoer, naam: '' });
    await gelijkAanVolledig('naam leeg');
    const nieuw = (await d.maakEis(eis({}))).id;
    await gelijkAanVolledig('nieuwe eis zonder testgevallen');
    await d.wijzigEis(nieuw, eis({ soort: SOORT + 'Consistentiecontrole', parameters: { voorwaarde: 'totaalgewicht / aantal_dieren <= 500' } }));
    await gelijkAanVolledig('voorwaarde: leest andere attributen');
    await d.wijzigEis(nieuw, eis({ soort: SOORT + 'Consistentiecontrole', parameters: { voorwaarde: 'aantal_dieren <= 500' } }));
    await gelijkAanVolledig('voorwaarde: leest minder');
    await d.wijzigEis(nieuw, eis({ getoetstAttribuut: ex('gemiddeld_gewicht_per_dier') }));
    await gelijkAanVolledig('toetst een berekend attribuut');
    await d.verwijderEis(nieuw);
    await gelijkAanVolledig('eis verwijderd');
    await d.verwijderEis(bestaand);
    await gelijkAanVolledig('eis met testgevallen verwijderd');
  });

  it('bij wijzigingen buiten de eisen (volledige controle)', async () => {
    const a = await d.leesAttribuut(ex('totaalgewicht'));
    await d.wijzigAttribuut(ex('totaalgewicht'), { ...a.invoer, naam: 'Gewicht' });
    await gelijkAanVolledig('attribuut hernoemd');
    const nieuw = (await d.maakEis(eis({}))).id;
    await gelijkAanVolledig('nieuwe eis');
    const [testgegevens] = await d.lijstTestgegevens();
    await d.maakTestgeval({ naam: 'Slaagt', onderwerp: nieuw, testgegevens: testgegevens?.id ?? '', verwachting: { soort: 'slaagt' }, toelichting: '' });
    await gelijkAanVolledig('testgeval toegevoegd');
    await d.verwijderAttribuut(ex('diernummer'));
    await gelijkAanVolledig('attribuut verwijderd');
  });
});
