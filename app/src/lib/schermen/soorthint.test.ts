import { describe, expect, it } from 'vitest';
import type { SoortControle } from '../diensten';
import { externeHint } from './soorthint';

const soort = (id: string, naam: string, stroomtypen: SoortControle['stroomtypen']) => ({ id, naam, stroomtypen }) as SoortControle;
const EXTERN = soort('extern', 'Externe beoordeling', ['Opvraging', 'Deskundigenbeoordeling']);
const REFERENTIE = soort('ref', 'Referentiecontrole', ['Opvraging']);
const BEREIK = soort('bereik', 'Bereikcontrole', ['Bericht']);

describe('uitleg bij Soort controle (DM-072)', () => {
  it('noemt de stroom en de reden bij een opgevraagd attribuut', () => {
    const hint = externeHint('Dier bestaat in register', { naam: 'Opvraging I&R-register', kanaal: 'Opvraging' }, [EXTERN], [EXTERN, REFERENTIE, BEREIK]);
    expect(hint).toContain('‘Dier bestaat in register’ zit niet in het bericht van de leverancier');
    expect(hint).toContain('wordt opgevraagd bij een andere partij, via de stroom ‘Opvraging I&R-register’');
    expect(hint).toContain('Daarom past hier alleen ‘Externe beoordeling’.');
    expect(hint).toContain('Kies dan dat attribuut uit het bericht en ‘Referentiecontrole’.');
  });
  it('noemt een deskundige bij een deskundigenbeoordeling', () => {
    const hint = externeHint('Smaak', { naam: 'Proefpanel', kanaal: 'Deskundigenbeoordeling' }, [EXTERN], [EXTERN, REFERENTIE, BEREIK]);
    expect(hint).toContain('is het oordeel van een deskundige');
    expect(hint).not.toContain('Referentiecontrole');
  });
  it('geeft niets bij een attribuut uit het bericht', () => {
    expect(externeHint('Aantal dieren', { naam: 'Melding diertransport', kanaal: 'Bericht' }, [BEREIK], [EXTERN, BEREIK])).toBeNull();
    expect(externeHint('Aantal dieren', null, [BEREIK], [EXTERN, BEREIK])).toBeNull();
  });
});
